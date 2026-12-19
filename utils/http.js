const crypto = require('crypto');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const bad = (msg) => new HttpError(400, msg);

/** Trimmed string limited to `max` characters ('' for non-strings). */
const clean = (v, max = 255) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isPhone = (v) => /^\+?[0-9 ]{8,16}$/.test(v);
const toInt = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN);

/** Random readable reference, e.g. code('IK', 8) -> 'IK7F3K9QXA' (no 0/O/1/I). */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const code = (prefix, len) => prefix + Array.from(crypto.randomBytes(len), (b) => ALPHABET[b % 32]).join('');

module.exports = { HttpError, bad, clean, isEmail, isPhone, toInt, code };
