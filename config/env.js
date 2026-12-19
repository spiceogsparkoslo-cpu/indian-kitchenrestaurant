// Central configuration – everything comes from backend/.env (see .env.example)
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });

const E = process.env;
const num = (k, d) => (E[k] !== undefined && E[k] !== '' ? Number(E[k]) : d);
const str = (k, d = '') => (E[k] !== undefined && E[k] !== '' ? E[k] : d);

const nodeEnv = str('NODE_ENV', 'development');
const jwtSecret = str('JWT_SECRET', 'dev-only-secret-change-me');
if (nodeEnv === 'production' && (jwtSecret.length < 32 || jwtSecret.includes('change-me'))) {
  throw new Error('Set a strong JWT_SECRET (32+ characters) in backend/.env before running in production');
}

module.exports = {
  nodeEnv,
  // process.env.PORT from the host wins (dotenv never overrides it). Some hosts (IIS/iisnode, Passenger)
  // pass a pipe/socket name instead of a number – keep that as a string so app.listen() accepts it.
  port: E.PORT && Number.isNaN(Number(E.PORT)) ? E.PORT : num('PORT', 3000),
  jwtSecret,
  // FRONTEND_URL may list several website addresses separated by commas (all are allowed by CORS);
  // the first one is used in links and redirects (login, payments).
  // Each address is also allowed with/without "www." (https://indian-kitchen.no <-> https://www.indian-kitchen.no).
  frontendUrls: str('FRONTEND_URL', 'http://localhost:4200').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
  get corsOrigins() {
    const out = new Set();
    for (const u of this.frontendUrls) {
      out.add(u);
      const m = /^(https?:\/\/)(www\.)?([^/]+)$/i.exec(u);
      if (m && !/^(localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?$/i.test(m[3])) out.add(m[1] + (m[2] ? '' : 'www.') + m[3]);
    }
    return [...out];
  },
  get frontendUrl() { return this.frontendUrls[0]; },
  apiUrl: str('API_URL', 'http://localhost:3000'),
  jsonLimit: str('JSON_BODY_LIMIT', '100kb'),        // max size of a JSON request body
  timezone: str('RESTAURANT_TIMEZONE', 'Europe/Oslo'), // opening hours + time slots are in this timezone

  db: {
    host: str('DB_HOST', 'localhost'),
    port: num('DB_PORT', 3306),
    user: str('DB_USER', 'root'),
    password: str('DB_PASSWORD', ''),
    database: str('DB_NAME', 'indian_kitchen'),
    connectionLimit: num('DB_CONNECTION_LIMIT', 10),
  },

  // Logins, tokens and passwords
  auth: {
    adminTokenTtl: str('ADMIN_TOKEN_TTL', '12h'),      // jsonwebtoken format: 30m, 12h, 7d …
    userTokenTtl: str('USER_TOKEN_TTL', '30d'),
    oauthStateTtl: str('OAUTH_STATE_TTL', '10m'),
    bcryptRounds: num('BCRYPT_ROUNDS', 12),
    loginWindowMin: num('ADMIN_LOGIN_WINDOW_MIN', 15), // admin login rate limit: max attempts per window
    loginMaxAttempts: num('ADMIN_LOGIN_MAX_ATTEMPTS', 10),
  },

  // Coupon given to every new customer on their first social login
  welcomeCoupon: {
    code: str('WELCOME_COUPON_CODE', 'WELCOME10'),
    pct: num('WELCOME_COUPON_PCT', 10),
  },

  // Gallery uploads (admin)
  uploads: {
    maxMb: num('UPLOAD_MAX_MB', 100),
    maxFiles: num('UPLOAD_MAX_FILES', 20),
  },

  restaurant: {
    // Defaults from the public Facebook page title and the semeny.no listing – override in .env
    name: str('RESTAURANT_NAME', 'Indian Kitchen & Bar'),
    address: str('RESTAURANT_ADDRESS', 'Arbeidergata 15, Mjøndalen'),
    phone: str('RESTAURANT_PHONE', '+47 92 98 97 71'),
    email: str('RESTAURANT_EMAIL', 'sarlarauthan@gmail.com'),
    contactPhone: str('RESTAURANT_CONTACT_PHONE', '+47 46 23 39 99'),   // contact person
    // Location from the Google Maps listing (map in the footer + directions)
    lat: num('RESTAURANT_LAT', 59.7496818),
    lng: num('RESTAURANT_LNG', 10.012592),
    googleMapsUrl: str('GOOGLE_MAPS_URL', 'https://maps.google.com/?cid=17584721246951049134'),
    // Link to the Facebook page. For the embedded page box use the full page address (https://www.facebook.com/<page-name>)
    facebookUrl: str('RESTAURANT_FACEBOOK_URL', 'https://www.facebook.com/share/1MPJZwz4BL/'),
    instagramUrl: str('RESTAURANT_INSTAGRAM_URL', ''),
    description: str('RESTAURANT_DESCRIPTION', 'Autentisk indisk mat i Mjøndalen – gryteretter, grill, vegetar og nybakt nanbrød. Bestill på nett og hent i restauranten eller i drive-through.'),
    descriptionEn: str('RESTAURANT_DESCRIPTION_EN', 'Authentic Indian food in Mjøndalen – curries, grill, vegetarian and freshly baked naan. Order online and pick up in the restaurant or at the drive-through.'),
    coverUrl: str('RESTAURANT_COVER_URL', '/cover.svg'),
    logoUrl: str('RESTAURANT_LOGO_URL', '/assets/images/logo.png'),
  },

  // Table booking rules
  booking: {
    slotMin: num('BOOKING_SLOT_MIN', 30),               // a bookable time every 30 min
    durationMin: num('BOOKING_DURATION_MIN', 120),      // a table is occupied for 2 h
    lastBeforeCloseMin: num('BOOKING_LAST_BEFORE_CLOSE_MIN', 60), // last booking 1 h before closing
    leadMin: num('BOOKING_LEAD_MIN', 60),               // book at least 1 h ahead (same day)
    capacity: num('BOOKING_CAPACITY', 40),              // max guests seated at the same time
    maxPersons: num('BOOKING_MAX_PERSONS', 12),         // larger groups must call
    daysAhead: num('BOOKING_DAYS_AHEAD', 60),
  },

  // Online orders (pickup + drive-through only)
  pickup: {
    slotMin: num('PICKUP_SLOT_MIN', 15),
    firstAfterOpenMin: num('PICKUP_FIRST_AFTER_OPEN_MIN', 15),
    lastBeforeCloseMin: num('PICKUP_LAST_BEFORE_CLOSE_MIN', 15),
    prepMin: num('PICKUP_PREP_MIN', 30),                // earliest pickup = now + 30 min
    daysAhead: num('PICKUP_DAYS_AHEAD', 6),
  },

  // Outgoing email (booking notifications). Gmail: smtp.gmail.com, port 465, SMTP_SECURE=true, an App Password as SMTP_PASS
  mail: {
    host: str('SMTP_HOST'),
    port: num('SMTP_PORT', 465),
    secure: str('SMTP_SECURE', 'true') !== 'false',
    user: str('SMTP_USER'),
    pass: str('SMTP_PASS'),
    from: str('MAIL_FROM'),
    bookingNotify: str('BOOKING_NOTIFY_EMAIL', 'sarlarauthan@gmail.com'),
  },

  // Google Places API (New) – Google reviews + photos. Enable "Places API (New)" for this key.
  google: {
    placesKey: str('GOOGLE_PLACES_API_KEY'),
    placeId: str('GOOGLE_PLACE_ID'),          // optional; found automatically from name + location if empty
    placeQuery: str('GOOGLE_PLACE_QUERY', 'INDIAN KITCHEN & BAR'),
    cacheHours: num('GOOGLE_CACHE_HOURS', 6),  // reviews/photos are cached this long to keep API costs low
  },

  stripe: {
    secret: str('STRIPE_SECRET_KEY'),
    publishable: str('STRIPE_PUBLISHABLE_KEY'),
    webhookSecret: str('STRIPE_WEBHOOK_SECRET'),
  },
  vipps: {
    base: str('VIPPS_BASE', 'https://apitest.vipps.no'),
    clientId: str('VIPPS_CLIENT_ID'),
    clientSecret: str('VIPPS_CLIENT_SECRET'),
    subKey: str('VIPPS_SUB_KEY'),
    msn: str('VIPPS_MSN'),
  },

  oauth: Object.fromEntries(['google', 'facebook', 'instagram', 'tiktok'].map((p) => [p, {
    id: str(p.toUpperCase() + '_CLIENT_ID'),
    secret: str(p.toUpperCase() + '_CLIENT_SECRET'),
  }])),

  seedAdmin: {
    email: str('ADMIN_EMAIL'),
    password: str('ADMIN_PASSWORD'),
    name: str('ADMIN_NAME', 'Admin'),
  },
};
