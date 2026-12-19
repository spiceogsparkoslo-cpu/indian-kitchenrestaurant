// Pictures that ship with the website (files in frontend/public/assets/images, served as /assets/images/…).
// `npm run db:seed` adds every picture in that folder that isn't in the gallery yet, so a new picture only
// needs to be copied into the folder and the seed run again. After that they are managed in Admin → Galleri
// (caption, order, hide/show). Deleting one there removes it from the gallery but keeps the file in the project
// (running the seed again would add it back – hide it instead, or add the file name to `skip` below).
const fs = require('fs');
const path = require('path');

// Source folder while developing; the built website (frontend/dist) in a release, where public/ isn't shipped.
const IMAGES_DIR = [
  path.join(__dirname, '../../../frontend/public/assets/images'),
  path.join(__dirname, '../../../frontend/dist/indian-kitchen/browser/assets/images'),
].find((d) => fs.existsSync(d));

/** Pictures with a hand-written caption, shown first and in this order. */
const featured = [
  { file: 'velkommen-mjondalen.jpg', caption: 'Velkommen til Indisk i Mjøndalen' },
  { file: 'gjester-restauranten.jpg', caption: 'Gjester i restauranten' },
  { file: 'kyllinggryte-tilbud.jpg', caption: 'Kyllinggryter – tilbud 25 % rabatt kl. 15–17' },
  { file: 'logo.png', caption: 'Indian Kitchen & Bar – god mat, godt humør' },
];

/** Files in the folder that should not be shown (exact duplicates of another picture). */
const skip = new Set(['1657488708040.jpg']); // same photo as 1657488650122.jpg

/** "Achari Masala Saus.jpg" -> "Achari Masala Saus"; camera-numbered files get a general caption. */
function captionFor(file) {
  const base = path.parse(file).name;
  return /^\d+$/.test(base) ? 'Fra kjøkkenet vårt' : base.replace(/[_-]+/g, ' ').trim();
}

// Spaces etc. are URL-encoded ("Bhuna Saus.jpg" -> "Bhuna%20Saus.jpg")
const url = (file) => '/assets/images/' + encodeURIComponent(file);

function list() {
  const items = featured.map((f) => ({ url: url(f.file), caption: f.caption }));
  let files = [];
  try {
    files = fs.readdirSync(IMAGES_DIR).filter((f) => /\.(jpe?g|png|webp|gif)$/i.test(f));
  } catch { /* frontend folder not next to the backend (e.g. on a server) – only the featured list is used */ }
  const named = files.filter((f) => !/^\d+\./.test(f)).sort((a, b) => a.localeCompare(b, 'nb'));
  const numbered = files.filter((f) => /^\d+\./.test(f)).sort();
  for (const f of [...named, ...numbered]) {
    if (skip.has(f) || featured.some((x) => x.file === f)) continue;
    items.push({ url: url(f), caption: captionFor(f) });
  }
  return items;
}

module.exports = list();
