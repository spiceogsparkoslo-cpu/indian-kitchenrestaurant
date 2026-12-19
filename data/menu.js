// Menu for Indian Kitchen & Bar – from the restaurant's MENY (December 2026).
// Loaded into MySQL by `npm run db:seed` when the menu_items table is empty
// (or `npm run db:seed -- --reset-menu` to replace the menu in the database with this file).
// After seeding, the menu is managed from the admin panel – this file is only the starting point.
// Allergens: G=Gluten/hvete, N=Cashewnøtter, E=Egg, L=Melk/laktose, ML=Mandel, SE=Sennep, SK=Skalldyr, S=Soya
// opt = customer chooses spice level + allergies (all main dishes are served with rice)

const categories = [
  { name: 'Forretter', name_en: 'Starters', note: '', note_en: '' },
  { name: 'Suppe', name_en: 'Soup', note: '', note_en: '' },
  { name: 'Barnemeny', name_en: 'Children\'s menu', note: '', note_en: '' },
  { name: 'Gryteretter', name_en: 'Curries', note: 'Velg kylling (Kr 269,-) eller lam (Kr 289,-). Serveres med ris.', note_en: 'Choose chicken (NOK 269) or lamb (NOK 289). Served with rice.' },
  { name: 'Sjømat gryte', name_en: 'Seafood curry', note: 'Serveres med ris.', note_en: 'Served with rice.' },
  { name: 'Grillet retter', name_en: 'Grill dishes', note: 'Serveres med varm saus (L/G), ris og salat. Velg styrke på sausen.', note_en: 'Served with hot sauce (L/G), rice and salad. Choose the strength of the sauce.' },
  { name: 'Vegetar gryte', name_en: 'Vegetable curry', note: 'Serveres med ris.', note_en: 'Served with rice.' },
  { name: 'Nanbrød', name_en: 'Naan bread', note: 'Alle nanbrød inneholder gluten og laktose.', note_en: 'All naan bread contains gluten and lactose.' },
  { name: 'Tilbehør', name_en: 'Sides', note: '', note_en: '' },
  { name: 'Drikke', name_en: 'Drinks', note: '', note_en: '' },
  { name: 'Varme drikker', name_en: 'Hot drinks', note: '', note_en: '' },
  { name: 'Dessert', name_en: 'Dessert', note: '', note_en: '' },
];

const items = [];
const add = (cat, o) => items.push({ cat, code: '', variant: '', allergens: '', desc: '', opt: false, ...o });
// [code, name, allergens, price, description]
const list = (cat, rows, opt = false) => rows.forEach(([code, name, allergens, price, desc = '']) => add(cat, { code, name, allergens, price, desc, opt }));

// Forretter
list('Forretter', [
  ['1', 'Onion Ring', '', 119, 'Løkringer panert i kikertmel, rismel og krydder, frityrstekt i wok.'],
  ['2', 'Samosa', 'G', 109, 'Grønnsaker, løk, poteter og krydder rullet i flatt deigark av mel.'],
  ['3', 'Prawn Pakoda', '', 119, 'Krydrede reker med urter, panert i kikertmel, rismel og krydder, stekt i wok.'],
  ['4', 'Chicken Pakoda', '', 119, 'Innbakte kyllingbiter, panert i kikertmel med urter og krydder.'],
]);

// Suppe
list('Suppe', [
  ['1', 'Chicken Soup', 'L/G', 135, 'Små kyllingbiter i kyllingkraft med krydder og fløte.'],
  ['2', 'Linsesuppe', 'L', 125, 'Deilig linsesuppe fra Sør-India laget av gule linser, urter, milde indiske krydder og krem.'],
]);

// Barnemeny
list('Barnemeny', [
  ['1', 'Pølse og pommes frites', '', 135, 'Sausage and French fries.'],
  ['2', 'Hamburger med pommes frites', '', 159],
  ['3', 'Pommes frites', '', 79, 'French fries.'],
]);

// Gryteretter – every sauce with chicken (K, Kr 269) or lamb (L, Kr 289). No. 13 is not on the menu.
[
  [1, 'Tikka Masala', '', 'Stekte kjøttbiter med urter, løk, paprika, tomatsaus, krydder og fløte.'],
  [2, 'Mushroom', 'L', 'Stekte kjøttbiter kokt med sopp, krydder, urter, cashewnøttpuré-saus og fløte.'],
  [3, 'Saus 11', 'L/N', 'Stekte kjøttbiter kokt med en eksotisk kombinasjon av krydder, saus, blanding av kokos, cashewnøttpuré og fløte.'],
  [4, 'Bhuna', '', 'Stekte kjøttbiter kokt sammen med urter, løk, tomat, saus og krydder.'],
  [5, 'Mango', 'L/N', 'Stekte kjøttbiter kokt med urter, krydder, mangokjøtt, cashewnøttpuré-saus og fløte.'],
  [6, 'Butter', 'L/N', 'Stekte kjøttbiter med spesiell cashewnøttpuré, urte-tomatsaus, krydder og fløte.'],
  [7, 'Palak', '', 'Stekt kjøtt kokt med spinat, urtesaus, krydder og fløte.'],
  [8, 'Korma', 'L/N', 'Stekte kjøttbiter kokt i saus med cashewnøttpuré og fløte.'],
  [9, 'Vindaloo', 'L', 'Stekte kjøttbiter kokt i en spesiell type saus med urter og krydder fra Goa i India.'],
  [10, 'Jalfrezi', 'L', 'Stekte kjøttbiter kokt med løk, paprika, urter, krydder, tomatsaus og fløte.'],
  [11, 'Madras', 'L', 'Stekte kjøttbiter kokt med urter, løk, tomat og krydder i en kokosbasert saus fra Sør-India.'],
  [12, 'Garlic Butter', 'L/G', 'Stekte kjøttbiter kokt med hakket hvitløk, løk, paprika og fløte-krydder-basert saus.'],
  [14, 'Achari Masala', 'L', 'Stekte kjøttbiter kokt i spesiell karri-masala-yoghurtsaus med tradisjonelle hjemmelagde achari-krydder.'],
  [15, 'Kolhapuri', 'SE', 'Stekte kjøttbiter kokt med urter og eksotiske krydder fra Kolhapur.'],
  [16, 'Sabzi', '', 'Stekte kjøttbiter kokt sammen med grønnsaker i karrisaus, urter og krydder.'],
  [17, 'Kadai', '', 'Stekt og kokt kjøtt med løk, paprika, urter, krydder og indisk tomatsaus.'],
  [18, 'Rogan Josh', '', 'Kjøttbiter stekt og kokt med urter, krydder, tomatpuré og spesiell kashmiri rød chili.'],
  [19, 'Do Pyaza', '', 'Stekte kjøttbiter tilberedt med urter, krydder og tykk saus.'],
  [20, 'Xacuti', '', 'Tradisjonell karrirett fra Goa i India med kokos, krydderblanding og tamarind.'],
].forEach(([n, name, allergens, desc]) => {
  add('Gryteretter', { code: 'K' + n, name, variant: 'Kylling', allergens, price: 269, desc, opt: true });
  add('Gryteretter', { code: 'L' + n, name, variant: 'Lam', allergens, price: 289, desc, opt: true });
});

// Sjømat gryte
list('Sjømat gryte', [
  ['S1', 'Prawn Curry', 'SK', 259, 'Reker kokt med urter, masala-karrisaus og krydder.'],
  ['S2', 'Fish Curry', '', 259, 'Fisk kokt med urter og masala-karrisaus.'],
  ['S3', 'Fish Masala', 'S', 259, 'Fisk kokt med grønn og rød paprika og løk, stekt med eksotisk bangla-karri.'],
  ['S4', 'Chilli Garlic Prawn', 'L/G', 259, 'Reker stekt med chili, hakket hvitløk, løk, paprika og en fløte- og krydderbasert saus.'],
], true);

// Grillet retter
list('Grillet retter', [
  ['G1', 'Chicken Tikka', 'L/E', 299, 'Kyllingbiter marinert i en krydret yoghurtblanding og grillet.'],
  ['G2', 'Garlic Chicken (Haryali)', 'L', 299, 'Kyllingbiter marinert i puré av urter, hvitløk, ingefær, grønn chili, krydder og tykk yoghurt.'],
  ['G3', 'Malai Chicken', 'L/N', 299, 'Kyllingbiter marinert i aromatiske krydder, litt urter, pisket krem og kremost, grillet.'],
  ['G4', 'Achari Chicken', 'L/SE', 299, 'Benfri kylling marinert i yoghurt, urter og spesielle achari-krydder.'],
  ['G5', 'Lamb Tikka', 'L', 349, 'Mørt lam marinert i en krydret urte- og yoghurtblanding og grillet.'],
  ['G6', 'Mixed Grill', 'L', 349, 'Blanding av alle grillede retter.'],
], true);

// Vegetar gryte
list('Vegetar gryte', [
  ['V1', 'Mixed Vegetable Curry', '', 239, 'Blandede grønnsaker kokt med urter, krydder og karrisaus.'],
  ['V2', 'Miloni Tarkari', 'L', 239, 'Blandede grønnsaker kokt med urter, krydder, spinatkarrisaus på Bombay-vis og krem.'],
  ['V3', 'Dal Makhani', 'L', 239, 'Hel urad dal, røde kidneybønner og chana dal, langtidskokt og blandet med urter, krydder, tomat-smørsaus og krem.'],
  ['V4', 'Chana Masala', '', 239, 'Kokte kikerter i karrisaus med løk, tomat, urter og krydder.'],
  ['V5', 'Vegetable Korma', 'L/N', 239, 'Blandede grønnsaker tilberedt i en fyldig karri-cashewnøttsaus og fløte.'],
  ['V6', 'Palak Paneer', 'L', 249, 'Indisk cottage cheese i spinatkarrisaus med fløte.'],
  ['V7', 'Chana Paneer', 'L', 249, 'Kokte kikerter og indisk cottage cheese i krydret karrisaus.'],
  ['V8', 'Mutter Paneer', 'N/L', 249, 'Grønne erter og cottage cheese i krydret karrisaus med cashewnøttpuré og fløte.'],
  ['V9', 'Paneer Makhani', 'N/L', 249, 'Cottage cheese med spesiell cashewnøttpuré, tomatsaus, krydder og krem.'],
], true);

// Nanbrød – all naan dough contains gluten and lactose
list('Nanbrød', [
  ['1', 'Nan', 'G/L', 45],
  ['2', 'Garlic Nan', 'G/L', 55],
  ['3', 'Koriander Nan', 'G/L', 55],
  ['4', 'Chilli Garlic Nan', 'G/L', 59],
  ['5', 'Cheese Nan', 'G/L', 75],
  ['6', 'Nøtter Nan', 'G/L/N/ML', 85, 'Cashewnøtter, rosiner, kokos, mandler, smør og sukker.'],
]);

// Tilbehør
list('Tilbehør', [
  ['1', 'Green Salad', '', 75],
  ['2', 'Mango Chutney', '', 30],
  ['3', 'Tamarind Chutney', '', 30],
  ['4', 'Mint Chutney', 'L', 30],
  ['5', 'Achar (Pickle)', 'SE', 30],
  ['6', 'Papad', '', 35],
  ['7', 'Ris', '', 49],
  ['8', 'Raita', 'L', 59, 'Perfekt kombinasjon med krydret mat. Yoghurtdipp med agurk, løk, tomat og krydder.'],
]);

// Drikke
['Cola', 'Cola Zero', 'Solo', 'Sprite', 'Eplemost', 'Pepsi Max', 'Mineralvann']
  .forEach((variant) => add('Drikke', { name: 'Mineralvann / Brus', variant, price: 59 }));
list('Drikke', [
  ['', 'Mango Lassi', '', 65, 'Mangokjøtt og yoghurt – passer godt til maten.'],
  ['', 'Alkoholfri øl', '', 65],
]);

// Varme drikker
list('Varme drikker', [
  ['', 'Kaffe', '', 59],
  ['', 'Te', '', 59],
  ['', 'Cappuccino', '', 69],
  ['', 'Espresso', '', 59],
  ['', 'Indisk Chai', '', 79, 'Indisk chai laget med aromatiske krydder og frisk ingefær, med melk.'],
]);

// Dessert
list('Dessert', [
  ['D1', 'Gulab Jamun med vaniljeis', 'L/G', 145, 'Kuler av melkepulver, frityrstekt og dyppet i sukkersirup.'],
  ['D2', 'Kulfi', 'N/L', 125, 'Hjemmelaget indisk pistasjis. Melk, krem, pistasj og nøtter.'],
  ['D3', 'Eplekake', 'G/L', 145, 'Varm eplekake med vaniljeis.'],
  ['D4', 'Oreo Dream Cake', 'G/L', 155, 'Lag av mørk sjokolade.'],
  ['D5', 'Crème Brûlée', 'L/E', 155, 'Krem og eggeplomme.'],
  ['D6', 'Sjokoladefondant', 'L/G/E', 155, 'Sjokoladefondant med vaniljeis.'],
]);

module.exports = { categories, items };
