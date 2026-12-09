import crypto from 'crypto';
import { google } from 'googleapis';

function signToken(eventId, calId, code) {
  const secret = process.env.CONFIRM_SECRET || process.env.RESEND_API_KEY || 'glowai-confirm-2026';
  return crypto
    .createHmac('sha256', secret)
    .update(`${eventId}|${calId}|${code}`)
    .digest('hex')
    .slice(0, 24);
}

function getCalendarClient() {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !process.env.GOOGLE_PRIVATE_KEY) return null;
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/calendar'],
  });
  return google.calendar({ version: 'v3', auth });
}

function escapeHtml(str = '') {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export default async function handler(req, res) {
  const { id = '', cal = '', code = '', patient = 'Valued Patient', time = '', doctor = '', sig = '' } = req.query || {};

  if (!id || !sig || sig !== signToken(id, cal, code)) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(400).send(`
      <!doctype html><html><body style="font-family:Arial,sans-serif;background:#f8fafc;padding:40px;text-align:center;">
        <div style="max-width:480px;margin:auto;background:#fff;padding:32px;border-radius:12px;border:1px solid #e2e8f0;">
          <h2 style="color:#dc2626;margin-top:0;">Invalid or Expired Link</h2>
          <p style="color:#475569;">Please call our clinic at <strong>+1 (804) 259-1091</strong> to verify or update your appointment.</p>
        </div>
      </body></html>
    `);
  }

  let calendarUpdated = false;
  try {
    const calendar = getCalendarClient();
    const calendarId = cal || process.env.GOOGLE_CALENDAR_ID || 'primary';
    if (calendar && id) {
      const existing = await calendar.events.get({ calendarId, eventId: id });
      const currentSummary = existing.data.summary || `Consultation: ${patient}`;
      const updatedSummary = currentSummary.startsWith('[CONFIRMED]')
        ? currentSummary
        : currentSummary.replace(/^\[NEW\]\s*/i, '[CONFIRMED] ').replace(/^(?!\[CONFIRMED\])/, '[CONFIRMED] ');
      const stampedDesc = `${existing.data.description || ''}\n\n[Patient Confirmed via Email Link: ${new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })} ET]`;

      await calendar.events.patch({
        calendarId,
        eventId: id,
        requestBody: {
          summary: updatedSummary,
          description: stampedDesc,
          colorId: '10', // Basil Green = Confirmed
        },
      });
      calendarUpdated = true;
    }
  } catch (err) {
    console.error('[CONFIRM_PATCH_ERR]:', err?.message || err);
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(`
    <!doctype html>
    <html>
      <head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Appointment Confirmed</title></head>
      <body style="font-family:Arial,sans-serif;background:#f8fafc;padding:32px 16px;margin:0;">
        <div style="max-width:520px;margin:auto;background:#ffffff;padding:32px;border-radius:14px;border:1px solid #e2e8f0;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
          <div style="width:48px;height:48px;border-radius:999px;background:#dcfce7;color:#15803d;font-size:26px;line-height:48px;text-align:center;margin:0 auto 16px;">&#10003;</div>
          <h2 style="margin:0 0 8px;text-align:center;color:#0f172a;">Appointment Confirmed</h2>
          <p style="margin:0 0 20px;text-align:center;color:#475569;font-size:15px;">Thank you, <strong>${escapeHtml(patient)}</strong>! Your attendance is now confirmed with our clinic.</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;font-size:14px;color:#334155;">
            ${code ? `<div style="margin-bottom:8px;"><strong>Appointment ID:</strong> ${escapeHtml(code)}</div>` : ''}
            ${doctor ? `<div style="margin-bottom:8px;"><strong>Provider:</strong> ${escapeHtml(doctor)}</div>` : ''}
            ${time ? `<div style="margin-bottom:8px;"><strong>Date &amp; Time:</strong> ${escapeHtml(time)}</div>` : ''}
            <div><strong>Status:</strong> <span style="color:#15803d;font-weight:bold;">Confirmed${calendarUpdated ? ' (Synced to Clinic Calendar)' : ''}</span></div>
          </div>
          <p style="margin:20px 0 0;text-align:center;font-size:13px;color:#64748b;">
            Need to reschedule or cancel? Please call <strong>+1 (804) 259-1091</strong>. We look forward to seeing you!
          </p>
        </div>
      </body>
    </html>
  `);
}
