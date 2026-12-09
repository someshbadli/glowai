import crypto from 'crypto';
﻿import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';
import { google } from 'googleapis';

const DOCTORS = [
  { key: 'sarah', name: 'Dr. Sarah Mitchell', calendarSummary: 'Glow AI - Dr. Sarah Mitchell' },
  { key: 'david', name: 'Dr. David Chen', calendarSummary: 'Glow AI - Dr. David Chen' },
  { key: 'priya', name: 'Dr. Priya Patel', calendarSummary: 'Glow AI - Dr. Priya Patel' },
];

// Google Calendar Color IDs:
// '11' = Tomato (Red - New AI Booking)
// '5'  = Banana (Yellow - Existing / Pre-blocked Appointment)
// '10' = Basil (Green - Consultation Finished)
const COLOR_NEW_RED = '11';
const COLOR_EXISTING_YELLOW = '5';
const COLOR_FINISHED_GREEN = '10';

function getCalendarClient() {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !process.env.GOOGLE_PRIVATE_KEY) {
    throw new Error('Missing Google Service Account credentials');
  }
  const privateKey = process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n');
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: privateKey,
    scopes: ['https://www.googleapis.com/auth/calendar'],
  });
  return google.calendar({ version: 'v3', auth });
}

function getEasternOffset(dateObj) {
  const jan = new Date(dateObj.getFullYear(), 0, 1).getTimezoneOffset();
  const jul = new Date(dateObj.getFullYear(), 6, 1).getTimezoneOffset();
  const isDst = dateObj.getTimezoneOffset() < Math.max(jan, jul);
  return isDst ? '-04:00' : '-05:00';
}

function formatSlotLabel(isoStr) {
  const d = new Date(isoStr);
  return (
    d.toLocaleString('en-US', {
      timeZone: 'America/New_York',
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }) + ' ET'
  );
}

function normalizeEmail(raw) {
  if (!raw) return '';
  let cleaned = String(raw).trim().toLowerCase();
  if (cleaned.includes('no-email@') || cleaned === 'none' || cleaned === 'unlisted') {
    return 'no-email@clinic-intake.local';
  }
  cleaned = cleaned
    .replace(/\s+at\s+/g, '@')
    .replace(/\s+dot\s+/g, '.')
    .replace(/\s+/g, '');
  return cleaned;
}

function resolveDoctors(doctorChoice) {
  const q = String(doctorChoice || '').trim().toLowerCase();
  if (!q || q === 'any' || q === 'any doctor') return DOCTORS;
  const matched = DOCTORS.filter(
    (d) =>
      d.name.toLowerCase().includes(q) ||
      q.includes(d.key) ||
      (q.includes('mitchell') && d.key === 'sarah') ||
      (q.includes('chen') && d.key === 'david') ||
      (q.includes('patel') && d.key === 'priya')
  );
  return matched.length ? matched : DOCTORS;
}

async function ensureDoctorCalendars(calendar) {
  const calList = await calendar.calendarList.list();
  const existing = calList.data.items || [];
  const resolved = [];

  for (const doc of DOCTORS) {
    let found = existing.find((c) => c.summary === doc.calendarSummary && c.accessRole === 'owner');
    if (!found) {
      const created = await calendar.calendars.insert({
        requestBody: { summary: doc.calendarSummary, timeZone: 'America/New_York' },
      });
      found = { id: created.data.id };
      await calendar.acl
        .insert({
          calendarId: found.id,
          requestBody: { role: 'owner', scope: { type: 'user', value: 'someshbadli@gmail.com' } },
        })
        .catch(() => {});
    }
    resolved.push({ ...doc, calendarId: found.id });
  }
  return resolved;
}

async function markCompletedEventsGreen(calendar, doctorCalendars) {
  const now = new Date();
  const pastWindow = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  for (const doc of doctorCalendars) {
    const res = await calendar.events
      .list({
        calendarId: doc.calendarId,
        timeMin: pastWindow.toISOString(),
        timeMax: now.toISOString(),
        singleEvents: true,
      })
      .catch(() => null);

    const items = res?.data?.items || [];
    for (const ev of items) {
      if (
        ev.status !== 'cancelled' &&
        ev.end?.dateTime &&
        new Date(ev.end.dateTime).getTime() <= now.getTime() &&
        ev.colorId !== COLOR_FINISHED_GREEN
      ) {
        await calendar.events
          .patch({
            calendarId: doc.calendarId,
            eventId: ev.id,
            requestBody: { colorId: COLOR_FINISHED_GREEN },
          })
          .catch(() => {});
      }
    }
  }
}

async function getNextOpenSlotsMulti(calendar, targetDoctors, maxSlots = 10) {
  const now = new Date();
  const timeMin = new Date(now.getTime() + 60 * 60 * 1000);
  const timeMax = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

  const busyByDoctor = {};
  for (const doc of targetDoctors) {
    const eventsRes = await calendar.events.list({
      calendarId: doc.calendarId,
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
    });

    busyByDoctor[doc.key] = (eventsRes.data.items || [])
      .filter((e) => e.status !== 'cancelled' && e.start?.dateTime && e.end?.dateTime)
      .map((e) => ({
        start: new Date(e.start.dateTime).getTime(),
        end: new Date(e.end.dateTime).getTime(),
      }));
  }

  const slots = [];
  for (let dayOffset = 0; dayOffset <= 12 && slots.length < maxSlots; dayOffset++) {
    const base = new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    const etParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
    }).formatToParts(base);

    const weekday = etParts.find((p) => p.type === 'weekday')?.value;
    if (weekday === 'Sat' || weekday === 'Sun') continue;

    const yyyy = etParts.find((p) => p.type === 'year')?.value;
    const mm = etParts.find((p) => p.type === 'month')?.value;
    const dd = etParts.find((p) => p.type === 'day')?.value;
    const offset = getEasternOffset(base);

    for (let hour = 9; hour < 17 && slots.length < maxSlots; hour++) {
      for (const min of ['00', '30']) {
        if (slots.length >= maxSlots) break;
        const hh = String(hour).padStart(2, '0');
        const startIso = `${yyyy}-${mm}-${dd}T${hh}:${min}:00${offset}`;
        const startMs = new Date(startIso).getTime();
        const endMs = startMs + 30 * 60 * 1000;

        if (startMs <= timeMin.getTime()) continue;

        const freeDoc = targetDoctors.find(
          (doc) => !(busyByDoctor[doc.key] || []).some((b) => startMs < b.end && endMs > b.start)
        );

        if (freeDoc) {
          slots.push({
            startIso,
            endIso: new Date(endMs).toISOString(),
            label: formatSlotLabel(startIso),
            dateKey: `${yyyy}-${mm}-${dd}`,
            doctorName: freeDoc.name,
            doctorKey: freeDoc.key,
          });
        }
      }
    }
  }
  return slots;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  const allowedOrigins = ['https://www.glowaiautomation.com', 'https://glowaiautomation.com', 'https://glowai-pearl.vercel.app'];
  const reqOrigin = req.headers?.origin || '';
  if (allowedOrigins.includes(reqOrigin)) res.setHeader('Access-Control-Allow-Origin', reqOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-vapi-secret');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  // WEBHOOK AUTH GUARD: Enforces timing-safe secret verification when VAPI_WEBHOOK_SECRET is configured
  const expectedSecret = (process.env.VAPI_WEBHOOK_SECRET || '').trim();
  if (expectedSecret) {
    const authHdr = String(req.headers['authorization'] || '');
    const bearer = authHdr.toLowerCase().startsWith('bearer ') ? authHdr.slice(7).trim() : '';
    const providedSecret = String(req.headers['x-vapi-secret'] || bearer || '').trim();
    const a = Buffer.from(expectedSecret, 'utf8');
    const b = Buffer.from(providedSecret, 'utf8');
    const isValid = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!isValid) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }


  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const toolCall =
      rawBody?.message?.toolCalls?.[0] ||
      rawBody?.message?.toolWithToolCallList?.[0]?.toolCall ||
      null;
    const toolCallId = toolCall?.id || null;
    const fnName = toolCall?.function?.name || rawBody.action || 'book_consultation';
    const rawArgs = toolCall?.function?.arguments || rawBody;
    const args = typeof rawArgs === 'string' ? JSON.parse(rawArgs) : rawArgs;

    const reply = (text, extra = {}) => {
      if (toolCallId) {
        return res.status(200).json({ results: [{ toolCallId, result: text }] });
      }
      return res.status(200).json({ result: text, success: true, ...extra });
    };

    const calendar = getCalendarClient();
    const doctorCalendars = await ensureDoctorCalendars(calendar);

    // Automatically turn finished past appointments Green (colorId: '10')
    await markCompletedEventsGreen(calendar, doctorCalendars);

    const visitType = String(args.visit_type || 'new').trim().toLowerCase();
    const requestedDoctor = visitType === 'followup' ? args.doctor_choice : 'any';
    const matchedKeys = new Set(resolveDoctors(requestedDoctor).map((d) => d.key));
    const targetDoctors = doctorCalendars.filter((d) => matchedKeys.has(d.key));

    // ZERO-LOOP CONSENT OPT-OUT: Instant Caller-ID Human Callback Alert
    const toolName =
      rawBody?.message?.toolCalls?.[0]?.function?.name ||
      rawBody?.message?.toolWithToolCallList?.[0]?.toolCall?.function?.name ||
      (typeof fnName !== 'undefined' ? fnName : null) ||
      args?.action;

    if (toolName === 'request_human_callback') {
      const callerPhone =
        rawBody?.message?.call?.customer?.number ||
        args?.caller_phone ||
        'Unknown Caller ID';

      const timestampET = new Date().toLocaleString('en-US', {
        timeZone: 'America/New_York',
        dateStyle: 'medium',
        timeStyle: 'short',
      });

      if (process.env.RESEND_API_KEY) {
        const resendClient = new Resend(process.env.RESEND_API_KEY);
        await resendClient.emails
          .send({
            from: 'Glow AI Alerts <appointments@glowaiautomation.com>',
            to: ['someshbadli@gmail.com'],
            subject: `Direct Human Callback Requested ? ${callerPhone}`,
            text: `A caller opted out of automated AI scheduling / recording and requested a direct human callback.\n\nCaller ID: ${callerPhone}\nTime (ET): ${timestampET}\n\nNo personal details were collected by the automated assistant. Please call them back directly.`,
          })
          .catch((e) => console.error('[CALLBACK_EMAIL_ERR]:', e.message));
      }

      const msg = 'Human callback alert dispatched to the clinic front desk.';
      return res
        .status(200)
        .json(
          typeof toolCallId !== 'undefined' && toolCallId
            ? { results: [{ toolCallId, result: msg }] }
            : { result: msg, success: true }
        );
    }


    if (fnName === 'check_availability' || req.query?.action === 'availability') {
      const openSlots = await getNextOpenSlotsMulti(calendar, targetDoctors, 10);
      if (!openSlots.length) {
        return reply('No open weekday slots found in the next 10 days.', { open_slots: [] });
      }
      const firstDay = openSlots[0].dateKey;
      const nextDay = openSlots.find((s) => s.dateKey !== firstDay);
      const summary = [
        `Option 1 (Earliest): ${openSlots[0].label} with ${openSlots[0].doctorName} | start_iso: ${openSlots[0].startIso}`,
        openSlots[1] ? `Option 2: ${openSlots[1].label} with ${openSlots[1].doctorName} | start_iso: ${openSlots[1].startIso}` : '',
        nextDay ? `Next-Day Option: ${nextDay.label} with ${nextDay.doctorName} | start_iso: ${nextDay.startIso}` : '',
        `All open slots: ${openSlots.map((s) => `${s.label} [${s.doctorName}] (${s.startIso})`).join('; ')}`,
      ]
        .filter(Boolean)
        .join('\n');

      return reply(summary, { open_slots: openSlots });
    }

    if (fnName === 'reschedule_appointment' || fnName === 'cancel_appointment' || fnName === 'lookup_appointment') {
      const searchQuery = (args.patient_phone || args.patient_email || args.patient_name || '').trim();
      if (!searchQuery) {
        return reply('Please ask the caller for their phone number, email address, or full name to locate their existing appointment.');
      }

      let foundMatch = null;
      let foundCal = null;

      for (const doc of doctorCalendars) {
        const existing = await calendar.events.list({
          calendarId: doc.calendarId,
          timeMin: new Date().toISOString(),
          q: searchQuery,
          singleEvents: true,
          orderBy: 'startTime',
        });
        const match = (existing.data.items || []).find((e) => e.status !== 'cancelled');
        if (match) {
          foundMatch = match;
          foundCal = doc;
          break;
        }
      }

      if (!foundMatch) {
        return reply(`No upcoming appointment was found matching "${searchQuery}". Please double-check their phone number or email, or offer to book a new consultation.`);
      }

      if (fnName === 'lookup_appointment') {
        const currentLabel = formatSlotLabel(foundMatch.start.dateTime);
        return reply(`Found existing appointment: ${foundMatch.summary} with ${foundCal.name} scheduled for ${currentLabel}.`);
      }

      if (fnName === 'cancel_appointment') {
        await calendar.events.delete({ calendarId: foundCal.calendarId, eventId: foundMatch.id });
        return reply(`Existing appointment (${foundMatch.summary}) with ${foundCal.name} has been canceled and the slot is now open.`);
      }

      const newStartRaw = args.new_start_iso || args.start_iso || args.start_time || args.slot_time;
      if (!newStartRaw || Number.isNaN(new Date(newStartRaw).getTime())) {
        const openSlots = await getNextOpenSlotsMulti(calendar, [foundCal], 4);
        return reply(`Located ${foundMatch.summary}. Please offer these open times to reschedule: ${openSlots.map((s) => `${s.label} (${s.startIso})`).join('; ')}`);
      }

      const newStart = new Date(newStartRaw);
      const newEnd = new Date(newStart.getTime() + 30 * 60 * 1000);
      await calendar.events.patch({
        calendarId: foundCal.calendarId,
        eventId: foundMatch.id,
        requestBody: {
          start: { dateTime: newStart.toISOString(), timeZone: 'America/New_York' },
          end: { dateTime: newEnd.toISOString(), timeZone: 'America/New_York' },
          colorId: COLOR_NEW_RED,
        },
      });

      return reply(`Rescheduled ${foundMatch.summary} with ${foundCal.name} to ${formatSlotLabel(newStart.toISOString())}.`);
    }

    const patient = (args.patient_name || 'Patient').trim();
    const phone = (args.patient_phone || rawBody?.message?.customer?.number || 'Unlisted').trim();
    const email = normalizeEmail(args.patient_email) || 'no-email@clinic-intake.local';
    const service = (args.service_name || args.service_reason || 'Consultation').trim();
    const rawTime = args.start_iso || args.start_time || args.slot_time || '';

    let startDt = rawTime && !Number.isNaN(new Date(rawTime).getTime()) ? new Date(rawTime) : null;
    if (!startDt) {
      const openSlots = await getNextOpenSlotsMulti(calendar, targetDoctors, 1);
      if (!openSlots.length) {
        return reply('No open slots are currently available. Please offer a front-desk callback.');
      }
      startDt = new Date(openSlots[0].startIso);
    }
    const endDt = new Date(startDt.getTime() + 30 * 60 * 1000);
    const formattedTime = formatSlotLabel(startDt.toISOString());

    // Find the first target doctor free at startDt..endDt
    let chosenDoctor = null;
    for (const doc of targetDoctors) {
      const conflictCheck = await calendar.events.list({
        calendarId: doc.calendarId,
        timeMin: startDt.toISOString(),
        timeMax: endDt.toISOString(),
        singleEvents: true,
      });
      const hasConflict = (conflictCheck.data.items || []).some((e) => e.status !== 'cancelled');
      if (!hasConflict) {
        chosenDoctor = doc;
        break;
      }
    }

    if (!chosenDoctor) {
      const alternatives = await getNextOpenSlotsMulti(calendar, targetDoctors, 3);
      return reply(`That slot was just taken. Offer these next open slots instead: ${alternatives.map((s) => `${s.label} with ${s.doctorName} (${s.startIso})`).join('; ')}`);
    }

    const gcalRes = await calendar.events.insert({
      calendarId: chosenDoctor.calendarId,
      requestBody: {
        summary: `[NEW] ${patient} — ${service} (${chosenDoctor.name})`,
        description: `Visit Type: ${visitType === 'followup' ? 'Follow-Up' : 'New Consultation'}\nDoctor: ${chosenDoctor.name}\nPatient: ${patient}\nPhone: ${phone}\nEmail: ${email}\nService: ${service}\nBooked via Glow AI Receptionist`,
        start: { dateTime: startDt.toISOString(), timeZone: 'America/New_York' },
        end: { dateTime: endDt.toISOString(), timeZone: 'America/New_York' },
        colorId: COLOR_NEW_RED,
      },
    });

    const gcalEventId = gcalRes.data.id;
    const apptCode = gcalEventId.slice(0, 8).toUpperCase();

    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
    if (supabaseUrl && supabaseKey) {
      const supabase = createClient(supabaseUrl, supabaseKey);
      await supabase.from('appointments').insert([
        {
          clinic_id: args.clinic_id || 'richmond-pilot-01',
          clinic_name: 'Radiance Aesthetic Institute',
          patient_name: patient,
          patient_phone: phone,
          patient_email: email,
          service_name: `${service} (${chosenDoctor.name})`,
          slot_time: formattedTime,
          source: 'vapi_voice',
          status: 'confirmed',
        },
      ]);
    }

    let emailStatus = 'SMS fallback (no email provided)';
    if (process.env.RESEND_API_KEY && email && email.includes('@') && email !== 'no-email@clinic-intake.local') {
      try {
        const resend = new Resend(process.env.RESEND_API_KEY);
        const fromAddr = process.env.RESEND_FROM_EMAIL || 'Glow AI Clinic Concierge <appointments@glowaiautomation.com>';

    const _confirmEventId = typeof gcalEventId !== 'undefined' ? gcalEventId : (typeof booked !== 'undefined' ? booked?.event?.id || '' : '');
    const _confirmCalId = typeof calendarId !== 'undefined' ? calendarId : (typeof chosenDoctor !== 'undefined' ? chosenDoctor?.calendarId || '' : '');
    const _confirmCode = typeof apptCode !== 'undefined' ? apptCode : String(_confirmEventId).slice(0, 8).toUpperCase();
    const _confirmSecret = process.env.CONFIRM_SECRET || process.env.RESEND_API_KEY || 'glowai-confirm-2026';
    const _confirmSig = crypto.createHmac('sha256', _confirmSecret).update(`${_confirmEventId}|${_confirmCalId}|${_confirmCode}`).digest('hex').slice(0, 24);
    const _confirmParams = new URLSearchParams({
      id: _confirmEventId,
      cal: _confirmCalId,
      code: _confirmCode,
      patient: typeof patient !== 'undefined' ? patient : 'Patient',
      time: typeof formattedTime !== 'undefined' ? formattedTime : '',
      doctor: typeof chosenDoctor !== 'undefined' ? (chosenDoctor?.name || '') : '',
      sig: _confirmSig,
    });
    const confirmUrl = `https://www.glowaiautomation.com/api/confirm?${_confirmParams.toString()}`;

        const sendResult = await resend.emails.send({
          from: fromAddr,
          to: [email],
          replyTo: 'appointments@glowaiautomation.com',
          subject: `Appointment Confirmed (${apptCode}) — Radiance Aesthetic Institute`,
          text: `Hi ${patient},\n\nYour appointment with ${chosenDoctor.name} is confirmed.\n\nAppointment ID: ${apptCode}\nProvider: ${chosenDoctor.name}\nDate & Time: ${formattedTime}\nReason: ${service}\nCallback Phone: ${phone}\n\nPlease confirm at least 24 hours before your appointment. Please confirm at least 24 hours before your appointment. Unconfirmed appointments are subject to cancellation. Click here to confirm: ${confirmUrl}\n\nTo reschedule or cancel, call +1 (804) 259-1091.\n\nThank you,\nRadiance Aesthetic Institute`,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
              <h2 style="margin:0 0 12px;color:#111827;">Consultation Confirmed</h2>
              <p style="color:#374151;">Hi <strong>${patient}</strong>, your appointment with <strong>${chosenDoctor.name}</strong> has been confirmed. Here are your details:</p>
              <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Appointment ID</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;font-weight:bold;">${apptCode}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Patient Name</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;">${patient}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Provider</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;">${chosenDoctor.name}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Date & Time</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;">${formattedTime}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Visit Type / Reason</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;">${visitType === 'followup' ? 'Follow-Up' : 'New Consultation'} — ${service}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Location</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;">Radiance Aesthetic Institute, Suite 400, Richmond, VA</td></tr>
              </table>
              
              <div style="margin:22px 0 18px;text-align:center;">
                <a href="${confirmUrl}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 28px;border-radius:8px;">Confirm Appointment</a>
              </div>
              <p style="font-size:13px;color:#374151;line-height:1.5;margin:0 0 10px;">
                If you have any questions or need to cancel, please call <strong>+1 (804) 259-1091</strong>. <strong>Please confirm at least 24 hours before your appointment. Unconfirmed appointments are subject to cancellation.</strong> We look forward to seeing you!
              </p>
              <p style="font-size:13px;color:#6b7280;">Need to reschedule or cancel? Simply call +1 (804) 259-1091 anytime and mention your phone number or Appointment ID <strong>${apptCode}</strong>.</p>
            </div>
          `,
        });
        emailStatus = sendResult?.error ? `Resend error: ${sendResult.error.message}` : `Sent to ${email}`;
      } catch (mailErr) {
        emailStatus = `Exception: ${mailErr?.message || mailErr}`;
        console.error('[RESEND_EMAIL_ERROR]:', mailErr?.message || mailErr);
      }
    }

    const web3Key = process.env.VITE_WEB3FORMS_KEY || 'd24cb467-d97f-4fca-9689-aab1f1ac5344';
    await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: web3Key,
        subject: `Confirmed Appointment (${apptCode}) — ${patient} (${chosenDoctor.name})`,
        from_name: 'Glow AI Autonomous Receptionist',
        Appointment_ID: apptCode,
        Doctor: chosenDoctor.name,
        Visit_Type: visitType,
        Patient_Name: patient,
        Patient_Phone: phone,
        Patient_Email: email,
        Email_Delivery_Status: emailStatus,
        Service: service,
        Scheduled_Time: formattedTime,
      }),
    }).catch(() => {});

    const confirmationText = `Consultation confirmed for ${patient} with ${chosenDoctor.name} for ${service} on ${formattedTime}. Appointment ID is ${apptCode}.`;
    return reply(confirmationText, {
      calendar_event_id: gcalEventId,
      doctor: chosenDoctor.name,
      email_status: emailStatus,
      intake: { patient, phone, email, service, time: formattedTime },
    });
  } catch (err) {
    console.error('[GCAL_BOOKING_ERROR]:', err);
    return res.status(500).json({
      result: 'There was a temporary issue syncing the calendar. Please offer a prompt front-desk callback.',
      error: err?.response?.data || err.message,
    });
  }
}

