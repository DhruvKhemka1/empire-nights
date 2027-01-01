// Banks: what they look like inside, and everything that happens once you stop being a customer.
import { G, key } from './g.js';
import { bus, clamp, rand, pick, chance, money } from './core.js';
import { LL } from './places.js';
import { TAG } from './room.js';
import { brick } from './build.js';
import { cashCart, roundDoor } from './rooms.js';
import { ARMS } from './arms.js';
import { speak } from './kit.js';

const stamp = () => G.day * 24 + G.hour, FD = () => (G.story.data.crime = G.story.data.crime || { own: {}, robbed: {}, sold: 0, jobs: 0 });
const B = (id, name, lat, lon, size, o) => ({ id, name, ...LL(lat, lon), size, ...o });
/** size: 1 a branch, 2 a proper bank, 3 a palace. till: what one drawer holds; cart: what one trolley holds. */
export const BANKS = [
  B('iron', 'Ironbridge Savings', 40.6924, -73.9909, 1, { till: 700, cart: 5200, wall: '#d9d2c2', trim: '#274b46', floor: '#cfc8b8' }),
  B('canal', 'Canal Street Credit Union', 40.7178, -74.0003, 1, { till: 800, cart: 5600, wall: '#d6c9a8', trim: '#7a1f1a', floor: '#b9b2a2' }),
  B('dock', 'Dockside Mutual', 40.7105, -73.9633, 1, { till: 650, cart: 4800, wall: '#c9d2d4', trim: '#24425c', floor: '#aeb4b4' }),
  B('blue', 'Bluestone Savings', 40.7372, -73.9908, 2, { till: 1100, cart: 9500, wall: '#dcd6c8', trim: '#26364a', floor: '#d5cebf' }),
  B('tide', 'First Tidewater Bank', 40.7061, -74.0114, 3, { till: 1700, cart: 16000, wall: '#ddd3bd', trim: '#3a2a1c', floor: '#e0d8c6' }),
  B('pike', 'Halloran & Pike Trust', 40.7567, -73.9748, 3, { till: 1900, cart: 18000, wall: '#e2ddd2', trim: '#1e2b26', floor: '#d8d3c8' }),
];
const closed = (b) => stamp() - (FD().robbed['bank_' + b.id] ?? -99) < 30, hours = () => G.hour >= 7 && G.hour < 21;
for (const b of BANKS) {
  b.open = () => (closed(b) ? 'Closed while they count what’s left' : !hours() ? 'The bank opens at seven' : null);
  b.enter = (I) => { b.heist = new Heist(I, b); }; b.update = (I, dt) => b.heist?.update(dt); b.leave = () => { b.heist?.over(); b.heist = null; }; b.crime = (I, kind, victim) => b.heist?.crime(kind, victim);
}

// ------------------------------------------------------------ the building
export function bankRoom(R, D, I) {
  const b = D.bank, s = b.size, w = [5.2, 7.5, 10][s - 1], L = [10, 13.5, 19][s - 1], H = [3.5, 4.6, 6.6][s - 1], M = (c, t = TAG.marble, r = .2) => [c, t, r], wall = [b.wall, s > 1 ? TAG.marble : TAG.plain, s > 1 ? .3 : .85], vx = s === 1 ? -1.6 : -w + 4.2, vw = [2.4, 2.8, 3.6][s - 1], vd = [4.2, 5, 7][s - 1], t = L - 4.0; R.h = H; R.lampTint = [1, .90, .76]; R.sub = ['Member owned', 'Since 1902', 'Discretion since 1871'][s - 1]; R.way = [0, 1.5, 0]; R.cam = s > 1 ? 1 : .85; R.bank = b;
  R.floor(-w, 0, w, L, M(b.floor, TAG.marble, .16), { name: 'Banking hall', ceil: [s > 1 ? '#efe8da' : '#dad8d2', s > 1 ? TAG.plain : TAG.ceiling, .9] }).floor(vx - vw, L, vx + vw, L + vd, M('#9ba1a4', TAG.steel, .35), { h: 3, name: 'Vault', ceil: ['#4b5054', TAG.steel, .5] });
  R.shell(-w, 0, w, L + vd, wall, { skirt: b.trim }).wall(-w, L, w, L, wall, { gaps: [[vx - 1, vx + 1, 2.3]], t: .5, trim: '#3b4046', skirt: b.trim }); R.wall(vx - vw, L, vx - vw, L + vd, M('#7f878c', TAG.steel, .4), { h: 3, skirt: false }).wall(vx + vw, L, vx + vw, L + vd, M('#7f878c', TAG.steel, .4), { h: 3, skirt: false });
  for (const [sd, x] of [['e', vx - vw + .09], ['w', vx + vw - .09]]) R.panel(sd, x, L + .3, L + vd, .1, 2.6, ['#b08a48', TAG.boxes, .35]); R.panel('n', L + vd - .02, vx - vw, vx + vw, .1, 2.6, ['#b08a48', TAG.boxes, .35]); R.tubeLight(vx, L + vd * .35, 20, 1.4).tubeLight(vx, L + vd * .75, 20, 1.4);
  R.door('s', 0, 0, { w: 1.1, h: 2.4, c: b.trim, c2: b.trim, metal: s > 1 ? .5 : 0, glass: true }); const n = s + 1; for (let i = 0; i < n; i++) for (const k of [-1, 1]) { const a = 1.1 + i * (w - 1.3) / n; R.window('s', .02, k > 0 ? a : -a - (w - 1.3) / n + .5, k > 0 ? a + (w - 1.3) / n - .5 : -a, .8, H - .8, { frame: b.trim, bars: 1 }); }
  // the counter, with glass on it, and a way through at the right-hand end
  const c0 = -w, c1 = w - 1.3, cl = c1 - c0, tills = [3, 4, 6][s - 1]; R.counter((c0 + c1) / 2, t, 2, cl, { c: b.trim, trim: s > 1 ? '#8a6a3c' : '#b9b2a2', top: '#e9e2d2', topTag: TAG.marble, h: 1.12, d: .7 }); R.solid((c0 + c1) / 2, t, cl, .1, 1.9, { base: 1, plan: false, glass: true }); { const S = R.S; S.paint(s > 1 ? '#b98a3a' : '#9aa0a3', .25, .9); for (let i = 0; i <= tills; i++) S.box(.05, .85, .05, c0 + cl * i / tills, 1.12, t); S.box(cl, .05, .05, (c0 + c1) / 2, 1.97, t); if (s > 1) for (let i = 0; i < tills * 5; i++) S.bar(c0 + cl * (i + .5) / tills / 5, 1.42, t, c0 + cl * (i + .5) / tills / 5, 1.97, t, .009, 5); }
  R.tills = []; for (let i = 0; i < tills; i++) { const x = c0 + cl * (i + .5) / tills; R.till(x + .3, t + .1, 0, 1.12); R.officeChair(x, t + 1.15, 2); R.tills.push({ x, z: t + .95, got: false }); R.sign(['DEPOSITS', 'ENQUIRIES', 'CASHIER', 'FOREIGN', 'CASHIER', 'LOANS'][i], 'n', t, x, 2.16, .95, .18, { bg: b.trim, fg: '#f2e2b8', glow: .5, font: 'Arial' }); }
  R.sign(b.name.toUpperCase(), 'n', L - .25, s === 1 ? 1.6 : 1.2, H - [.62, 1.1, 1.7][s - 1], [5.4, 7.6, 11][s - 1], [.5, .72, 1.1][s - 1], { bg: b.trim, fg: '#f0cf86', glow: .45 });
  // the manager
  const mx = w - 2.1, mz = [3.2, 3.6, 5][s - 1]; R.rug(mx, mz, 3, 2.6, '#3a2a2a').desk(mx, mz, 3, 1.7, { c: '#4a2c1a' }).officeChair(mx + .95, mz, 3).chair(mx - 1, mz - .45, 1).chair(mx - 1, mz + .45, 1).cabinet(w - .35, mz + 1.6, 3, 4); if (s > 1) R.wall(w - 4.2, mz - 2.3, w, mz - 2.3, [b.trim, TAG.wood, .5], { h: 1.1 }).wall(w - 4.2, mz + 2.3, w, mz + 2.3, [b.trim, TAG.wood, .5], { h: 1.1 }).plant(w - 3.8, mz + 1.9, 1.5);
  if (s > 1) for (const x of s > 2 ? [-5.6, 5.0] : [-4.2]) for (let z = 4; z < t - 1.5; z += s > 2 ? 4.2 : 4.6) if (!(x > 0 && Math.abs(z - mz) < 2.9)) R.column(x, z, s > 2 ? .42 : .3); R.stanchions([[-1.6, t - 3.6], [-1.6, t - 2.0]]).stanchions([[.0, t - 3.6], [.0, t - 2.0]]); if (s > 1) R.sofa(-w + .6, 2.6, 1, 2.1, '#3d3a36').plant(-w + .5, 1.0, 1.6); R.table(-w + 1.2, s > 1 ? 5.6 : 3.4, 1, 1.3, .5, 1.05, '#6a4a30');
  const gx = s > 1 ? 4 : 3, gz = Math.max(2, Math.round(L / 4.4)); for (let i = 0; i < gx; i++) for (let j = 0; j < gz; j++) { const x = -w + (i + .5) * 2 * w / gx, z = (j + .5) * L / gz; if (s === 1) R.tubeLight(x, z, 22, 1.3); else R.pendant(x, z, [0, 27, 50][s - 1], [0, .8, 1.7][s - 1], '#b98a3a'); }
  // the money
  const carts = [[-1.3, 1.5], [1.3, 1.5], [0, 3.1], [-2.2, 3.4], [2.2, 3.4], [-1, 5.4], [1.4, 5.4]].filter(([x, z]) => Math.abs(x) < vw - .6 && z < vd - .8).slice(0, [2, 4, 6][s - 1]); R.loot = carts.map(([x, z], k) => ({ k, lx: vx + x, lz: L + z, got: false, ...R.part(vx + x, L + z, k % 2 ? 0 : 1, (K) => cashCart(K), [.9, .6, 1.0]) }));
  R.vault = R.part(vx - 1.05, L - .32, 0, (K) => roundDoor(K, 1.05, 2.3)); R.gate = R.solid(vx, L, 2, .7, 2.3, { plan: false });
  R.spot('in', 0, 1.5, 0).spot('hall', 0, t - 2.6, 0).spot('pad', vx + 1.35, L - .8, 0).spot('vault', vx, L + 1.6, 0).spot('manager', mx + .95, mz, -Math.PI / 2).spot('gate', w - .7, t, 0).spot('behind', 0, t + 1.6, Math.PI);
  R.act('out', 0, .7, 1.3, () => (b.heist?.on ? `Run for it${b.heist.bag ? `  (${money(b.heist.bag)})` : ''}` : 'Go outside'), (I2) => b.heist.run());
  R.act('rob', 0, t - 1.2, 2.6, () => (b.heist?.on ? null : 'Talk to the teller'), () => b.heist.counter());
  R.tills.forEach((q, i) => R.act('till' + i, q.x, q.z + .15, .95, () => (!b.heist?.on || q.got ? null : 'Hold to empty the drawer'), () => b.heist.hold(R.acts.find((a) => a.k === 'till' + i), 2.2, 'Emptying the drawer', () => { q.got = true; b.heist.take(Math.round(b.till * rand(.75, 1.35))); })));
  R.loot.forEach((q, i) => R.act('cart' + i, q.lx, q.lz, 1.45, () => (!b.heist?.open || q.got ? null : 'Hold to load the bag'), () => b.heist.hold(R.acts.find((a) => a.k === 'cart' + i), 3.6, 'Loading the bag', () => { q.got = true; q.hide(); b.heist.take(Math.round(b.cart * rand(.85, 1.2))); })));
  R.act('pad', vx + 1.35, L - .7, 1.15, () => b.heist?.padText(), () => b.heist.pad());
  // who works here, who banks here
  const people = R.tills.map((q, i) => ({ who: 'crowd', x: q.x, z: t + .85, h: Math.PI, staff: true, title: 'Teller', key: 'teller' + i })); if (s > 1 || people.length > 2) people.splice(1, 1); for (const p of people) R.person(p); R.person({ who: pick(['theo', 'hale'].map(() => 'crowd')), x: mx + .8, z: mz, h: -Math.PI / 2, staff: true, title: 'Manager', key: 'manager', sit: .64 });
  const G0 = [[1.5, 1.3], [-2.4, 1.3], [w - .8, t - 1.4]]; for (let i = 0; i < Math.min(s, 3); i++) R.person({ who: 'guard', x: G0[i][0], z: G0[i][1], h: i === 2 ? Math.PI : .2, brave: true, title: 'Guard', key: 'guard' + i, hp: 90 + s * 25 }); const q = [[-.8, t - 1.1], [-.8, t - 2.3], [-.8, t - 3.5], [-w + 1.9, s > 1 ? 5.6 : 3.4], [2.1, t - 1.1]]; for (let i = 0; i < 2 + s; i++) R.person({ who: 'crowd', x: q[i % 5][0], z: q[i % 5][1], h: i === 3 ? -Math.PI / 2 : 0, gesture: chance(.3) ? 'cell_phone_textmessage' : null });
}

// ------------------------------------------------------------ robbing it
const SECS = [70, 60, 50], MAX = [3, 4, 6];
export class Heist {
  constructor(I, b) { this.I = I; this.b = b; this.R = I.room; this.on = false; this.open = false; this.card = false; this.bag = 0; this.cops = []; this.wave = 0; this.t = 0; this.opts = b.plan || {}; }
  get left() { return this.R.tills.filter((q) => !q.got).length + this.R.loot.filter((q) => !q.got).length; }
  who(k) { return this.R.who?.[k]; }
  /** At the counter, while everybody is still calm. */
  async counter() {
    const P = G.player, gun = ARMS[P.arm].gun, tl = this.who('teller0'); if (this.on) return; const i = await this.ask(['“This is a robbery. Everybody down.”', 'Ask about a savings account.', 'Nothing.']); if (i === 0) { if (!gun) { const g = ['shotgun', 'smg', 'pistol'].find((k) => P.own[k] && P.guns[k].mag + P.guns[k].ammo > 0); if (!g) { G.ui.toast('You need a gun for that conversation'); return; } P.arm = g; G.ui.arm(); } await speak(pick(['danny!: This is a robbery! Everybody on the floor! Yes, you as well!', 'danny!: Nobody move! Actually, no. Move. Down. On the floor!'])).catch(() => {}); this.start(); } else if (i === 1 && tl) { await speak(pick(['bank: We offer nought point one percent, sir. You could also set fire to it.', 'bank: There’s a fee for opening, a fee for closing, and a fee for asking.', 'bank: Have you banked with us before, sir? You look like you’d rather we hadn’t noticed.']), { bank: tl }).catch(() => {}); }
  }
  async ask(L) { const P = G.player, was = P.frozen; P.frozen = true; try { return await G.ui.choose(L); } finally { P.frozen = was; } }
  /** Guns out. quiet: nobody has reached the button yet. */
  start(o = {}) {
    if (this.on || !this.I.on) return; this.on = true; this.t = 0; const s = this.b.size; if (this.opts.silent && !o.loud) { this.eta = this.opts.eta || 150; bus.emit('heist', this.b); this.say(); return; } this._loud(o); bus.emit('heist', this.b);
  }
  /** Now everybody knows. */
  _loud(o = {}) {
    if (this.loud) return; this.loud = true; const s = this.b.size; if (this.opts.silent) this.eta = this.t + 50; else this.eta = this.opts.eta || SECS[s - 1] + (o.quiet ? 45 : 0); this.I.place.hold = true; this.I.scare(G.player.x, G.player.z, 90, 2); G.audio.alarm?.(true); bus.emit('alarm', this.b); for (let i = 0; i < 3; i++) { const g = this.who('guard' + i); if (g && !g.down && !g.dead && !this.opts.noGuards) G.after(.5 + i * 1.2, () => { if (!g.gone && !g.down && this.on) G.arms.arm(g, 'pistol', { side: 'foe', k: .6, slow: 1.4 }); }); }
    for (const p of this.I.locals) if (!p.gunner && !p.local.brave) { p.runs = false; p.scared = 1e6; } this.say();
  }
  crime(kind, victim) { if (kind === 'gunshot' || kind === 'blast' || victim) { if (!this.on) this.start({ loud: true }); else if (!this.loud) this._loud(); } }
  say() { if (!this.on || this.opts.quiet) return; const n = Math.max(0, Math.ceil(this.eta - this.t)), L = this.R.loot.some((q) => !q.got), what = !this.left ? 'That’s all of it. Get out' : this.open ? (L ? 'Load the bag' : 'Empty the drawers, or get out') : this.opening ? 'The vault is opening' : this.card ? 'Open the vault' : 'Get the manager’s key card, or blow the vault'; G.ui.objective(`${this.opts.say?.(this) || what}${n && !this.wave ? `. Police in ${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : ''}`); }
  take(n) { this.bag += n; G.audio.ui(5); G.ui.notice(`In the bag: ${money(this.bag)}`, 'gain'); G.player.carry = 'case'; bus.emit('loot', n, this); }
  /** Press and hold. */
  hold(a, secs, label, done) { this.h = { a, t: 0, secs, label, done }; }
  padText() { if (!this.on || this.open || this.opening) return null; const P = G.player; if (this.card) return 'Swipe the manager’s card'; if (this.opts.code) return 'Type in the code'; if (P.own.charge && P.guns.charge && P.guns.charge.mag + P.guns.charge.ammo > 0) return 'Plant an explosive on the door'; return 'It needs a key card'; }
  pad() {
    const P = G.player, R = this.R; if (this.card || this.opts.code) { this.opening = true; G.audio.ui(3); G.ui.toast('Time lock: eight seconds'); G.after(8, () => this._open(false)); this.say(); return; } const c = P.guns.charge; if (!(P.own.charge && c && c.mag + c.ammo > 0)) { G.ui.toast('Find the manager. He’ll have a card'); G.audio.ui(2); return; }
    if (c.mag > 0) c.mag--; else c.ammo--; G.ui.arm(); this.opening = true; const s = R.spots.pad; G.ui.toast('Get clear. Four seconds'); G.arms.packs?.length; this.say(); G.after(4, () => { if (!this.I.on || this.I.room !== R) return; const x = s.x - 1.35, z = s.z + .5; G.fx.boom(x, R.y + 1, z); G.audio.boom(x, z); const d = Math.hypot(P.x - x, P.z - z); G.shake = clamp(9 / (1 + d * .2), 0, 5); if (d < 5) G.people.hurt(P.p, (1 - d / 5) * 120, null, P.x - x, P.z - z, 6); for (const p of [...this.I.locals]) { const e = Math.hypot(p.x - x, p.z - z); if (e < 4) G.people.hurt(p, (1 - e / 4) * 160, P.p, p.x - x, p.z - z, 7); } this._open(true); });
  }
  _open(blown) { const R = this.R; if (!this.I.on || this.I.room !== R || this.open) return; this.opening = false; this.open = true; R.gate.t = -9; R.grid = null; const v = R.vault; let t = 0; (R.tick ||= []).push((dt) => { if (t >= 1) return; t = Math.min(1, t + dt * (blown ? 3 : .45)); const e = 1 - (1 - t) ** 2; v.turn(-1.9 * e); if (blown) v.tilt(.10 * e); }); G.audio.clang(R.spots.pad.x, R.spots.pad.z); this.say(); bus.emit('vault', this.b); }
  update(dt) {
    const R = this.R, P = G.player, h = this.h; if (h) { const near = Math.hypot(h.a.x - P.x, h.a.z - P.z) < h.a.r + .5; if (!near || P.p.down || !(key.has('KeyE') || this.auto)) { this.h = null; G.ui.gauge(null); } else { h.t += dt; P.p.turnTo(h.a.x, h.a.z); G.ui.gauge(h.label, h.t / h.secs); if (h.t >= h.secs) { this.h = null; G.ui.gauge(null); h.done(); this.say(); } } }
    if (!this.on) return; this.t += dt; if (this.opts.silent && !this.loud && this.t > this.eta) this._loud(); if ((this.st = (this.st || 0) - dt) < 0) { this.st = .5; this.say(); } const m = this.who('manager'); if (m && !this.card && Math.hypot(m.x - P.x, m.z - P.z) < 1.9 && !P.p.down) { this.card = true; G.audio.ui(4); G.ui.toast(m.dead || m.down ? 'You take the key card off the manager' : 'The manager hands you his key card'); this.say(); }
    if (this.loud && this.t > this.eta && !this.opts.noPolice) { const alive = this.cops.filter((o) => !o.dead && !o.down && !o.gone).length; if ((this.ct = (this.ct ?? 0) - dt) < 0 && alive < MAX[this.b.size - 1]) { this.ct = this.wave ? rand(9, 15) : 3; this._police(Math.min(2, MAX[this.b.size - 1] - alive)); } }
  }
  async _police(n) { const R = this.R, sw = this.wave++ > 2; if (this.wave === 1) { G.ui.notice('The police are coming in', 'police'); G.audio.ui(2); } for (let i = 0; i < n; i++) { const p = await G.people.cast(sw ? 'swat' : 'cop', { x: R.x + (i ? .7 : -.3), z: R.z + .7, h: 0, kind: 'cast', hp: sw ? 150 : 100 }); if (!p || this.I.room !== R || !this.on) { if (p) G.people.remove(p); return; } p.y = R.y; this.I.locals.push(p); p.local = { brave: true }; this.cops.push(p); G.arms.arm(p, sw && i ? 'smg' : 'pistol', { side: 'foe', k: .62, slow: 1.25 }); p.kind = 'cast'; } }
  /** Out of the door with whatever is in the bag. The money is only yours once nobody is looking for you. */
  run() { const I = this.I; if (!this.on) return I.exit(); if (I.locked) { G.ui.toast(I.locked); return; } const no = this.opts.can?.(this); if (no) { G.ui.toast(no); return; } if (this.opts.out) return this.opts.out(this); const bag = this.bag, b = this.b; FD().robbed['bank_' + b.id] = stamp(); this.over(); return I.leave({ heat: this.heat() }).then(() => { G.ui.objective(null); if (bag) { const L = (FD().loot ||= 0); FD().loot = L + bag; G.player.carry = 'case'; G.ui.toast(`Lose the police to keep the ${money(FD().loot)}`); } G.stats.banks = (G.stats.banks || 0) + 1; bus.emit('robbed', { name: b.name, bank: b.id }); }); }
  heat() { return Math.min(5, this.b.size + (this.wave > 2 ? 2 : 1) + (this.b.size === 1 && !this.wave ? 0 : 0)); }
  over() { if (this.done) return; this.done = true; this.on = false; G.audio.alarm?.(false); G.ui.gauge(null); G.ui.objective(null); }
}
/** The bag from the last bank: yours when they stop looking, theirs if they catch you. */
export function bagged() {
  bus.on('clear', () => { const D = FD(); if (D.loot && !G.police.heat) { const n = D.loot; D.loot = 0; G.player.carry = null; G.cash(n, 'Bank job'); G.ui.card('Clean away', money(n), 4, 'title'); G.audio.ui(3); G.save(); } });
  const lost = () => { const D = FD(); if (D.loot) { G.ui.notice(`You lost the bag: ${money(D.loot)}`, 'loss'); D.loot = 0; } G.player.carry = null; }; bus.on('arrested', lost); bus.on('died', (p) => p.kind === 'player' && lost()); bus.on('swim', lost);
}
