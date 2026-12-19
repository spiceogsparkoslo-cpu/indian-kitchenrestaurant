// Stripe (card) and Vipps ePayment. Both are optional – if keys are missing the method is simply not offered.
const crypto = require('crypto');
const env = require('../config/env');
const { HttpError } = require('../utils/http');

const stripeEnabled = () => Boolean(env.stripe.secret && env.stripe.publishable);
const vippsEnabled = () => Boolean(env.vipps.clientId && env.vipps.clientSecret && env.vipps.subKey && env.vipps.msn);

let stripeClient;
function stripe() {
  if (!stripeEnabled()) throw new HttpError(503, 'Kortbetaling er ikke tilgjengelig');
  stripeClient ??= require('stripe')(env.stripe.secret);
  return stripeClient;
}

async function json(url, opts) {
  const r = await fetch(url, opts);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(502, `Vipps: ${body.title || body.detail || r.status}`);
  return body;
}

async function vippsHeaders() {
  if (!vippsEnabled()) throw new HttpError(503, 'Vipps er ikke tilgjengelig');
  const v = env.vipps;
  const t = await json(`${v.base}/accesstoken/get`, {
    method: 'POST',
    headers: { client_id: v.clientId, client_secret: v.clientSecret, 'Ocp-Apim-Subscription-Key': v.subKey, 'Merchant-Serial-Number': v.msn },
  });
  return { Authorization: 'Bearer ' + t.access_token, 'Ocp-Apim-Subscription-Key': v.subKey, 'Merchant-Serial-Number': v.msn, 'Content-Type': 'application/json' };
}

async function createStripeIntent(orderId, total) {
  const pi = await stripe().paymentIntents.create({
    amount: total * 100, currency: 'nok', automatic_payment_methods: { enabled: true }, metadata: { orderId },
  });
  return pi;
}

async function createVippsPayment(orderId, total) {
  const r = await json(`${env.vipps.base}/epayment/v1/payments`, {
    method: 'POST',
    headers: { ...(await vippsHeaders()), 'Idempotency-Key': orderId },
    body: JSON.stringify({
      amount: { currency: 'NOK', value: total * 100 },
      paymentMethod: { type: 'WALLET' },
      reference: orderId,
      returnUrl: `${env.frontendUrl}/order/${orderId}`,
      userFlow: 'WEB_REDIRECT',
      paymentDescription: `${env.restaurant.name} ${orderId}`,
    }),
  });
  return r.redirectUrl;
}

/** Returns 'paid' | 'failed' | 'pending' after capturing an authorised Vipps payment. */
async function checkVipps(orderId, total) {
  const h = await vippsHeaders();
  const p = await json(`${env.vipps.base}/epayment/v1/payments/${orderId}`, { headers: h });
  if (p.state === 'AUTHORIZED') {
    await json(`${env.vipps.base}/epayment/v1/payments/${orderId}/capture`, {
      method: 'POST',
      headers: { ...h, 'Idempotency-Key': 'cap-' + orderId + '-' + crypto.randomBytes(4).toString('hex') },
      body: JSON.stringify({ modificationAmount: { currency: 'NOK', value: total * 100 } }),
    });
    return 'paid';
  }
  if (['ABORTED', 'EXPIRED', 'TERMINATED'].includes(p.state)) return 'failed';
  return 'pending';
}

module.exports = { stripeEnabled, vippsEnabled, stripe, createStripeIntent, createVippsPayment, checkVipps };
