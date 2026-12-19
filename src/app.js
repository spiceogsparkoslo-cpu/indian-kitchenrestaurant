const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const { HttpError } = require('./utils/http');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(cors({ origin: env.frontendUrls }));

// Stripe needs the raw body – mount before the JSON parser
app.use('/api/webhooks', require('./routes/webhook.routes'));
app.use(express.json({ limit: env.jsonLimit }));

// Uploaded gallery photos/videos
app.use('/uploads', express.static(require('./services/gallery.service').UPLOAD_ROOT, {
  maxAge: '7d', fallthrough: false, setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
}));

app.use('/api', require('./routes/public.routes'));            // /api/info, /api/menu, /api/health
app.use('/api/bookings', require('./routes/booking.routes'));
app.use('/api/orders', require('./routes/order.routes'));
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/me', require('./routes/me.routes'));
app.use('/api/admin', require('./routes/admin.routes'));
app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));

// Production: serve the built Angular app (npm run build in /frontend) from the same server
const dist = path.join(__dirname, '../../frontend/dist/indian-kitchen/browser');
if (fs.existsSync(path.join(dist, 'index.html'))) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(dist, 'index.html')) : next()));
}

// Errors -> JSON { error }
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.status === 404 || err.statusCode === 404) return res.status(404).json({ error: 'Not found' }); // e.g. missing upload
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'For stor forespørsel' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Ugyldig JSON' });
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Finnes allerede' });
  if (err.code === 'ECONNREFUSED' || err.code === 'ER_ACCESS_DENIED_ERROR' || err.code === 'ER_BAD_DB_ERROR') {
    console.error('Database unavailable:', err.code);
    return res.status(503).json({ error: 'Databasen er ikke tilgjengelig' });
  }
  console.error(err);
  res.status(500).json({ error: 'Noe gikk galt' });
});

module.exports = app;
