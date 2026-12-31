// The roadways of the East River bridges: a second layer of ground above the streets and the river.
// data/city/bridges.json gives each one as a list of [x, z, height, half width, t]; everything that asks how high the ground is may
// pass its own height, and gets the bridge when it is on it and the street when it is below.
const CELL = 32, UNDER = 2.2;                               // closer than this below the deck counts as on it

export class Decks {
  constructor(data) {
    this.list = []; this.cells = new Map();
    for (const [name, b] of Object.entries(data)) { if (!b.road) continue; const P = b.road, n = P.length, D = { name, P, inner: b.way.inner, title: b.way.name }; this.list.push(D);
      for (let i = 0; i < n - 1; i++) { const [ax, az, ay, aw, at] = P[i], [bx, bz, by, bw, bt] = P[i + 1], l = Math.hypot(bx - ax, bz - az) || 1e-6, q = { D, x: ax, z: az, y: ay, dx: (bx - ax) / l, dz: (bz - az) / l, l, dy: by - ay, w: aw, dw: bw - aw, t: at, dt: bt - at, first: i === 0, last: i === n - 2 }, r = Math.max(aw, bw) + 4;
        for (let j = Math.floor((Math.min(az, bz) - r) / CELL); j <= Math.floor((Math.max(az, bz) + r) / CELL); j++) for (let k = Math.floor((Math.min(ax, bx) - r) / CELL); k <= Math.floor((Math.max(ax, bx) + r) / CELL); k++) { const K = k * 4096 + j; let L = this.cells.get(K); if (!L) this.cells.set(K, L = []); L.push(q); } } }
    this.o = { y: 0, u: 0, w: 0, t: 0, nx: 0, nz: 0, inner: 0, D: null };
  }
  /** The roadway over or under this point: its height, how far to the right of its middle (u), half width (w). */
  at(x, z, wide = .7) {
    const L = this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (!L) return null; let best = 1e9, o = null;
    for (const q of L) { const a = x - q.x, b = z - q.z, s = a * q.dx + b * q.dz, k = s / q.l; if (k < (q.first ? 0 : -.2) || k > (q.last ? 1 : 1.2)) continue; const u = b * q.dx - a * q.dz, c = k < 0 ? 0 : k > 1 ? 1 : k, w = q.w + q.dw * c, e = Math.abs(u) + Math.abs(k - c) * q.l; if (Math.abs(u) > w + wide || e > best) continue; best = e; o = this.o; o.y = q.y + q.dy * c; o.u = u; o.w = w; o.t = q.t + q.dt * c; o.nx = -q.dz; o.nz = q.dx; o.grade = q.dy / q.l; const I = q.D.inner; o.inner = I && o.t > I[0] && o.t < I[1] ? I[2] : 0; o.D = q.D; }
    return o;
  }
  /** The same, but only for something at height y that is really up there. */
  on(x, z, y, wide) { if (y === undefined) return null; const o = this.at(x, z, wide); return o && y > o.y - UNDER ? o : null; }
  /** Keep a circle between the railings (and off the strip in the middle). Returns the way it was pushed. */
  hold(p, r, o) {
    const m = o.w - r; let u = o.u, hit = null; if (Math.abs(u) > m) { const v = Math.sign(u) * Math.max(0, m); hit = -Math.sign(u); p.x += o.nx * (v - u); p.z += o.nz * (v - u); u = v; }
    else if (o.inner && Math.abs(u) < o.inner + r) { const s = Math.sign(u) || 1, v = s * (o.inner + r); hit = s; p.x += o.nx * (v - u); p.z += o.nz * (v - u); }
    return hit === null ? null : { x: o.nx * hit, z: o.nz * hit };
  }
}
