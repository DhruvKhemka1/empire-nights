// Ground-floor frontages. What kind of business stands where comes from the real map; every name is invented.
import { picture } from './art.js';
import * as THREE from 'three';
import { lit, U } from './light.js';
import { hash } from './core.js';

export const NAMES = {
  pizza: ['CORNER SLICE', 'NONNA\u2019S OVEN', 'HOT PIE NYC', 'BRICK & BASIL', 'DOLLAR FOLD'], deli: ['LUCKY STAR DELI', 'GOOD MORNING DELI', 'A&J GOURMET', 'STOOP DELI GROCERY', 'ALL NIGHT DELI', '3 BROTHERS GROCERY'],
  restaurant: ['THE COPPER LADLE', 'MARGUERITE', 'OSTERIA VENTO', 'HARLOW & FINCH', 'SAFFRON HOUSE', 'TAVERNA LIDO', 'LITTLE ANCHOR', 'THE LONG TABLE'], cafe: ['DAYBREAK COFFEE', 'SECOND CUP CLUB', 'PAPER CRANE CAFE', 'NINE BAR', 'THE MORNING SHIFT'],
  bar: ['THE BRASS RAIL', 'O\u2019DOWD\u2019S', 'BLUE HOUR', 'THE LAST FERRY', 'VELVET ROOM', 'NIGHT OWL'], bank: ['FIVE POINTS BANK', 'HUDSON SAVINGS', 'EAST RIVER TRUST'], pharmacy: ['CITYWELL PHARMACY', 'AVENUE DRUGS', 'BLOCK PHARMACY'],
  fashion: ['NORTH & NINTH', 'THREADBARE', 'ATELIER VOSS', 'SOLE THEORY', 'HALCYON', 'DRY GOODS CO.', 'MODE 212'], beauty: ['POLISHED NAILS', 'SHEAR LUCK', 'BLUSH & BONE', 'KINGS BARBER', 'LOTUS SPA'], jewelry: ['GOLDEN CARAT', 'SILVERLINE', 'DIAMOND ROW'],
  market: ['GREENLEAF MARKET', 'FRESHWAY', 'UNION FOODS', 'THE PRODUCE CO.'], liquor: ['BOTTLE & CORK', 'HUDSON WINES', 'CELLAR DOOR WINE'], laundry: ['BUBBLES LAUNDROMAT', 'PRESS & FOLD', 'SPOTLESS CLEANERS'], hotel: ['HOTEL AURELIA', 'THE ALDER HOTEL', 'HOTEL CASSIDY', 'THE LANTERN'],
  theatre: ['THE ORPHEON', 'ROYALE THEATRE', 'THE MARLOWE', 'STARLIGHT'], gym: ['IRON WORKS GYM', 'PULSE FITNESS', 'STUDIO FORM'], bakery: ['RISE BAKERY', 'SUGAR HILL', 'BAGEL FOUNDRY', 'THE SCOOP'], phones: ['PHONE DOCTOR', 'BYTE REPAIR', 'WIRED UP'],
  gallery: ['ROOM NINE', 'GALLERY ODD', 'ARCHIVE'], gifts: ['POSTCARD ALLEY', 'NEWS & SMOKES', 'BIG CITY GIFTS', 'LUCKY NEWS'], books: ['DOG-EARED BOOKS', 'COPY THAT', 'THE MARGIN'], clinic: ['CITY DENTAL', 'CLEAR VISION', 'WALK-IN CLINIC'], garage: ['PARK HERE', 'PARKING'],
  lobby: ['', ''], home: ['LAMP & LOOM', 'THE FURNISHED ROOM', 'OAK STREET HOME'], vacant: ['FOR LEASE', 'RETAIL FOR LEASE'], hardware: ['UPTOWN HARDWARE', 'NUTS & BOLTS', 'SPOKE CYCLES'], florist: ['WILD STEM', 'PETAL PUSHERS', 'PAWS & CO.'],
  asian: ['LUCKY DUMPLING', 'RAMEN YARD', 'SEOUL TABLE', 'JADE GARDEN', 'GOLDEN WOK', 'SUSHI KO'], mexican: ['TAQUERIA LUZ', 'EL COMALITO', 'AZUL TACOS'], burger: ['STACK BURGER', 'SMASH HOUSE', 'WING & PICKLE', 'HALAL PLATTER'], office: ['TAX & NOTARY', 'REALTY GROUP', 'TRAVEL AGENCY'],
};
const STYLE = { // sign background, text, font family index, awning colours
  pizza: ['#b3261e', '#fff3d6', 0], deli: ['#0f6b3a', '#ffe14d', 0], restaurant: ['#1d1d1f', '#e7d3a1', 1], cafe: ['#2f3b36', '#f1ead9', 2], bar: ['#101418', '#ff6b4a', 1], bank: ['#12325c', '#ffffff', 2], pharmacy: ['#c4231f', '#ffffff', 0], fashion: ['#e9e6df', '#17181a', 2], beauty: ['#d978a5', '#ffffff', 1], jewelry: ['#151515', '#e2c15b', 1],
  market: ['#2f7d32', '#ffffff', 0], liquor: ['#4b1020', '#f2d9a8', 1], laundry: ['#1565c0', '#ffffff', 0], hotel: ['#191512', '#e8c987', 1], theatre: ['#7c0f14', '#ffd77a', 1], gym: ['#111', '#d6ff3d', 0], bakery: ['#f3e3c7', '#7a3b1b', 1], phones: ['#f2c200', '#141414', 0], gallery: ['#f5f5f2', '#111', 2], gifts: ['#d32f2f', '#ffffff', 0], books: ['#20445a', '#f7e9c8', 1],
  clinic: ['#e8f1f4', '#15607a', 2], garage: ['#1746a2', '#ffffff', 0], lobby: ['#2a2725', '#d8cdb8', 2], home: ['#3e3a35', '#efe6d5', 2], vacant: ['#e9e9e6', '#b71c1c', 0], hardware: ['#e65100', '#ffffff', 0], florist: ['#35523b', '#f6d8e2', 1], asian: ['#8c1412', '#ffd86b', 0], mexican: ['#00796b', '#ffe082', 0], burger: ['#ef6c00', '#fff8e1', 0], office: ['#37474f', '#ffffff', 2],
};
const FONT = ['900 58px "Arial Narrow", "Helvetica Neue", Arial, sans-serif', '700 54px Georgia, "Times New Roman", serif', '600 50px "Avenir Next", "Helvetica Neue", Arial, sans-serif'];

/** All shop signs in one picture: 4 columns by 32 rows. */
export function signAtlas(cats) { const start = []; let i = 0; for (const k of cats) { const n = (NAMES[k] || ['SHOP']).length; start.push([i, n]); i += n; } return { t: picture('signs', () => drawSigns(cats).t), start }; }
function drawSigns(cats) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 3072; const g = c.getContext('2d'); const start = []; let i = 0; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const k of cats) { const L = NAMES[k] || ['SHOP']; start.push([i, L.length]); for (const n of L) { const x = i % 4 * 512, y = (i >> 2) * 96, [bg, fg, f] = STYLE[k] || STYLE.office; g.fillStyle = bg; g.fillRect(x, y, 512, 96); const gr = g.createLinearGradient(0, y, 0, y + 96); gr.addColorStop(0, 'rgba(255,255,255,.10)'); gr.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = gr; g.fillRect(x, y, 512, 96); g.strokeStyle = fg; g.globalAlpha = .5; g.lineWidth = 3; g.strokeRect(x + 7, y + 7, 498, 82); g.globalAlpha = 1; g.fillStyle = fg; g.font = FONT[f]; const w = g.measureText(n).width; g.save(); g.translate(x + 256, y + 51); g.scale(Math.min(1, 460 / w), 1); g.fillText(n, 0, 0); g.restore(); i++; } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return { t, start };
}

/** Painted interiors, one per kind of business: 6 x 6 cells of 256 px. */
export function roomAtlas(cats) { const t = picture('rooms', () => drawRooms(cats)); t.anisotropy = 4; return t; }
function drawRooms(cats) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N * 6; const g = c.getContext('2d'); let s = 7; const R = (a = 1, b) => { s = (s * 16807) % 2147483647; const r = s / 2147483647; return b === undefined ? r * a : a + r * (b - a); }; const P = (a) => a[Math.floor(R(a.length))]; const F = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const goods = ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#2980b9', '#8e44ad', '#ecf0f1', '#d35400', '#16a085', '#7f5539', '#e5989b'];
  const wall = (a, b) => { const q = g.createLinearGradient(0, 0, 0, N); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, N, N); };
  const shelves = (rows, y0, h, col, pal, w0 = 5, w1 = 14) => { for (let r = 0; r < rows; r++) { const y = y0 + r * h; F('rgba(0,0,0,.25)', 8, y, 240, h - 4); for (let x = 10; x < 244;) { const w = R(w0, w1), q = R(.5, .92) * (h - 6); F(P(pal), x, y + h - 5 - q, w - 1.5, q); x += w; } F(col, 6, y + h - 5, 244, 4); } };
  const counter = (col, top, y = 176) => { F(col, 14, y, 228, 80); F(top, 10, y - 7, 236, 9); };
  const lamps = (n, y, col = '#ffe2a8') => { for (let i = 0; i < n; i++) { const x = (i + .5) * N / n; F('#222', x - 1, 0, 2, y); g.fillStyle = col; g.beginPath(); g.arc(x, y + 6, 9, 0, 7); g.fill(); } };
  const tables = () => { for (let i = 0; i < 4; i++) { const x = 34 + i * 62; F('#5b3a24', x - 20, 196, 42, 5); F('#3a2417', x - 2, 201, 4, 46); F('#7a4a2b', x - 32, 186, 6, 60); F('#7a4a2b', x + 27, 186, 6, 60); F('#f4efe2', x - 8, 190, 8, 6); } };
  let crowd = null; const people = (n) => { // customers: cut-outs of the real street characters, kept apart from one another
    for (let i = 0; i < n; i++) { const k = 1 + Math.floor(R(15)), x = 22 + (i + R(.15, .85)) * 212 / n, h = R(122, 132); if (!crowd) continue; g.fillStyle = 'rgba(0,0,0,.30)'; g.beginPath(); g.ellipse(x, 250, 17, 4, 0, 0, 7); g.fill(); g.drawImage(crowd, k * 128, 0, 128, 256, x - 23, 252 - h, 46, h); }
  };
  const D = {
    pizza() { wall('#e9d8b8', '#b98d5a'); F('#a5281f', 0, 0, N, 26); F('#7a3b24', 70, 60, 116, 78); g.fillStyle = '#ff9a3c'; g.beginPath(); g.arc(128, 128, 30, Math.PI, 0); g.fill(); F('#f7f1e1', 12, 40, 50, 66); F('#222', 18, 48, 38, 3); F('#222', 18, 58, 34, 3); F('#222', 18, 68, 36, 3); counter('#8d1f18', '#d9dcdd'); for (let i = 0; i < 5; i++) { g.fillStyle = '#e8b23f'; g.beginPath(); g.ellipse(38 + i * 45, 166, 19, 6, 0, 0, 7); g.fill(); g.fillStyle = '#b8321f'; g.beginPath(); g.ellipse(38 + i * 45, 165, 14, 4, 0, 0, 7); g.fill(); } people(3); },
    deli() { wall('#e8efe4', '#b7c2ae'); shelves(4, 14, 34, '#c9ced0', goods); counter('#5d6b61', '#e0e3e4'); F('#1b2a32', 150, 70, 90, 86); shelves(0, 0, 0, '', []); for (let r = 0; r < 3; r++) for (let x = 154; x < 236; x += 7) F(P(['#d32f2f', '#1976d2', '#388e3c', '#fbc02d', '#f5f5f5']), x, 76 + r * 27, 5, 20); people(2); },
    restaurant() { wall('#6b4a34', '#3b281c'); F('#8a6a48', 0, 120, N, 5); for (let i = 0; i < 3; i++) { F('#d9c79a', 28 + i * 78, 44, 42, 52); F(P(['#6d7f73', '#8b5a44', '#4c5e74']), 32 + i * 78, 48, 34, 44); } lamps(4, 26); tables(); people(4); },
    cafe() { wall('#efe6d6', '#cbb898'); F('#2b2f2c', 60, 22, 136, 62); g.fillStyle = '#f5f1e6'; for (let i = 0; i < 5; i++) g.fillRect(72, 32 + i * 10, R(50, 100), 3); lamps(5, 18); counter('#7b5537', '#2c2c2c'); F('#b9bec1', 40, 138, 50, 30); F('#e9d6b4', 150, 148, 70, 22); people(3); },
    bar() { wall('#2a1a16', '#140d0b'); F('#4a2c1c', 20, 26, 216, 116); shelves(3, 32, 34, '#6d4427', ['#c98a2b', '#7d4a18', '#2f6b4a', '#d9c27a', '#8b1e1e', '#e9e2c9'], 5, 9); lamps(4, 12, '#ffb45e'); counter('#3a2114', '#7a4a26', 170); people(5); },
    bank() { wall('#dfe6ec', '#aebac6'); F('#16406f', 0, 30, N, 40); for (let i = 0; i < 4; i++) { F('#2b3e52', 22 + i * 58, 92, 40, 108); F('#7fd0ff', 28 + i * 58, 104, 28, 22); F('#cfd8dc', 28 + i * 58, 132, 28, 14); } },
    pharmacy() { wall('#f3f6f7', '#cfd9dc'); shelves(4, 26, 40, '#e4e7e8', ['#1e88e5', '#ffffff', '#e53935', '#43a047', '#fdd835', '#90caf9']); F('#c62828', 0, 0, N, 18); people(2); },
    fashion() { wall('#f1efea', '#cfcac1'); for (let r = 0; r < 2; r++) { F('#6d6d6d', 14, 40 + r * 96, 228, 3); for (let x = 18; x < 238; x += R(7, 12)) F(P(['#20242b', '#8a3b3b', '#c9b79c', '#38506b', '#e8e2d6', '#6c7a5f', '#b08d57']), x, 44 + r * 96, 8, R(52, 70)); } lamps(6, 8, '#fff4dc'); people(2); },
    beauty() { wall('#f7e6ec', '#d9b7c4'); for (let i = 0; i < 4; i++) { F('#fff', 18 + i * 60, 44, 40, 70); F('#b7cdd6', 21 + i * 60, 47, 34, 64); F('#2a2a2e', 22 + i * 60, 160, 34, 34); F('#8c8f92', 36 + i * 60, 194, 6, 40); } people(3); },
    jewelry() { wall('#2a2630', '#17141b'); for (let i = 0; i < 3; i++) { F('#3a3440', 14 + i * 78, 130, 70, 100); F('#fff3c9', 16 + i * 78, 132, 66, 30); for (let k = 0; k < 9; k++) F(P(['#ffd54f', '#fff', '#b3e5fc']), 20 + i * 78 + R(56), 138 + R(18), 3, 3); } lamps(6, 10, '#fff1cc'); people(1); },
    market() { wall('#eef3e8', '#b9c6a8'); shelves(3, 20, 36, '#ddd', goods); for (let i = 0; i < 6; i++) { F('#6d4c2f', 8 + i * 41, 176, 38, 60); for (let k = 0; k < 14; k++) { g.fillStyle = ['#d32f2f', '#f57c00', '#7cb342', '#fbc02d', '#6a1b9a', '#c0ca33'][i]; g.beginPath(); g.arc(13 + i * 41 + R(28), 172 - R(10), 5, 0, 7); g.fill(); } } people(2); },
    liquor() { wall('#5a3d2b', '#2f1f16'); shelves(5, 12, 38, '#8b5e3c', ['#3b1f2b', '#1f3b2b', '#7a5a1c', '#c9a24a', '#4a0f1a', '#dbe6d8'], 6, 10); people(1); },
    laundry() { wall('#e3f0f7', '#b4cbd8'); for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) { F('#f6f8f9', 8 + i * 49, 62 + r * 78, 45, 72); g.fillStyle = '#2b3a44'; g.beginPath(); g.arc(30 + i * 49, 102 + r * 78, 16, 0, 7); g.fill(); g.strokeStyle = '#a9b8c0'; g.lineWidth = 4; g.stroke(); } people(2); },
    gym() { wall('#2b2e33', '#17191c'); for (let i = 0; i < 4; i++) { F('#0d0e10', 20 + i * 60, 130, 34, 8); F('#3b3f45', 46 + i * 60, 80, 5, 90); F('#3b3f45', 16 + i * 60, 196, 44, 10); } F('#d6ff3d', 0, 50, N, 4); people(3); },
    bakery() { wall('#f8ead0', '#d8b98a'); shelves(3, 26, 38, '#a9743f', ['#c98a3b', '#e0a95a', '#8a5423', '#f0d8a8'], 12, 22); counter('#e9e2d4', '#fff'); people(2); },
    phones() { wall('#1f2a37', '#0f151c'); for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { F('#0a0a0a', 12 + i * 27, 26 + r * 32, 16, 27); F(P(['#4fc3f7', '#ff8a65', '#81c784', '#ba68c8']), 14 + i * 27, 29 + r * 32, 12, 20); } counter('#e0e0e0', '#fff'); people(1); },
    gallery() { wall('#f7f7f5', '#dededb'); for (let i = 0; i < 3; i++) { const x = 20 + i * 78, h = R(56, 90); F('#111', x - 2, 62 - 2, 60, h + 4); F(P(['#e4572e', '#17bebb', '#ffc914', '#2e282a', '#76b041']), x, 62, 56, h); F(P(['#fff', '#2e282a', '#e4572e']), x + R(28), 62 + R(30), 22, 22); } people(1); },
    books() { wall('#7a5a3c', '#4a3522'); shelves(5, 10, 44, '#5b3f26', ['#8b2e2e', '#2e4a6b', '#c7a252', '#3f5b3a', '#d9d0bd', '#5b3a6b'], 4, 8); people(1); },
    clinic() { wall('#eaf4f6', '#c3d8dd'); F('#1b7a92', 0, 118, N, 6); counter('#fff', '#b8ccd2', 168); for (let i = 0; i < 4; i++) F('#6f9aa6', 20 + i * 30, 206, 24, 30); people(1); },
    garage() { wall('#4a4c4e', '#242628'); for (let i = 0; i < 6; i++) F('#f2c200', i * 46, 230, 26, 8); F('#f2f2ee', 20, 40, 216, 8); F('#0d0e0f', 40, 120, 176, 120); F('#c0392b', 60, 170, 60, 34); F('#7f8c8d', 134, 166, 66, 38); },
    lobby() { wall('#cbb99a', '#8a7458'); F('#4e3d2c', 0, 0, 34, N); F('#4e3d2c', 222, 0, 34, N); F('#e8dcc2', 60, 40, 136, 80); F('#6d5137', 76, 178, 104, 52); F('#2b2018', 72, 172, 112, 8); g.fillStyle = '#4b6b43'; g.beginPath(); g.arc(46, 168, 20, 0, 7); g.arc(210, 168, 20, 0, 7); g.fill(); F('#b8893f', 100, 60, 26, 60); F('#b8893f', 130, 60, 26, 60); people(1); },
    home() { wall('#efe9dd', '#cbbfa9'); F('#5d6e63', 30, 170, 110, 44); F('#5d6e63', 30, 148, 110, 26); F('#8b5e3c', 160, 180, 60, 6); F('#8b5e3c', 164, 186, 4, 44); lamps(3, 40); F('#b7a98f', 170, 60, 50, 70); people(1); },
    vacant() { wall('#b9a98a', '#a08f70'); for (let i = 0; i < 9; i++) { g.save(); g.translate(R(N), R(N)); g.rotate(R(-.2, .2)); F(P(['#c9ba9a', '#b5a482', '#d3c6aa']), -40, -50, 80, 100); g.restore(); } },
    hardware() { wall('#d9d3c5', '#a49a86'); for (let r = 0; r < 5; r++) for (let i = 0; i < 11; i++) F(P(['#c0392b', '#f39c12', '#7f8c8d', '#2c3e50', '#d35400']), 12 + i * 22, 20 + r * 32, R(5, 14), R(14, 26)); counter('#7a4a2b', '#caa272'); people(1); },
    florist() { wall('#e6efe2', '#a9bfa0'); for (let i = 0; i < 90; i++) { g.fillStyle = P(['#e91e63', '#ffeb3b', '#ff7043', '#fff', '#ab47bc', '#ef5350']); g.beginPath(); g.arc(R(N), R(110, 215), R(4, 9), 0, 7); g.fill(); g.fillStyle = '#3f7d3a'; g.fillRect(R(N), R(120, 230), 3, 14); } people(1); },
    asian() { wall('#7c1a16', '#3f0e0c'); for (let i = 0; i < 5; i++) { g.fillStyle = '#e53926'; g.beginPath(); g.ellipse(28 + i * 50, 34, 16, 19, 0, 0, 7); g.fill(); F('#ffd54f', 20 + i * 50, 14, 16, 3); } F('#f4d9a0', 36, 78, 184, 34); tables(); people(4); },
    office() { wall('#dfe3e6', '#b4bcc2'); for (let i = 0; i < 3; i++) { F('#8d6e52', 14 + i * 80, 176, 66, 6); F('#20262b', 34 + i * 80, 146, 30, 24); F('#90caf9', 36 + i * 80, 148, 26, 18); F('#2f363c', 34 + i * 80, 190, 24, 40); } F('#fff', 30, 40, 80, 50); people(2); },
  };
  D.mexican = D.restaurant; D.burger = D.pizza; D.hotel = D.lobby; D.theatre = D.lobby; D.gifts = D.deli;
  const paint = () => { s = 7; cats.forEach((k, i) => { g.save(); g.translate(i % 6 * N, Math.floor(i / 6) * N); g.beginPath(); g.rect(0, 0, N, N); g.clip(); (D[k] || D.office)(); const q = g.createLinearGradient(0, 0, 0, N); q.addColorStop(0, 'rgba(255,240,210,.18)'); q.addColorStop(.6, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.30)'); g.fillStyle = q; g.fillRect(0, 0, N, N); g.restore(); }); };
  paint();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false;
  const im = new Image(); im.onload = () => { crowd = im; paint(); t.needsUpdate = true; }; im.src = 'assets/people/figures.webp'; return t;
}

// closing time per category, as [opens, closes] in hours; closes may run past midnight
const HOURS = { bar: [15, 28], deli: [0, 24], hotel: [0, 24], lobby: [0, 24], garage: [0, 24], theatre: [11, 24], restaurant: [11, 24], pizza: [10, 27], burger: [10, 27], asian: [11, 24], mexican: [11, 24], cafe: [6, 21], bakery: [6, 20], pharmacy: [7, 24], gym: [5, 23], liquor: [10, 23], market: [6, 24], gifts: [7, 24], bank: [8, 24], vacant: [0, 0] };

/** Frontage geometry: piers, glass, stall riser and a projecting fascia. x runs -.5..+.5 and is stretched to the shop's width. */
export function shopGeometry() {
  const p = [], n = [], o = [], id = [];
  const q = (a, b, c, d, nx, ny, nz, part) => { const k = p.length / 3; for (const v of [a, b, c, d]) { p.push(v[0], v[1], v[2]); o.push(v[3] || 0, part); n.push(nx, ny, nz); } id.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const box = (x0, o0, x1, o1, y0, y1, z0, z1, part, ends = true) => { q([x0, y0, z1, o0], [x1, y0, z1, o1], [x1, y1, z1, o1], [x0, y1, z1, o0], 0, 0, 1, part); q([x0, y1, z1, o0], [x1, y1, z1, o1], [x1, y1, z0, o1], [x0, y1, z0, o0], 0, 1, 0, part + 10); q([x0, y0, z0, o0], [x1, y0, z0, o1], [x1, y0, z1, o1], [x0, y0, z1, o0], 0, -1, 0, part + 10); if (ends) { q([x1, y0, z1, o1], [x1, y0, z0, o1], [x1, y1, z0, o1], [x1, y1, z1, o1], 1, 0, 0, part + 10); q([x0, y0, z0, o0], [x0, y0, z1, o0], [x0, y1, z1, o0], [x0, y1, z0, o0], -1, 0, 0, part + 10); } };
  q([-.5, 0, .05], [.5, 0, .05], [.5, 1, .05], [-.5, 1, .05], 0, 0, 1, 0);           // the glazed plane; y 0..1 is stretched to the glass height
  box(-.5, 0, -.5, .24, -1, 0, .02, .17, 1); box(.5, -.24, .5, 0, -1, 0, .02, .17, 1); // piers, y handled in the shader
  box(-.5, .02, .5, -.02, -2, 0, .02, .30, 2);                                         // fascia
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(o, 2)); g.setIndex(id); return g;
}

export function shopMaterial(cats, tSign, start, tRoom, tN) {
  const m = new THREE.MeshStandardMaterial({ roughness: .6 });
  const H = cats.map((c) => HOURS[c] || [9, 21]), i4 = (f) => cats.map((_, i) => f(i)).join(',');
  const col = cats.map((c) => new THREE.Color((STYLE[c] || STYLE.office)[0]));
  return lit(m, (s) => {
    Object.assign(s.uniforms, { tSign: { value: tSign }, tRoom: { value: tRoom }, tN: { value: tN }, uHour: U.uHour });
    s.vertexShader = `attribute vec2 aO; attribute vec4 aTint; varying vec3 vP; flat varying vec4 vI; flat varying float vPart; flat varying vec3 vNw; flat varying vec3 vTw; flat varying float vW;\n` + s.vertexShader.replace('#include <begin_vertex>', `
      float W = aTint.x, HH = min(aTint.w - 0.12, 4.35), sy = HH - 0.86; vPart = aO.y; vI = aTint; vW = W;
      vec3 transformed = vec3(position.x * W + aO.x, position.y, position.z); int pt = int(mod(aO.y, 10.0) + 0.5);
      if (pt == 0) transformed.y = position.y * sy; else if (pt == 1) transformed.y = position.y < -0.5 ? 0.0 : HH; else transformed.y = position.y < -1.0 ? sy : HH;
      vP = transformed; vNw = normalize(mat3(instanceMatrix) * normal); vTw = normalize(mat3(instanceMatrix) * vec3(1.0, 0.0, 0.0));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; flat varying vec4 vI; flat varying float vPart; flat varying vec3 vNw; flat varying vec3 vTw; flat varying float vW;
      uniform sampler2D tSign, tRoom, tN; uniform float uHour;
      const vec2 HR[${cats.length}] = vec2[](${i4((i) => `vec2(${H[i][0].toFixed(1)},${H[i][1].toFixed(1)})`)});
      const vec2 SG[${cats.length}] = vec2[](${i4((i) => `vec2(${start[i][0].toFixed(1)},${start[i][1].toFixed(1)})`)});
      const vec3 CC[${cats.length}] = vec3[](${i4((i) => `vec3(${col[i].r.toFixed(3)},${col[i].g.toFixed(3)},${col[i].b.toFixed(3)})`)});
      float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
      float line1(float d, float half_, float w) { return clamp((half_ - abs(d)) / max(w, 1e-4) + 0.5, 0.0, 1.0) * min(1.0, half_ * 2.0 / max(w, 1e-4)); }`)
      .replace('#include <color_fragment>', `
      float sR = 0.55, sG = 0.0; vec3 sE = vec3(0.0), sF = vec3(0.04);
      { int part = int(mod(vPart, 10.0) + 0.5); bool front = vPart < 9.5, down = vI.y > 50.0; int cat = int(vI.y - (down ? 64.0 : 0.0) + 0.5); float seed = vI.z, W = vW; bool door = vI.y < -0.5; if (door) cat = 23;
        vec2 hr = HR[cat]; float hh = uHour, op = (hh >= hr.x && hh < hr.y) || (hh + 24.0 < hr.y) ? 1.0 : 0.0; float shift = h1(seed * 7.0) * 1.2 - 0.6; if (hr.y - hr.x < 23.0 && hr.y > 0.0) op = (hh + shift >= hr.x && hh + shift < hr.y) || (hh + shift + 24.0 < hr.y) ? 1.0 : 0.0;
        if (down) op = 0.0; bool lobby = cat == 23 || cat == 13, vac = cat == 25; vec3 base = CC[cat]; float HH = min(vI.w - 0.12, 4.35), sy = HH - 0.86; vec4 nz = texture2D(tN, vec2(vP.x * 0.21 + seed * 9.0, vP.y * 0.23));
        vec3 frame = lobby ? mix(vec3(0.30, 0.24, 0.15), vec3(0.18), step(0.5, h1(seed * 3.0))) : h1(seed * 5.0) < 0.4 ? vec3(0.03, 0.032, 0.035) : h1(seed * 5.0) < 0.7 ? (seed >= 1.0 ? vec3(0.30, 0.285, 0.25) : cat == 8 ? vec3(0.42, 0.40, 0.39) : base * 0.55) : vec3(0.34, 0.335, 0.32);
        vec3 c = frame * (0.8 + 0.4 * nz.b);
        if (part == 2 && front) {                                                  // the sign
          if (lobby || door) { c = frame * 0.9; float cx = abs(vP.x); if (cx < 0.55) { float g = line1(fract(vP.x * 6.0) - 0.5, 0.18, fwidth(vP.x * 6.0)) * line1(vP.y - sy - 0.43, 0.10, fwidth(vP.y)); c = mix(c, vec3(0.75, 0.60, 0.30), g * step(0.3, h1(floor(vP.x * 6.0) + seed * 50.0))); sG = 0.7 * g; } }
          else { bool calm = seed >= 1.0; float n = SG[cat].x + floor(h1(seed * 31.7) * SG[cat].y); vec2 cell = vec2(mod(n, 4.0), floor(n / 4.0)); float asp = min(W - 0.1, 5.2); vec2 q = vec2(vP.x / asp + 0.5, 1.0 - (vP.y - sy) / 0.86); vec3 bg = texture2D(tSign, (cell + vec2(0.03, clamp(q.y, 0.04, 0.96))) / vec2(4.0, 32.0)).rgb;
            c = q.x > 0.0 && q.x < 1.0 ? texture2D(tSign, (cell + vec2(clamp(q.x, 0.004, 0.996), clamp(q.y, 0.02, 0.98))) / vec2(4.0, 32.0)).rgb : bg; sE = c * uNight * (0.12 + 0.95 * op) * (h1(seed * 77.0) < 0.06 ? 0.4 + 0.6 * step(0.3, fract(uTime * 3.0 + sin(uTime * 13.0))) : 1.0); if (calm) { float ink = smoothstep(0.10, 0.34, length(c - CC[cat])) * step(abs(q.x - 0.5), 0.47) * step(abs(q.y - 0.5), 0.36), dk = step(0.45, h1(seed * 23.0)); vec3 bg = mix(frame * 0.9, vec3(0.028, 0.029, 0.031), dk), fg = mix(vec3(0.62, 0.57, 0.46), vec3(0.72), step(0.5, h1(seed * 29.0))); if (dk < 0.5 && dot(bg, vec3(0.333)) > 0.2) fg = vec3(0.04); c = mix(bg * (0.85 + 0.3 * nz.b), fg, ink); sE = fg * ink * uNight * 0.7 * op; } else if (cat == 8) { float ink = smoothstep(0.35, 0.75, c.g); c = mix(mix(vec3(0.66, 0.63, 0.62), vec3(0.05), step(0.5, h1(seed * 19.0))), h1(seed * 19.0) < 0.5 ? vec3(0.36, 0.05, 0.15) : vec3(0.80, 0.62, 0.60), ink); sE = c * uNight * 0.5 * op; } c *= 0.75; sR = 0.4; }
        } else if (part == 0) {
          float fx = fwidth(vP.x), fy = fwidth(vP.y); float bays = max(1.0, floor((W - 0.5) / 1.5 + 0.5)), bw = (W - 0.48) / bays, x = vP.x + W * 0.5 - 0.24, bi = clamp(floor(x / bw), 0.0, bays - 1.0), bx = x - (bi + 0.5) * bw;
          float dBay = floor(h1(seed * 13.0) * bays); bool isDoor = abs(bi - dBay) < 0.5 || door; float riser = isDoor ? 0.10 : lobby ? 0.12 : 0.46, topG = sy - 0.10;
          float fr = max(line1(abs(bx) - bw * 0.5, 0.035, fx), max(1.0 - clamp((vP.y - riser) / max(fy, 1e-4) + 0.5, 0.0, 1.0), clamp((vP.y - topG) / max(fy, 1e-4) + 0.5, 0.0, 1.0)));
          fr = max(fr, line1(vP.y - 2.45, 0.035, fy)); if (isDoor) fr = max(fr, line1(abs(bx) - min(0.50, bw * 0.42), 0.045, fx) * step(vP.y, 2.45));
          vec3 V = normalize(vWPos - cameraPosition); float vn = max(-dot(V, vNw), 0.10), vt = dot(V, vTw), vb = V.y; vec3 D = normalize(vec3(vt, vb, vn)), O = vec3(vP.x + W * 0.5, vP.y, 0.0); float rd = 3.6 + 3.0 * h1(seed * 17.0), rh = max(sy + 0.35, 3.2);
          float tx = abs(((D.x > 0.0 ? W : 0.0) - O.x) / (abs(D.x) < 1e-3 ? 1e-3 : D.x)), ty = abs(((D.y > 0.0 ? rh : 0.0) - O.y) / (abs(D.y) < 1e-3 ? 1e-3 : D.y)), tz = rd / D.z, t = min(min(tx, ty), tz); vec3 P = O + D * t; vec2 rc = vec2(mod(float(cat), 6.0), floor(float(cat) / 6.0)); vec3 room; vec3 lamp = vec3(1.0, 0.90, 0.76);
          if (t == tz) { float k = max(1.0, floor(W / 5.0 + 0.5)); vec2 uv = vec2(fract(P.x / W * k), 1.0 - P.y / rh); room = texture2D(tRoom, (rc + clamp(uv, 0.01, 0.99)) / 6.0).rgb; }
          else if (t == ty) room = D.y > 0.0 ? vec3(0.62) + vec3(2.6) * step(abs(fract(P.x / 1.6) - 0.5), 0.07) * step(abs(fract(P.z / 1.9) - 0.5), 0.34) * op : vec3(0.30, 0.26, 0.21) * (0.75 + 0.25 * step(0.5, fract(floor(P.x / 0.6) * 0.5 + floor(P.z / 0.6) * 0.5)));
          else { vec2 uv = vec2(clamp(P.z / rd, 0.01, 0.99), clamp(1.0 - P.y / rh, 0.01, 0.99)); room = texture2D(tRoom, (rc + uv) / 6.0).rgb * 0.7; }
          room *= 0.45 + 0.55 / (1.0 + P.z * P.z * 0.05); if (vac) { room = texture2D(tRoom, (rc + vec2(fract(vP.x / 3.0), clamp(1.0 - vP.y / 3.0, 0.01, 0.99))) / 6.0).rgb * 0.5; }
          float gate = (1.0 - op) * step(0.0, hr.y - 1.0) * step(h1(seed * 41.0), 0.62) * (lobby || door ? 0.0 : 1.0); if (down) { gate = 1.0; fr = max(line1(abs(vP.x) - W * 0.5 + 0.12, 0.13, fx), clamp((vP.y - topG) / max(fy, 1e-4) + 0.5, 0.0, 1.0)); }
          float glass = (1.0 - fr) * (1.0 - gate); float inside = mix(0.42, 1.0, op) ;
          if (door) { room = vec3(0.10, 0.07, 0.05); glass *= step(1.0, vP.y) * 0.8; c = mix(vec3(0.05, 0.035, 0.03), vec3(0.12, 0.03, 0.025), step(0.5, h1(seed * 9.0))); }
          if (gate > 0.5 && fr < 0.5) { float k = fract(vP.y / 0.085); c = vec3(0.30, 0.31, 0.32) * (0.62 + 0.5 * abs(k - 0.5) * 2.0) * (0.7 + 0.5 * nz.b); float tag = smoothstep(0.60, 0.64, texture2D(tN, vec2(vP.x * 0.13 + seed * 3.0, vP.y * 0.19)).g) * step(0.55, h1(seed * 61.0)) * (down ? 0.0 : 1.0); c = mix(c, 0.35 * vec3(h1(seed * 71.0), h1(seed * 73.0), h1(seed * 79.0)) + 0.05, tag * 0.8); sR = 0.5; sG = 0.5; }
          vec3 dayI = room * (0.085 * uSkyA * (1.0 - uNight) + lamp * op * mix(0.12, 0.46, uNight)); if (vac) dayI = room * 0.35 * uSkyA * (1.0 - uNight * 0.96);
          sE = mix(sE, dayI, glass); c = mix(c, vec3(0.0), glass); sR = mix(sR, 0.04, glass); sF = mix(sF, vec3(0.12), glass);
        }
        diffuseColor.rgb = c * (0.7 + 0.3 * smoothstep(0.0, 0.5, vP.y)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sG;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += sE;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = max(material.specularColor, sF);');
  }, 'shop');
}

/** Fabric awning, stretched to the shop's width. */
export function awningGeometry() {
  const p = [], n = [], id = [], q = (a, b, c, d, N) => { const k = p.length / 3; for (const v of [a, b, c, d]) p.push(...v), n.push(...N); id.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const D = 1.25, T = .62; q([-.5, 0, D], [.5, 0, D], [.5, T, .05], [-.5, T, .05], [0, .89, .45]); q([-.5, -.24, D], [.5, -.24, D], [.5, 0, D], [-.5, 0, D], [0, 0, 1]); q([.5, 0, D], [-.5, 0, D], [-.5, T, .05], [.5, T, .05], [0, -.89, -.45]); q([.5, -.24, D], [-.5, -.24, D], [-.5, 0, D], [.5, 0, D], [0, 0, -1]);
  for (const s of [-1, 1]) { const x = s * .5, k = p.length / 3; p.push(x, 0, D, x, T, .05, x, 0, .05); n.push(s, 0, 0, s, 0, 0, s, 0, 0); s > 0 ? id.push(k, k + 2, k + 1) : id.push(k, k + 1, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(id); return g;
}
export function awningMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide });
  return lit(m, (s) => {
    s.vertexShader = 'attribute vec4 aTint; varying vec3 vA; flat varying vec4 vI;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vI = aTint; vA = vec3(position.x * length(instanceMatrix[0].xyz), position.yz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vA; flat varying vec4 vI;')
      .replace('#include <color_fragment>', 'vec3 aw = vI.rgb; if (vI.w > 0.5) { float k = fract(vA.x / 0.62); float w = fwidth(vA.x / 0.62); aw = mix(aw, vec3(0.62, 0.60, 0.55), smoothstep(0.5 - w, 0.5 + w, k)); } diffuseColor.rgb = aw * (0.85 + 0.15 * step(0.0, vA.y));');
  }, 'awning');
}
export const awningColour = (cat, seed) => { const c = new THREE.Color((STYLE[cat] || STYLE.office)[0]); const l = c.r + c.g + c.b; if (l > 1.6 || cat === 'beauty') c.set(['#3b5d4a', '#7b2d2b', '#24435f', '#4b4b46'][Math.floor(hash(seed, 3) * 4)]); return c; };
export { STYLE };
