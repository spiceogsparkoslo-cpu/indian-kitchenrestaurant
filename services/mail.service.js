// Booking emails: notification to the restaurant + confirmation to the guest (if they gave an email).
// Uses SMTP from .env. Without SMTP settings the emails are only logged, so bookings never fail because of email.
const nodemailer = require('nodemailer');
const env = require('../config/env');

const configured = () => Boolean(env.mail.host && env.mail.user && env.mail.pass);
let transport;
const getTransport = () => (transport ??= nodemailer.createTransport({
  host: env.mail.host, port: env.mail.port, secure: env.mail.secure, auth: { user: env.mail.user, pass: env.mail.pass },
}));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dateText = (d, lang) => new Date(d + 'T12:00:00Z').toLocaleDateString(lang === 'en' ? 'en-GB' : 'nb-NO',
  { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function table(rows) {
  return '<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:15px">' + rows
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `<tr><td style="padding:6px 14px 6px 0;color:#6f6660">${esc(k)}</td><td style="padding:6px 0"><b>${esc(v)}</b></td></tr>`).join('') + '</table>';
}
const wrap = (title, body) => `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1f1a17">
  <h2 style="color:#c2410c;margin:0 0 12px">${esc(title)}</h2>${body}
  <p style="color:#6f6660;font-size:13px;margin-top:24px">${esc(env.restaurant.name)} · ${esc(env.restaurant.address)} · ${esc(env.restaurant.phone)}</p></div>`;

async function send(to, subject, html, replyTo) {
  if (!to) return;
  if (!configured()) {
    console.log(`[mail not sent – SMTP not configured] to=${to} subject="${subject}"`);
    return;
  }
  await getTransport().sendMail({ from: env.mail.from || `"${env.restaurant.name}" <${env.mail.user}>`, to, subject, html, replyTo });
}

/** Fire-and-forget wrapper: email problems are logged, never shown to the guest. */
const safe = (p) => p.catch((e) => console.error('Email failed:', e.message));

function bookingCreated(b, lang = 'no') {
  const when = `${dateText(b.date, 'no')} kl. ${b.time}`;
  safe(send(env.mail.bookingNotify,
    `Ny bordbestilling: ${b.persons} pers. ${b.date} kl. ${b.time} – ${b.name}`,
    wrap('Ny bordbestilling', table([
      ['Referanse', b.ref], ['Dato og tid', when], ['Antall personer', b.persons], ['Navn', b.name],
      ['Mobil', b.phone], ['E-post', b.email], ['Kommentar', b.note], ['Bestilt via', b.source === 'admin' ? 'Admin' : 'Nettsiden'],
    ])), b.email || undefined));

  if (b.email) {
    const en = lang === 'en';
    safe(send(b.email,
      en ? `Your table at ${env.restaurant.name} – ${b.date} ${b.time}` : `Bordbestilling hos ${env.restaurant.name} – ${b.date} kl. ${b.time}`,
      wrap(en ? 'Your table is booked!' : 'Bordet er reservert!',
        `<p>${en ? `Hi ${esc(b.name)}, thank you for your booking. We look forward to seeing you.` : `Hei ${esc(b.name)}, takk for bestillingen. Vi gleder oss til å se deg.`}</p>` +
        table(en
          ? [['Reference', b.ref], ['Date & time', `${dateText(b.date, 'en')} at ${b.time}`], ['Guests', b.persons], ['Comment', b.note]]
          : [['Referanse', b.ref], ['Dato og tid', when], ['Antall personer', b.persons], ['Kommentar', b.note]]) +
        `<p style="font-size:14px">${en
          ? `Need to cancel? Use reference <b>${esc(b.ref)}</b> on our website or call us at ${esc(env.restaurant.phone)}.`
          : `Må du avbestille? Bruk referansen <b>${esc(b.ref)}</b> på nettsiden vår eller ring oss på ${esc(env.restaurant.phone)}.`}</p>`),
      env.restaurant.email || undefined));
  }
}

function bookingCancelled(b) {
  safe(send(env.mail.bookingNotify,
    `Avbestilt: ${b.persons} pers. ${b.date} kl. ${b.time} – ${b.name}`,
    wrap('Bordbestilling avbestilt av gjesten', table([
      ['Referanse', b.ref], ['Dato og tid', `${dateText(b.date, 'no')} kl. ${b.time}`], ['Antall personer', b.persons], ['Navn', b.name], ['Mobil', b.phone],
    ]))));
}

module.exports = { configured, bookingCreated, bookingCancelled };
