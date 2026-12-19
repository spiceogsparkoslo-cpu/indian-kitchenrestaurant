// GET /api/me – logged-in customer: profile, orders, table bookings, coupons
const router = require('express').Router();
const { requireUser } = require('../middleware/auth');
const { query } = require('../db/pool');
const { HttpError } = require('../utils/http');
const { itemsFor } = require('../services/order.service');

router.get('/', requireUser, async (req, res) => {
  const [user] = await query('SELECT id, provider, name, email, phone FROM users WHERE id = ?', [req.user.id]);
  if (!user) throw new HttpError(401, 'Logg inn på nytt');
  const orders = await query(
    `SELECT id, status, payment_status AS paymentStatus, pickup_type AS pickupType, pickup_date AS pickupDate,
            LEFT(pickup_time, 5) AS pickupTime, total, created_at AS createdAt
       FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`, [user.id]);
  const items = await itemsFor(orders.map((o) => o.id));
  const bookings = await query(
    `SELECT ref, booking_date AS date, LEFT(booking_time, 5) AS time, persons, status
       FROM bookings WHERE user_id = ? ORDER BY booking_date DESC, booking_time DESC LIMIT 50`, [user.id]);
  const coupons = await query('SELECT code, pct, used FROM coupons WHERE user_id = ? ORDER BY created_at', [user.id]);
  res.json({
    ...user,
    orders: orders.map((o) => ({ ...o, items: items.get(o.id) || [] })),
    bookings,
    coupons: coupons.map((c) => ({ ...c, used: Boolean(c.used) })),
  });
});

module.exports = router;
