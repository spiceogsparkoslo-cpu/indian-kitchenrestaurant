// Seeds the menu (only when the menu is empty) and the first admin user (from ADMIN_EMAIL / ADMIN_PASSWORD).
// Usage: npm run db:seed            – safe, never overwrites
//        npm run db:seed -- --reset-menu   – deletes ALL categories/menu items and reloads data/menu.js
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { pool, tx } = require('./pool');
const menu = require('../data/menu');

const reset = process.argv.includes('--reset-menu');

(async () => {
  await tx(async (c) => {
    if (reset) {
      await c.query('DELETE FROM menu_items');
      await c.query('DELETE FROM categories');
      console.log('Menu cleared.');
    }
    const [[{ n }]] = await c.query('SELECT COUNT(*) AS n FROM menu_items');
    if (n > 0) {
      console.log(`Menu already has ${n} items – skipped (use --reset-menu to reload).`);
    } else {
      const catIds = {};
      for (const [i, cat] of menu.categories.entries()) {
        const [r] = await c.query(
          `INSERT INTO categories (name, name_en, note, note_en, sort_order) VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE name_en = VALUES(name_en), note = VALUES(note), note_en = VALUES(note_en), sort_order = VALUES(sort_order), id = LAST_INSERT_ID(id)`,
          [cat.name, cat.name_en || '', cat.note, cat.note_en || '', (i + 1) * 10]);
        catIds[cat.name] = r.insertId;
      }
      const rows = menu.items.map((it, i) => [catIds[it.cat], it.code, it.name, it.variant, it.allergens, it.price, it.desc || null, it.opt ? 1 : 0, (i + 1) * 10]);
      if (rows.length) {
        await c.query('INSERT INTO menu_items (category_id, code, name, variant, allergens, price, description, requires_options, sort_order) VALUES ?', [rows]);
      }
      console.log(`Inserted ${menu.categories.length} categories and ${rows.length} menu items.`);
    }

    // Gallery pictures shipped with the website – add the ones that aren't there yet
    let added = 0;
    for (const g of require('../data/gallery')) {
      const [[exists]] = await c.query('SELECT id FROM gallery_items WHERE url = ?', [g.url]);
      if (exists) continue;
      const [[{ next }]] = await c.query('SELECT COALESCE(MAX(sort_order), 0) + 10 AS next FROM gallery_items');
      await c.query('INSERT INTO gallery_items (type, url, is_upload, caption, sort_order) VALUES (?, ?, 0, ?, ?)', ['image', g.url, g.caption, next]);
      added++;
    }
    console.log(added ? `Added ${added} pictures to the gallery.` : 'Gallery pictures already added.');

    const { email, password, name } = env.seedAdmin;
    if (!email || !password) {
      console.log('ADMIN_EMAIL / ADMIN_PASSWORD not set – no admin created.');
    } else {
      const [[exists]] = await c.query('SELECT id FROM admins WHERE email = ?', [email.toLowerCase()]);
      if (exists) console.log(`Admin ${email} already exists.`);
      else {
        if (password.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters');
        await c.query('INSERT INTO admins (email, password_hash, name) VALUES (?, ?, ?)', [email.toLowerCase(), await bcrypt.hash(password, env.auth.bcryptRounds), name]);
        console.log(`Admin ${email} created. You can remove ADMIN_PASSWORD from .env now.`);
      }
    }
  });
  await pool.end();
})().catch(async (e) => {
  console.error('db:seed failed:', e.message);
  await pool.end().catch(() => {});
  process.exit(1);
});
