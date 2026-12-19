const nodemailer = require('nodemailer');
const env = require('../config/env');

let transporter = null;
let mode = 'console';

function getTransporter() {
  if (transporter) return transporter;
  if (env.smtp.host && env.smtp.user) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: { user: env.smtp.user, pass: env.smtp.pass },
    });
    mode = 'smtp';
  } else {
    // No SMTP configured: emails are rendered and printed to the server console
    // (handy in local development, e.g. to copy a password-reset link).
    transporter = nodemailer.createTransport({ jsonTransport: true });
    mode = 'console';
  }
  return transporter;
}

const layout = (title, body) => `<!doctype html><html><body style="margin:0;background:#f4f1ec;font-family:Arial,Helvetica,sans-serif;color:#17203a">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:14px;overflow:hidden">
<tr><td style="background:#101a3a;padding:22px 28px;color:#fff;font-size:22px;font-weight:700;letter-spacing:.5px">Yatrika <span style="color:#ff9f1c">&bull;</span> <span style="font-weight:400;font-size:13px;opacity:.8">Travel made simple</span></td></tr>
<tr><td style="padding:28px"><h2 style="margin:0 0 14px;font-size:20px">${title}</h2>${body}</td></tr>
<tr><td style="padding:16px 28px;background:#faf8f4;color:#6b7280;font-size:12px">This is an automated email from Yatrika. Need help? Reply to this email or visit ${env.primaryClientUrl}/support</td></tr>
</table></td></tr></table></body></html>`;

async function sendMail({ to, subject, html, text, attachments }) {
  try {
    const info = await getTransporter().sendMail({ from: env.smtp.from, to, subject, html, text, attachments });
    if (mode === 'console') {
      const parsed = JSON.parse(info.message);
      console.log(`[email:console] To: ${to} | Subject: ${subject}\n${(text || '').slice(0, 600)}`);
      return { delivered: false, mode, preview: parsed.subject };
    }
    return { delivered: true, mode };
  } catch (err) {
    console.error('[email] failed:', err.message);
    return { delivered: false, mode, error: err.message };
  }
}

const money = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const fmtDT = (d) =>
  new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

const sendWelcome = (user) =>
  sendMail({
    to: user.email,
    subject: 'Welcome to Yatrika',
    text: `Hi ${user.name}, welcome to Yatrika! Search buses at ${env.primaryClientUrl}`,
    html: layout(
      `Welcome aboard, ${user.name}!`,
      `<p>Your Yatrika account is ready. Search buses, pick your seat and travel with confidence.</p>
       <p><a href="${env.primaryClientUrl}" style="background:#ff9f1c;color:#101a3a;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700;display:inline-block">Book your first trip</a></p>`
    ),
  });

const sendPasswordReset = (user, url) =>
  sendMail({
    to: user.email,
    subject: 'Reset your Yatrika password',
    text: `Reset your password (valid for 30 minutes): ${url}`,
    html: layout(
      'Reset your password',
      `<p>We received a request to reset your password. This link is valid for 30 minutes.</p>
       <p><a href="${url}" style="background:#ff9f1c;color:#101a3a;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700;display:inline-block">Reset password</a></p>
       <p style="color:#6b7280;font-size:13px">If you did not request this, you can safely ignore this email.</p>`
    ),
  });

const sendBookingConfirmation = (booking, pdfBuffer) =>
  sendMail({
    to: booking.contact.email,
    subject: `Booking confirmed – PNR ${booking.pnr} (${booking.fromName} → ${booking.toName})`,
    text: `Your booking ${booking.pnr} is confirmed. ${booking.fromName} to ${booking.toName}, departing ${fmtDT(booking.departureAt)}. Seats: ${booking.seats.map((s) => s.seatNumber).join(', ')}. Total paid: ${money(booking.fare.total)}.`,
    html: layout(
      'Your booking is confirmed 🎉',
      `<p style="font-size:15px">PNR <b style="letter-spacing:1px">${booking.pnr}</b></p>
       <table cellpadding="6" style="font-size:14px">
        <tr><td style="color:#6b7280">Route</td><td><b>${booking.fromName} → ${booking.toName}</b></td></tr>
        <tr><td style="color:#6b7280">Bus</td><td>${booking.busName} (${booking.operatorName})</td></tr>
        <tr><td style="color:#6b7280">Departure</td><td>${fmtDT(booking.departureAt)}</td></tr>
        <tr><td style="color:#6b7280">Boarding</td><td>${booking.boarding ? booking.boarding.name : '-'}</td></tr>
        <tr><td style="color:#6b7280">Seats</td><td>${booking.seats.map((s) => `${s.seatNumber} (${s.passenger.name})`).join(', ')}</td></tr>
        <tr><td style="color:#6b7280">Amount paid</td><td><b>${money(booking.fare.total)}</b></td></tr>
       </table>
       <p style="color:#6b7280;font-size:13px">Your e-ticket is attached. Please carry a valid photo ID and show the QR code at boarding.</p>`
    ),
    attachments: pdfBuffer ? [{ filename: `Yatrika-Ticket-${booking.pnr}.pdf`, content: pdfBuffer }] : [],
  });

const sendCancellation = (booking) =>
  sendMail({
    to: booking.contact.email,
    subject: `Booking cancelled – PNR ${booking.pnr}`,
    text: `Booking ${booking.pnr} was cancelled. Refund: ${money((booking.cancellation && booking.cancellation.refundAmount) || 0)}.`,
    html: layout(
      'Your booking has been cancelled',
      `<p>PNR <b>${booking.pnr}</b> (${booking.fromName} → ${booking.toName}) has been cancelled.</p>
       <p>Refund amount: <b>${money((booking.cancellation && booking.cancellation.refundAmount) || 0)}</b> (${(booking.cancellation && booking.cancellation.refundPercent) || 0}% of eligible fare).
       Refunds reach your original payment method in 5–7 working days.</p>`
    ),
  });

const sendSupportReply = (ticket, message) =>
  sendMail({
    to: ticket.email,
    subject: `Re: ${ticket.subject}`,
    text: message,
    html: layout(`Update on “${ticket.subject}”`, `<p style="white-space:pre-wrap">${String(message).replace(/</g, '&lt;')}</p>`),
  });

module.exports = {
  sendMail,
  sendWelcome,
  sendPasswordReset,
  sendBookingConfirmation,
  sendCancellation,
  sendSupportReply,
};
