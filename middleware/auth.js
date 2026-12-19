const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { HttpError } = require('../utils/http');

const sign = (payload, expiresIn) => jwt.sign(payload, env.jwtSecret, { expiresIn });

function readToken(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  try { return jwt.verify(h.slice(7), env.jwtSecret); } catch { return null; }
}

/** Customer must be logged in (social login). */
function requireUser(req, _res, next) {
  const t = readToken(req);
  if (!t || t.role !== 'user') return next(new HttpError(401, 'Logg inn for å fortsette'));
  req.user = t;
  next();
}

/** Attach the customer if a valid token was sent, otherwise continue as guest. */
function optionalUser(req, _res, next) {
  const t = readToken(req);
  if (t && t.role === 'user') req.user = t;
  next();
}

/** Restaurant admin only. */
function requireAdmin(req, _res, next) {
  const t = readToken(req);
  if (!t || t.role !== 'admin') return next(new HttpError(401, 'Admin-innlogging kreves'));
  req.admin = t;
  next();
}

module.exports = { sign, requireUser, optionalUser, requireAdmin };
