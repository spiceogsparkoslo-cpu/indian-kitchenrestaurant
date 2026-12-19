const env = require('./config/env');
const app = require('./app');
const { pool } = require('./db/pool');

const server = app.listen(env.port, () => {
  console.log(`Indian Kitchen API on http://localhost:${env.port} (${env.nodeEnv})`);
  pool.query('SELECT 1')
    .then(() => console.log(`MySQL connected: ${env.db.user}@${env.db.host}:${env.db.port}/${env.db.database}`))
    .catch((e) => console.warn(`MySQL NOT connected (${e.code || e.message}). Check DB_* in backend/.env, then run: npm run db:setup`));
});

const shutdown = () => server.close(() => pool.end().finally(() => process.exit(0)));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
