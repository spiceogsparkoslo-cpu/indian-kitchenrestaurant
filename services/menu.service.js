const { query } = require('../db/pool');
const { ALLERGEN_CODES } = require('../config/options');
const { bad, clean, toInt } = require('../utils/http');

/** Public menu: available items only, in category + item order. */
async function publicMenu() {
  const categories = await query('SELECT id, name, name_en, note, note_en FROM categories ORDER BY sort_order, id');
  const items = await query(
    `SELECT m.id, m.code, c.name AS cat, m.name, m.variant, m.allergens, m.price, COALESCE(m.description, '') AS \`desc\`,
            COALESCE(m.description_en, '') AS desc_en, COALESCE(m.image_url, '') AS img,
            m.requires_options = 1 AS opt
       FROM menu_items m JOIN categories c ON c.id = m.category_id
      WHERE m.is_available = 1
      ORDER BY c.sort_order, c.id, m.sort_order, m.id`);
  return { categories, items: items.map((i) => ({ ...i, opt: Boolean(i.opt) })) };
}

/** Normalise 'l / n' -> 'L/N' and reject unknown allergen codes. */
function normaliseAllergens(v) {
  const codes = clean(v, 60).toUpperCase().split(/[\s/\\,]+/).filter(Boolean);
  const unknown = codes.filter((c) => !ALLERGEN_CODES[c]);
  if (unknown.length) throw bad(`Ukjent allergenkode: ${unknown.join(', ')}. Bruk ${Object.keys(ALLERGEN_CODES).join(', ')}`);
  return [...new Set(codes)].join('/');
}

/** Validate an admin menu item form. */
function itemInput(b) {
  const v = {
    category_id: toInt(b.category_id),
    code: clean(b.code, 20),
    name: clean(b.name, 150),
    variant: clean(b.variant, 60),
    allergens: normaliseAllergens(b.allergens),
    price: toInt(b.price),
    description: clean(b.description, 1000) || null,
    description_en: clean(b.description_en, 1000) || null,
    image_url: clean(b.image_url, 500) || null,
    requires_options: b.requires_options ? 1 : 0,
    is_available: b.is_available === undefined || b.is_available ? 1 : 0,
    sort_order: Number.isInteger(toInt(b.sort_order)) ? toInt(b.sort_order) : 0,
  };
  if (!Number.isInteger(v.category_id)) throw bad('Velg kategori');
  if (!v.name) throw bad('Navn mangler');
  if (v.image_url && !/^(https:\/\/|\/)[^\s"'<>()\\]+$/.test(v.image_url)) throw bad('Bilde-URL må starte med https:// eller /');
  if (!Number.isInteger(v.price) || v.price < 0 || v.price > 100000) throw bad('Pris må være et heltall i kroner');
  return v;
}

function categoryInput(b) {
  const v = { name: clean(b.name, 100), name_en: clean(b.name_en, 100), note: clean(b.note, 255), note_en: clean(b.note_en, 255), sort_order: Number.isInteger(toInt(b.sort_order)) ? toInt(b.sort_order) : 0 };
  if (!v.name) throw bad('Kategorinavn mangler');
  return v;
}

module.exports = { publicMenu, itemInput, categoryInput };
