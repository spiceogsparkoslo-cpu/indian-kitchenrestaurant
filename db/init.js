// Creates the database (if missing) and all tables. Safe to run more than once.
// Usage: npm run db:init
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../config/env');

(async () => {
  const { database, ...conn } = env.db;
  const c = await mysql.createConnection({ ...conn, multipleStatements: true, charset: 'utf8mb4' });
  try {
    await c.query(`CREATE DATABASE IF NOT EXISTS ${mysql.escapeId(database)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await c.query(`USE ${mysql.escapeId(database)}`);
    await c.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    // Upgrades for databases created by an earlier version
    const addColumn = async (table, column, ddl) => {
      const [[{ n }]] = await c.query(
        'SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?', [database, table, column]);
      if (!n) { await c.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`); console.log(`Added ${table}.${column}`); }
    };
    await addColumn('menu_items', 'image_url', 'VARCHAR(500) NULL AFTER description');
    await addColumn('menu_items', 'description_en', 'TEXT NULL AFTER description');
    await addColumn('categories', 'name_en', "VARCHAR(100) NOT NULL DEFAULT '' AFTER name");
    await addColumn('categories', 'note_en', "VARCHAR(255) NOT NULL DEFAULT '' AFTER note");
    await addColumn('users', 'phone', 'VARCHAR(30) NULL AFTER email');
    await addColumn('users', 'password_hash', 'VARCHAR(100) NULL AFTER phone');
    console.log(`Database "${database}" is ready.`);
  } finally {
    await c.end();
  }
})().catch((e) => {
  console.error('db:init failed:', e.message);
  process.exit(1);
});
