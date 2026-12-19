// GET /api/info, GET /api/menu, GET /api/health
const router = require('express').Router();
const env = require('../config/env');
const { SPICE, ALLERGIES, ALLERGEN_CODES } = require('../config/options');
const { HOURS_DISPLAY, WEEK, today } = require('../utils/hours');
const { publicMenu } = require('../services/menu.service');
const { methodsAvailable } = require('../services/order.service');
const { pool } = require('../db/pool');

router.get('/info', (_req, res) => {
  res.json({
    ...env.restaurant,
    hours: HOURS_DISPLAY,
    week: WEEK,
    ...(({ date, ...t }) => ({ today: date, todayInfo: t }))(today()),
    spice: SPICE,
    allergies: ALLERGIES,
    allergenCodes: ALLERGEN_CODES,
    booking: { maxPersons: env.booking.maxPersons, daysAhead: env.booking.daysAhead },
    pickup: { daysAhead: env.pickup.daysAhead },
    paymentMethods: methodsAvailable(),
    stripePublishableKey: env.stripe.publishable || null,
  });
});

router.get('/menu', async (_req, res) => res.json(await publicMenu()));
// GET /api/google?lang=no|en – Google rating, reviews and photos (Places API, cached)
router.get('/google', async (req, res) => res.json(await require('../services/google.service').reviews(req.query.lang)));
router.get('/gallery',async (_req, res) => res.json(await require('../services/gallery.service').publicList()));

router.get('/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true, db: 'up' }); }
  catch (e) { res.status(503).json({ ok: false, db: 'down', error: e.code || e.message }); }
});

module.exports = router;
