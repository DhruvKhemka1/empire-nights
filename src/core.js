// Small helpers shared by every module, plus the loader for the packed binary files.
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
export const pick = (a) => a[(Math.random() * a.length) | 0];
export const chance = (p) => Math.random() < p;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
/** How hard an engine is spinning, 0 to 1: it climbs through each gear and drops at the change. */
export const revs = (c) => { const v = Math.abs(c.fwd), g = v < 6 ? 0 : v < 13 ? 1 : v < 22 ? 2 : v < 33 ? 3 : 4, lo = [0, 5, 11, 19, 28][g], hi = [7.5, 14.5, 24, 35, 60][g]; return c.dead ? 0 : .16 + clamp((v - lo) / (hi - lo), 0, 1) * .72 + (c.in.t || 0) * .1; };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const wrap = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
export const hypot = (x, y) => Math.sqrt(x * x + y * y);
/** Deterministic 0..1 value from numbers: the same shop, car or face every time you pass it. */
export const hash = (a, b = 0, c = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return s - Math.floor(s); };
export const $ = (id) => document.getElementById(id);
export const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
export const clockText = (h) => { const H = Math.floor(h) % 24, m = Math.floor((h % 1) * 60); return `${H % 12 || 12}:${String(m).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };

const TYPES = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array };
/** Load a packed file: gzip -> { meta, arrays }. Decompression is native and off the main thread. */
export async function unpack(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(4, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const out = { meta: h.meta };
  for (const k in h.arrays) { const [t, o, c] = h.arrays[k]; out[k] = new TYPES[t](buf, 8 + n + o, c); }
  return out;
}

/** Tiny event bus so systems can react to each other without importing each other. */
export const bus = {
  m: new Map(),
  on(e, f) { (this.m.get(e) || this.m.set(e, []).get(e)).push(f); },
  off(e, f) { const l = this.m.get(e), i = l ? l.indexOf(f) : -1; if (i >= 0) this.m.set(e, l.filter((_, k) => k !== i)); },
  emit(e, ...a) { const l = this.m.get(e); if (l) for (const f of l) f(...a); },
};
