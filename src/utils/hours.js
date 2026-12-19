// Opening hours + bookable/pickup time slots. All times are restaurant-local (Europe/Oslo).
// Dates are 'YYYY-MM-DD' strings and times 'HH:MM' strings, so no timezone conversion is needed.
const env = require('../config/env');

// day of week (0 = Sunday) -> [open, close]
const HOURS = {
  0: ['15:00', '21:00'], // Søndag
  1: ['17:00', '21:00'], // Mandag
  2: ['15:00', '21:00'], // Tirsdag
  3: ['15:00', '21:00'], // Onsdag
  4: ['15:00', '21:00'], // Torsdag
  5: ['15:00', '22:00'], // Fredag
  6: ['15:00', '22:00'], // Lørdag
};
const HOURS_DISPLAY = [
  { label: 'Mandag', open: '17:00', close: '21:00' },
  { label: 'Tirsdag – Torsdag', open: '15:00', close: '21:00' },
  { label: 'Fredag – Lørdag', open: '15:00', close: '22:00' },
  { label: 'Søndag', open: '15:00', close: '21:00' },
];

const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
  && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const dayOfWeek = (d) => new Date(d + 'T00:00:00Z').getUTCDay();
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

/** Current date and minute-of-day in Norway, regardless of the server's timezone. */
function osloNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: env.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

function hoursFor(date) {
  const [open, close] = HOURS[dayOfWeek(date)];
  return { open, close };
}

function slots(date, { step, firstAfterOpen = 0, lastBeforeClose, leadMin, daysAhead }) {
  if (!isDate(date)) return [];
  const now = osloNow();
  if (date < now.date || date > addDays(now.date, daysAhead)) return [];
  const { open, close } = hoursFor(date);
  const earliest = date === now.date ? now.min + leadMin : -1;
  const out = [];
  for (let m = toMin(open) + firstAfterOpen; m <= toMin(close) - lastBeforeClose; m += step) {
    if (m >= earliest) out.push(fromMin(m));
  }
  return out;
}

/** Times a table can be booked on `date` (admin may skip the same-day lead time). */
const bookingSlots = (date, { ignoreLead = false } = {}) => slots(date, {
  step: env.booking.slotMin,
  lastBeforeClose: env.booking.lastBeforeCloseMin,
  leadMin: ignoreLead ? 0 : env.booking.leadMin,
  daysAhead: env.booking.daysAhead,
});

/** Times an online order can be picked up / collected at the drive-through on `date`. */
const pickupSlots = (date) => slots(date, {
  step: env.pickup.slotMin,
  firstAfterOpen: env.pickup.firstAfterOpenMin,
  lastBeforeClose: env.pickup.lastBeforeCloseMin,
  leadMin: env.pickup.prepMin,
  daysAhead: env.pickup.daysAhead,
});

const DAY_NAMES = ['Søndag', 'Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag'];
/** Monday-first week for the opening-hours popup. */
const WEEK = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ dow: d, day: DAY_NAMES[d], open: HOURS[d][0], close: HOURS[d][1] }));

/** Today's hours and whether the restaurant is open right now (Oslo time). */
function today() {
  const now = osloNow();
  const h = hoursFor(now.date);
  return { date: now.date, dow: dayOfWeek(now.date), ...h, openNow: now.min >= toMin(h.open) && now.min < toMin(h.close) };
}

module.exports = { HOURS, HOURS_DISPLAY, WEEK, today, toMin, fromMin, isDate, isTime, addDays, osloNow, hoursFor, bookingSlots, pickupSlots };
