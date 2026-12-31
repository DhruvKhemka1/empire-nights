// A way out when the player ends up somewhere with no way out: a courtyard with walls all round, or a gap between two houses.
// Every couple of seconds, on foot and away from the street, a small flood looks for a way to the nearest road, a few steps a frame.
import { G } from './g.js';
const STEP = .55, R = .3, FAR = 24000, DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Can somebody stand here? */
function open(x, z, y) { const q = { x, z }; return !(G.city.push(q, R, y) && Math.hypot(q.x - x, q.z - z) > .06) && G.city.surface(x, z, y) !== 0; }
/** A search from one place. step(n) looks at n more squares; done is null, 'free' or 'shut'. */
export class Flood {
  constructor(x, z, y) { this.x = x; this.z = z; this.y = y; this.seen = new Set([0]); this.q = [0, 0]; this.i = 0; this.done = null; }
  step(n) {
    const C = G.city, q = this.q; while (n-- > 0 && !this.done) {
      if (this.i >= q.length) { this.done = 'shut'; break; } if (q.length > FAR) { this.done = 'free'; break; }
      const a = q[this.i++], b = q[this.i++], x = this.x + a * STEP, z = this.z + b * STEP; if (!C.ready(x, z)) { this.done = 'free'; break; }
      if (C.surface(x, z) === 1) { const e = G.net.nearest(x, z); if (e && e.d < 3) { this.done = 'free'; break; } }
      for (const [u, v] of DIR) { const i = a + u, j = b + v, k = i * 8192 + j; if (this.seen.has(k)) continue; this.seen.add(k); const px = this.x + i * STEP, pz = this.z + j * STEP; if (open(px, pz, C.ground(px, pz) + .8)) q.push(i, j); }
    } return this.done;
  }
  run() { while (!this.done) this.step(4000); return this.done; }
}
/** The nearest pavement that really leads somewhere. */
export function wayOut(x, z) { let w = null; for (const r of [0, 25, 50, 90]) for (let i = 0; i < (r ? 8 : 1); i++) { const a = i / 8 * 6.283, s = G.net.walkSpot(x + Math.sin(a) * r, z + Math.cos(a) * r, 1.8); w = w || s; if (G.city.ready(s.x, s.z) && open(s.x, s.z, G.city.ground(s.x, s.z) + .8) && new Flood(s.x, s.z, 0).run() === 'free') return s; } return w; }
export class Boxed {
  constructor() { this.t = 1; this.shut = false; this.f = null; this.x = this.z = 1e9; }
  get idle() { const P = G.player; return G.mode === 'play' && !P.car && !P.entering && !P.p.down && !P.p.seat && !P.frozen && !G.black && !G.outing && !G.talk.busy && !G.air.falling; }
  update(dt) {
    const P = G.player, p = P.p; if (!this.idle) { this.f = null; this.shut = false; this.t = .6; return; }
    if (this.f) { if (this.f.step(160)) { this.shut = this.f.done === 'shut'; this.x = p.x; this.z = p.z; this.f = null; this.t = this.shut ? 2 : 1.2; } return; }
    if ((this.t -= dt) > 0) return; this.t = 1.2; const s = G.city.surface(p.x, p.z, p.y); if (s === 1 || G.city.decks.on(p.x, p.z, p.y + .3) || Math.hypot(p.x - this.x, p.z - this.z) < 6 && !this.shut || !G.city.ready(p.x, p.z)) { if (s === 1) this.shut = false; return; }
    this.f = new Flood(p.x, p.z, p.y);
  }
  /** Out to the street, on foot or with the car. Police and mission stay as they are. */
  async free() {
    const P = G.player; if (G.black || G.outing || G.talk.busy || P.frozen || P.entering || P.p.down || G.air.falling) return false; const c = P.car, x = P.x, z = P.z; if (c && (c.speed > 6 || c.dead)) return false; G.black = true;
    try {
      await G.ui.fade(true, .35);
      if (c) { const k = c.V.craft === 'boat' || c.V.craft === 'plane' ? null : G.net.kerbSpot(x, z); if (k) { G.fleet.clearSpot(k.x, k.z, 9, c); c.x = k.x; c.z = k.z; c.h = k.h; c.vx = c.vz = c.yr = 0; c.roll = 0; c.wing = null; c.y = G.city.ground(k.x, k.z, k.y); c.settle?.(.016); P.cam.snap = true; } else { P.leave(true); const w = wayOut(x, z); P.place(w.x, w.z, w.h); } } else { const w = wayOut(x, z); P.place(w.x, w.z, w.h); }
      this.shut = false; this.f = null; this.t = 2; this.x = P.x; this.z = P.z;
    } finally { await G.ui.fade(false, .35); G.black = false; } G.ui.toast('Back on the street'); return true;
  }
}
