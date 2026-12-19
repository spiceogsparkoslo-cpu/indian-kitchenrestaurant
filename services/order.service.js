// Online orders – pickup in the restaurant or drive-through only. Prices are always taken from the database.
const { query, tx } = require('../db/pool');
const { SPICE, ALLERGIES, PICKUP_TYPES } = require('../config/options');
const { pickupSlots, isDate } = require('../utils/hours');
const { HttpError, bad, clean, isEmail, isPhone, toInt, code } = require('../utils/http');
const pay = require('./payments');

function methodsAvailable() {
  return ['pay_at_pickup', ...(pay.vippsEnabled() ? ['vipps'] : []), ...(pay.stripeEnabled() ? ['stripe'] : [])];
}

async function createOrder(b, userId) {
  const v = {
    pickupType: b.pickupType,
    carReg: clean(b.carReg, 12).toUpperCase().replace(/\s+/g, ' ') || null,
    date: b.pickupDate,
    time: b.pickupTime,
    name: clean(b.name, 100),
    phone: clean(b.phone, 30),
    email: clean(b.email, 190).toLowerCase() || null,
    note: clean(b.note, 500) || null,
    method: b.method,
    coupon: clean(b.coupon, 30).toUpperCase(),
  };
  if (!PICKUP_TYPES.includes(v.pickupType)) throw bad('Velg henting i restauranten eller drive-through');
  if (v.pickupType === 'drive_through' && (!v.carReg || v.carReg.length < 2)) throw bad('Skriv inn bilens registreringsnummer for drive-through');
  if (v.pickupType !== 'drive_through') v.carReg = null;
  if (!isDate(v.date) || !pickupSlots(v.date).includes(v.time)) throw bad('Velg et hentetidspunkt innenfor åpningstiden');
  if (!v.name) throw bad('Skriv inn navn');
  if (!isPhone(v.phone)) throw bad('Skriv inn et gyldig mobilnummer');
  if (v.email && !isEmail(v.email)) throw bad('Ugyldig e-postadresse');
  if (!methodsAvailable().includes(v.method)) throw bad('Velg en betalingsmåte');

  const lines = Array.isArray(b.lines) ? b.lines : [];
  if (!lines.length || lines.length > 60) throw bad('Handlekurven er tom');
  const ids = [...new Set(lines.map((l) => toInt(l.id)))];
  if (ids.some((id) => !Number.isInteger(id))) throw bad('Ugyldig vare');
  const items = await query('SELECT id, name, variant, price, requires_options FROM menu_items WHERE is_available = 1 AND id IN (?)', [ids]);
  const byId = new Map(items.map((i) => [i.id, i]));

  let subtotal = 0;
  const rows = lines.map((l) => {
    const it = byId.get(toInt(l.id));
    const q = toInt(l.q);
    if (!it) throw bad('En av rettene er ikke lenger tilgjengelig. Oppdater handlekurven.');
    if (!Number.isInteger(q) || q < 1 || q > 50) throw bad('Ugyldig antall');
    let spice = null, allergies = null;
    if (it.requires_options) {
      const al = Array.isArray(l.allergy) ? l.allergy : [];
      if (!SPICE.includes(l.spice) || al.some((a) => !ALLERGIES.includes(a))) throw bad(`Velg styrke og allergi for ${it.name}`);
      spice = l.spice;
      allergies = al.join(', ') || null;
    }
    subtotal += it.price * q;
    return { id: it.id, name: it.name + (it.variant ? ' – ' + it.variant : ''), price: it.price, q, spice, allergies };
  });

  let discount = 0, couponCode = null;
  if (v.coupon) {
    if (!userId) throw bad('Logg inn for å bruke kupong');
    const [c] = await query('SELECT code, pct FROM coupons WHERE user_id = ? AND code = ? AND used = 0', [userId, v.coupon]);
    if (!c) throw bad('Ugyldig eller brukt kupong');
    discount = Math.round(subtotal * c.pct / 100);
    couponCode = c.code;
  }
  const total = subtotal - discount;
  const payAtPickup = v.method === 'pay_at_pickup';

  const id = await tx(async (conn) => {
    const oid = code('IK', 8);
    await conn.query(
      `INSERT INTO orders (id, user_id, customer_name, phone, email, pickup_type, car_reg, pickup_date, pickup_time, note,
         subtotal, discount, total, coupon_code, payment_method, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [oid, userId || null, v.name, v.phone, v.email, v.pickupType, v.carReg, v.date, v.time, v.note,
        subtotal, discount, total, couponCode, v.method, payAtPickup ? 'received' : 'pending_payment']);
    await conn.query('INSERT INTO order_items (order_id, menu_item_id, name, unit_price, quantity, spice, allergies) VALUES ?',
      [rows.map((r) => [oid, r.id, r.name, r.price, r.q, r.spice, r.allergies])]);
    if (payAtPickup && couponCode) await conn.query('UPDATE coupons SET used = 1 WHERE user_id = ? AND code = ?', [userId, couponCode]);
    return oid;
  });

  try {
    if (v.method === 'stripe') {
      const pi = await pay.createStripeIntent(id, total);
      await query('UPDATE orders SET stripe_payment_intent = ? WHERE id = ?', [pi.id, id]);
      return { orderId: id, total, clientSecret: pi.client_secret };
    }
    if (v.method === 'vipps') return { orderId: id, total, redirectUrl: await pay.createVippsPayment(id, total) };
  } catch (e) {
    await query("UPDATE orders SET status = 'cancelled', payment_status = 'failed' WHERE id = ?", [id]);
    throw e instanceof HttpError ? e : new HttpError(502, 'Kunne ikke starte betalingen. Prøv igjen eller velg en annen betalingsmåte.');
  }
  return { orderId: id, total };
}

/** Mark an order as paid (Stripe webhook / Vipps capture) and use up its coupon. */
async function markPaid(orderId) {
  const r = await query(
    "UPDATE orders SET payment_status = 'paid', status = IF(status = 'pending_payment', 'received', status) WHERE id = ? AND payment_status <> 'paid'",
    [orderId]);
  if (r.affectedRows) {
    await query('UPDATE coupons c JOIN orders o ON o.user_id = c.user_id AND o.coupon_code = c.code SET c.used = 1 WHERE o.id = ?', [orderId]);
  }
}

const markFailed = (orderId) => query(
  "UPDATE orders SET payment_status = 'failed', status = 'cancelled' WHERE id = ? AND payment_status = 'pending' AND status = 'pending_payment'", [orderId]);

async function itemsFor(orderIds) {
  if (!orderIds.length) return new Map();
  const rows = await query('SELECT order_id, name, unit_price AS price, quantity AS q, spice, allergies FROM order_items WHERE order_id IN (?) ORDER BY id', [orderIds]);
  const m = new Map();
  for (const r of rows) { const { order_id, ...rest } = r; if (!m.has(order_id)) m.set(order_id, []); m.get(order_id).push(rest); }
  return m;
}

/** Order as shown to the customer (order id works as an unguessable receipt link). */
async function publicOrder(id) {
  let [o] = await query('SELECT * FROM orders WHERE id = ?', [clean(id, 20)]);
  if (!o) throw new HttpError(404, 'Fant ikke bestillingen');
  if (o.payment_method === 'vipps' && o.payment_status === 'pending' && o.status === 'pending_payment') {
    try {
      const s = await pay.checkVipps(o.id, o.total);
      if (s === 'paid') await markPaid(o.id);
      if (s === 'failed') await markFailed(o.id);
      if (s !== 'pending') [o] = await query('SELECT * FROM orders WHERE id = ?', [o.id]);
    } catch (e) { console.error('Vipps check failed', e.message); }
  }
  const items = (await itemsFor([o.id])).get(o.id) || [];
  return {
    id: o.id, status: o.status, paymentStatus: o.payment_status, paymentMethod: o.payment_method,
    pickupType: o.pickup_type, carReg: o.car_reg, pickupDate: o.pickup_date, pickupTime: o.pickup_time.slice(0, 5),
    name: o.customer_name, subtotal: o.subtotal, discount: o.discount, total: o.total, items,
  };
}

module.exports = { methodsAvailable, createOrder, markPaid, markFailed, itemsFor, publicOrder };
