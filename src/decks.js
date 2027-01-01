// The roadways of the East River bridges: a second layer of ground above the streets and the river.
// data/city/bridges.json gives each one as a list of [x, z, height, half width, t]; everything that asks how high the ground is may
// pass its own height, and gets the bridge when it is on it and the street when it is below.
/** A smooth curve through the surveyed heights [[t, y]...]: the shape of a bridge, for building it and for driving on it. */
export function profile(k) {
  const n = k.length, g = (i) => (k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]), m = k.map((_, i) => i === 0 ? g(0) : i === n - 1 ? g(n - 2) : (g(i - 1) + g(i)) / 2);
  return (t) => { if (t <= k[0][0]) return k[0][1]; if (t >= k[n - 1][0]) return k[n - 1][1]; let i = 0; while (t > k[i + 1][0]) i++; const h = k[i + 1][0] - k[i][0], u = (t - k[i][0]) / h, v = u * u, w = v * u; return (2 * w - 3 * v + 1) * k[i][1] + (w - 2 * v + u) * h * m[i] + (3 * v - 2 * w) * k[i + 1][1] + (w - v) * h * m[i + 1]; };
}
const CELL = 32, UNDER = 2.2;                               // closer than this below the deck counts as on it

export class Decks {
  constructor(data) {
    this.list = []; this.cells = new Map();
    for (const [name, b] of Object.entries(data)) { if (!b.road) continue; const Y = profile(b.deck), k = b.deck, line = (t) => { let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++; return k[i][1] + (k[i + 1][1] - k[i][1]) * (t - k[i][0]) / (k[i + 1][0] - k[i][0]); };
      for (const p of b.road) if (p[4] >= k[0][0] && p[4] <= k[k.length - 1][0] && Math.abs(p[2] - line(p[4])) < .12) p[2] = Y(p[4]);      // the file has straight lines between the surveyed heights; the bridge you see is built on a smooth curve
      const P = b.road, n = P.length, D = { name, P, inner: b.way.inner, title: b.way.name }; this.list.push(D);
      for (let i = 0; i < n - 1; i++) { const [ax, az, ay, aw, at] = P[i], [bx, bz, by, bw, bt] = P[i + 1], l = Math.hypot(bx - ax, bz - az) || 1e-6, q = { D, x: ax, z: az, y: ay, dx: (bx - ax) / l, dz: (bz - az) / l, l, dy: by - ay, w: aw, dw: bw - aw, t: at, dt: bt - at, first: i === 0, last: i === n - 2 }, r = Math.max(aw, bw) + 4;
        for (let j = Math.floor((Math.min(az, bz) - r) / CELL); j <= Math.floor((Math.max(az, bz) + r) / CELL); j++) for (let k = Math.floor((Math.min(ax, bx) - r) / CELL); k <= Math.floor((Math.max(ax, bx) + r) / CELL); k++) { const K = k * 4096 + j; let L = this.cells.get(K); if (!L) this.cells.set(K, L = []); L.push(q); } } }
    this.o = { y: 0, u: 0, w: 0, t: 0, nx: 0, nz: 0, inner: 0, D: null };
  }
  /** The roadway over or under this point: its height, how far to the right of its middle (u), half width (w). */
  at(x, z, wide = .7) {
    const L = this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (!L) return null; let best = 1e9, o = null;
    for (const q of L) { const a = x - q.x, b = z - q.z, s = a * q.dx + b * q.dz, k = s / q.l; if (k < (q.first ? 0 : -.2) || k > (q.last ? 1 : 1.2)) continue; const u = b * q.dx - a * q.dz, c = k < 0 ? 0 : k > 1 ? 1 : k, w = q.w + q.dw * c, e = Math.abs(u) + Math.abs(k - c) * q.l; if (Math.abs(u) > w + wide || e > best) continue; best = e; o = this.o; o.y = q.y + q.dy * c; o.u = u; o.w = w; o.t = q.t + q.dt * c; o.nx = -q.dz; o.nz = q.dx; o.in = o.out = 9; o.grade = q.dy / q.l; const I = q.D.inner; if (I) { o.in = o.t - I[0]; o.out = I[1] - o.t; } o.inner = I && o.in > 0 && o.out > 0 ? I[2] : 0; o.D = q.D; }
    return o;
  }
  /** The same, but only for something at height y that is really up there. */
  on(x, z, y, wide) { if (y === undefined) return null; const o = this.at(x, z, wide); return o && y > o.y - UNDER ? o : null; }
  /** Keep a circle between the railings (and off the strip in the middle). Returns the way it was pushed. */
  hold(p, r, o) {
    const m = o.w - r; let u = o.u, hit = null; if (Math.abs(u) > m) { const v = Math.sign(u) * Math.max(0, m); hit = -Math.sign(u); p.x += o.nx * (v - u); p.z += o.nz * (v - u); u = v; }
    else if (o.inner && Math.abs(u) < o.inner + r) { if (Math.min(o.in, o.out) < 1.5) { const d = o.in < o.out ? -o.in : o.out, fx = o.nz, fz = -o.nx; p.x += fx * d; p.z += fz * d; const k = Math.sign(d) || 1; return { x: fx * k, z: fz * k }; }      // head on into the end of it
      const s = Math.sign(u) || 1, v = s * (o.inner + r); hit = s; p.x += o.nx * (v - u); p.z += o.nz * (v - u); }
    return hit === null ? null : { x: o.nx * hit, z: o.nz * hit };
  }
}
