// The little pictures on the maps: what a place is, drawn so you can tell without a colour key. Each one fits a box of 24 by 24.
// f: filled shapes (holes stay open), s: lines as [path, width].
const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const ART = {
  home: { f: 'M12 2.8L1.8 11.6H5V21H10V14.8H14V21H19V11.6H22.2Z' },
  garage: { f: 'M12 2.6L2 9.2V21.4H5.2V11.4H18.8V21.4H22V9.2ZM7 13H17V15H7ZM7 16.4H17V18.4H7ZM7 19.8H17V21.4H7Z' },
  car: { f: `M1.8 13L4.8 11.8L7.4 7H15.2L18.8 11.8L22.2 13V17.6H19.9A2.8 2.8 0 0 0 14.3 17.6H9.7A2.8 2.8 0 0 0 4.1 17.6H1.8ZM7 11.6H10.9V8.8H8.5ZM12.7 11.6H16.4L14.3 8.8H12.7Z${ring(6.9, 17.8, 1.9)}${ring(17.1, 17.8, 1.9)}` },
  bag: { f: 'M4.6 8.2H19.4L20.8 21.4H3.2Z', s: [['M8.4 10.6V6.4A3.6 3.6 0 0 1 15.6 6.4V10.6', 1.9]] },
  bottle: { f: 'M10 2H14V7.4Q17.2 9.4 17.2 12.6V20.4Q17.2 22 15.6 22H8.4Q6.8 22 6.8 20.4V12.6Q6.8 9.4 10 7.4ZM8.8 13.4V18H15.2V13.4Z' },
  gem: { f: 'M6.2 4H17.8L22.4 9.6L12 21.6L1.6 9.6ZM7.2 6L4.6 9.2H8.2L10 6ZM12 6.6L10.2 9.2H13.8ZM14 6L15.8 9.2H19.4L16.8 6ZM8.4 11H5.4L10.4 17ZM15.6 11L13.6 17L18.6 11Z' },
  cash: { f: `M1.8 6H22.2V18H1.8ZM4 8.2V15.8H20V8.2Z${ring(12, 12, 2.9)}${ring(6.4, 12, 1)}${ring(17.6, 12, 1)}` },
  cross: { f: 'M9 3H15V9H21V15H15V21H9V15H3V9H9Z' },
  pump: { f: 'M4 3H14V21.5H4ZM6 5.2V10H12V5.2Z', s: [['M14 12.5H15.6Q17 12.5 17 14V17A1.9 1.9 0 0 0 20.8 17V9L17.6 5.4', 1.8]] },
  store: { f: 'M4.4 3H19.6L22.4 9.4Q21.6 11.6 19.4 11.6Q17.4 11.6 16.9 10.2Q16.2 11.6 14.4 11.6Q12.6 11.6 12 10.2Q11.4 11.6 9.6 11.6Q7.8 11.6 7.1 10.2Q6.6 11.6 4.6 11.6Q2.4 11.6 1.6 9.4ZM3.6 13.2H20.4V21.4H16.4V15.4H11.6V21.4H3.6ZM5.6 15.2V18.4H9.6V15.2Z' },
  bank: { f: 'M12 2L22.4 7.8V9.8H1.6V7.8ZM4 11.2H7.2V17.4H4ZM10.4 11.2H13.6V17.4H10.4ZM16.8 11.2H20V17.4H16.8ZM1.6 18.8H22.4V21.6H1.6Z' },
  gun: { f: 'M2 6.2H22V11H13.9Q14 14.6 10.6 14.8L9.2 19.8H3.6L6 11H2ZM10.3 11L9.8 13Q12 13.2 12.1 11Z' },
  wrench: { f: 'M21 6.4L17.4 10L14.6 9.4L14 6.6L17.6 3A6 6 0 0 0 10 10.4L2.9 17.5A2.55 2.55 0 0 0 6.5 21.1L13.6 14A6 6 0 0 0 21 6.4Z' },
  clock: { f: 'M9.4 1.4H14.6V3.8H9.4ZM18.4 4.2L20.6 6.4L19 8L16.8 5.8Z', s: [[ring(12, 13.4, 7.3), 2.4], ['M12 13.6L15.2 10.2', 2.2]] },
  chute: { f: `M1.8 11.4A10.2 9.2 0 0 1 22.2 11.4Q19.6 9 17 11.4Q14.6 9 12 11.4Q9.4 9 7 11.4Q4.4 9 1.8 11.4Z${ring(12, 20.6, 1.9)}`, s: [['M2.4 11.4L12 19.4L21.6 11.4M7.2 11.4L12 19.4L16.8 11.4', 1.2]] },
  boat: { f: 'M1.8 15.4H22.2L18.8 21H5.2ZM11.2 2V13.8H3.4ZM13 4.6L19.6 13.8H13Z' },
  heli: { f: 'M7.4 8.6H14.4A6.2 6.2 0 0 1 20.6 14.8V16.6H10.6Q7.2 16.6 6.6 12.8L1.4 11.4V7.6H3.2L4.4 9.4ZM14.4 10.4V13.6H18.6A4.3 4.3 0 0 0 14.4 10.4Z', s: [['M4.6 4.2H21.4', 2], ['M12.6 4V9', 1.8], ['M8.6 20.6H20.4M11.6 16.4V20.4M17.2 16.4V20.4', 1.7]] },
  plane: { f: 'M12 1.4Q13.8 1.4 13.8 5V8.8L22.6 14.2V16.8L13.8 14V18.4L16.8 20.6V22.6L12 21.2L7.2 22.6V20.6L10.2 18.4V14L1.4 16.8V14.2L10.2 8.8V5Q10.2 1.4 12 1.4Z' },
  bus: { f: `M5 2.6H19Q20.8 2.6 20.8 4.4V18.4H19.2V21.4H16.2V18.4H7.8V21.4H4.8V18.4H3.2V4.4Q3.2 2.6 5 2.6ZM5.4 5.8V12H18.6V5.8Z${ring(7, 15.2, 1.3)}${ring(17, 15.2, 1.3)}` },
  train: { f: `M7.4 1.8H16.6Q19.8 1.8 19.8 5V15.4Q19.8 18 17.4 18.2L19.6 22H16.6L14.6 18.3H9.4L7.4 22H4.4L6.6 18.2Q4.2 18 4.2 15.4V5Q4.2 1.8 7.4 1.8ZM6.6 5V10.8H17.4V5Z${ring(8.2, 14.4, 1.4)}${ring(15.8, 14.4, 1.4)}` },
  drink: { f: 'M2.6 3.4H21.4L13.4 12.8V18.8H17.4V21.2H6.6V18.8H10.6V12.8ZM7.4 5.6L9.2 7.8H14.8L16.6 5.6Z' },
  cup: { f: 'M3.4 8.6H17V13.6A5.4 5.4 0 0 1 11.6 19H8.8A5.4 5.4 0 0 1 3.4 13.6ZM2.6 20.2H17.8V22H2.6Z', s: [['M16.6 10.4H18.4A2.5 2.5 0 0 1 18.4 15.4H16.2', 1.8], ['M7.6 2.4Q6.2 4.2 7.6 6.2M12.4 2.4Q11 4.2 12.4 6.2', 1.5]] },
  work: { f: 'M1.8 7.6H22.2V20.4H1.8ZM10.4 12.4V15.4H13.6V12.4Z', s: [['M8.4 7.6V4H15.6V7.6', 2]] },
  tower: { f: 'M10.9 1H13.1V4.6H15.4V9H19V22H13.6V18H10.4V22H5V9H8.6V4.6H10.9ZM8 11.2V13.2H10.4V11.2ZM13.6 11.2V13.2H16V11.2ZM8 14.8V16.6H10.4V14.8ZM13.6 14.8V16.6H16V14.8Z' },
  tree: { f: 'M12 1.6A5.4 5.4 0 0 1 17.2 5.6A4.9 4.9 0 0 1 19 14.4Q17 16.4 13.6 15.9V22.4H10.4V15.9Q7 16.4 5 14.4A4.9 4.9 0 0 1 6.8 5.6A5.4 5.4 0 0 1 12 1.6Z' },
  torch: { f: 'M12.4 1Q17.2 5.6 14.8 9.2H9.2Q7.2 5.4 12.4 1ZM6.4 10.4H17.6L15.2 14.2H8.8ZM10.2 15.2H13.8L13 23H11Z' },
  door: { f: `M5 2H19V22H5ZM7.4 4.4V19.8H16.6V4.4ZM9 6H15V19.8H9Z${ring(13.4, 13.2, 1)}` },
  flag: { f: 'M7 2.8H20.6L16.8 7.8L20.6 12.8H7Z', s: [['M5.8 2.6V21.8', 2.4]] },
  person: { f: `${ring(12, 6.8, 4.4)}M3.4 21.8Q3.4 12.8 12 12.8Q20.6 12.8 20.6 21.8Z` },
  talk: { f: `M2 3.4H22V16.8H12L6.4 22V16.8H2Z${ring(7.4, 10.1, 1.5)}${ring(12, 10.1, 1.5)}${ring(16.6, 10.1, 1.5)}` },
  box: { f: 'M12 1.8L21.6 6.4V17.4L12 22.2L2.4 17.4V6.4ZM12 4.2L6.4 6.9L12 9.6L17.6 6.9ZM4.4 8.4V16.2L11 19.5V11.6ZM19.6 8.4L13 11.6V19.5L19.6 16.2Z' },
  target: { f: ring(12, 12, 2.4), s: [[ring(12, 12, 7), 2.2], ['M12 1.4V6.4M12 17.6V22.6M1.4 12H6.4M17.6 12H22.6', 2.2]] },
  shield: { f: 'M12 1.6L20.8 4.6V11Q20.8 18.4 12 22.4Q3.2 18.4 3.2 11V4.6ZM12 4.4L5.8 6.5V11Q5.8 16.6 12 19.7Z' },
  phone: { f: 'M6.8 2L10.4 7.4L8 9.8Q9.6 13 14.2 16L16.6 13.6L22 17.2L19.4 21.4Q18.6 22.2 17 22Q3.4 19.2 2 7Q1.9 5.4 2.6 4.6Z' },
};
/** What goes on the badge for each kind of mark, and how it is lit: light when it is yours. */
const KIND = { shop: 'bag', own: 'store', garage: 'garage', sell: 'car', guns: 'gun', home: 'home', sale: 'home', work: 'wrench', trial: 'clock', leap: 'chute', craft: 'boat', bus: 'bus', bank: 'bank', inside: 'door', sub: 'train', sight: 'tower' };
export const MINE = { own: 1, home: 1, garage: 1 };
const INNER = [['Ferry', 'drink'], ['Tea', 'cup'], ['office', 'work'], ['Garage', 'car'], ['Tower', 'tower']], TILL = [[/Liquor|Wine|Spirits/, 'bottle'], [/Jewel/, 'gem'], [/Check|Loan/, 'cash'], [/Pill/, 'cross'], [/Gas/, 'pump']];
/** The picture for a mark: {k, name, i}. */
export const iconOf = (m) => m.i || (m.k === 'inside' ? INNER.find(([w]) => m.name.includes(w))?.[1] : m.k === 'sight' && /Park|Square|Battery|Promenade/.test(m.name) && !/Times/.test(m.name) ? 'tree' : m.k === 'shop' ? TILL.find(([w]) => w.test(m.name))?.[1] : null) || KIND[m.k] || 'flag';
/** The picture for somewhere a job wants you to go. */
export const goalOf = (b) => b.i || (b.soft ? 'door' : /ride|truck|van$|^Van|car$|coupe|cab$|bus$|Loot van/i.test(b.name || '') ? 'car' : b.c === 0xff5a3c ? 'target' : b.c === 0x9be36b ? 'cash' : b.c === 0x6fd3ff ? 'box' : 'flag');

const P = new Map(), path = (d) => { let p = P.get(d); if (!p) P.set(d, p = new Path2D(d)); return p; };
/** Draw picture i, size across, in the middle of x, y. */
export function glyph(c, i, x, y, size, col) { const A = ART[i] || ART.flag, k = size / 24; c.save(); c.translate(x - size / 2, y - size / 2); c.scale(k, k); c.fillStyle = c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; if (A.f) c.fill(path(A.f), 'evenodd'); for (const [d, w] of A.s || []) { c.lineWidth = w; c.stroke(path(d)); } c.restore(); }
const LOOK = { plain: ['#171c22', '#f2ead8', '#f2ead8'], mine: ['#f2ead8', '#171c22', '#171c22'], goal: ['#ffb02e', '#1c1305', '#1c1305'], red: ['#d8402c', '#ffffff', '#1a0705'], blue: ['#2f6fe0', '#ffffff', '#081226'], dim: ['#2b333b', '#aeb9c2', '#7d8a95'] }, B = new Map();
/** A round badge with picture i on it, r across from the middle. look: plain, mine, goal, red, blue, dim, or a colour of its own. */
export function badge(c, i, x, y, r, look = 'plain') {
  const R = Math.max(4, Math.round(r * 2) / 2), key = `${i}|${R}|${look}`; let s = B.get(key); if (!s) { if (B.size > 400) B.clear(); const [bg, ink, rim] = LOOK[look] || [look, '#fff', '#111'], n = Math.ceil(R * 2 + 6); s = document.createElement('canvas'); s.width = s.height = n; const g = s.getContext('2d'), m = n / 2; g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(m, m + R * .09, R + 1.2, 0, 7); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(m, m, R, 0, 7); g.fill(); g.lineWidth = Math.max(1, R * .12); g.strokeStyle = rim; g.beginPath(); g.arc(m, m, R - g.lineWidth * .5, 0, 7); g.stroke(); glyph(g, i, m, m, R * 1.28, ink); B.set(key, s); }
  c.drawImage(s, Math.round(x - s.width / 2), Math.round(y - s.height / 2));
}
/** The same badge as HTML, for the list under the map. */
export const tag = (i, look = 'plain') => { const [bg, ink, rim] = LOOK[look], A = ART[i]; return `<svg class="sym" viewBox="-7 -7 38 38" aria-hidden="true"><circle cx="12" cy="12" r="18" fill="${bg}" stroke="${rim}" stroke-width="1.6"/>${A.f ? `<path d="${A.f}" fill="${ink}" fill-rule="evenodd"/>` : ''}${(A.s || []).map(([d, w]) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`; };
export const ALL = Object.keys(ART);
