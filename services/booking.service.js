const env = require('../config/env');
const { query, tx } = require('../db/pool');
const { bookingSlots, hoursFor, isDate, isTime, toMin } = require('../utils/hours');
const { HttpError, bad, clean, isEmail, isPhone, toInt, code } = require('../utils/http');

/** Guests already seated around `time` (bookings overlapping a table-occupancy window). */
function occupied(rows, time) {
  const m = toMin(time);
  return rows
    .filter((r) => Math.abs(toMin(r.booking_time.slice(0, 5)) - m) < env.booking.durationMin)
    .reduce((s, r) => s + r.persons, 0);
}

const confirmedOn = (conn, date, lock) => conn.query(
  `SELECT booking_time, persons FROM bookings WHERE booking_date = ? AND status = 'confirmed'${lock ? ' FOR UPDATE' : ''}`, [date],
).then(([rows]) => rows);

/** Bookable times for a date + party size, each marked available or full. */
async function availability(date, persons, { admin = false } = {}) {
  if (!isDate(date)) throw bad('Ugyldig dato');
  const p = toInt(persons);
  const max = admin ? env.booking.capacity : env.booking.maxPersons;
  if (!Number.isInteger(p) || p < 1 || p > max) throw bad(`Antall personer må være mellom 1 og ${max}`);
  const times = bookingSlots(date, { ignoreLead: admin });
  const rows = times.length ? await query(
    "SELECT booking_time, persons FROM bookings WHERE booking_date = ? AND status = 'confirmed'", [date]) : [];
  return {
    date,
    ...hoursFor(date),
    slots: times.map((time) => ({ time, available: occupied(rows, time) + p <= env.booking.capacity })),
  };
}

function validate(b, admin) {
  const v = {
    date: b.date,
    time: b.time,
    persons: toInt(b.persons),
    name: clean(b.name, 100),
    phone: clean(b.phone, 30),
    email: clean(b.email, 190).toLowerCase() || null,
    note: clean(b.note, 500) || null,
  };
  const max = admin ? env.booking.capacity : env.booking.maxPersons;
  if (!isDate(v.date)) throw bad('Velg en dato');
  if (!isTime(v.time)) throw bad('Velg et tidspunkt');
  if (!Number.isInteger(v.persons) || v.persons < 1 || v.persons > max) {
    throw bad(`Antall personer må være mellom 1 og ${max}. For større selskap, ring oss.`);
  }
  if (!v.name) throw bad('Skriv inn navn');
  if (!isPhone(v.phone)) throw bad('Skriv inn et gyldig mobilnummer');
  if (v.email && !isEmail(v.email)) throw bad('Ugyldig e-postadresse');
  if (!bookingSlots(v.date, { ignoreLead: admin }).includes(v.time)) {
    throw bad('Tidspunktet er utenfor åpningstiden eller for kort tid frem. Velg et annet tidspunkt.');
  }
  return v;
}

/** Create a booking. Locks the day's bookings so two guests can't take the last seats at once. */
async function createBooking(body, { userId = null, admin = false } = {}) {
  const v = validate(body, admin);
  return tx(async (conn) => {
    const rows = await confirmedOn(conn, v.date, true);
    if (occupied(rows, v.time) + v.persons > env.booking.capacity) {
      throw new HttpError(409, 'Beklager, det er ikke nok ledige bord på dette tidspunktet. Velg et annet tidspunkt.');
    }
    for (let attempt = 0; ; attempt++) {
      const ref = code('B', 6);
      try {
        const [r] = await conn.query(
          `INSERT INTO bookings (ref, user_id, customer_name, phone, email, booking_date, booking_time, persons, note, source)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [ref, userId, v.name, v.phone, v.email, v.date, v.time, v.persons, v.note, admin ? 'admin' : 'online']);
        return { id: r.insertId, ref, date: v.date, time: v.time, persons: v.persons, name: v.name, phone: v.phone, email: v.email,
          note: v.note, source: admin ? 'admin' : 'online', status: 'confirmed' };
      } catch (e) {
        if (e.code !== 'ER_DUP_ENTRY' || attempt > 4) throw e;
      }
    }
  });
}

/** Customer cancels with booking reference + phone number. */
async function cancelByCustomer(ref, phone) {
  const where = "ref = ? AND REPLACE(phone, ' ', '') = ? AND status = 'confirmed' AND booking_date >= CURDATE()";
  const params = [clean(ref, 12).toUpperCase(), clean(phone, 30).replace(/ /g, '')];
  const [b] = await query(`SELECT ref, customer_name AS name, phone, booking_date AS date, LEFT(booking_time, 5) AS time, persons FROM bookings WHERE ${where}`, params);
  const r = b ? await query(`UPDATE bookings SET status = 'cancelled' WHERE ${where}`, params) : { affectedRows: 0 };
  if (!r.affectedRows) throw new HttpError(404, 'Fant ingen aktiv bordbestilling med dette nummeret og mobilnummeret');
  return b;
}

module.exports = { availability, createBooking, cancelByCustomer };
