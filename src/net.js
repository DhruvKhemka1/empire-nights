// The drivable and walkable network: true lanes, turning curves, signals timed like the real avenues, and route finding.
import { clamp, hash } from './core.js';

const AX = Math.sin(29 * Math.PI / 180), AZ = -Math.cos(29 * Math.PI / 180);   // uptown
const CYCLE = 62, G0 = 33, G1 = 21;                                             // avenue green, cross-street green

class Track { // a lane, or the curve through a junction from one lane to another
  constructor(p, o) { this.p = p; const n = p.length / 2, c = this.c = new Float32Array(n); for (let i = 1; i < n; i++) c[i] = c[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); this.len = c[n - 1]; this.cars = []; Object.assign(this, o); }
  at(s, o) { const c = this.c, p = this.p, n = c.length; let i = 0; if (n > 6) { let a = 0, b = n - 2; while (a < b) { const m = (a + b + 1) >> 1; if (c[m] <= s) a = m; else b = m - 1; } i = a; } else while (i < n - 2 && c[i + 1] < s) i++; const l = c[i + 1] - c[i] || 1e-6, t = (s - c[i]) / l, ax = p[i * 2], az = p[i * 2 + 1], dx = p[i * 2 + 2] - ax, dz = p[i * 2 + 3] - az; o.x = ax + dx * t; o.z = az + dz * t; o.dx = dx / l; o.dz = dz / l; return o; }
}

/** Two street maps that do not touch, as one: the second one's numbers follow on from the first's. */
export function join(A, B) { const n = A.nodes.length, k = A.names.length, c = 1 + A.nodes.reduce((m, v) => Math.max(m, v[3] || 0), 0); return { names: A.names.concat(B.names), nodes: A.nodes.concat(B.nodes.map((v) => [v[0], v[1], v[2], (v[3] || 0) + c, ...v.slice(4)])), edges: A.edges.concat(B.edges.map((e) => ({ ...e, a: e.a + n, b: e.b + n, n: e.n + k }))) }; }

export class Net {
  constructor(j) {
    this.names = j.names; this.nodes = j.nodes.map(([x, z, s, c]) => ({ x, z, sig: !!s, c, out: [], in: [], ring: [] }));
    this.edges = j.edges.map((e, i) => { const p = Float32Array.from(e.p, (v) => v / 10), n = p.length / 2, c = new Float32Array(n); for (let k = 1; k < n; k++) c[k] = c[k - 1] + Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]); return { ...e, i, inner: !!e.i, p, cum: c, len: c[n - 1], name: j.names[e.n], F: [], B: [] }; });
    for (const e of this.edges) { e.l.forEach((l, k) => (l[0] > 0 ? e.F : e.B).push(k)); if (e.F.length) { this.nodes[e.a].out.push([e.i, 1]); this.nodes[e.b].in.push([e.i, 1]); } if (e.B.length) { this.nodes[e.b].out.push([e.i, -1]); this.nodes[e.a].in.push([e.i, -1]); } }
    for (const e of this.edges) for (const [n, d] of [[e.a, 1], [e.b, -1]]) { const o = this.dir(e.i, d, Math.min(10, e.len / 2)); this.nodes[n].ring.push({ e: e.i, d, a: Math.atan2(o.dx, -o.dz) }); } for (const n of this.nodes) n.ring.sort((a, b) => a.a - b.a);
    this.tracks = new Map(); this._signals(); this._grid();
  }
  /** Point on the centreline, s metres from node a. */
  on(e, s, o = {}) { const E = typeof e === 'number' ? this.edges[e] : e, c = E.cum, p = E.p; let i = 0; while (i < c.length - 2 && c[i + 1] < s) i++; const l = c[i + 1] - c[i] || 1e-6, t = (s - c[i]) / l; o.x = p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * t; o.z = p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * t; o.dx = (p[i * 2 + 2] - p[i * 2]) / l; o.dz = (p[i * 2 + 3] - p[i * 2 + 1]) / l; return o; }
  /** Direction leaving a node along an edge (d = 1 from a, -1 from b). */
  dir(e, d, s = 8) { const E = this.edges[e], o = this.on(E, d > 0 ? s : E.len - s); if (d < 0) { o.dx = -o.dx; o.dz = -o.dz; } return o; }

  /** Lane k of edge e, trimmed to the junction mouths, in its direction of travel. */
  lane(e, k) {
    const id = e * 16 + k; let t = this.tracks.get(id); if (t) return t; const E = this.edges[e], [d, off, w] = E.l[k], s0 = E.ta, s1 = E.len - E.tb, P = [], o = {}; const S = [s0]; for (const c of E.cum) if (c > s0 + .5 && c < s1 - .5) S.push(c); for (let s = s0 + 14; s < s1 - 6; s += 14) S.push(s); S.push(Math.max(s1, s0 + .5)); S.sort((a, b) => a - b); for (const s of S) { this.on(E, s, o); P.push([o.x - o.dz * off, o.z + o.dx * off]); } if (d < 0) P.reverse();
    const side = d > 0 ? E.F : E.B, order = d > 0 ? side.indexOf(k) : side.length - 1 - side.indexOf(k); const cw = (d > 0 ? E.c & 2 : E.c & 1) ? 1 : 0;
    t = new Track(Float32Array.from(P.flat()), { id, e, k, d, w, node: d > 0 ? E.b : E.a, order, lanes: side.length, stop: cw ? 5.3 : 1.4, v: E.v * .447, turn: 0 }); this.tracks.set(id, t); return t;
  }
  /** Curve from the end of one lane into the start of another. */
  link(a, b) {
    const id = 'c' + a.id + '_' + b.id; let t = this.tracks.get(id); if (t) return t; const n = a.p.length, x0 = a.p[n - 2], z0 = a.p[n - 1], A = a.at(a.len, {}), B = b.at(0, {}), x3 = b.p[0], z3 = b.p[1], L = Math.hypot(x3 - x0, z3 - z0), dt = A.dx * B.dx + A.dz * B.dz, k = L * (dt > .8 ? .34 : .46), P = [], N = 10; for (let i = 0; i <= N; i++) { const q = i / N, r = 1 - q, a0 = r * r * r, a1 = 3 * r * r * q, a2 = 3 * r * q * q, a3 = q * q * q; P.push(a0 * x0 + a1 * (x0 + A.dx * k) + a2 * (x3 - B.dx * k) + a3 * x3, a0 * z0 + a1 * (z0 + A.dz * k) + a2 * (z3 - B.dz * k) + a3 * z3); }
    const x = A.dx * B.dz - A.dz * B.dx, turn = dt > .82 ? 0 : x > 0 ? 1 : -1; t = new Track(Float32Array.from(P), { id, e: b.e, k: b.k, node: a.node, next: b, turn, v: turn ? (turn > 0 ? 4.6 : 6.4) + Math.min(3, L * .08) : Math.min(a.v, b.v), stop: 0, link: true, from: a }); this.tracks.set(id, t); return t;
  }
  /** Where a car in this lane may go next: left lanes turn left, right lanes turn right, everyone may go straight. */
  exits(t) {
    if (t.ex) return t.ex; const A = t.at(t.len, {}), R = []; for (const [e, d] of this.nodes[t.node].out) { const E = this.edges[e]; if (e === t.e) continue; const o = this.dir(e, d), dt = A.dx * o.dx + A.dz * o.dz, x = A.dx * o.dz - A.dz * o.dx, L = d > 0 ? E.F : E.B, n = L.length, ordered = d > 0 ? L : L.slice().reverse(); if (dt < -.8) continue; if (dt > .82) { const k = clamp(Math.round((t.order + .5) / t.lanes * n - .5), 0, n - 1); R.push([this.lane(e, ordered[k]), 0]); } else if (x > 0 && t.order === t.lanes - 1) R.push([this.lane(e, ordered[n - 1]), 1]); else if (x < 0 && t.order === 0) R.push([this.lane(e, ordered[0]), -1]); }
    if (!R.length) for (const [e, d] of this.nodes[t.node].out) { const E = this.edges[e], L = d > 0 ? E.F : E.B; R.push([this.lane(e, L[0]), 0]); } return (t.ex = R);
  }

  // ------------------------------------------------------------ signals
  _signals() {
    const C = this.clusters = new Map(); this.nodes.forEach((n, i) => { if (!n.sig) return; let c = C.get(n.c); if (!c) C.set(n.c, c = { w: 0, ax: AX, az: AZ, off: 0 }); for (const r of n.ring) { const e = this.edges[r.e], o = this.dir(r.e, r.d), w = (e.hl + e.hr) * (Math.abs(o.dx * AX + o.dz * AZ) > .8 ? 1.7 : 1); if (w > c.w && !e.inner) { c.w = w; c.ax = o.dx; c.az = o.dz; const f = e.t ? 0 : (r.d > 0 ? 1 : -1); c.off = (f || 1) * (n.x * o.dx + n.z * o.dz) / 11.6; } } });
    for (const c of C.values()) c.off = ((c.off % CYCLE) + CYCLE) % CYCLE;
  }
  /** 0 green, 1 amber, 2 red for traffic on edge e travelling in direction d. */
  state(e, d, time) { const E = this.edges[e], n = this.nodes[d > 0 ? E.b : E.a]; if (!n.sig) return 0; const c = this.clusters.get(n.c); let g = d > 0 ? E.g1 : E.g0; if (g === undefined) { const o = this.dir(e, -d); g = Math.abs(o.dx * c.ax + o.dz * c.az) > .72 ? 0 : 1; d > 0 ? E.g1 = g : E.g0 = g; } const t = (((time - c.off) % CYCLE) + CYCLE) % CYCLE; if (g === 0) return t < G0 ? 0 : t < G0 + 3 ? 1 : 2; const u = t - G0 - 4; return u >= 0 && u < G1 ? 0 : u >= G1 && u < G1 + 3 ? 1 : 2; }
  /** Seconds a pedestrian may still walk across edge e at the given end, or 0. */
  walk(e, d, time) { const E = this.edges[e], n = this.nodes[d > 0 ? E.b : E.a]; if (!n.sig) return 9; if (this.state(e, d, time) !== 2) return 0; for (const f of [4, 8, 13]) if (this.state(e, d, time + f) !== 2) return f - 3; return 13; }

  // ------------------------------------------------------------ lookups
  _grid() { this.cell = 48; const g = this.g = new Map(), o = {}; for (const e of this.edges) for (let s = 0; s <= e.len; s += 12) { this.on(e, s, o); const k = Math.floor(o.x / this.cell) * 4096 + Math.floor(o.z / this.cell); let a = g.get(k); if (!a) g.set(k, a = []); a.push(e.i, s, o.x, o.z); } }
  /** Nearest street to a point: { e, s, d, side } */
  nearest(x, z, ok) { let B = 1e18, r = null; const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell); for (let R = 0; R < 5 && (!r || R < 2); R++) for (let i = cx - R; i <= cx + R; i++) for (let j = cz - R; j <= cz + R; j++) { if (R > 1 && Math.max(Math.abs(i - cx), Math.abs(j - cz)) < R) continue; const a = this.g.get(i * 4096 + j); if (a) for (let k = 0; k < a.length; k += 4) { const d = (a[k + 2] - x) ** 2 + (a[k + 3] - z) ** 2; if (d < B && (!ok || ok(this.edges[a[k]]))) { B = d; r = { e: a[k], s: a[k + 1] }; } } } if (!r) return null; return this.project(r.e, x, z); }
  project(e, x, z) { const E = this.edges[e], p = E.p; let B = 1e18, s = 0, sd = 0; for (let i = 0; i < E.cum.length - 1; i++) { const ax = p[i * 2], az = p[i * 2 + 1], dx = p[i * 2 + 2] - ax, dz = p[i * 2 + 3] - az, l2 = dx * dx + dz * dz || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), qx = ax + dx * t - x, qz = az + dz * t - z, d = qx * qx + qz * qz; if (d < B) { B = d; s = E.cum[i] + t * Math.sqrt(l2); sd = (x - ax) * -dz + (z - az) * dx; } } return { e, s, d: Math.sqrt(B), side: sd >= 0 ? 1 : -1 }; }
  /** Edges within a ring, for spawning. */
  around(x, z, r0, r1) { const L = [], S = new Set(), n = Math.ceil(r1 / this.cell), cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell); for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++) { const a = this.g.get(i * 4096 + j); if (a) for (let k = 0; k < a.length; k += 4) { const d = (a[k + 2] - x) ** 2 + (a[k + 3] - z) ** 2; if (d > r0 * r0 && d < r1 * r1) L.push([a[k], a[k + 1]]); } } return L; }
  corner(a, b) { for (const n of this.nodes) { const N = n.ring.map((r) => this.edges[r.e].name); if (N.includes(a) && N.includes(b)) return n; } return null; }

  /** Shortest legal drive between two points: list of { e, d }. `any` ignores one-way signs (police). */
  route(ax, az, bx, bz, any = false, heading = null) {
    let A = this.nearest(ax, az); const B = this.nearest(bx, bz); if (!A || !B) return null;
    if (heading !== null) { // mid-junction, stay on the street you are driving along rather than the one you are crossing
      const sh = Math.sin(heading), ch = Math.cos(heading), al = (e) => { const p = e.p, n = p.length, dx = p[n - 2] - p[0], dz = p[n - 1] - p[1], l = Math.hypot(dx, dz) || 1, k = (dx * sh + dz * ch) / l; return any ? Math.abs(k) : k > 0 ? (e.F.length ? k : 0) : e.B.length ? -k : 0; }; if (al(this.edges[A.e]) < .72) { const C = this.nearest(ax, az, (e) => al(e) > .72); if (C && C.d < A.d + 15 && C.d < 24) A = C; }
    }
    const N = this.nodes.length, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), dirs = new Int8Array(N), done = new Uint8Array(N), H = []; const push = (n, f) => { H.push([f, n]); let i = H.length - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, pop = () => { const r = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[i], H[c]] = [H[c], H[i]]; i = c; } } return r; };
    const E = this.edges[A.e], T = this.edges[B.e], h = (n) => Math.hypot(this.nodes[n].x - bx, this.nodes[n].z - bz) * .95; const start = (n, c, d) => { if (c < g[n]) { g[n] = c; from[n] = -2 - A.e; dirs[n] = d; push(n, c + h(n)); } }; let pf = 0, pb = 0; if (heading !== null) { const o = this.on(E, A.s), f = o.dx * Math.sin(heading) + o.dz * Math.cos(heading); pf = f < -.3 ? 60 : 0; pb = f > .3 ? 60 : 0; }
    if (A.e === B.e && ((E.F.length || any) && B.s > A.s)) return [{ e: A.e, d: 1 }]; if (A.e === B.e && ((E.B.length || any) && B.s < A.s)) return [{ e: A.e, d: -1 }];
    if (E.F.length || any) start(E.b, E.len - A.s + pf, 1); if (E.B.length || any) start(E.a, A.s + pb, -1);
    let best = 1e9, end = -1, ed = 0; while (H.length) { const [f, n] = pop(); if (done[n]) continue; if (f > best) break; done[n] = 1; const R = any ? this.nodes[n].ring.map((r) => [r.e, r.d]) : this.nodes[n].out; for (const [e, d] of R) { const q = this.edges[e]; if (e === B.e) { const c = g[n] + (d > 0 ? B.s : q.len - B.s); if (c < best) { best = c; end = n; ed = d; } } const m = d > 0 ? q.b : q.a, c = g[n] + q.len * (q.r === 2 ? .7 : 1) + (this.nodes[m].sig ? 14 : 6) + (any && (d > 0 ? !q.F.length : !q.B.length) ? q.len * .5 : 0); if (c < g[m]) { g[m] = c; from[m] = e; dirs[m] = d; push(m, c + h(m)); } } }
    if (end < 0) return null; const R = [{ e: B.e, d: ed }]; let n = end; for (let k = 0; k < 900; k++) { const f = from[n], d = dirs[n]; if (f <= -2) { R.unshift({ e: -2 - f, d }); break; } if (f < 0) break; R.unshift({ e: f, d }); n = d > 0 ? this.edges[f].a : this.edges[f].b; } return R;
  }
  /** Route as a polyline for the map and the road chevrons. */
  trace(R, ax, az, bx, bz) { // in the right-hand lanes, with the corners rounded where the kerbs are
    const P = [ax, az], o = {}; R.forEach(({ e, d }, i) => { const E = this.edges[e], L = d > 0 ? E.F : E.B, off = L.length ? E.l[L[Math.floor(L.length / 2)]][1] : 0, a0 = d > 0 ? Math.min(E.ta, E.len * .45) : E.len - Math.min(E.tb, E.len * .45), b0 = d > 0 ? E.len - Math.min(E.tb, E.len * .45) : Math.min(E.ta, E.len * .45); let A = i === 0 ? this.project(e, ax, az).s : a0, B = i === R.length - 1 ? this.project(e, bx, bz).s : b0; if (i === 0 && R.length > 1 && (B - A) * d < 0) A = B; if (i === R.length - 1 && i > 0 && (B - A) * d < 0) A = B; const n = Math.max(1, Math.ceil(Math.abs(B - A) / 16)); for (let k = i === 0 && Math.abs(B - A) > 12 ? 1 : 0; k <= n; k++) { this.on(E, A + (B - A) * k / n, o); P.push(o.x - o.dz * off, o.z + o.dx * off); } }); return Float32Array.from(P);
  }
  street(x, z) { const r = this.nearest(x, z); return r && r.d < 38 ? this.edges[r.e].name : ''; }
  /** A spot on the pavement beside a street. */
  walkSpot(x, z, back = 1.6) { const r = this.nearest(x, z, (e) => e.r === 1 && Math.max(e.sl, e.sr) > 1.5); if (!r) return { x, z, h: 0 }; const E = this.edges[r.e], o = this.on(E, clamp(r.s, Math.min(E.ta + 1, E.len / 2), Math.max(E.len / 2, E.len - E.tb - 1))), sd = (r.side > 0 ? E.sr : E.sl) > 1.5 ? r.side : -r.side, off = sd > 0 ? E.hr + back : -E.hl - back; return { x: o.x - o.dz * off, z: o.z + o.dx * off, h: Math.atan2(o.dz * sd, -o.dx * sd), e: r.e, s: r.s, side: sd }; }
  /** A legal place to stand a car at the kerb. */
  kerbSpot(x, z, inset = 1.25) { const r = this.nearest(x, z, (e) => e.r === 1 && e.len > 26); if (!r) return { x, z, h: 0 }; const E = this.edges[r.e], s = clamp(r.s, Math.min(E.ta + 9, E.len / 2), Math.max(E.len / 2, E.len - E.tb - 9)), o = this.on(E, s), d = E.t && r.side < 0 ? -1 : 1, off = d > 0 ? E.hr - inset : -E.hl + inset; return { x: o.x - o.dz * off, z: o.z + o.dx * off, h: Math.atan2(o.dx * d, o.dz * d), e: r.e, s, d }; }
}
export { CYCLE };
