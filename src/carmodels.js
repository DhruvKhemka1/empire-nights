// Everything with wheels. The cars themselves are shaped in carbody.js from the sizes in carspecs.js; this file adds what sits in,
// on and under them, and builds the box truck and the city bus.
import { PANELS } from './dents.js';
import { Kit, pad } from './build.js';
import { build as shell, art, BLANK } from './carbody.js';
import { hang } from './doors.js';
import { interior } from './cabin.js';
import * as SPEC from './carspecs.js';
import { TRUCK, BUS, cargo, engine, packer, bus, busArt } from './heavies.js';

const TAG = { PAINT: 1, HEAD: 2, TAIL: 3, IND_L: 4, IND_R: 5, RED: 6, BLUE: 7, ROOF: 8, DECAL: 9, CLOTH: 10, SKIN: 11 };
export { TAG };
const lerp = (a, b, t) => a + (b - a) * t;
const BLACK = [0x0b0c0d, .5, .1], RUBBER = [0x131415, .85, 0], CHROME = [0xc6cacd, .16, 1];
/** Layers of the picture stack, in order. */
export const LAYER = { sedan: 0, taxi: 1, suv: 2, police: 3, hatch: 4, coupe: 5, van: 6, truck: 7, bus: 8, muscle: 9, limo: 10 };
for (const [k, v] of [['ambulance', 6], ['fire', 7], ['garbage', 7]]) Object.defineProperty(LAYER, k, { value: v });   // the same skin as the van and the truck, with other things built on
const SHAPE = { sedan: SPEC.SEDAN, taxi: SPEC.TAXI, suv: SPEC.SUV, police: SPEC.POLICE, hatch: SPEC.HATCH, coupe: SPEC.COUPE, van: SPEC.VAN, truck: TRUCK, bus: BUS, muscle: SPEC.MUSCLE, limo: SPEC.LIMO, ambulance: SPEC.VAN, fire: TRUCK, garbage: TRUCK };
export const pictures = () => Object.keys(LAYER).map((k) => (k === 'bus' ? busArt() : art(SHAPE[k])));
/** Headlamps end this far along each body: nothing behind it may shine like one. */
export const NOSE = Object.keys(LAYER).map((k) => (k === 'bus' ? 5.75 : SHAPE[k].wb / 2 + SHAPE[k].fo) - .56);
export const PRIVACY = Object.keys(LAYER).map((k) => SHAPE[k].privacy || (k === 'van' ? 0 : -99));
/** Body colour for the shapes that follow. */
const coat = (K, layer = LAYER.van) => { K.col = [1, 1, 1]; K.mat = [...BLANK, layer, TAG.PAINT]; return K; };

let LO = false;   // building the light version of a car, for everything past the next junction

/** Seats, dashboard and wheel. */
/** A seated driver: shirt in the body colour of the shader's tint, hands on the wheel. */
export function driver(x, y, z, s = 1) {
  const k = new Kit(), T = (P, r, r2, n = 9) => k.tube(P, r, n, r2); k.push(x, y, z, 0, 0, 0, s); k.paint(0xffffff, .9, 0, 0, TAG.CLOTH); k.push(0, .40, -.12, -.16); pad(k, .36, .58, .23, 0, .02, 0, .75, 14, 9); pad(k, .41, .27, .215, 0, .215, .005, .82, 14, 8); k.pop(); pad(k, .17, .09, .16, 0, .715, -.145, .9, 10, 6);
  for (const q of [-1, 1]) { k.paint(0xffffff, .9, 0, 0, TAG.CLOTH); k.sphere(.071, q * .188, .640, -.140, 10, 7, 1); T([[q * .195, .635, -.135], [q * .238, .52, -.085], [q * .262, .415, -.005]], .057, .048); T([[q * .262, .415, -.005], [q * .232, .455, .12], [q * .190, .515, .245]], .047, .034); k.paint(0xffffff, .6, 0, 0, TAG.SKIN); T([[q * .190, .515, .245], [q * .172, .543, .295]], .028, .026, 7); k.sphere(.040, q * .163, .562, .328, 8, 6, 1.05); k.paint(0x1b2029, .85); T([[q * .095, .115, -.05], [q * .115, .165, .22], [q * .120, .140, .36]], .083, .062); T([[q * .120, .140, .36], [q * .122, -.08, .50]], .060, .045); }
  k.paint(0xffffff, .6, 0, 0, TAG.SKIN).cyl(.050, .047, .12, 10, 0, .775, -.125); pad(k, .145, .205, .180, 0, .955, -.092, .95, 14, 10); pad(k, .098, .080, .110, 0, .868, -.062, .9, 10, 6); k.sphere(.0145, 0, .936, .004, 6, 4, 1.5); for (const q of [-1, 1]) k.sphere(.021, q * .073, .943, -.098, 6, 4, 1.5);
  k.paint(0x120d0b, .5); for (const q of [-1, 1]) { k.sphere(.0080, q * .030, .962, -.008, 6, 4, .7); k.push(q * .031, .981, -.007, .2, 0, q * -.1).box(.031, .0055, .006).pop(); } k.paint(0x7c463c, .6).box(.036, .0055, .006, 0, .896, -.011); k.paint(0x1a120d, .85); pad(k, .160, .120, .192, 0, 1.018, -.112, .95, 14, 8); pad(k, .150, .150, .075, 0, .960, -.172, .9, 12, 7); k.pop(); return k;
}

/** A wheel for far away. */
export function farWheel() { const k = new Kit(); k.push(0, 0, 0, 0, 0, -Math.PI / 2).paint(...RUBBER).lathe([[0, -.28], [1, -.28], [1, .28], [.70, .30]], 12); k.paint(0x6c7175, .3, .8).lathe([[.70, .28], [.62, .16], [0, .16]], 12); k.pop(); return k; }
/** A wheel of radius 1 facing +x. 0: ten slim spokes, 1: pressed steel, 2: five forked spokes and red calipers, 3: five broad spokes. */
export function wheel(kind = 0) {
  const k = new Kit(), S = 30, turn = (P, n = S) => { // smooth lathe
    const o = k.p.length / 3, N = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; });
    P.forEach(([r, y], i) => { for (let j = 0; j <= n; j++) { const t = j / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); k.vert(c * r, y, s * r, c * N[i][0], N[i][1], s * N[i][0]); } }); for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const a = o + i * (n + 1) + j, b = a + n + 1; k.i.push(a, b, a + 1, b, b + 1, a + 1); } };
  k.push(0, 0, 0, 0, 0, -Math.PI / 2); const rim = kind === 1 ? .64 : .70;
  k.paint(...RUBBER); turn([[rim, -.27], [.84, -.325], [.95, -.30], [.993, -.235], [1, 0], [.993, .235], [.95, .30], [.86, .325], [rim + .02, .285]]); k.paint(0x0d0e0f, .9); turn([[.98, .245], [.93, .312], [.87, .326], [.85, .329]].map(([r, y]) => [r - .0, y + .0015]), S);
  const metal = kind === 2 ? [0x33373a, .28, .95] : kind === 1 ? [0x6d7276, .42, .8] : kind === 3 ? [0x8d9398, .24, .95] : [0xa9aeb2, .22, .95];
  k.paint(...metal); turn([[rim + .02, .285], [rim + .012, .306], [rim - .02, .300], [rim - .035, .262], [rim - .055, .10], [rim - .06, -.2]]);
  k.paint(0x08090a, .9); turn([[rim - .05, -.10], [0, -.10]], 16);
  if (kind !== 1) { k.paint(0x7b7f83, .30, .9); turn([[.50, .0], [.50, .035], [.20, .035]], 20); k.paint(kind === 2 ? 0xa81414 : 0x4a4d50, .45, .4).push(0, .005, 0, 0, .9); for (let i = 0; i < 4; i++) { const a = -.42 + i * .21, b = a + .21, c = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; k.quad(c(a, .54, .075), c(a, .30, .075), c(b, .30, .075), c(b, .54, .075)); k.quad(c(a, .54, 0), c(a, .54, .075), c(b, .54, .075), c(b, .54, 0)); } k.pop(); }
  /** One spoke from the hub out to the rim: width and height change along it, edges fall away to the sides. */
  const spoke = (a, P) => { const c = Math.cos(a), s = Math.sin(a), at = (r, x, y) => [c * r - s * x, y, s * r + c * x]; for (let i = 0; i < P.length - 1; i++) { const [r0, w0, y0, o0 = 0] = P[i], [r1, w1, y1, o1 = 0] = P[i + 1], f = .7; const A = [at(r0, o0 - w0 * f, y0), at(r0, o0 + w0 * f, y0), at(r1, o1 + w1 * f, y1), at(r1, o1 - w1 * f, y1)], B = [at(r0, o0 - w0, y0 - .035), at(r0, o0 + w0, y0 - .035), at(r1, o1 + w1, y1 - .035), at(r1, o1 - w1, y1 - .035)], C = [at(r0, o0 - w0 * .8, y0 - .13), at(r0, o0 + w0 * .8, y0 - .13), at(r1, o1 + w1 * .8, y1 - .13), at(r1, o1 - w1 * .8, y1 - .13)]; k.quad(A[0], A[1], A[2], A[3]).quad(B[0], A[0], A[3], B[3]).quad(A[1], B[1], B[2], A[2]).quad(C[0], B[0], B[3], C[3]).quad(B[1], C[1], C[2], B[2]); } };
  k.paint(...metal);
  if (kind === 0) { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832; spoke(a, [[.10, .050, .215], [.26, .040, .235], [.50, .038, .262], [.66, .052, .285]]); } }
  else if (kind === 2) for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832; for (const q of [-1, 1]) spoke(a, [[.10, .055, .20, q * .03], [.28, .042, .23, q * .055], [.50, .034, .265, q * .115], [.67, .046, .29, q * .185]]); }
  else if (kind === 3) for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832; spoke(a, [[.10, .10, .205], [.28, .095, .232], [.50, .115, .262], [.665, .165, .288]]); }
  else { turn([[.60, .10], [.55, .165], [.44, .185], [.36, .13], [.26, .13], [.20, .21], [.10, .235], [0, .235]]); k.paint(0x050505, .9); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, c = Math.cos(a) * .505, s = Math.sin(a) * .505; k.push(c, .181, s, 0, -a, .30); k.quad([-.035, 0, .028], [.035, 0, .028], [.035, 0, -.028], [-.035, 0, -.028]).pop(); } k.paint(0xaab0b4, .3, .9); for (let i = 0; i < 5; i++) { const a = (i + .5) / 5 * 6.2832; k.cyl(.026, .022, .045, 6, Math.cos(a) * .27, .13, Math.sin(a) * .27); } }
  if (kind !== 1) { k.paint(0x1a1c1e, .4, .4); turn([[.13, .19], [.125, .235], [.09, .248], [0, .25]], 14); k.paint(0x9aa0a4, .3, .9); for (let i = 0; i < 5; i++) { const a = (i + .5) / 5 * 6.2832; k.cyl(.019, .017, .02, 6, Math.cos(a) * .165, .205, Math.sin(a) * .165); } }
  k.pop(); return k;
}

/** Lettering that hugs the door. (z, y): the middle of its lower edge. */
function label(c, z, y, w, h, cell) {
  if (LO) return; const K = c.K, n = 7; for (const s of [1, -1]) { const o = K.p.length / 3; for (let j = 0; j <= 3; j++) for (let i = 0; i <= n; i++) { const zz = z + s * (w / 2 - w * i / n), yy = y + h * j / 3; K.p.push((c.M.surf(zz, yy) + .006) * s, yy, zz); K.n.push(s, 0, 0); K.c.push(1, 1, 1); K.s.push(i / n, j / 3, cell, TAG.DECAL); } for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i, b = a + n + 1; K.i.push(a, a + 1, b + 1, a, b + 1, b); } }
}
/** Flat lettering facing along the car: dir +1 forward, -1 back. */
function sign(K, x, y, z, w, h, cell, dir = 1) { const o = K.p.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { K.p.push(x + dir * w * (u - .5), y + h * v, z); K.n.push(0, 0, dir); K.c.push(1, 1, 1); K.s.push(u, v, cell, TAG.DECAL); } K.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
function decal(K, x, y, z, w, h, cell, side) { // flat panel on the side of something flat
  const k = K.p.length / 3, u = [[0, 0], [1, 0], [1, 1], [0, 1]], c = side > 0 ? [[z + w / 2, y], [z - w / 2, y], [z - w / 2, y + h], [z + w / 2, y + h]] : [[z - w / 2, y], [z + w / 2, y], [z + w / 2, y + h], [z - w / 2, y + h]];
  c.forEach(([zz, yy], i) => { K.p.push(x * side, yy, zz); K.n.push(side, 0, 0); K.c.push(1, 1, 1); K.s.push(u[i][0], u[i][1], cell, TAG.DECAL); }); K.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
}

/** Where people sit: hip height, floor, how far they lean back to clear the roof, and where the steering wheel is. Metres, car space. */
function sitting(S, M) {
  const low = S.sill + .07, hip = Math.max(low + .12, Math.min(M.ys(S.zA - 1.04) - .42, S.H - .095 - .86 * .955)), lx = M.w2 * .80 * .46, dash = M.ys(S.zA) - .02;
  return { hip, floor: Math.max(low, hip - .50), back: Math.max(.10, Math.acos(Math.min(1, Math.max(.8, (S.H - .095 - hip) / .86)))), lx, front: S.zA - 1.04, rear: (S.rows ?? 2) > 1 ? S.zA - 1.97 : null, wheel: [lx, dash - .10, S.zA - .66, .178], doors: S.doorsAt };
}

/** A complete car: shell, cabin, number plates. */
function car(name) {
  const S = SHAPE[name], c = shell(S, LAYER[name], LO, TAG), { K, M } = c; const Q = c.seats = sitting(S, M); if (!LO) {
    for (const [end, y, d] of [[0, S.plateF, 1], [1, S.plateR, -1]]) { if (!y) continue; const y0 = M.yb(end ? M.zr : M.zf), y1 = M.ys(end ? M.zr : M.zf), v = (q) => (q - y0) / (y1 - y0), a = c.face(v(y), end)[2], b = c.face(v(y + .155), end)[2], z = d > 0 ? Math.max(a, b) + .012 : Math.min(a, b) - .012; K.paint(0x1b1d1f, .5, .3).box(.325, .172, .010, 0, y - .008, z - d * .004); sign(K, 0, y, z + d * .002, .305, .155, 3, d); }
  } return c;
}
const lid = (n, c) => { const i = LAYER[n]; if (n === 'bus') { PANELS.bonnet[i] = [0, 0, 0, .78]; PANELS.boot[i] = [0, 0, 0, .78]; return; } const { S, M } = c, w = M.w2; PANELS.bonnet[i] = [M.g.a0 + .15, M.zf - (S.hood ?? .40) + .02, w * (S.hoodW ?? .80) + .02, S.van || n === 'truck' ? .62 : .56]; PANELS.boot[i] = S.tall || S.van ? [0, 0, 0, .58] : [M.g.d0 - .11, M.zr + .14, w * .74, .58]; };
export function fleet() { LO = true; const lo = make(); LO = false; const hi = make(); for (const k in hi) { hi[k].far = lo[k].body; hi[k].farGlass = lo[k].glass; } return hi; }
function make() {
  const out = {}, done = (n, c, o) => { const S = c.S; lid(n, c); if (!LO && c.M && n !== 'bus') { hang(c, TAG); interior(c, n, TAG); } out[n] = { seats: c.seats, body: c.K.geometry(), glass: c.GL.p.length ? c.GL.geometry() : null, L: S.L, W: S.W, wb: S.wb, r: S.r, H: S.H, track: c.w2 - .136, wheel: 0, ...o }; };
  const seat = (c) => { const Q = c.seats, y = Q.hip - .11, s = Math.min(.95, (c.S.H - .075 - y) / 1.10); return driver(Q.lx, y, Q.front + .06, s).geometry(); };
  let c = car('sedan'); done('sedan', c, { drv: seat(c), mass: 1550 });
  c = car('taxi'); { const K = c.K, H = SPEC.TAXI.H; K.paint(0x111111, .5, .3).box(.66, .026, .26, 0, H + .002, -.30); K.paint(0xffe9b0, .3, 0, 1, TAG.ROOF); if (LO) K.box(.58, .15, .17, 0, H + .026, -.30); else { pad(K, .60, .155, .20, 0, H + .098, -.30, .30, 14); sign(K, 0, H + .045, -.196, .46, .105, 20, 1); sign(K, 0, H + .045, -.404, .46, .105, 20, -1); } label(c, .37, .775, .60, .145, 0); label(c, -.63, .790, .48, .080, 1); } done('taxi', c, { drv: seat(c), mass: 1650, wheel: 1 });
  c = car('suv'); if (!LO) { const K = c.K, H = SPEC.SUV.H; K.paint(0x9da3a7, .3, .9); for (const s of [1, -1]) { K.tube([[s * .60, H - .055, .24], [s * .60, H + .012, .10], [s * .61, H + .012, -1.7], [s * .60, H - .050, -1.88]], .017, 6); } } done('suv', c, { drv: seat(c), mass: 2100, wheel: 3 });
  c = car('police'); { const K = c.K, H = SPEC.SUV.H, zf = c.zf; K.paint(0x111214, .4, .4).box(1.18, .045, .30, 0, H - .02, -.05); K.paint(0xff1a10, .2, 0, 1, TAG.RED).box(.50, .092, .25, .31, H + .025, -.05); K.paint(0x1a48ff, .2, 0, 1, TAG.BLUE).box(.50, .092, .25, -.31, H + .025, -.05); K.paint(0x9aa0a4, .3, .6).box(.10, .092, .25, 0, H + .025, -.05); if (!LO) { K.paint(0x141517, .45, .5); for (const q of [-1, 1]) { K.box(.055, .60, .07, q * .34, .40, zf + .075); K.tube([[q * .34, .93, zf + .085], [q * .60, .88, zf + .055], [q * .74, .80, zf - .02], [q * .74, .56, zf - .01], [q * .60, .52, zf + .06], [q * .34, .52, zf + .09]], .019, 6); } for (const y of [.52, .72, .93]) K.bar(-.36, y, zf + .095, .36, y, zf + .095, .021, 6); K.paint(0x0c0d0e, .4).sphere(.045, .70, 1.16, .78, 8, 6).bar(.62, 1.13, .80, .70, 1.16, .78, .010); } label(c, -.60, .800, .70, .150, 2); label(c, .42, .810, .64, .085, 7); } done('police', c, { drv: seat(c), mass: 2250, wheel: 1 });
  c = car('hatch'); done('hatch', c, { drv: seat(c), mass: 1250 }); c = car('coupe'); done('coupe', c, { drv: seat(c), mass: 1500, wheel: 2 });
  c = car('van'); label(c, -1.72, 1.42, 1.90, .44, 5); done('van', c, { drv: seat(c), mass: 2400, wheel: 1 });
  c = car('truck'); cargo(c.K, LO, coat, decal, sign, TAG); done('truck', c, { drv: seat(c), mass: 5200, L: 7.3, W: 2.34, H: 3.4, track: .98, wheel: 1 });
  c = car('muscle'); { const K = coat(c.K, LAYER.muscle); if (!LO) { K.paint(0x0d0e0f, .5, .2); for (const q of [-1, 1]) K.box(.16, .035, .42, q * .30, .955, 1.12); } } done('muscle', c, { drv: seat(c), mass: 1720, wheel: 3 });
  c = car('limo'); done('limo', c, { drv: seat(c), mass: 2650, wheel: 3 });
  c = car('ambulance'); { const K = c.K, H = SPEC.VAN.H; for (const s of [1, -1]) { K.paint(0xc8201c, .35); for (let i = 0; i < 12; i++) { const z = lerp(.35, -2.62, i / 11), x = c.M.surf(z, 1.12) + .005; K.push(s * x, 1.12, z).box(.006, .17, .275, 0, 0, 0).pop(); } } label(c, -1.15, 1.42, 2.30, .40, 11); K.paint(0xff1a10, .2, 0, 1, TAG.RED).box(.62, .13, .26, .36, H - .01, .86); K.paint(0xf4f4ff, .2, 0, 1, TAG.BLUE).box(.62, .13, .26, -.36, H - .01, .86); for (const s of [1, -1]) K.paint(0xff1a10, .2, 0, 1, s > 0 ? TAG.RED : TAG.BLUE).box(.22, .12, .10, s * .72, H - .10, -2.62); K.paint(0xdedfdc, .5).box(.9, .16, .8, 0, H - .03, -.9); sign(K, 0, 1.70, c.zr - .03, 1.3, .24, 11, -1); } done('ambulance', c, { drv: seat(c), mass: 2900, wheel: 1 });
  c = car('fire'); engine(c.K, LO, (K) => coat(K, LAYER.fire), decal, sign, TAG); done('fire', c, { drv: seat(c), mass: 9500, L: 7.95, W: 2.40, H: 3.1, track: .98, wheel: 1 });
  c = car('garbage'); packer(c.K, LO, (K) => coat(K, LAYER.garbage), decal, sign, TAG); done('garbage', c, { drv: seat(c), mass: 8200, L: 7.95, W: 2.40, H: 3.3, track: .98, wheel: 1 });
  lid('bus'); { const b = bus(LO, coat, decal, sign, driver, TAG, LAYER.bus); out.bus = { ...BUS, body: b.K.geometry(), glass: b.GL.p.length ? b.GL.geometry() : null, drv: b.drv.geometry(), helm: { x: .62, y: .90, z: 4.30, lean: .10, curl: .12, piv: [0, 0, 0], grip: [.20, 1.29, 4.81], peg: [.12, .47, 4.84], back: 0, up: 0, one: true }, track: 1.10, wheel: 1, mass: 12500, axle: -.1 }; } return out;
}
