// Cheats: things that stay on until switched off (ON) and things that happen once (NOW). They live on the Cheats page
// (the key left of 1, or Esc > Cheats) and every one can also be typed as a code.
import { G, key } from './g.js';
import { rand, pick, money } from './core.js';
import { ARMS } from './arms.js';
import { Car, SPEC } from './vehicles.js';
import { MISSIONS } from './missions.js';
import { retune } from './pastimes.js';
import { MOST } from './skydive.js';

export const ON = [
  ['iron', 'THICKSKIN', 'Can’t be hurt', 'Bullets, fire and crashes do nothing to you. The police can still arrest you.'],
  ['ammo', 'DEEPPOCKETS', 'Endless bullets', 'No reloading, for every gun you own.'],
  ['boom', 'LOUDNIGHT', 'Exploding bullets', 'Every shot goes off like a bomb. Stand back.'],
  ['fist', 'HAYMAKER', 'Sledgehammer fists', 'One punch sends people flying and caves in cars.'],
  ['legs', 'FIREESCAPE', 'Spring legs', 'Run twice as fast, never tire, jump over cars.'],
  ['tank', 'OLDIRON', 'Unbreakable car', 'Cars you have driven can’t dent, burn or blow up, and crashes don’t hurt you inside.'],
  ['rocket', 'GREENLIGHTS', 'Rocket engine', 'Much faster, with the grip and brakes to match.'],
  ['fly', 'NOTRAFFIC', 'Flying car', 'Hold Shift to climb, C to come down, Space to stop in the air. Land on streets or roofs.'],
  ['horn', 'MOVEIT', 'Angry horn', 'Your horn throws everything in front of you out of the way.'],
  ['blind', 'PAIDINFULL', 'Blind police', 'Nobody comes, whatever you do.'],
  ['slow', 'TREACLE', 'Slow motion', 'The whole city at a third of the speed.'],
  ['riot', 'BADSUNDAY', 'Riot', 'Strangers near you pull guns on each other. Waits while a mission runs.'],
];
const TYPES = [['taxi', 'Cab', 'TAKEMEHOME'], ['coupe', 'Sports coupe', 'MIDLIFE'], ['police', 'Police cruiser', 'BORROWED'], ['bus', 'City bus', 'EVERYBODYOFF'], ['truck', 'Box truck', 'HEAVYLOAD'], ['suv', 'SUV', 'SCHOOLRUN'], ['van', 'Van', 'NOWINDOWS'], ['hatch', 'Hatchback', 'SMALLCHANGE'], ['sedan', 'Sedan', 'BORINGCAR'], ['moto', 'Motorbike', 'ORGANDONOR'], ['scooter', 'Scooter', 'EXTRAPEPPERONI'], ['bicycle', 'Bicycle', 'LEGDAY'], ['muscle', 'Muscle car', 'LOUDPIPES'], ['limo', 'Limousine', 'PROMNIGHT'], ['ambulance', 'Ambulance', 'STILLBREATHING'], ['fire', 'Fire engine', 'CATINATREE'], ['garbage', 'Garbage truck', 'COLLECTIONDAY'], ['heli', 'Helicopter', 'ABOVEITALL'], ['prop', 'Light aircraft', 'CROPCIRCLES']];

const busy = () => (G.black || G.outing ? 'Wait a moment, then try again.' : G.talk.busy ? 'Finish the conversation first.' : null);
/** [id, code, name, what it does (returns what to tell the player), close the page first?] */
export const NOW = [
  ['cash', 'PAYDAY', '$50,000', () => { G.cash(50000, 'Don’t ask'); return `You have ${money(G.money)}.`; }],
  ['guns', 'TRUNKSALE', 'Every weapon, loaded', () => { const P = G.player; P.own.bar = true; for (const [k, n] of [['pistol', 240], ['smg', 640], ['shotgun', 120], ['bottle', 20], ['charge', 20]]) { P.own[k] = true; P.guns[k].mag = ARMS[k].mag; P.guns[k].ammo = Math.max(P.guns[k].ammo, n); } G.audio.reload(P.x, P.z); G.ui.arm(); return 'Keys 3 to 7.'; }],
  ['heal', 'PATCHMEUP', 'Full health and a vest', () => { const P = G.player, p = P.p; if (p.dead || busy()) return busy() || 'Too late for that.'; p.hp = p.max; P.vest = 100; return 'Good as new.'; }],
  ['chute', 'SOFTLANDING', 'Five parachutes', () => { G.player.chutes = MOST; return 'Jump out of anything that flies.'; }],
  ['fix', 'PANELBEATER', 'Fix your car', () => { const c = G.player.car || (G.cab && !G.cab.gone ? G.cab : null); if (!c || c.dead) return 'There is no car left to fix.'; c.mend(); return G.player.car ? 'Not a scratch.' : 'Your cab is as good as new.'; }],
  ['more', 'COMEGETME', 'One more level of police', () => { if (G.cheats.on.has('blind')) return 'Switch off Blind police first.'; if (busy()) return busy(); const h = Math.min(5, G.police.heat + 1); G.police.set(h); return h === 5 ? 'All of them. Good luck.' : `Police level ${h}.`; }],
  ['less', 'LOOKAWAY', 'Lose the police', () => { if (!G.police.heat) return 'Nobody is looking for you.'; G.police.clear(true); return 'They lost interest.'; }],
  ['pin', 'SHORTCUT', 'Go to the marked place', () => G.cheats.jump(), true],
  ['skip', 'LONGSTORY', 'Skip this mission', () => G.cheats.skip(), true],
  ['sun', 'DRYSOCKS', 'Clear sky', () => { if (guest_()) return HOSTS; G.weather('clear'); return 'The rain clears in a minute.'; }],
  ['rain', 'WETSOCKS', 'Rain', () => { if (guest_()) return HOSTS; G.weather('rain'); return 'It will be pouring in a minute.'; }],
  ['day', 'DAYSHIFT', 'Morning', () => { if (guest_()) return HOSTS; G.pass(((9 - G.hour) % 24 + 24) % 24, true); return 'Nine in the morning.'; }],
  ['night', 'NIGHTSHIFT', 'Night', () => { if (guest_()) return HOSTS; G.pass(((22 - G.hour) % 24 + 24) % 24, true); return 'Ten at night.'; }],
];
export const CARS = TYPES.map(([t, name, code]) => ['car_' + t, code, name, () => G.cheats.bring(t, name)]);

export class Cheats {
  constructor() { this.on = new Set(); this.gang = []; this.lot = []; this.fast = null; this.t = 0; this.boomT = 0; }
  /** How fast time runs. */
  get pace() { return this.on.has('slow') ? .35 : 1; }

  toggle(id) { const c = ON.find((q) => q[0] === id), now = !this.on.has(id); if (now) this.on.add(id); else this.on.delete(id); this._apply(id, now); return `${c[2]}: ${now ? 'on' : 'off'}.`; }
  _apply(id, now) { if (id === 'iron') G.player.p.god = now; if (id === 'blind' && now) G.police.clear(true); if (id === 'tank') G.fleet.tank = now; if (id === 'fly') G.fleet.wings = now; if (id === 'riot' && !now) this._calm(); if (id === 'rocket' && !now) this._stock(); }
  /** Run a cheat by id. Returns what to tell the player. */
  async run(id) { if (ON.some((q) => q[0] === id)) return this.toggle(id); const c = [...NOW, ...CARS].find((q) => q[0] === id); return c ? await c[3]() : null; }
  /** Run a typed code. Returns the id it belongs to, or null. */
  find(text) { const s = text.toUpperCase().replace(/[^A-Z]/g, ''); return ([...ON, ...NOW, ...CARS].find((q) => q[1] === s) || [])[0] || null; }

  // ------------------------------------------------------------ one-off things
  bring(type, name) {
    if (busy()) return busy(); if (G.inside.on) return 'Go outside first.'; const P = G.player, a = P.car ? P.car.h : P.yaw, k = G.net.kerbSpot(P.x + Math.sin(a) * 9, P.z + Math.cos(a) * 9), d = Math.hypot(k.x - P.x, k.z - P.z); if (P.car && d < P.car.hl + 6) return 'Move your car along a little first.';
    this.lot = this.lot.filter((c) => !c.gone); while (this.lot.length > 3) { const c = this.lot.shift(); if (c !== P.car && !c.drove) G.fleet.remove(c); else c.keep = false; }
    G.fleet.clearSpot(k.x, k.z, 10); const c = G.fleet.add(G.fleet.make(type, k.x, k.z, k.h)); c.stay = c.keep = true; c.in.hb = true; c.settle(.016); c.y = G.city.ground(k.x, k.z, k.y); this.lot.push(c); if (d > 25 && !G.ui.way_) G.ui.way(k.x, k.z, name); return `${name}: parked ${Math.max(10, Math.round(d * 3.28 / 10) * 10)} feet from you.`;
  }
  /** To the place marked on the map, car and passengers included. */
  async jump() {
    const W = G.ui.way_, P = G.player; if (!W) return 'Open the map and click where you want to go first.'; if (busy()) return busy(); if (P.entering || P.p.down) return 'Get up first.'; const { x, z } = W, c = P.car; G.black = true;
    try { await G.ui.fade(true, .4); const k = c ? G.net.kerbSpot(x, z) : G.net.walkSpot(x, z), keep = c?.keep; if (c) { c.keep = true; c.vx = c.vz = c.yr = 0; } await G.move(k.x, k.z, k.h); if (c && !c.gone && !c.dead) { G.fleet.clearSpot(k.x, k.z, 9, c); c.x = k.x; c.z = k.z; c.h = k.h; c.vx = c.vz = c.yr = 0; c.y = G.city.ground(k.x, k.z, k.y); c.wing = null; c.settle(.016); c.keep = keep; P.cam.snap = true; P.sit(c); } } finally { await G.ui.fade(false, .5); G.black = false; } return 'Here you are.';
  }
  async skip() {
    const S = G.story, D = S.data, m = MISSIONS[D.i]; if (busy() && !S.active) return busy(); if (G.black || G.outing) return busy(); if (S.active?.m.side) { await S.abandon(); return 'Job dropped.'; } if (!m) return 'You have finished them all.'; if (D.i >= MISSIONS.length - 1) return 'Not the last one. You have to end this yourself.';
    if (S.active) await S.abandon(); if (G.inside.on) await G.inside.leave(); D.i++; D.stage = 0; S.settle = 6; G.save(); const n = MISSIONS[D.i]; return `Skipped ${m.name}. Next: ${n.name}.`;
  }

  // ------------------------------------------------------------ things that stay on
  /** Called for each of Danny's shots with what it hit. */
  shot(h) { if (!this.on.has('boom') || h.kind === 'none' || G.time < this.boomT) return; this.boomT = G.time + .2; G.blast(h.x, h.y, h.z, G.player.p, 5, .5); }
  /** Give the borrowed engine back. */
  _stock() { if (this.fast) { this.fast.S = SPEC[this.fast.type]; retune(this.fast); this.fast = null; } }
  update(dt) {
    const O = this.on, P = G.player, p = P.p, c = P.guest ? null : P.car; if (!O.size) return;
    if (O.has('iron')) { p.god = true; if (!p.dead) p.hp = p.max; }
    if (O.has('ammo')) for (const k in P.guns) if (P.own[k]) P.guns[k].mag = ARMS[k].mag;
    if (O.has('legs')) P.stam = 1;
    if (O.has('blind') && G.police.heat) G.police.clear(true);
    if (O.has('tank') && c && !c.dead && (c.hp < c.S.hp || c.burn > 0 || c.dn || c.parts || c.jar || c.flat || c.holes)) c.mend();
    if (O.has('rocket') && this.fast !== c) { this._stock(); if (c) { const S = SPEC[c.type]; c.S = { ...S, a: S.a * 2.6, v: Math.min(88, S.v * 1.5), g: S.g * 1.5, b: S.b * 1.6 }; this.fast = c; } }
    if (O.has('fly') && c && !c.dead && !c.V.craft) this._wings(c, dt);
    if (O.has('horn') && c && P.horn) this._horn(c, dt);
    if (O.has('riot') && (this.t -= dt) < 0) { this.t = .7; this._riot(); }
  }
  /** Climb and dive keys, a word about them the first time, and the glow under the wheels. */
  _wings(c, dt) {
    const W = c.wing || (c.wing = { air: false, v: 0, up: 0, high: 0 }), free = G.mode === 'play' && !G.player.frozen && !G.talk.busy && !G.ui.choosing; W.up = free ? (key.has('ShiftLeft') || key.has('ShiftRight') || key.has('ArrowUp') ? 1 : 0) - (key.has('KeyC') || key.has('ArrowDown') ? 1 : 0) : 0; if (!this.told) { this.told = true; G.ui.toast('Hold Shift to climb, C to come down, Space to stop'); }
    if (!W.air || (this.jet = (this.jet || 0) - dt) > 0) return; this.jet = .035; for (let i = 0; i < 4; i++) { const [x, z] = c.point(i % 2 ? -c.V.track : c.V.track, (i < 2 ? .5 : -.5) * c.V.wb); G.fx.put('spark', x + rand(-.1, .1), c.y + .12, z + rand(-.1, .1), c.vx * .85 + rand(-.4, .4), -3.5 + Math.min(0, W.v), c.vz * .85 + rand(-.4, .4), W.up > 0 ? 1.5 : .9); }
  }
  _horn(c, dt) {
    const s = c.fx, k = c.fz, ahead = (q) => { const dx = q.x - c.x, dz = q.z - c.z, a = dx * s + dz * k, l = dx * k - dz * s; return a > 0 && a < 26 && Math.abs(l) < 2.5 + a * .3 ? [a, Math.sign(l) || 1] : null; };
    for (const q of [...G.fleet.cars]) { if (q === c || q.ghost) continue; const h = ahead(q); if (!h) continue; G.fleet.loosen(q); q.asleep = 0; const f = 34 * (1 - h[0] / 30) * dt; q.vx += (s + k * h[1] * .9) * f; q.vz += (k - s * h[1] * .9) * f; q.yr += h[1] * f * .08; }
    for (const q of [...G.people.list]) { if (q === P_() || q.ghost || q.off || q.down || q.seat || q.god) continue; const h = ahead(q); if (h && h[0] < 16) G.people.knock(q, s + k * h[1], k - s * h[1], 7, .8); }
  }
  /** Keep a handful of strangers shooting at each other. Nobody aims at Danny on purpose. */
  _riot() {
    const P = G.player; for (const p of [...this.gang]) if (p.gone || p.dead || p.down || Math.hypot(p.x - P.x, p.z - P.z) > 85 || !p.gunner) this._drop(p); if (G.story.active || G.black) { if (this.gang.length) this._calm(); return; }
    const near = G.people.list.filter((p) => p.kind === 'crowd' && !p.ghost && !p.off && !p.hide && !p.down && !p.dead && !p.seat && !p.god && p.state !== 'talk' && p.d > 7 && p.d < 48); for (let i = 0; i < 2 && this.gang.length < 10 && near.length; i++) { const p = near.splice(Math.floor(rand(0, near.length)), 1)[0]; if (!p) break; const foes = this.gang.filter((q) => q.gunner.side === 'foe').length, side = foes * 2 <= this.gang.length ? 'foe' : 'ally'; G.arms.arm(p, pick(['pistol', 'pistol', 'smg', 'shotgun']), { side, only: 'riot', k: side === 'foe' ? 3 : .8 }); this.gang.push(p); }
  }
  _drop(p) { this.gang = this.gang.filter((q) => q !== p); if (p.gone) return; G.arms.disarm(p); if (p.dead || p.down) p.kind = 'crowd'; else G.story.retire(p); }
  _calm() { for (const p of [...this.gang]) this._drop(p); }
}
const P_ = () => G.player.p;
function guest_() { return G.multi && !G.multi.leads; }
var HOSTS = 'Only the host can change that.';
