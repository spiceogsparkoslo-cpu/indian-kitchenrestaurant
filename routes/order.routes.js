// Online orders – pickup or drive-through
const router = require('express').Router();
const { optionalUser } = require('../middleware/auth');
const { pickupSlots, hoursFor, isDate } = require('../utils/hours');
const { bad } = require('../utils/http');
const svc = require('../services/order.service');

// GET /api/orders/pickup-slots?date=2026-12-24
router.get('/pickup-slots', (req, res) => {
  const date = req.query.date;
  if (!isDate(date)) throw bad('Ugyldig dato');
  res.json({ date, ...hoursFor(date), slots: pickupSlots(date) });
});

// POST /api/orders  { lines:[{id,q,spice?,allergy?}], pickupType, carReg?, pickupDate, pickupTime, name, phone, email?, note?, coupon?, method }
router.post('/', optionalUser, async (req, res) => {
  res.status(201).json(await svc.createOrder(req.body, req.user?.id));
});

// GET /api/orders/:id  – receipt / status page
router.get('/:id', async (req, res) => res.json(await svc.publicOrder(req.params.id)));

module.exports = router;
