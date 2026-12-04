import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';
import { google } from 'googleapis';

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
  return d.toLocaleString('en-US', {
    timeZone: 'America/New_York',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }) + ' ET';
}

async function getNextOpenSlots(calendar, calendarId, maxSlots = 12) {
  const now = new Date();
  const timeMin = new Date(now.getTime() + 60 * 60 * 1000);
  const timeMax = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

  const eventsRes = await calendar.events.list({
    calendarId,
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: true,
    orderBy: 'startTime',
  });

  const busy = (eventsRes.data.items || [])
    .filter((e) => e.status !== 'cancelled' && e.start?.dateTime && e.end?.dateTime)
    .map((e) => ({
      start: new Date(e.start.dateTime).getTime(),
      end: new Date(e.end.dateTime).getTime(),
    }));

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
        const overlaps = busy.some((b) => startMs < b.end && endMs > b.start);
        if (!overlaps) {
          slots.push({
            startIso,
            endIso: new Date(endMs).toISOString(),
            label: formatSlotLabel(startIso),
            dateKey: `${yyyy}-${mm}-${dd}`,
          });
        }
      }
    }
  }
  return slots;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    const rawBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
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
    const calList = await calendar.calendarList.list();
    let owned = (calList.data.items || []).find((c) => c.summary === 'Glow AI Live Schedule' && c.accessRole === 'owner');
    if (!owned) {
      const created = await calendar.calendars.insert({
        requestBody: { summary: 'Glow AI Live Schedule', timeZone: 'America/New_York' }
      });
      owned = { id: created.data.id };
      await calendar.acl.insert({
        calendarId: owned.id,
        requestBody: { role: 'owner', scope: { type: 'user', value: 'someshbadli@gmail.com' } }
      }).catch(() => {});
    }
    const calendarId = owned.id;

    if (fnName === 'check_availability' || req.query?.action === 'availability') {
      const openSlots = await getNextOpenSlots(calendar, calendarId, 10);
      if (!openSlots.length) {
        return reply('No open weekday slots found in the next 10 days.', { open_slots: [] });
      }
      const firstDay = openSlots[0].dateKey;
      const nextDay = openSlots.find((s) => s.dateKey !== firstDay);
      const summary = [
        `Option 1 (Earliest): ${openSlots[0].label} | start_iso: ${openSlots[0].startIso}`,
        openSlots[1] ? `Option 2: ${openSlots[1].label} | start_iso: ${openSlots[1].startIso}` : '',
        nextDay ? `Next-Day Option: ${nextDay.label} | start_iso: ${nextDay.startIso}` : '',
        `All open slots: ${openSlots.map((s) => `${s.label} (${s.startIso})`).join('; ')}`,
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

      const existing = await calendar.events.list({
        calendarId,
        timeMin: new Date().toISOString(),
        q: searchQuery,
        singleEvents: true,
        orderBy: 'startTime',
      });

      const match = (existing.data.items || []).find((e) => e.status !== 'cancelled');
      if (!match) {
        return reply(`No upcoming appointment was found matching "${searchQuery}". Please double-check their phone number or email, or offer to book a new consultation.`);
      }

      if (fnName === 'lookup_appointment') {
        const currentLabel = formatSlotLabel(match.start.dateTime);
        return reply(`Found existing appointment: ${match.summary} scheduled for ${currentLabel} (Event ID: ${match.id}).`);
      }

      if (fnName === 'cancel_appointment') {
        await calendar.events.delete({ calendarId, eventId: match.id });
        return reply(`Existing appointment (${match.summary}) has been canceled and the slot is now open.`);
      }

      const newStartRaw = args.new_start_iso || args.start_iso || args.start_time || args.slot_time;
      if (!newStartRaw || Number.isNaN(new Date(newStartRaw).getTime())) {
        const openSlots = await getNextOpenSlots(calendar, calendarId, 4);
        return reply(`Located ${match.summary}. Please offer these open times to reschedule: ${openSlots.map((s) => `${s.label} (${s.startIso})`).join('; ')}`);
      }

      const newStart = new Date(newStartRaw);
      const newEnd = new Date(newStart.getTime() + 30 * 60 * 1000);
      await calendar.events.patch({
        calendarId,
        eventId: match.id,
        requestBody: {
          start: { dateTime: newStart.toISOString(), timeZone: 'America/New_York' },
          end: { dateTime: newEnd.toISOString(), timeZone: 'America/New_York' },
        },
      });

      return reply(`Rescheduled ${match.summary} to ${formatSlotLabel(newStart.toISOString())}.`);
    }

    const patient = (args.patient_name || 'Patient').trim();
    const phone = (args.patient_phone || rawBody?.message?.customer?.number || 'Unlisted').trim();
    const email = (args.patient_email || 'Unlisted').trim();
    const service = (args.service_name || args.service_reason || 'Consultation').trim();
    const rawTime = args.start_iso || args.start_time || args.slot_time || '';

    let startDt = rawTime && !Number.isNaN(new Date(rawTime).getTime()) ? new Date(rawTime) : null;
    if (!startDt) {
      const openSlots = await getNextOpenSlots(calendar, calendarId, 1);
      if (!openSlots.length) {
        return reply('No open slots are currently available. Please offer a front-desk callback.');
      }
      startDt = new Date(openSlots[0].startIso);
    }
    const endDt = new Date(startDt.getTime() + 30 * 60 * 1000);
    const formattedTime = formatSlotLabel(startDt.toISOString());

    const conflictCheck = await calendar.events.list({
      calendarId,
      timeMin: startDt.toISOString(),
      timeMax: endDt.toISOString(),
      singleEvents: true,
    });
    const hasConflict = (conflictCheck.data.items || []).some((e) => e.status !== 'cancelled');
    if (hasConflict) {
      const alternatives = await getNextOpenSlots(calendar, calendarId, 3);
      return reply(`That slot was just taken. Offer these next open slots instead: ${alternatives.map((s) => `${s.label} (${s.startIso})`).join('; ')}`);
    }

    const gcalRes = await calendar.events.insert({
      calendarId,
      requestBody: {
        summary: `Consultation: ${patient} (${service})`,
        description: `Patient: ${patient}\nPhone: ${phone}\nEmail: ${email}\nService: ${service}\nBooked via Glow AI Receptionist`,
        start: { dateTime: startDt.toISOString(), timeZone: 'America/New_York' },
        end: { dateTime: endDt.toISOString(), timeZone: 'America/New_York' },
          colorId: '9',
      },
    });

    const gcalEventId = gcalRes.data.id;

    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
    if (supabaseUrl && supabaseKey) {
      const supabase = createClient(supabaseUrl, supabaseKey);
      await supabase.from('appointments').insert([
        {
          clinic_id: args.clinic_id || 'richmond-pilot-01',
          clinic_name: 'Richmond Aesthetic & Outpatient Center',
          patient_name: patient,
          patient_phone: phone,
          patient_email: email,
          service_name: service,
          slot_time: formattedTime,
          source: 'vapi_voice',
          status: 'confirmed',
        },
      ]);
    }

        const apptCode = gcalEventId.slice(0, 8).toUpperCase();
    let emailSentTo = null;

    if (process.env.RESEND_API_KEY && email && email.includes('@')) {
      try {
        const resend = new Resend(process.env.RESEND_API_KEY);
        const fromAddr = process.env.RESEND_FROM_EMAIL || 'Glow AI Clinic Concierge <onboarding@resend.dev>';
        await resend.emails.send({
          from: fromAddr,
          to: [email],
          subject: `Appointment Confirmed (${apptCode}) — Richmond Aesthetic & Outpatient Center`,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
              <h2 style="margin:0 0 12px;color:#111827;">Consultation Confirmed</h2>
              <p style="color:#374151;">Hi <strong>${patient}</strong>, your appointment has been confirmed. Here are your details:</p>
              <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Appointment ID</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;font-weight:bold;">${apptCode}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Patient Name</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;">${patient}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Date & Time</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;">${formattedTime}</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Service / Provider</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;">${service} — Dr. Vance / Aesthetic Team</td></tr>
                <tr><td style="padding:8px;border-bottom:1px solid #f3f4f6;color:#6b7280;">Location / Link</td><td style="padding:8px;border-bottom:1px solid #f3f4f6;">Richmond Aesthetic & Outpatient Center, Suite 400, Richmond, VA (or Telehealth Link upon request)</td></tr>
              </table>
              <p style="font-size:13px;color:#6b7280;">Need to reschedule or cancel? Simply call our clinic line anytime and mention your phone number or Appointment ID <strong>${apptCode}</strong>.</p>
            </div>
          `,
        });
        emailSentTo = email;
      } catch (mailErr) {
        console.error('[RESEND_EMAIL_ERROR]:', mailErr?.message || mailErr);
      }
    }

    const web3Key = process.env.VITE_WEB3FORMS_KEY || 'd24cb467-d97f-4fca-9689-aab1f1ac5344';
    await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: web3Key,
        subject: `Confirmed Appointment (${apptCode}) — ${patient}`,
        from_name: 'Glow AI Autonomous Receptionist',
        Appointment_ID: apptCode,
        Patient_Name: patient,
        Patient_Phone: phone,
        Patient_Email: email,
        Service: service,
        Scheduled_Time: formattedTime,
      }),
    }).catch(() => {});

    const confirmationText = `Consultation confirmed for ${patient} for ${service} on ${formattedTime}. Appointment ID is ${gcalEventId.slice(0, 8).toUpperCase()}.`;
    return reply(confirmationText, {
      calendar_event_id: gcalEventId,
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







