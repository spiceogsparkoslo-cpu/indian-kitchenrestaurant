const mysql = require('mysql2/promise');
const env = require('../config/env');

const pool = mysql.createPool({
  ...env.db, // host, port, user, password, database, connectionLimit
  waitForConnections: true,
  charset: 'utf8mb4',
  dateStrings: true, // DATE -> 'YYYY-MM-DD', TIME -> 'HH:MM:SS' (no timezone shifting)
  decimalNumbers: true,
});

/** Run a query and return the rows / result header. */
const query = async (sql, params) => (await pool.query(sql, params))[0];

/** Run fn(conn) inside a transaction. */
async function tx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = { pool, query, tx };
