// POST /api/webhooks/stripe – must receive the raw body (mounted before express.json()).
const express = require('express');
const env = require('../config/env');
const pay = require('../services/payments');
const { markPaid, markFailed } = require('../services/order.service');

const router = express.Router();
router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  let ev;
  try {
    ev = pay.stripe().webhooks.constructEvent(req.body, req.headers['stripe-signature'], env.stripe.webhookSecret);
  } catch (e) {
    return res.status(400).send(`Webhook error: ${e.message}`);
  }
  const orderId = ev.data.object?.metadata?.orderId;
  if (orderId && ev.type === 'payment_intent.succeeded') await markPaid(orderId);
  if (orderId && ev.type === 'payment_intent.payment_failed') await markFailed(orderId);
  res.json({ received: true });
});

module.exports = router;
