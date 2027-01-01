// Everything to do between jobs: homes with garages, workshops, time trials by road, water and air, leaps off tall
// buildings, shifts in a stolen ambulance, fire engine or police car, hidden bags of cash, and an invented stock market.
import * as THREE from 'three';
import { G, hit, key } from './g.js';
import { bus, clamp, rand, pick, chance, dist2, money } from './core.js';
import { LL, SPOT, LANDMARKS, HOSPITALS, nearestOf } from './places.js';
import { SPEC } from './vehicles.js';
import { SHUTTLES } from './airport.js';

const at = (name, a, b, o) => ({ name, ...LL(a, b), ...o }), near = (s, r) => dist2(G.player.x, G.player.z, s.x, s.z) < r * r;
export const F_ = () => { const D = G.story.data; return (D.fun = D.fun || { medals: {}, homes: {}, bags: [], own: {}, cab: null }); };
const road = (c) => c && !c.V.craft || c?.V.craft === 'bike', idle = () => !G.story.active && !G.job && !G.talk.busy && !G.black && !G.outing;
const door = (s) => (s.w ||= G.net.walkSpot(s.x, s.z, 1.7)), kerb = (s) => (s.k ||= G.net.kerbSpot(s.x, s.z));
const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
async function ask(L) { const P = G.player, was = P.frozen; P.frozen = true; try { return await G.ui.choose(L); } finally { P.frozen = was; } }

// ------------------------------------------------------------ homes and garages
export const HOMES = [
  { id: 'danny', cost: 0, slots: 2, ...SPOT.home, name: '55 Clark Street' },
  at('Room above a laundromat, Brooklyn', 40.7082, -73.9640, { id: 'bk', cost: 9000, slots: 1 }), at('Loft in DUMBO', 40.7030, -73.9880, { id: 'dumbo', cost: 48000, slots: 2 }),
  at('Chelsea walk-up', 40.7450, -74.0010, { id: 'chelsea', cost: 26000, slots: 2 }), at('Brownstone in Brooklyn Heights', 40.6955, -73.9950, { id: 'heights', cost: 140000, slots: 3 }), at('Penthouse on 57th Street', 40.7650, -73.9790, { id: 'pent', cost: 420000, slots: 4 }),
];
/** Garages on their own: no bed, just room for cars. */
export const GARAGES = [
  at('Lock-up on Water Street', 40.7020, -73.9920, { id: 'water', cost: 7500, slots: 2 }), at('Mews garage in the Village', 40.7330, -73.9985, { id: 'mews', cost: 22000, slots: 3 }), at('Navy Yard garage', 40.6985, -73.9735, { id: 'yard', cost: 36000, slots: 6 }),
  at('Eleventh Avenue depot', 40.7560, -74.0045, { id: 'eleven', cost: 95000, slots: 10 }), at('Garage under the Williamsburg Bridge', 40.7135, -73.9790, { id: 'under', cost: 18000, slots: 4 }),
];
const ALL = () => [...HOMES, ...GARAGES];
export const owned = (h) => !h.cost || !!F_().homes[h.id], cars = (h) => (F_().homes[h.id] = F_().homes[h.id] || { cars: [] }).cars;
async function atHome(h) {
  if (!owned(h)) { const i = await ask([`Buy it.  ${money(h.cost)}`, 'Just looking.']); if (i !== 0) return; if (G.money < h.cost) { G.ui.toast(`You are ${money(h.cost - G.money)} short`); return; } G.cash(-h.cost, h.name); cars(h); G.audio.ui(3); G.ui.card('Yours', h.name, 4, 'title'); G.ui.toast(GARAGES.includes(h) ? `Room for ${h.slots} cars. Drive one in, or walk in through the side door` : `Go in to sleep, or park up to ${h.slots === 1 ? 'one car' : h.slots + ' cars'} in the garage`); G.save(); return; }
}
/** A night’s sleep, or a day’s. */
export async function bed() { if (G.story.active && !G.story.active.m.free) { G.ui.toast('No time to sleep'); return; } G.black = true; try { await G.ui.fade(true, .8); G.pass(((G.hour > 5 && G.hour < 17 ? 21 : 8) - G.hour + 24) % 24); G.heal(); G.player.drunk = 0; G.save(); await G.wait(.6); } finally { await G.ui.fade(false, .8); G.black = false; } G.ui.toast('Rested. Game saved.'); }
const record = (c) => ({ t: c.type, c: [...c.tint].slice(0, 3).map((v) => +v.toFixed(3)), hp: +(clamp(c.hp / c.S.hp, .1, 1)).toFixed(2), m: c.mods || undefined });
function putAway(h, c) { if (!G.multi) { G.inside.enter('g_' + h.id, { car: true }).catch((e) => console.error(e)); return; } const L = cars(h); L.push(record(c)); G.player.leave(true); G.after(.2, () => G.fleet.remove(c)); G.audio.door(c.x, c.z); G.save(); }
/** Walk or drive into a garage: every car kept there stands in its bay. */
export function bringIn(I, h, car) {
  const L = cars(h), R = I.room; if (car && car !== G.cab && L.length < h.slots) { L.push(record(car)); G.fleet.remove(car); }
  L.slice(0, R.slots.length).forEach((q, i) => { const s = R.slots[i], c = G.fleet.add(G.fleet.make(q.t, s.x, s.z, s.h, q.c)); c.mods = q.m || null; c.keep = c.stay = c.mine = true; c.in.hb = true; c.in.t = 0; retune(c); c.hp = c.S.hp * (q.hp ?? 1); c.y = R.y; c.slot = s; c.rec = q; s.c = c; c.setDriver(false); });
  if (car) { const s = R.slots[Math.min(L.length, R.slots.length) - 1]; if (s) { G.player.place(s.x + 1.5, s.z + .3, Math.PI); G.player.p.y = R.y; } G.audio.door(G.player.x, G.player.z); G.save(); } G.view.farAt.x = 1e9;
}
export function takeOut(c) { for (const h of ALL()) { const L = F_().homes[h.id]?.cars, i = L ? L.indexOf(c.rec) : -1; if (i >= 0) L.splice(i, 1); } c.rec = null; c.mine = c.keep = true; G.after(2, () => G.save()); }
/** The workbench: the same work as a body shop, at cost. */
export async function tune(R) { const P = G.player, L = R.slots.filter((s) => s.c).map((s) => s.c); if (!L.length) { G.ui.toast('There’s no car in here to work on'); return; } L.sort((a, b) => dist2(a.x, a.z, P.x, P.z) - dist2(b.x, b.z, P.x, P.z)); const i = L.length === 1 ? 0 : await ask([...L.slice(0, 4).map((c) => `The ${SPEC[c.type].name}`), 'Nothing']), c = L[i]; if (!c) return; await workshop({ name: 'Workbench' }, c); if (c.rec) Object.assign(c.rec, record(c)); G.save(); }
export async function sellHome(id) { const h = ALL().find((q) => q.id === id), v = Math.round(h.cost * .6); if (cars(h).length) { G.ui.toast('Move your cars out first'); return; } const i = await ask([`Sell it.  ${money(v)}`, 'Keep it.']); if (i !== 0) return; await G.inside.leave({ keep: true }); delete F_().homes[h.id]; G.cash(v, h.name); G.ui.card('Sold', h.name, 3); await G.ui.fade(false, .5); G.black = false; G.save(); }

// ------------------------------------------------------------ workshops
export const WORKS = [at('Tenth Avenue Body & Paint', 40.7625, -73.9955), at('Allen Street Motors', 40.7192, -73.9900), at('Flatbush Fix-It', 40.6880, -73.9800), at('Broadway Junk & Tune', 40.7090, -73.9595), at('Runway Auto, Queens', 40.7662, -73.8790)];
/** What the changes do to a car's measurements. */
export function retune(c) { const S = SPEC[c.type], m = c.mods; if (!m) return; const k = c.hp / c.S.hp; c.S = { ...S, a: S.a * (1 + (m.e || 0) * .17), v: S.v * (1 + (m.e || 0) * .06), g: S.g * (1 + (m.b || 0) * .06), b: S.b * (1 + (m.b || 0) * .13), hp: S.hp * (1 + (m.p || 0) * .5) }; c.hp = c.S.hp * k; }
export const cabMods = (c) => { const m = F_().cab; if (m) { c.mods = m; retune(c); } };
const PAINTS = [['Black', [.012, .012, .014]], ['White', [.72, .72, .70]], ['Red', [.42, .012, .012]], ['Midnight blue', [.010, .030, .16]], ['Racing green', [.008, .075, .035]], ['Gold', [.55, .32, .06]]];
async function workshop(w, c) {
  for (;;) {
    const m = c.mods || {}, base = 400 + Math.round((c.S.a * 60 + c.S.v * 8) / 50) * 50, hurt = Math.ceil((1 - c.hp / c.S.hp) * 260) + (c.scar || 0), step = (k, n, what) => ((m[k] || 0) < 3 ? [`${what}, stage ${(m[k] || 0) + 1} of 3.  ${money(base * n * ((m[k] || 0) + 1))}`, k, base * n * ((m[k] || 0) + 1)] : [`${what}: as good as it gets.`, 'max', 0]);
    const O = [[hurt ? `Repair.  ${money(Math.max(20, hurt))}` : 'Repair. (nothing to fix)', 'fix', hurt ? Math.max(20, hurt) : 0], [G.police.heat ? `New paint, and lose the police.  ${money(300 + G.police.heat * 250)}` : `New paint.  ${money(300)}`, 'paint', 300 + G.police.heat * 250], step('e', 2, 'Engine'), step('b', 1, 'Brakes and tyres'), step('p', 1.5, 'Armour'), ['Done.', 'no', 0]];
    const q = O[await ask(O.map((o) => o[0]))]; if (!q || q[1] === 'no') return; if (G.player.car !== c && !c.slot || c.dead) return; if (q[1] === 'max') { G.ui.toast('It will not go any further than that'); continue; } if (G.money < q[2]) { G.ui.toast('You can’t afford that'); G.audio.ui(2); continue; }
    if (q[1] === 'fix') { if (!hurt) continue; G.cash(-q[2], w.name); c.mend(); G.audio.ui(5); continue; }
    if (q[1] === 'paint') { if (G.police.heat && (G.police.seen || G.police.heat > 3)) { G.ui.toast(G.police.heat > 3 ? 'Too hot for this shop. Lose some of them first' : 'Not while they’re watching'); G.audio.ui(2); continue; } const i = await ask(PAINTS.map((p) => p[0])); if (i < 0) continue; G.cash(-q[2], w.name); const p = PAINTS[i][1]; c.tint[0] = p[0]; c.tint[1] = p[1]; c.tint[2] = p[2]; c.mend(); G.audio.swish(c.x, c.z); G.audio.ui(5); if (G.police.heat) { G.police.clear(true); G.ui.toast('A different car. Nobody looks twice'); } continue; }
    G.cash(-q[2], w.name); c.mods = { ...m, [q[1]]: (m[q[1]] || 0) + 1 }; retune(c); if (c === G.cab) F_().cab = c.mods; G.audio.clang(c.x, c.z); G.audio.ui(5); G.save();
  }
}

// ------------------------------------------------------------ time trials. h: metres above the water; v: the pace of a gold medal, m/s
const R = (a, b, h) => { const p = LL(a, b); return [p.x, p.z, h]; };
export const TRIALS = [
  { id: 'river', name: 'East River Run', kind: 'boat', v: 17, x: -163, z: 3156, pts: [R(40.7058, -73.9942, 0), R(40.7077, -73.9905, 0), R(40.7087, -73.9830, 0), R(40.7095, -73.9765, 0), R(40.7135, -73.9715, 0), R(40.7215, -73.9690, 0), R(40.7300, -73.9680, 0), R(40.7380, -73.9680, 0), R(40.7432, -73.9672, 0)] },
  { id: 'harbour', name: 'Harbour Loop', kind: 'boat', v: 17, x: -2465, z: 2215, pts: [R(40.7100, -74.0205, 0), R(40.7040, -74.0195, 0), R(40.6980, -74.0150, 0), R(40.6972, -74.0080, 0), R(40.7012, -74.0035, 0), R(40.6965, -74.0110, 0), R(40.7010, -74.0195, 0), R(40.7110, -74.0207, 0)] },
  { id: 'towers', name: 'Between the Towers', kind: 'heli', v: 25, x: -1725, z: 3532, pts: [R(40.7010, -74.0155, 60), R(40.7075, -74.0195, 80), R(40.7175, -74.0187, 90), R(40.7295, -74.0150, 80), R(40.7420, -74.0120, 70), R(40.7560, -74.0070, 90), R(40.7610, -73.9990, 100), R(40.7575, -73.9900, 100, 1), R(40.7545, -73.9838, 100), R(40.7497, -73.9718, 100), R(40.7472, -73.9655, 60)] },
  { id: 'under', name: 'Under Three Bridges', kind: 'heli', v: 27, x: -1725, z: 3532, pts: [R(40.7015, -74.0035, 25), R(40.7058, -73.9965, 18), R(40.7078, -73.9905, 18), R(40.7095, -73.9770, 25), R(40.7135, -73.9717, 18), R(40.7260, -73.9685, 30), R(40.7420, -73.9680, 30)] },
  { id: 'circuit', name: 'LaGuardia Circuit', kind: 'plane', v: 48, x: 9800, z: -4800, pts: [R(40.7830, -73.8640, 90), R(40.7860, -73.8800, 150), R(40.7795, -73.8930, 160), R(40.7690, -73.8900, 150), R(40.7650, -73.8740, 140), R(40.7720, -73.8580, 110), R(40.7845, -73.8700, 80)] },
  { id: 'low', name: 'Low Water', kind: 'plane', v: 42, x: 1267, z: -265, pts: [R(40.7310, -73.9685, 25), R(40.7215, -73.9688, 22), R(40.7137, -73.9718, 18), R(40.7093, -73.9780, 20), R(40.7079, -73.9903, 18), R(40.7058, -73.9965, 18), R(40.7010, -74.0050, 40), R(40.6985, -74.0170, 60)] },
  { id: 'messenger', name: 'Bike Messenger', kind: 'bike', v: 11.5, ...LL(40.7359, -73.9906), stops: [[40.7411, -73.9897], [40.7359, -73.9990], [40.7300, -73.9925], [40.7236, -73.9960], [40.7190, -74.0010], [40.7142, -74.0060]] },
  { id: 'bridges', name: 'Bridge to Bridge', kind: 'bike', v: 14.5, ...LL(40.7130, -74.0040), stops: [[40.6995, -73.9870], [40.6930, -73.9865], [40.6985, -73.9845], [40.7160, -73.9950]] },
  { id: 'cross', name: 'Crosstown Dash', kind: 'car', v: 14, ...LL(40.7466, -74.0065), stops: [[40.7480, -73.9960], [40.7484, -73.9857], [40.7440, -73.9790], [40.7359, -73.9820], [40.7310, -73.9890], [40.7235, -73.9905]] },
  { id: 'brooklyn', name: 'Brooklyn Blocks', kind: 'car', v: 14, ...LL(40.6925, -73.9905), stops: [[40.6860, -73.9780], [40.6900, -73.9690], [40.6975, -73.9730], [40.7070, -73.9650], [40.7105, -73.9610]] },
];
const RIDE = { boat: 'a boat', heli: 'a helicopter', plane: 'a plane', bike: 'a bike', car: 'a car' }, WIDE = { boat: 20, heli: 20, plane: 36 }, PRIZE = [0, 600, 1500, 4000], MEDAL = ['', 'Bronze', 'Silver', 'Gold'];
const fits = (T, c) => c && !c.dead && (T.kind === 'car' ? !c.V.craft : c.V.craft === T.kind);
function award(id, m, t) { const D = F_().medals, was = D[id]?.m || 0; if (m > was) { let n = 0; for (let i = was + 1; i <= m; i++) n += PRIZE[i]; G.cash(n, `${MEDAL[m]} medal`); } D[id] = { m: Math.max(m, was), t: D[id] ? (t < 0 ? Math.max(D[id].t, t) : Math.min(D[id].t, t)) : t }; }
async function trial(S, T) {
  const P = G.player, c = P.car, air = T.pts; S.st.quiet = true; const L = air ? T.pts.map(([x, z, h]) => ({ x, z, y: h })) : T.stops.map(([a, b]) => { const p = LL(a, b); return G.net.kerbSpot(p.x, p.z); });
  let D = 0, a = { x: c.x, z: c.z, y: air ? c.y : 0 }; for (const p of L) { if (air) D += Math.hypot(p.x - a.x, p.z - a.z); else { const r = G.net.route(a.x, a.z, p.x, p.z, false), q = r && G.net.trace(r, a.x, a.z, p.x, p.z); if (q) for (let i = 2; i < q.length; i += 2) D += Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]); else D += Math.hypot(p.x - a.x, p.z - a.z) * 1.3; } a = p; }
  const gold = D / T.v + (T.kind === 'plane' ? 14 : T.kind === 'heli' ? 9 : 5), times = [gold * 1.7, gold * 1.32, gold]; G.ui.toast(`Gold: ${clock(times[2])}.  Silver: ${clock(times[1])}.  Bronze: ${clock(times[0])}`);
  P.frozen = true; try { for (const s of ['3', '2', '1']) { G.ui.card(s, '', .8); G.audio.ui(0); await S.wait(.8); } } finally { P.frozen = false; } G.ui.card('Go', '', .8); G.audio.ui(1); const t0 = G.time; S.clock(times[0], 'Out of time'); let away = 0, was = G.time; S.things.push(() => G.fun.rings(null));
  for (let i = 0; i < L.length; i++) {
    const p = L[i], r = WIDE[T.kind] || 9; S.obj(`${i === L.length - 1 ? 'Last one' : `${air ? 'Gate' : 'Checkpoint'} ${i + 1} of ${L.length}`}`); S.mark(p.x, p.z, { r: 4, flat: !!air, route: !air, name: T.name }); if (air) G.fun.rings(i ? L[i - 1] : { x: c.x, z: c.z }, p, L[i + 1], r);
    await S.until(() => { const dt = G.time - was; was = G.time; if (c.dead || c.gone) return true; away = P.car === c ? 0 : away + dt; if (away > 12) return true; return P.car === c && (air ? Math.hypot(c.x - p.x, c.z - p.z, T.kind === 'boat' ? 0 : c.y - p.y) < r : near(p, 13)); }); if (c.dead || c.gone) return S.fail('Nothing left to race'); if (away > 12) return S.fail('You left the course'); G.audio.ui(4);
  }
  S.noclock(); S.unmark(); const t = G.time - t0, m = t <= times[2] ? 3 : t <= times[1] ? 2 : 1; S.m.done = `${MEDAL[m]}: ${clock(t)}`; award(T.id, m, +t.toFixed(1));
}

// ------------------------------------------------------------ leaps
export const LEAPS = [
  { id: 'j_empire', name: 'The Empire State Building', ...LL(40.7484, -73.9857), to: at('Bryant Park', 40.7536, -73.9836) }, { id: 'j_trade', name: 'One World Trade', ...LL(40.7130, -74.0132), to: at('Rockefeller Park', 40.7170, -74.0165) },
  { id: 'j_yards', name: 'Hudson Yards', ...LL(40.7538, -74.0008), to: at('Chelsea Park', 40.7505, -74.0000) }, { id: 'j_chrysler', name: 'The Chrysler Building', ...LL(40.7516, -73.9755), to: at('Second Avenue and 42nd', 40.7499, -73.9731) },
  { id: 'j_dekalb', name: 'The tallest tower in Brooklyn', ...LL(40.6903, -73.9822), to: at('Willoughby Square', 40.6915, -73.9845) }, { id: 'j_madison', name: 'The clock tower on Madison Square', ...LL(40.7413, -73.9876), to: at('Madison Square Park', 40.7424, -73.9880) },
];
/** The highest point near a building, and the edge of its roof on the way to the target. */
function rooftop(J) {
  const C = G.city; let b = null; for (let r = 0; r < 46; r += 4) for (let i = 0; i < (r ? 16 : 1); i++) { const a = i / 16 * 6.283, x = J.x + Math.sin(a) * r, z = J.z + Math.cos(a) * r, y = C.deck(x, z, 900); if (!b || y > b.y + 1) b = { x, z, y }; }
  if (!b || b.y < 60) return null; const h0 = Math.atan2(J.to.x - b.x, J.to.z - b.z); let best = null; // straight at the target if there is air under it, otherwise the nearest side that has
  for (let i = 0; i < 13; i++) { const h = h0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .3, s = Math.sin(h), c = Math.cos(h); let d = 0, top = 0; while (d < 70 && C.deck(b.x + s * d, b.z + c * d, 900) > b.y - 14) d += .5; for (let q = d + 8; q < d + 90; q += 4) top = Math.max(top, C.deck(b.x + s * q, b.z + c * q, 900) + q * .4 - d * .4); const v = (b.y - top) / b.y - i * .03; if (!best || v > best.v) best = { v, x: b.x + s * d, z: b.z + c * d, y: b.y + .6, h }; }
  return best;
}
async function leap(S, J) {
  const P = G.player; S.st.quiet = true; const e = rooftop(J); if (!e) return S.fail('The lift is out of order'); G.black = true; try { await G.ui.fade(true, .6); G.audio.door(P.x, P.z); await G.wait(.8); G.air.leap(e.x, e.y, e.z, e.h, 7.5); P.yaw = e.h; P.pitch = -.35; } finally { G.ui.fade(false, .5); G.black = false; }
  const t = J.to, w = { x: t.x, z: t.z }; G.city.push(w, 1, G.city.terrain(w.x, w.z) + .8); S.obj(`Land in the circle: ${t.name}`); S.mark(w.x, w.z, { r: 9, h: 90, route: false, name: t.name }); let L = null; const f = (q) => { L = q; }; bus.on('landed', f); S.things.push(() => bus.off?.('landed', f));
  await S.until(() => L || !G.air.falling); if (!L) { await S.wait(.2); if (!L) return S.fail('That could have gone better'); } const d = Math.hypot(L.x - w.x, L.z - w.z), m = L.roof ? 0 : d < 5 ? 3 : d < 15 ? 2 : d < 40 ? 1 : 0; if (!m) return S.fail(L.roof ? 'You landed on a roof' : `${Math.round(d * 3.28)} feet from the circle`); S.m.done = `${MEDAL[m]}: ${Math.round(d * 3.28)} feet from the middle`; award(J.id, m, -+d.toFixed(1));
}

// ------------------------------------------------------------ shifts in somebody else's uniform
const far = (a, b) => { const P = G.player, L = LANDMARKS.filter((l) => { const d = Math.hypot(l.x - P.x, l.z - P.z); return d > a && d < b; }); return L.length ? pick(L) : nearestOf(LANDMARKS.filter((l) => Math.hypot(l.x - P.x, l.z - P.z) > 120), P.x, P.z); };
const behind = (S, c, why) => S.until(() => c.dead || c.gone || (G.player.car !== c && Math.hypot(c.x - G.player.x, c.z - G.player.z) > 90)).then(() => S.fail(why)).catch(() => {});
export const DUTY = {
  police: { name: 'Borrowed Badge', about: 'Three stolen cars. You, of all people.', run: async (S) => { const c = G.player.car; S.st.quiet = true; c.light[3] = 1; behind(S, c, 'You lost the cruiser'); for (let i = 0; i < 3; i++) { const k = far(260, 800), w = S.kerb(k); S.obj(`Call ${i + 1} of 3: stolen car near ${k.name}`); S.clock(Math.hypot(w.x - c.x, w.z - c.z) / 8 + 45, 'They were long gone'); await S.goto(w.x, w.z, null, { car: true, r: 80, name: k.name }); S.noclock(); const v = S.car(pick(['coupe', 'sedan', 'muscle', 'suv', 'hatch']), w.x, w.z, w.h, { hp: 420 }); await S.hunt(v, [far(300, 1500), far(300, 1500), far(300, 1500)], { text: 'Ram the stolen car until it stops', name: 'Stolen car', stop: true, top: 19 + i * 1.5, k: 1.7, lost: 'They got away' }); v.setDriver(false); v.burn = 0; if (i && chance(.6)) { const L = await S.mob(v, i > 1 ? ['pistol', 'smg'] : ['pistol'], { r: 4, title: 'Car thief' }); await S.wipe(L, 'They’re armed. Deal with it'); } S.release(v); G.cash(500 + i * 350, 'Finder’s fee'); G.audio.ui(5); if (i < 2) await S.until(() => G.player.car === c); } } },
  ambulance: { name: 'Second Opinion', about: 'Three patients. No licence.', run: async (S) => { const P = G.player, c = P.car; S.st.quiet = true; c.light[3] = 1; behind(S, c, 'You lost the ambulance'); for (let i = 0; i < 3; i++) {
    const k = far(240, 900), w = S.kerb(k), s = G.net.walkSpot(w.x, w.z, 1.2), p = S.extra({ x: s.x, z: s.z, h: s.h }); if (p) { p.title = 'Patient'; p.god = true; p.brain = (q) => { q.stop(); if (!q.over) q.gesture('gestic_talk_nervous_01', 5, 3); }; } S.obj(`Patient ${i + 1} of 3: ${k.name}`); S.clock(Math.hypot(w.x - c.x, w.z - c.z) / 8.5 + 38, 'Too late. Somebody’s cousin drove them'); await S.goto(w.x, w.z, null, { car: true, r: 14, stop: true, name: k.name }); S.noclock();
    if (p && !p.gone) { S.obj('Wait for them to climb in'); const t = G.time; p.brain = (q) => { const [x, z] = c.point(0, -c.hl - .5); if (q.go(x, z, 1.7) < 1) q.inn = true; }; await S.until(() => p.inn || p.gone || G.time - t > 16); G.people.remove(p); G.audio.door(c.x, c.z); }
    const h = nearestOf(HOSPITALS, c.x, c.z), e = S.kerb(h), hp0 = c.hp; S.obj(`Get them to ${h.name}`); S.clock(Math.hypot(e.x - c.x, e.z - c.z) / 8.5 + 40, 'They got out and walked'); await S.goto(e.x, e.z, null, { car: true, r: 15, stop: true, name: 'Hospital' }); S.noclock(); const rough = clamp((hp0 - c.hp) / c.S.hp * 3, 0, 1); G.cash(Math.round((450 + i * 300) * (1 - rough * .6)), rough > .4 ? 'Alive, shaken' : 'Good as new'); G.audio.ui(5); G.audio.door(c.x, c.z); } } },
  fire: { name: 'Hot Property', about: 'Three fires. Try not to enjoy it.', run: async (S) => { const P = G.player, c = P.car; S.st.quiet = true; c.light[3] = 1; behind(S, c, 'You lost the engine'); for (let i = 0; i < 3; i++) {
    const k = far(240, 900), w = S.kerb(k), v = S.car(pick(['sedan', 'suv', 'van', 'hatch']), w.x, w.z, w.h, { driver: false }); v.hp = v.S.hp; v.god = true; let fire = 1, out = false, was = G.time; const burn = () => { if (out) return; const n = v.d < 160 ? Math.ceil(fire * 2) : 0; for (let j = 0; j < n; j++) { if (chance(.55)) G.fx.put('fire', v.x + rand(-.8, .8), v.y + rand(.6, 1.4), v.z + rand(-1.4, 1.4), 0, 1.2, 0, 1 + fire); if (chance(.22)) G.fx.put('soot', v.x, v.y + 2, v.z, rand(-.4, .4), 1.6, rand(-.4, .4), 1.4); } }; G.fun.each.add(burn); S.things.push(() => { out = true; G.fun.each.delete(burn); });
    S.obj(`Fire ${i + 1} of 3: ${k.name}`); S.clock(Math.hypot(w.x - c.x, w.z - c.z) / 7.5 + 45, 'Nothing left to put out'); await S.until(() => { S.mark(v.x, v.z, { r: 3, name: k.name, route: true }); return P.car === c && Math.hypot(v.x - c.x, v.z - c.z) < 26 && c.speed < 1.5; }); S.unmark(); S.noclock(); S.obj('Hold E to spray it'); S.st.act = () => (P.car === c && Math.hypot(v.x - c.x, v.z - c.z) < 30 ? { t: 'Hold to spray', f: () => {} } : null); was = G.time;
    await S.until(() => { const dt = G.time - was; was = G.time; const d = Math.hypot(v.x - c.x, v.z - c.z); if (key.has('KeyE') && P.car === c && d < 30) { fire = Math.max(0, fire - dt / 6); const y = c.y + 3.1, T = d / 17, ux = (v.x - c.x) / T, uz = (v.z - c.z) / T; for (let j = 0; j < 5; j++) G.fx.put('splash', c.x + c.fx * 2 + rand(-.1, .1), y, c.z + c.fz * 2, ux + rand(-.9, .9) - c.fx * 2 / T, 2.4 + rand(-.4, .6), uz + rand(-.9, .9) - c.fz * 2 / T, 5); if (chance(.3)) G.fx.put('steam', v.x + rand(-1, 1), v.y + 1, v.z + rand(-1, 1), 0, 1, 0, 1.3); } else fire = Math.min(1, fire + dt * .03); G.ui.gauge('Fire', fire); return fire <= 0; }); out = true; G.fun.each.delete(burn); S.st.act = null; G.ui.gauge(null); v.god = false; G.cash(550 + i * 350, 'Grateful insurer'); G.audio.ui(5); } } },
};
const go = (id, name, about, run, done) => { const m = { id: 'fun_' + id, side: true, free: true, fun: true, name, about, done, stages: [{ car: true, run }] }; G.story.start(m); };

// ------------------------------------------------------------ hidden bags
const B = (a, b, up) => ({ ...LL(a, b), up });
export const BAGS = [[40.7034, -74.0168], [40.7062, -74.0180], [40.7117, -74.0165], [40.7080, -74.0020], [40.7125, -74.0055], [40.7153, -73.9988], [40.7118, -73.9905], [40.7160, -73.9880], [40.7205, -73.9925], [40.7250, -74.0050], [40.7310, -73.9975], [40.7265, -73.9820], [40.7330, -74.0100], [40.7360, -73.9900], [40.7422, -73.9882], [40.7480, -74.0045], [40.7440, -73.9720], [40.7540, -73.9840], [40.7575, -73.9860], [40.7650, -73.9745], [40.7590, -73.9640], [40.7035, -73.9900], [40.7005, -73.9965], [40.6960, -73.9975], [40.6918, -73.9758], [40.6935, -73.9900], [40.7140, -73.9670], [40.7060, -73.9690], [40.7665, -73.8745], [40.7728, -73.8745]].map((q) => B(...q)).concat([[40.7533, -73.9766], [40.7489, -73.9682], [40.7575, -74.0025], [40.7424, -74.0060], [40.7032, -74.0092], [40.7320, -73.9780], [40.6945, -73.9790], [40.6903, -73.9822], [40.7484, -73.9857], [40.7130, -74.0132]].map((q) => B(...q, true)));

// ------------------------------------------------------------ an invented stock market
export const FIRMS = [['CRWN', 'Crownpoint Holdings', 184, .011, 'Glass towers with nobody in them'], ['YELO', 'Yellowbird Cabs', 22, .016, 'You drive for them. Sort of'], ['LKYP', 'Lucky Penny Stores', 41, .012, 'Corner shops. Easily robbed'], ['HDSN', 'Hudson Steam & Light', 67, .007, 'The smoke in the street is theirs'], ['SKYH', 'Skyhop Airways', 35, .017, 'Half the tails at LaGuardia'], ['EVER', 'Everlast Funerals', 58, .008, 'Never short of customers'], ['GRND', 'Groundhog Insurance', 73, .012, 'Hates explosions'], ['PIGN', 'Pigeon Telecom', 12, .024, 'Your phone bill, and luck']];
class Market {
  constructor() { this.t = 0; bus.on('explode', (c) => { this.news('GRND', -.012); if (c.type === 'taxi') this.news('YELO', -.02); if (c.type === 'liner' || c.type === 'jet') this.news('SKYH', -.14); }); bus.on('died', () => this.news('EVER', .003)); bus.on('robbed', () => this.news('LKYP', -.05)); bus.on('fare', () => this.news('YELO', .012)); }
  get D() { const f = F_(); if (!f.mkt) { f.mkt = { at: this.now(), p: {}, h: {} }; for (const [k, , b] of FIRMS) { f.mkt.p[k] = b; f.mkt.h[k] = [b]; } for (let i = 0; i < 24; i++) this._step(f.mkt); } return f.mkt; }
  now() { return G.day * 24 + G.hour; }
  news(k, v) { if (!G.story) return; this.D.p[k] *= 1 + v; }
  _step(M) { for (const [k, , b, vol] of FIRMS) { const g = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283 * Math.random()); M.p[k] = clamp(M.p[k] * Math.exp(vol * g * 1.6 + .02 * Math.log(b / M.p[k])), b * .12, b * 9); const h = M.h[k]; h.push(+M.p[k].toFixed(2)); if (h.length > 40) h.shift(); } }
  update() { const M = this.D, n = Math.min(60, Math.floor((this.now() - M.at) * 4)); if (n > 0) { for (let i = 0; i < n; i++) this._step(M); M.at = this.now(); } }
  worth() { return FIRMS.reduce((s, [k]) => s + (F_().own[k]?.n || 0) * this.D.p[k], 0); }
  buy(k, n) { const p = this.D.p[k], m = Math.min(n, Math.floor(G.money / p)); if (m < 1) return 'You can’t afford one share.'; const o = F_().own[k] = F_().own[k] || { n: 0, c: 0 }; o.c += m * p; o.n += m; G.cash(-Math.round(m * p), k); return `Bought ${m}.`; }
  sell(k, n) { const o = F_().own[k]; if (!o?.n) return 'You don’t own any.'; const m = Math.min(n, o.n), p = this.D.p[k]; o.c -= o.c * m / o.n; o.n -= m; G.cash(Math.round(m * p), k); if (!o.n) delete F_().own[k]; return `Sold ${m}.`; }
}

// ------------------------------------------------------------ the lot
export class Pastimes {
  constructor() {
    this.each = new Set(); this.market = new Market(); this.t = 0; this.ping = 0; const g = new THREE.TorusGeometry(1, .032, 8, 44); this.hoop = [0xffb02e, 0xbfd7e6].map((c, i) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i ? 1 : 3), transparent: true, opacity: i ? .35 : .95, depthWrite: false })); m.visible = false; m.frustumCulled = false; m.renderOrder = 57; G.view.scene.add(m); return m; });
    bus.on('sat', (c) => { const T = DUTY[c.type]; if (T && !this['told' + c.type]) { this['told' + c.type] = true; G.ui.toast(`G starts a shift: ${{ police: 'chase stolen cars', ambulance: 'collect patients', fire: 'put out fires' }[c.type]}. H works the siren`); } });
  }
  /** The next gate and the one after it. */
  rings(a, p, n, r) { const [A, Z] = this.hoop; A.visible = !!a; Z.visible = !!(a && n); if (!a) return; const set = (m, q, f, t) => { m.position.set(q.x, q.y, q.z); m.scale.setScalar(r); m.rotation.set(0, Math.atan2(t.x - f.x, t.z - f.z), 0); m.updateMatrixWorld(); }; set(A, p, a, n || p === a ? (n || p) : { x: p.x * 2 - a.x, z: p.z * 2 - a.z }); if (n) set(Z, n, p, { x: n.x * 2 - p.x, z: n.z * 2 - p.z }); }
  best(id) { const m = F_().medals[id]; return m ? MEDAL[m.m] : ''; }

  /** What E does here, on foot or at the wheel. */
  action() {
    if (!idle()) return null; const P = G.player, c = P.car;
    if (c) {
      if (c.speed > 3 && !(c.V.craft && !c.wing?.air)) return null; if (!G.police.heat && c.speed < 5) { const L = TRIALS.filter((T) => fits(T, c) && (T.stops ? near(kerb(T), 24) : near(T, T.id === 'circuit' ? 1500 : 75))), say = (T) => `${T.name}${this.best(T.id) ? ` (${this.best(T.id)})` : ''}`, f = (T) => go(T.id, T.name, this.best(T.id) ? `Your best: ${clock(F_().medals[T.id].t)}` : 'Through every gate, as fast as you can.', (S) => trial(S, T)); if (L.length === 1) return { t: `Time trial: ${say(L[0])}`, f: () => f(L[0]) }; if (L.length) return { t: 'Time trials', f: async () => { const i = await ask([...L.map(say), 'Not now.']); if (L[i] && idle() && G.player.car === c) f(L[i]); } }; }
      if (!road(c) || c.speed > 1.5) return null; for (const w of WORKS) if (dist2(kerb(w).x, kerb(w).z, c.x, c.z) < 15 * 15) return { t: w.name, f: () => { workshop(w, c).catch((e) => console.error(e)); } };
      for (const h of ALL()) if (owned(h) && c !== G.cab && !DUTY[c.type]?.x && dist2(kerb(h).x, kerb(h).z, c.x, c.z) < 14 * 14) { if (G.police.heat) return { t: 'Lose the police before you park', f: () => {} }; return c.hl > 3.3 ? { t: 'Too long for the garage', f: () => {} } : cars(h).length < h.slots ? { t: 'Put this car in the garage', f: () => putAway(h, c) } : { t: 'The garage is full', f: () => {} }; } return null;
    }
    if (G.police.heat) return null; for (const h of ALL()) if (!owned(h) && near(door(h), 2.6)) return { t: `${h.name}: for sale`, f: () => { atHome(h).catch((e) => console.error(e)); } };
    for (const J of LEAPS) if (near(door(J), 3)) return { t: `Take the lift to the roof${this.best(J.id) ? ` (${this.best(J.id)})` : ''}`, f: () => go(J.id, J.name, 'Jump. Open the parachute with Space.', (S) => leap(S, J)) }; return null;
  }
  update(dt) {
    for (const f of this.each) f(); if (G.mode === 'play' && hit.has('KeyG')) { const c = G.player.car, T = c && DUTY[c.type]; if (T) { if (!idle()) G.ui.toast('Not now. You have somewhere to be.'); else if (G.police.heat) G.ui.toast('Lose the police first'); else go('duty', T.name, T.about, T.run, 'Shift over'); } }
    if ((this.t -= dt) < 0) { this.t = .25; this.market.update(); this._bags(); }
  }
  // ------------------------------------------------------------ bags of cash
  _bags() { const P = G.player, got = F_().bags, L = this.close = []; let m = 60; BAGS.forEach((b, i) => { if (got.includes(i)) return; const d = Math.hypot(b.x - P.x, b.z - P.z); if (d > 170 || !G.city.ready(b.x, b.z)) return; if (b.y === undefined) { if (b.up) b.y = G.city.deck(b.x, b.z, 900); else { const s = G.city.surface(b.x, b.z); if (s === 0 || s === 1 || s === 7) { const w = G.net.walkSpot(b.x, b.z, 3); b.x = w.x; b.z = w.z; } G.city.push(b, .6, G.city.terrain(b.x, b.z) + .8); b.y = G.city.ground(b.x, b.z, G.city.terrain(b.x, b.z) + 1); } } L.push(b); const h = Math.hypot(d, P.y - b.y); m = Math.min(m, h); if (h < (P.car ? 6 : 1.8)) this._got(i); }); if (m < 45 && G.time > this.ping && !G.story.active) { this.ping = G.time + .5 + m / 18; const b = L.reduce((a, q) => (dist2(q.x, q.z, P.x, P.z) < dist2(a.x, a.z, P.x, P.z) ? q : a)); G.audio.tone(1250, .12, .10, b.x, b.z, { to: 1700 }); } }
  _got(i) { const L = F_().bags; L.push(i); G.audio.ui(5); G.cash(L.length === BAGS.length ? 50000 : 500, 'Hidden bag'); G.ui.card(L.length === BAGS.length ? 'Every last one' : 'Hidden bag', `${L.length} of ${BAGS.length}`, 3); G.save(); }
  draw(F) { for (const b of this.close || []) if (b.y !== undefined && !F_().bags.includes(BAGS.indexOf(b))) { const d = Math.hypot(b.x - G.view.camera.position.x, b.z - G.view.camera.position.z); if (d < 90) F.hold('case', b.x, b.y + .95 + Math.sin(G.time * 2.2) * .08, b.z, G.time * 1.1); } }

  marks() {
    const L = []; if (!G.story?.data) return L; for (const h of ALL()) L.push({ x: h.x, z: h.z, k: owned(h) ? (h.slots && GARAGES.includes(h) ? 'garage' : 'home') : 'sale', name: owned(h) ? h.name : `${h.name}, ${money(h.cost)}` }); for (const w of WORKS) L.push({ x: w.x, z: w.z, k: 'work', name: w.name }); for (const T of TRIALS) L.push({ x: T.x, z: T.z, k: 'trial', name: `${T.name}: bring ${RIDE[T.kind]}${this.best(T.id) ? `, ${this.best(T.id)}` : ''}`, small: true }); for (const J of LEAPS) L.push({ x: J.x, z: J.z, k: 'leap', name: `Leap: ${J.name}${this.best(J.id) ? `, ${this.best(J.id)}` : ''}`, small: true });
    for (const s of G.air?.marks() || []) L.push({ ...s, k: 'craft', i: s.k }); for (const s of G.port?.stops || SHUTTLES) L.push({ x: s.x, z: s.z, k: 'bus', name: s.name }); L.push({ x: 9900, z: -4560, k: 'craft', i: 'plane', name: 'LaGuardia Airport' }); return L;
  }
  beacons() { if (!idle() || G.police.heat) return []; const L = [], P = G.player, c = P.car; if (c) { for (const w of WORKS) if (road(c) && near(w, 90)) L.push({ x: kerb(w).x, z: kerb(w).z, r: 2.6, c: 0xffcf5c }); for (const T of TRIALS) if (fits(T, c) && T.kind !== 'plane' && near(T, 200) && T.kind !== 'boat') { const q = T.stops ? kerb(T) : T; L.push({ x: q.x, z: q.z, r: 3, c: 0x57e0c0 }); } } else { for (const h of ALL()) if (near(h, 70) && !owned(h)) L.push({ x: door(h).x, z: door(h).z, r: .8, c: 0xbfd7e6 }); for (const J of LEAPS) if (near(J, 110)) L.push({ x: door(J).x, z: door(J).z, r: .9, c: 0xff9de1 }); } return L; }
  /** The nearest of each kind of place, for the phone. */
  nearby() { const P = G.player, M = this.marks(), n = (k, label, f = () => true) => { const L = M.filter((m) => m.k === k && f(m)); if (!L.length) return null; const b = nearestOf(L, P.x, P.z); return { label, ...b, d: Math.hypot(b.x - P.x, b.z - P.z) }; }; return [n('work', 'Workshop: repairs, paint, upgrades'), n('home', 'Your nearest bed'), n('sale', 'Home for sale'), n('leap', 'Building to jump off'), n('trial', 'Time trial'), n('craft', 'Boats, helicopters and planes'), n('bus', 'Airport shuttle', (m) => !/LaGuardia/.test(m.name) || P.x > 5400)].filter(Boolean); }
}
