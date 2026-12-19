// Customer login: e-mail + password accounts, and social login (Google, Facebook, Instagram, TikTok – OAuth2).
// Redirect URI to register with each social provider: <API_URL>/api/auth/<provider>/callback
const router = require('express').Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit').rateLimit;
const env = require('../config/env');
const { query } = require('../db/pool');
const { sign } = require('../middleware/auth');
const { HttpError, bad, clean, isEmail, isPhone } = require('../utils/http');

// ---------- E-mail + password accounts
const limiter = rateLimit({ windowMs: env.auth.loginWindowMin * 60 * 1000, limit: env.auth.loginMaxAttempts,
  standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: `For mange forsøk. Prøv igjen om ${env.auth.loginWindowMin} minutter.` } });
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 10); // compare against this when the account doesn't exist
const userToken = (id) => ({ token: sign({ id, role: 'user' }, env.auth.userTokenTtl) });

router.post('/register', limiter, async (req, res) => {
  const name = clean(req.body.name, 150);
  const email = clean(req.body.email, 190).toLowerCase();
  const phone = clean(req.body.phone, 30);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!name) throw bad('Skriv inn navnet ditt');
  if (!isEmail(email)) throw bad('Ugyldig e-postadresse');
  if (phone && !isPhone(phone)) throw bad('Ugyldig mobilnummer');
  if (password.length < 8 || password.length > 200) throw bad('Passordet må ha minst 8 tegn');
  const id = 'email:' + email;
  const r = await query('INSERT IGNORE INTO users (id, provider, name, email, phone, password_hash) VALUES (?, ?, ?, ?, ?, ?)',
    [id, 'email', name, email, phone || null, await bcrypt.hash(password, env.auth.bcryptRounds)]);
  if (!r.affectedRows) throw new HttpError(409, 'Det finnes allerede en konto med denne e-postadressen. Logg inn i stedet.');
  await query('INSERT IGNORE INTO coupons (user_id, code, pct) VALUES (?, ?, ?)', [id, env.welcomeCoupon.code, env.welcomeCoupon.pct]);
  res.status(201).json(userToken(id));
});

router.post('/login', limiter, async (req, res) => {
  const email = clean(req.body.email, 190).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password.slice(0, 200) : '';
  const [u] = await query('SELECT id, password_hash FROM users WHERE id = ?', ['email:' + email]);
  const ok = await bcrypt.compare(password, u?.password_hash || DUMMY_HASH);
  if (!u?.password_hash || !ok) throw new HttpError(401, 'Feil e-post eller passord');
  res.json(userToken(u.id));
});

// ---------- Social login

const j = async (u, o) => (await fetch(u, o)).json();
const bearer = (t) => ({ headers: { Authorization: 'Bearer ' + t.access_token } });

const PROVIDERS = {
  google: {
    auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'openid email profile',
    user: async (t) => { const u = await j('https://openidconnect.googleapis.com/v1/userinfo', bearer(t)); return { id: u.sub, name: u.name, email: u.email }; },
  },
  facebook: {
    auth: 'https://www.facebook.com/v19.0/dialog/oauth', token: 'https://graph.facebook.com/v19.0/oauth/access_token', scope: 'email,public_profile',
    user: (t) => j('https://graph.facebook.com/me?fields=id,name,email&access_token=' + t.access_token),
  },
  tiktok: {
    auth: 'https://www.tiktok.com/v2/auth/authorize/', token: 'https://open.tiktokapis.com/v2/oauth/token/', scope: 'user.info.basic', idKey: 'client_key',
    user: async (t) => { const u = (await j('https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name', bearer(t))).data.user; return { id: u.open_id, name: u.display_name }; },
  },
  instagram: {
    auth: 'https://api.instagram.com/oauth/authorize', token: 'https://api.instagram.com/oauth/access_token', scope: 'user_profile',
    user: async (t) => { const u = await j('https://graph.instagram.com/me?fields=id,username&access_token=' + t.access_token); return { id: u.id, name: u.username }; },
  },
};
const configured = (p) => PROVIDERS[p] && env.oauth[p]?.id && env.oauth[p]?.secret;
const redirectUri = (p) => `${env.apiUrl}/api/auth/${p}/callback`;

// GET /api/auth/providers – which login buttons to show
router.get('/providers', (_req, res) => res.json(Object.keys(PROVIDERS).filter(configured)));

router.get('/:p', (req, res) => {
  const p = req.params.p;
  if (!configured(p)) return res.sendStatus(404);
  const P = PROVIDERS[p];
  const q = new URLSearchParams({
    [P.idKey || 'client_id']: env.oauth[p].id, redirect_uri: redirectUri(p), response_type: 'code', scope: P.scope,
    state: jwt.sign({ n: crypto.randomBytes(8).toString('hex'), p }, env.jwtSecret, { expiresIn: env.auth.oauthStateTtl }),
  });
  res.redirect(P.auth + '?' + q);
});

router.get('/:p/callback', async (req, res) => {
  try {
    const p = req.params.p;
    if (!configured(p)) return res.sendStatus(404);
    const state = jwt.verify(String(req.query.state), env.jwtSecret);
    if (state.p !== p) throw new Error('state mismatch');
    const P = PROVIDERS[p];
    const t = await j(P.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        [P.idKey || 'client_id']: env.oauth[p].id, client_secret: env.oauth[p].secret, code: String(req.query.code),
        grant_type: 'authorization_code', redirect_uri: redirectUri(p),
      }),
    });
    const profile = await P.user(t);
    if (!profile?.id) throw new Error('no profile');
    const uid = `${p}:${profile.id}`;
    const r = await query(
      'INSERT INTO users (id, provider, name, email) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), email = COALESCE(VALUES(email), email)',
      [uid, p, profile.name || null, profile.email || null]);
    if (r.affectedRows === 1) { // new customer -> welcome coupon
      await query('INSERT IGNORE INTO coupons (user_id, code, pct) VALUES (?, ?, ?)', [uid, env.welcomeCoupon.code, env.welcomeCoupon.pct]);
    }
    res.redirect(`${env.frontendUrl}/login?token=${sign({ id: uid, role: 'user' }, env.auth.userTokenTtl)}`);
  } catch (e) {
    console.error('OAuth callback failed', e.message);
    res.redirect(`${env.frontendUrl}/login?error=1`);
  }
});

module.exports = router;
