// Table booking (customers)
const router = require('express').Router();
const { optionalUser } = require('../middleware/auth');
const svc = require('../services/booking.service');
const mail = require('../services/mail.service');

// GET /api/bookings/slots?date=2026-12-24&persons=4
router.get('/slots', async (req, res) => res.json(await svc.availability(req.query.date, req.query.persons)));

// POST /api/bookings  { date, time, persons, name, phone, email?, note?, lang? }
// -> emails the restaurant (BOOKING_NOTIFY_EMAIL) and the guest (if email given)
router.post('/', optionalUser, async (req, res) => {
  const b = await svc.createBooking(req.body, { userId: req.user?.id });
  mail.bookingCreated(b, req.body.lang === 'en' ? 'en' : 'no');
  res.status(201).json({ ref: b.ref, date: b.date, time: b.time, persons: b.persons, name: b.name, status: b.status });
});

// POST /api/bookings/cancel  { ref, phone }
router.post('/cancel', async (req, res) => {
  const b = await svc.cancelByCustomer(req.body.ref, req.body.phone);
  mail.bookingCancelled(b);
  res.json({ ok: true });
});

module.exports = router;
