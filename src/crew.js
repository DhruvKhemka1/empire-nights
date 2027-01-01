// Who is in the cars around you. Close by, drivers and passengers are the same real people who walk the pavements; further off,
// where you can only make out a shape behind the glass, the simple figure in CarView will do.
import { G } from './g.js';
import { bus, hash } from './core.js';
import { sitIn, alight } from './boarding.js';

const IN = 42, OUT = 56, MAX = 14;
const still = (p) => p.stop();
export class Crew {
  constructor() { this.L = []; this.t = 0; this.wait = new Set(); bus.on('jacked', (p, c) => this.spill(c, p)); }
  _seat(q, c, k) { q.rider = true; q.kind = 'cast'; q.brain = still; q.state = 'idle'; if (!q.seat) sitIn(q, c, k); if (!k) c.real = q; this.L.push({ q, c, k }); q.d = c.d; return q; }
  /** Who else is along: fares in the back of hired cabs, a partner in some patrol cars, company in one car in three. */
  _more(c) { if (!c.V.seats || c.type === 'truck' || c.type === 'garbage') return -1; if (c.type === 'taxi') return c.light[3] === 2 || c === G.cab ? -1 : hash(c.id, 3) > .5 ? 3 : 2; return hash(c.id, 5) < (c.type === 'limo' ? .9 : .34) ? (c.type === 'limo' ? 3 : 1) : -1; }
  _add(c, k) {
    const at = { x: c.x, z: c.z, h: c.h, kind: 'cast' }; if (c.type === 'police' || c.swat) { const id = c.id * 4 + k; if (this.wait.has(id)) return; this.wait.add(id); G.people.cast(c.swat ? 'swat' : 'cop', { ...at, tone: 0, scale: k ? 1.02 : .98 }).then((q) => { this.wait.delete(id); if (!q) return; if (!this._ok(c) || this.L.some((e) => e.c === c && e.k === k) || !k && c.real) { G.people.remove(q); return; } this._seat(q, c, k); }).catch(() => this.wait.delete(id)); return; }
    const w = G.people._pick(c.x, c.z), q = w && G.people.add(w.name, at); if (q) this._seat(q, c, k);
  }
  _ok(c) { return !!c.driver && !c.dead && !c.gone && !c.pilot && c !== G.player.car && G.player.entering?.c !== c; }
  /** Somebody who got in by themselves drives off as themselves. */
  adopt(q, c) { if (!q.seat || c.real && c.real !== q) return false; this._seat(q, c, 0); return true; }
  /** The driver has been dragged out or has left: everybody else gets out and runs. */
  spill(c, not) { for (const e of this.L.filter((e) => e.c === c)) { const { q, k } = e; this.L.splice(this.L.indexOf(e), 1); if (q === not || q.gone || !q.rider) continue; if (!k || c.speed > 5) { G.people.remove(q); continue; } q.rider = false; alight(q, c, k, { rate: 1.6, turn: 1.2, done: () => this.free(q, c) }); } }
  free(q, c) { q.rider = false; q.brain = null; q.kind = 'crowd'; q.state = 'walk'; q.q = []; G.people.flee(q, c.x, c.z, 10); }
  /** The seats have to be empty right now: somebody with a part to play is about to use them. */
  clear(c) { this.L = this.L.filter((e) => { if (e.c !== c) return true; if (!e.q.gone && e.q.rider) G.people.remove(e.q); return false; }); }
  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = .3; if (G.city.room) return;
    for (const e of [...this.L]) { const { q, c, k } = e; if (q.gone || !q.rider || !q.seat) { this.L.splice(this.L.indexOf(e), 1); continue; } if (c === G.player.car && k || !c.driver && k && c.speed < 5 && c.type !== 'police') { this.spill(c); continue; } if (!c.driver || c.d > OUT || c === G.player.car || !k && c.real !== q) { G.people.remove(q); this.L.splice(this.L.indexOf(e), 1); } }
    if (this.L.length >= MAX) { const f = this.L.reduce((a, b) => (b.c.d > a.c.d ? b : a)); if (f.c.d > 22 && f.q.rider) { G.people.remove(f.q); this.L.splice(this.L.indexOf(f), 1); } }
    const near = []; for (const c of G.fleet.cars) if (c.d < IN && (c.V.seats || c.V.helm) && c.V.craft !== 'bike' && this._ok(c)) near.push(c); near.sort((a, b) => a.d - b.d); let n = 0;
    for (const c of near) { if (this.L.length >= MAX || n > 2) break; if (!c.real) { this._add(c, 0); n++; } const k = this._more(c); if (k > 0 && c.d < 30 && !this.L.some((e) => e.c === c && e.k === k) && !G.people.list.some((p) => p.seat?.c === c && p.seat.k === k)) { this._add(c, k); n++; } }
  }
}
