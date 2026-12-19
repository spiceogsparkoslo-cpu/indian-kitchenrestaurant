// Restaurant admin – /api/admin/*
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit').rateLimit;
const env = require('../config/env');
const { query } = require('../db/pool');
const { sign, requireAdmin } = require('../middleware/auth');
const { HttpError, bad, clean, toInt, isEmail, code } = require('../utils/http');
const { isDate, osloNow } = require('../utils/hours');
const { ORDER_STATUSES, BOOKING_STATUSES } = require('../config/options');
const { itemInput, categoryInput } = require('../services/menu.service');
const { itemsFor } = require('../services/order.service');
const bookingSvc = require('../services/booking.service');
const gallery = require('../services/gallery.service');

const idParam = (req) => { const id = toInt(req.params.id); if (!Number.isInteger(id)) throw bad('Ugyldig id'); return id; };
const dateParam = (v) => (isDate(v) ? v : osloNow().date);

// ---------- Auth
router.post('/login', rateLimit({ windowMs: env.auth.loginWindowMin * 60 * 1000, limit: env.auth.loginMaxAttempts,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: `For mange forsøk. Prøv igjen om ${env.auth.loginWindowMin} minutter.` } }), async (req, res) => {
  const email = clean(req.body.email, 190).toLowerCase();
  const [a] = await query('SELECT id, email, name, password_hash FROM admins WHERE email = ?', [email]);
  if (!a || !(await bcrypt.compare(String(req.body.password || ''), a.password_hash))) throw new HttpError(401, 'Feil e-post eller passord');
  res.json({ token: sign({ id: a.id, role: 'admin' }, env.auth.adminTokenTtl), admin: { id: a.id, email: a.email, name: a.name } });
});

// ---------- First-time setup: create the first admin from the website.
// Only possible while there are no admins, and only with the one-time code printed in the server log
// (so a stranger who finds the page can't claim the restaurant's admin account).
let setupCode = null;
const adminCount = async () => (await query('SELECT COUNT(*) AS n FROM admins'))[0].n;
const adminInput = async (b) => {
  const name = clean(b.name, 100) || 'Admin';
  const email = clean(b.email, 190).toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';
  if (!isEmail(email)) throw bad('Ugyldig e-postadresse');
  if (password.length < 8 || password.length > 200) throw bad('Passordet må ha minst 8 tegn');
  return [email, await bcrypt.hash(password, env.auth.bcryptRounds), name];
};

router.get('/setup', async (_req, res) => {
  const needed = (await adminCount()) === 0;
  if (needed && !setupCode) {
    setupCode = code('', 8);
    console.log(`\n[admin setup] No admin user exists yet. One-time setup code: ${setupCode}\n`);
  }
  res.json({ needed });
});

router.post('/setup', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'For mange forsøk. Prøv igjen senere.' } }), async (req, res) => {
  if (!setupCode || clean(req.body.code, 20).toUpperCase() !== setupCode) throw new HttpError(403, 'Feil oppsettkode. Se serverloggen.');
  const [email, hash, name] = await adminInput(req.body);
  // Inserts only if the admins table is still empty (safe against two people doing this at once)
  const r = await query('INSERT INTO admins (email, password_hash, name) SELECT ?, ?, ? FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM admins)', [email, hash, name]);
  if (!r.affectedRows) throw new HttpError(409, 'Det finnes allerede en admin. Logg inn i stedet.');
  setupCode = null;
  console.log(`[admin setup] First admin created: ${email}`);
  res.status(201).json({ token: sign({ id: r.insertId, role: 'admin' }, env.auth.adminTokenTtl) });
});

router.use(requireAdmin); // everything below needs an admin token

// ---------- Admin users
router.get('/admins', async (_req, res) => {
  res.json(await query('SELECT id, email, name, created_at AS createdAt FROM admins ORDER BY id'));
});
router.post('/admins', async (req, res) => {
  const [email, hash, name] = await adminInput(req.body);
  const r = await query('INSERT INTO admins (email, password_hash, name) VALUES (?, ?, ?)', [email, hash, name]); // duplicate e-mail -> 409
  res.status(201).json({ id: r.insertId, email, name });
});
router.delete('/admins/:id', async (req, res) => {
  const id = idParam(req);
  if (id === req.admin.id) throw bad('Du kan ikke slette din egen bruker');
  if ((await adminCount()) <= 1) throw bad('Det må finnes minst én admin');
  const r = await query('DELETE FROM admins WHERE id = ?', [id]);
  if (!r.affectedRows) throw new HttpError(404, 'Fant ikke brukeren');
  res.json({ ok: true });
});

// ---------- Customers (registered users)
router.get('/customers', async (req, res) => {
  const q = clean(req.query.q, 100);
  const like = `%${q}%`;
  res.json(await query(
    `SELECT u.id, u.provider, u.name, u.email, u.phone, u.created_at AS createdAt,
            (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders,
            (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) AS bookings
       FROM users u
      WHERE ? = '' OR u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?
      ORDER BY u.created_at DESC LIMIT 500`, [q, like, like, like]));
});
router.delete('/customers/:id', async (req, res) => {
  // Orders and bookings are kept (their user link is cleared); coupons are deleted with the user.
  const r = await query('DELETE FROM users WHERE id = ?', [clean(req.params.id, 120)]);
  if (!r.affectedRows) throw new HttpError(404, 'Fant ikke kunden');
  res.json({ ok: true });
});

router.get('/me', async (req, res) => {
  const [a] = await query('SELECT id, email, name FROM admins WHERE id = ?', [req.admin.id]);
  if (!a) throw new HttpError(401, 'Admin finnes ikke');
  res.json(a);
});

router.put('/password', async (req, res) => {
  const { current, next } = req.body;
  if (typeof next !== 'string' || next.length < 8) throw bad('Nytt passord må ha minst 8 tegn');
  const [a] = await query('SELECT password_hash FROM admins WHERE id = ?', [req.admin.id]);
  if (!a || !(await bcrypt.compare(String(current || ''), a.password_hash))) throw bad('Nåværende passord er feil');
  await query('UPDATE admins SET password_hash = ? WHERE id = ?', [await bcrypt.hash(next, env.auth.bcryptRounds), req.admin.id]);
  res.json({ ok: true });
});

// ---------- Categories
router.get('/categories', async (_req, res) => {
  res.json(await query(`SELECT c.id, c.name, c.name_en, c.note, c.note_en, c.sort_order, COUNT(m.id) AS item_count
                          FROM categories c LEFT JOIN menu_items m ON m.category_id = c.id
                         GROUP BY c.id ORDER BY c.sort_order, c.id`));
});
router.post('/categories', async (req, res) => {
  const v = categoryInput(req.body);
  const r = await query('INSERT INTO categories SET ?', [v]);
  res.status(201).json({ id: r.insertId, ...v });
});
router.put('/categories/:id', async (req, res) => {
  const v = categoryInput(req.body);
  const r = await query('UPDATE categories SET ? WHERE id = ?', [v, idParam(req)]);
  if (!r.affectedRows) throw new HttpError(404, 'Fant ikke kategorien');
  res.json({ id: idParam(req), ...v });
});
router.delete('/categories/:id', async (req, res) => {
  const [{ n }] = await query('SELECT COUNT(*) AS n FROM menu_items WHERE category_id = ?', [idParam(req)]);
  if (n) throw new HttpError(409, `Kategorien har ${n} retter. Flytt eller slett dem først.`);
  await query('DELETE FROM categories WHERE id = ?', [idParam(req)]);
  res.json({ ok: true });
});

// ---------- Menu items
const ITEM_COLS = 'id, category_id, code, name, variant, allergens, price, description, description_en, image_url, requires_options, is_available, sort_order, updated_at';
const getItem = async (id) => (await query(`SELECT ${ITEM_COLS} FROM menu_items WHERE id = ?`, [id]))[0];

router.get('/menu', async (_req, res) => {
  res.json(await query(`SELECT m.${ITEM_COLS.split(', ').join(', m.')} FROM menu_items m JOIN categories c ON c.id = m.category_id
                         ORDER BY c.sort_order, c.id, m.sort_order, m.id`));
});
router.post('/menu', async (req, res) => {
  const v = itemInput(req.body);
  const r = await query('INSERT INTO menu_items SET ?', [v]);
  res.status(201).json(await getItem(r.insertId));
});
router.put('/menu/:id', async (req, res) => {
  const v = itemInput(req.body);
  const r = await query('UPDATE menu_items SET ? WHERE id = ?', [v, idParam(req)]);
  if (!r.affectedRows) throw new HttpError(404, 'Fant ikke retten');
  res.json(await getItem(idParam(req)));
});
router.patch('/menu/:id/availability', async (req, res) => {
  await query('UPDATE menu_items SET is_available = ? WHERE id = ?', [req.body.is_available ? 1 : 0, idParam(req)]);
  res.json(await getItem(idParam(req)));
});
router.delete('/menu/:id', async (req, res) => {
  await query('DELETE FROM menu_items WHERE id = ?', [idParam(req)]); // past orders keep their own name/price copy
  res.json({ ok: true });
});

// ---------- Gallery (photos + videos)
router.get('/gallery', async (_req, res) => res.json(await gallery.adminList()));
router.post('/gallery/upload', gallery.uploadFiles, async (req, res) => {
  if (!req.files?.length) throw bad('Velg minst én fil');
  await gallery.addUploads(req.files, req.body.caption);
  res.status(201).json({ added: req.files.length });
});
router.post('/gallery/url', async (req, res) => { await gallery.addUrl(req.body); res.status(201).json({ ok: true }); });
router.patch('/gallery/:id', async (req, res) => { await gallery.update(idParam(req), req.body); res.json({ ok: true }); });
router.delete('/gallery/:id', async (req, res) => { await gallery.remove(idParam(req)); res.json({ ok: true }); });

// ---------- Dashboard: everything that needs attention, in one call
router.get('/dashboard', async (_req, res) => {
  const today = osloNow().date;
  const [requests, [ordersToday], [bookingsToday], upcoming, [menu], [customers], newCustomers] = await Promise.all([
    // New online orders waiting for the kitchen to accept (today and later)
    query(`SELECT id, customer_name AS name, phone, pickup_type AS pickupType, car_reg AS carReg, pickup_date AS pickupDate,
                  LEFT(pickup_time, 5) AS pickupTime, note, total, payment_method AS paymentMethod, payment_status AS paymentStatus,
                  status, created_at AS createdAt
             FROM orders WHERE status IN ('received', 'preparing', 'ready') AND pickup_date >= ?
            ORDER BY FIELD(status, 'received', 'preparing', 'ready'), pickup_date, pickup_time LIMIT 50`, [today]),
    query(`SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS revenue,
                  SUM(status = 'received') AS waiting, SUM(status = 'completed') AS completed
             FROM orders WHERE pickup_date = ? AND status NOT IN ('cancelled', 'pending_payment')`, [today]),
    query(`SELECT COUNT(*) AS count, COALESCE(SUM(persons), 0) AS guests
             FROM bookings WHERE booking_date = ? AND status IN ('confirmed', 'completed')`, [today]),
    query(`SELECT id, ref, customer_name AS name, phone, booking_date AS date, LEFT(booking_time, 5) AS time, persons, note, status, source
             FROM bookings WHERE booking_date >= ? AND status = 'confirmed'
            ORDER BY booking_date, booking_time LIMIT 30`, [today]),
    query(`SELECT COUNT(*) AS items, SUM(is_available = 0) AS unavailable, (SELECT COUNT(*) FROM categories) AS categories FROM menu_items`),
    query(`SELECT COUNT(*) AS total, SUM(created_at >= NOW() - INTERVAL 7 DAY) AS lastWeek FROM users`),
    query(`SELECT id, provider, name, email, created_at AS createdAt FROM users ORDER BY created_at DESC LIMIT 5`),
  ]);
  const items = await itemsFor(requests.map((o) => o.id));
  const num = (v) => Number(v) || 0;
  res.json({
    today,
    orders: { today: num(ordersToday.count), revenue: num(ordersToday.revenue), waiting: num(ordersToday.waiting), completed: num(ordersToday.completed),
      newRequests: requests.filter((o) => o.status === 'received').length },
    requests: requests.map((o) => ({ ...o, items: items.get(o.id) || [] })),
    bookings: { today: num(bookingsToday.count), guests: num(bookingsToday.guests), upcoming: upcoming.length },
    upcoming,
    menu: { items: num(menu.items), unavailable: num(menu.unavailable), categories: num(menu.categories) },
    customers: { total: num(customers.total), lastWeek: num(customers.lastWeek), latest: newCustomers },
  });
});

// ---------- Table bookings
router.get('/bookings/upcoming', async (req, res) => {
  const days = Math.min(Math.max(toInt(req.query.days) || 30, 1), 120);
  const from = osloNow().date;
  const rows = await query(
    `SELECT id, ref, customer_name AS name, phone, email, booking_date AS date, LEFT(booking_time, 5) AS time, persons, note, status, source, created_at AS createdAt
       FROM bookings WHERE booking_date BETWEEN ? AND ? + INTERVAL ? DAY ORDER BY booking_date, booking_time, id`, [from, from, days]);
  res.json({ from, days, bookings: rows });
});
router.get('/bookings', async (req, res) => {
  const date = dateParam(req.query.date);
  const rows = await query(
    `SELECT id, ref, customer_name AS name, phone, email, booking_date AS date, LEFT(booking_time, 5) AS time, persons, note, status, source, created_at AS createdAt
       FROM bookings WHERE booking_date = ? ORDER BY booking_time, id`, [date]);
  res.json({ date, bookings: rows });
});
router.get('/bookings/slots', async (req, res) => res.json(await bookingSvc.availability(req.query.date, req.query.persons, { admin: true })));
router.post('/bookings', async (req, res) => {
  const b = await bookingSvc.createBooking(req.body, { admin: true });
  require('../services/mail.service').bookingCreated(b);
  res.status(201).json(b);
});
router.patch('/bookings/:id', async (req, res) => {
  if (!BOOKING_STATUSES.includes(req.body.status)) throw bad('Ugyldig status');
  const r = await query('UPDATE bookings SET status = ? WHERE id = ?', [req.body.status, idParam(req)]);
  if (!r.affectedRows) throw new HttpError(404, 'Fant ikke bordbestillingen');
  res.json({ ok: true });
});

// ---------- Online orders
router.get('/orders', async (req, res) => {
  const date = dateParam(req.query.date);
  const orders = await query(
    `SELECT id, customer_name AS name, phone, email, pickup_type AS pickupType, car_reg AS carReg, pickup_date AS pickupDate,
            LEFT(pickup_time, 5) AS pickupTime, note, subtotal, discount, total, coupon_code AS coupon,
            payment_method AS paymentMethod, payment_status AS paymentStatus, status, created_at AS createdAt
       FROM orders WHERE pickup_date = ? ORDER BY pickup_time, created_at`, [date]);
  const items = await itemsFor(orders.map((o) => o.id));
  res.json({ date, orders: orders.map((o) => ({ ...o, items: items.get(o.id) || [] })) });
});
router.patch('/orders/:id', async (req, res) => {
  const { status, paymentStatus } = req.body;
  if (status !== undefined && !ORDER_STATUSES.includes(status)) throw bad('Ugyldig status');
  if (paymentStatus !== undefined && paymentStatus !== 'paid') throw bad('Ugyldig betalingsstatus');
  const sets = [], params = [];
  if (status) { sets.push('status = ?'); params.push(status); }
  if (paymentStatus) { sets.push("payment_status = 'paid'"); } // e.g. paid at the counter / drive-through window
  if (!sets.length) throw bad('Ingenting å oppdatere');
  const r = await query(`UPDATE orders SET ${sets.join(', ')} WHERE id = ?`, [...params, clean(req.params.id, 20)]);
  if (!r.affectedRows) throw new HttpError(404, 'Fant ikke bestillingen');
  res.json({ ok: true });
});

module.exports = router;
