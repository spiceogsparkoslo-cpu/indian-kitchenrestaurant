// Gallery: photos and videos uploaded by the admin (stored in backend/uploads/gallery) or linked by URL.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { query } = require('../db/pool');
const { HttpError, bad, clean, toInt } = require('../utils/http');

const UPLOAD_ROOT = path.join(__dirname, '../../uploads');
const DIR = path.join(UPLOAD_ROOT, 'gallery');
fs.mkdirSync(DIR, { recursive: true });

const TYPES = {
  'image/jpeg': ['image', '.jpg'], 'image/png': ['image', '.png'], 'image/webp': ['image', '.webp'], 'image/gif': ['image', '.gif'],
  'video/mp4': ['video', '.mp4'], 'video/webm': ['video', '.webm'], 'video/quicktime': ['video', '.mov'],
};
const { maxMb: MAX_MB, maxFiles: MAX_FILES } = env.uploads;

const upload = multer({
  storage: multer.diskStorage({
    destination: DIR,
    filename: (_req, file, cb) => cb(null, Date.now() + '-' + crypto.randomBytes(6).toString('hex') + TYPES[file.mimetype][1]),
  }),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: MAX_FILES },
  fileFilter: (_req, file, cb) => (TYPES[file.mimetype] ? cb(null, true) : cb(new HttpError(400, `Filtypen ${file.mimetype} støttes ikke. Bruk JPG, PNG, WEBP, GIF, MP4, WEBM eller MOV.`))),
}).array('files', MAX_FILES);

/** Express middleware wrapping multer so its errors become JSON 400s. */
const uploadFiles = (req, res, next) => upload(req, res, (err) => {
  if (!err) return next();
  if (err instanceof HttpError) return next(err);
  if (err.code === 'LIMIT_FILE_SIZE') return next(bad(`Filen er for stor (maks ${MAX_MB} MB)`));
  next(bad(err.message));
});

const COLS = 'id, type, url, caption, sort_order, is_visible, created_at';

async function nextSort() {
  const [{ m }] = await query('SELECT COALESCE(MAX(sort_order), 0) AS m FROM gallery_items');
  return m + 10;
}

async function addUploads(files, caption) {
  let sort = await nextSort();
  for (const f of files) {
    await query('INSERT INTO gallery_items (type, url, is_upload, caption, sort_order) VALUES (?, ?, 1, ?, ?)',
      [TYPES[f.mimetype][0], '/uploads/gallery/' + f.filename, clean(caption, 255), sort]);
    sort += 10;
  }
}

async function addUrl(b) {
  const url = clean(b.url, 500);
  // https:// links, or pictures shipped with the website (frontend/public/assets/images -> /assets/images/…)
  if (!/^https:\/\/[^\s"'<>()\\]+$/.test(url) && !/^\/assets\/images\/[\w.%-]+$/.test(url)) throw bad('Lenken må starte med https:// eller /assets/images/');
  const type = b.type === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(url) ? 'video' : 'image';
  await query('INSERT INTO gallery_items (type, url, caption, sort_order) VALUES (?, ?, ?, ?)', [type, url, clean(b.caption, 255), await nextSort()]);
}

async function update(id, b) {
  const sets = [], params = [];
  if (b.caption !== undefined) { sets.push('caption = ?'); params.push(clean(b.caption, 255)); }
  if (b.sort_order !== undefined && Number.isInteger(toInt(b.sort_order))) { sets.push('sort_order = ?'); params.push(toInt(b.sort_order)); }
  if (b.is_visible !== undefined) { sets.push('is_visible = ?'); params.push(b.is_visible ? 1 : 0); }
  if (!sets.length) throw bad('Ingenting å oppdatere');
  const r = await query(`UPDATE gallery_items SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
  if (!r.affectedRows) throw new HttpError(404, 'Fant ikke bildet');
}

async function remove(id) {
  const [it] = await query('SELECT url, is_upload FROM gallery_items WHERE id = ?', [id]);
  if (!it) throw new HttpError(404, 'Fant ikke bildet');
  await query('DELETE FROM gallery_items WHERE id = ?', [id]);
  if (it.is_upload) {
    const file = path.join(DIR, path.basename(it.url));
    fs.promises.unlink(file).catch(() => {});
  }
}

const publicList = () => query('SELECT id, type, url, caption FROM gallery_items WHERE is_visible = 1 ORDER BY sort_order, id');
const adminList = () => query(`SELECT ${COLS} FROM gallery_items ORDER BY sort_order, id`);

module.exports = { UPLOAD_ROOT, uploadFiles, addUploads, addUrl, update, remove, publicList, adminList };
