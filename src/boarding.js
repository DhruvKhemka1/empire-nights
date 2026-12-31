// Getting in and out of cars, and sitting in them. Everything is worked out in the car's own space (+x its left side, +z forward,
// metres), so it keeps up with a moving car. Seats: 0 driver, 1 front passenger, 2 behind the driver, 3 rear right.
import { G } from './g.js';
import { bus, clamp, damp, lerp, rand, smooth, wrap } from './core.js';

export const WIDE = 1.12;   // how far a door opens, radians
const side = (k) => (k & 1 ? -1 : 1), hump = (a, b, u) => Math.sin(Math.PI * smooth(a, b, u));
/** The seat somebody asking for k gets: two-seaters have no back row. */
export const seatFor = (c, k) => (k > 1 && !(c.V.seats?.rear != null && c.V.seats.doors.length > 1) ? 1 : k);
const doorOf = (Q, k) => Q.doors[Math.min(k >> 1, Q.doors.length - 1)];
/** Where to stand to open door k: just behind its swing. */
export const doorway = (c, k) => { const D = doorOf(c.V.seats, k); return c.point(side(k) * (c.hw + .42), D[1] - .15); };
const beside = (c, k) => [side(k) * (c.hw + .42), (k < 2 ? c.V.seats.front : c.V.seats.rear) + .17];

/** A point on door k, whichever way it is swung: r metres back from the hinge, off metres out from its skin. */
function onDoor(c, k, r, y, off) { const D = doorOf(c.V.seats, k), s = side(k), hx = s * (c.hw - .06), hz = D[0] - .02, a = -s * (c.door ? c.door[k] : 0), x = s * (.05 + off), z = -r, C = Math.cos(a), S = Math.sin(a); return [hx + C * x + S * z, y, hz + C * z - S * x]; }
/** Car space to the person's own space (their hips are above the origin). */
function toBody(p, c, x, y, z, w) { const wx = c.x + c.fz * x + c.fx * z, wz = c.z - c.fx * x + c.fz * z, dx = wx - p.x, dz = wz - p.z, C = Math.cos(p.h), S = Math.sin(p.h), q = 1 / p.scale; return [(C * dx - S * dz) * q, (c.y + y - p.y) * q, (S * dx + C * dz) * q, w]; }
/** The same for a direction. */
function toward(p, c, [x, y, z]) { const wx = c.fz * x + c.fx * z, wz = -c.fx * x + c.fz * z, C = Math.cos(p.h), S = Math.sin(p.h); return [C * wx - S * wz, y, S * wx + C * wz]; }
const AXLE = [0, .408, -.913], ROLL = .80, CR = Math.cos(ROLL), SR = Math.sin(ROLL);
/** Where a hand goes to hold the wheel at angle a (0 = left spoke): the wrist, which way the fingers run, which way the palm faces. */
function rim(p, c, a, w) { const W = c.V.seats.wheel, ca = Math.cos(a), sa = Math.sin(a), r = [ca, .913 * sa, .408 * sa], f = r.map((v, i) => v * SR - AXLE[i] * CR), n = r.map((v, i) => -v * CR - AXLE[i] * SR), t = toBody(p, c, ...r.map((v, i) => W[i] + v * W[3] - (f[i] * .088 + n[i] * .024) * p.scale), w); t.hold = [...toward(p, c, f), ...toward(p, c, n), w]; return t; }

/** Put somebody straight into a seat. */
export function sitIn(p, c, k = 0) { k = seatFor(c, k); if (!c.V.seats) { p.hide = true; return; } if (p.seat) rise(p); settle(p); p.seat = { c, k, mode: 'sit', u: 1, t: 0 }; p.hide = false; if (!k) c.real = p; p.pose = 'seat'; p.bd = null; seated(p, 0); }
/** Let go of the seat, wherever that leaves them. */
export function rise(p) { const s = p.seat; if (!s) return; p.bend = p.twist = 0; if (s.c.real === p) s.c.real = null; p.seat = null; p.hips = p.toeL = p.toeR = p.tuck = null; p.reachL = p.reachR = p.holdL = p.holdR = null; p.grip = 0; p.pose = null; p.footT = undefined; p.bd = null; if (p.b && p.fade < .5) { p.a = p.b; p.at = p.bt; } p.b = null; p.fade = 1; p.fh = p.h; p.ph = undefined; p.pvx = p.pvz = undefined; if (p.look === s.look) p.look = null; }
function settle(p) { p.stop(); p.vx = p.vz = p.speed = 0; p.strafe = undefined; p.lnP = p.lnR = p.leanX = p.leanZ = p.svx = p.svz = p.lead = p.sink = 0; p.dip = 0; }

/** The back seat on whichever side they are standing. */
export const nearSide = (c, p) => ((p.x - c.x) * c.fz - (p.z - c.z) * c.fx > 0 ? 2 : 3);
/** Changed their mind on the way in. */
export function unboard(p) { const B = p.bd; if (!B) return; p.bd = null; p.reachL = p.reachR = null; p.strafe = undefined; p.bend = p.twist = 0; if (B.pull && !B.c.gone) B.c.swing(B.k, 0, .2); }

/** Every frame until it returns true: walk to the door, open it, get in. o.gate may hold them at the open door; o.done runs once seated. */
export function board(p, c, k, dt, v = 2.2, o = {}) {
  if (p.seat) return p.seat.mode === 'sit'; if (k === null) k = p.bd?.c === c ? p.bd.k : nearSide(c, p); k = seatFor(c, k); if (!c.V.seats) { sitIn(p, c, k); o.done?.(); return true; } const s = side(k); if (!p.bd || p.bd.c !== c || p.bd.k !== k) p.bd = { c, k, st: 'walk', t: 0 }; const B = p.bd; B.t += dt; if (B.st !== 'walk' && c.speed > 1.5) { unboard(p); return false; }
  if (B.st === 'walk') {
    const [x, z] = doorway(c, k), dx = p.x - c.x, dz = p.z - c.z, a = dx * c.fx + dz * c.fz, l = dx * c.fz - dz * c.fx; let d;
    if (l * s < c.hw - .1 && B.t < 7) { const e = (a < 0 ? -1 : 1) * (c.hl + .5), [cx, cz] = Math.abs(a) < c.hl + .25 && Math.abs(l) < c.hw + .9 ? c.point(l < 0 ? -c.hw - .55 : c.hw + .55, e) : c.point(s * (c.hw + .5), e); p.go(cx, cz, v); d = 9; } else d = p.go(x, z, v);   // round the bumper, not through it
    if (d > .24 && !(B.t > 5 && d < 1.2) && B.t < 11) return false; p.stop(); B.st = 'open'; B.t = 0; return false;
  }
  p.stop(); p.strafe = undefined; const D = doorOf(c.V.seats, k), hold = (r, y, off, w) => { p.reachL = p.reachR = null; const t = toBody(p, c, ...onDoor(c, k, r, y, off), w); if (s > 0) p.reachL = t; else p.reachR = t; };
  p.bend = .20; p.twist = s * .16;
  if (B.st === 'open') { p.fh = wrap(c.h - s * 1.15); hold((D[0] - D[1]) * .84, c.V.seats.hip + .36, .03, smooth(0, .16, B.t)); if (B.t > .13 && !B.pull) { B.pull = 1; c.swing(k, 1); bus.emit('door', c, 1); } if (B.t < .36) return false; if (o.gate && !o.gate(B)) return false; B.st = 'step'; B.t = 0; return false; }
  const [bx, bz] = beside(c, k), [x, z] = c.point(bx, bz), d = p.go(x, z, 3); p.strafe = wrap(c.h - s * .55); hold((D[0] - D[1]) * .92, c.V.seats.hip + .42, -.03, 1); if (d > .18 && B.t < .6) return false;
  start(p, c, k, 'in', o); return false;
}
function start(p, c, k, mode, o) {
  const Q = c.V.seats, s = side(k), dx = p.x - c.x, dz = p.z - c.z, feet = [0, 1].map((i) => { const f = p.feet?.[i]; if (mode === 'in' && f && f.on && p.footT >= p.P.fr - 2) return [f.x, f.z]; const q = (i ? -.11 : .11) * p.scale; return [p.x + Math.cos(p.h) * q, p.z - Math.sin(p.h) * q]; }).map(([x, z]) => { const a = x - c.x, b = z - c.z; return [a * c.fz - b * c.fx, a * c.fx + b * c.fz]; });
  p.bd = null; p.bend = p.twist = 0; settle(p); p.seat = { c, k, mode, u: mode === 'in' ? 0 : 1, t: 0, x: dx * c.fz - dz * c.fx, z: dx * c.fx + dz * c.fz, a: wrap(p.h - c.h), y: p.y - c.y, feet, done: o.done, rate: o.rate || 1, h0: (p.g === 'f' ? .915 : .892) * p.scale }; if (!k) c.real = p;
  if (mode === 'in') { p.b = p.a; p.bt = p.at; } else { p.b = p.rig.clips[p.rest] || p.rig.clips.idle_neutral_01; p.bt = 0; } p.a = p.rig.clips.sit_chair_idle_neutral_01; p.at = (p.seed || .3) * 5; p.fade = 0; p.pose = 'seat'; p.hide = false;
}
/** Out of seat k: door open, legs out, stand up, push it shut. */
export function alight(p, c, k = 0, o = {}) {
  if (!c.V.seats) { p.hide = false; o.done?.(); return; } k = seatFor(c, k); const s = side(k), bx = beside(c, k)[0] + s * (o.keep ? .62 : 0), bz = o.keep ? c.V.seats.front + .02 : doorOf(c.V.seats, k)[1] - .16, [x, z] = c.point(bx, bz), q = { x, z }, C = p.P.city;   // clear of the door as it swings shut C.push(q, .28, c.y + .9); if (p.seat) { if (p.seat.c.real === p) p.seat.c.real = null; p.seat = null; }
  p.x = q.x; p.z = q.z; p.y = C.ground(q.x, q.z, q.y); p.h = p.fh = wrap(c.h + s * (o.turn ?? .75)); start(p, c, k, 'out', o); p.seat.wait = o.open ? 0 : .24; p.seat.keep = o.keep; c.swing(k, 1); bus.emit('door', c, 1); seated(p, 0);
}
/** Time passes for somebody in a seat. */
export function ride(p, dt) {
  const S = p.seat, c = S.c; S.t += dt; if (c.gone) { rise(p); if (p.kind !== 'player') p.P.remove(p); return; }
  if (c.dead && p.kind !== 'player') { const s = side(S.k), [x, z] = c.point(s * (c.hw + .8), 0); rise(p); p.x = x; p.z = z; if (p.kind === 'cast') p.P.knock(p, s * c.fz, -s * c.fx, 5, 2); else p.P.hurt(p, 200, null, s * c.fz, -s * c.fx, 6); return; }
  if (S.mode === 'in') { S.u = Math.min(1, S.u + dt * S.rate / .84); if (S.u > .90 && !S.shut) { S.shut = 1; c.swing(S.k, 0); } if (S.u >= 1) { S.mode = 'sit'; const f = S.done; S.done = null; f?.(); } }
  else if (S.mode === 'out') { if (S.wait > 0) S.wait -= dt * S.rate; else { S.u = Math.max(0, S.u - dt * S.rate / .80); if (S.u <= 0) { const f = S.done, k = S.k; rise(p); if (!S.keep) { c.swing(k, 0, .22); p.shut = { c, k, t: 0 }; } f?.(); return; } } }
  if (p.d < 40) { // sway with the car, look where a person would look
    S.sx = damp(S.sx || 0, clamp(-(c.acc || 0) * .013, -.09, .13), 5, dt); S.sy = damp(S.sy || 0, clamp((c.yr || 0) * (c.fwd ?? c.speed) * .021, -.17, .17), 5, dt); if (S.mode === 'sit' && !G.talk?.busy) gaze(p, S, dt); }
  seated(p, dt);
}
/** A hand on the door as it swings to behind them. */
export function push(p, dt) {
  const S = p.shut, c = S.c, s = side(S.k), a = c.door ? c.door[S.k] : 0; S.t += dt; if (S.t > 1 || S.t > .3 && a < .12 || c.gone || p.seat || p.down || p.speed > 3 || !c.V.seats) { p.shut = null; p.reachL = p.reachR = null; return; } const D = doorOf(c.V.seats, S.k), t = toBody(p, c, ...onDoor(c, S.k, (D[0] - D[1]) * .90, c.V.seats.hip + .44, .02), smooth(0, .16, S.t) * smooth(.10, .5, a)); if (Math.hypot(t[0], t[1] - 1.38, t[2]) > .95) t[3] *= .4; if (s > 0) p.reachR = t; else p.reachL = t;
}
function gaze(p, S, dt) {
  const c = S.c, mate = S.k ? c.real : p.P.list.find((q) => q.seat && q.seat.c === c && q !== p); let a = 0, up = 0; if ((S.gt = (S.gt || 0) - dt) < 0) { S.gt = rand(1.6, 5); S.g = S.k ? [0, side(S.k) * rand(.6, 1.1), side(S.k) * .9, rand(-.3, .3)][Math.floor(rand(4))] : 0; }
  if (S.k === 0) { a = clamp((c.steer || 0) * 1.3, -.7, .7); if (mate && (mate.speaking || p.speaking) && c.speed < 1) a = -.7; else if (S.gt < .5 && mate) { a = -.42; up = .14; } } else if (mate && (p.speaking || mate.speaking)) a = Math.atan2(c.V.seats.lx * (1 - side(S.k)), S.k > 1 ? c.V.seats.front - c.V.seats.rear : .3); else a = S.g || 0;
  const L = S.look || (S.look = { x: 0, y: 0, z: 0 }), h = c.h + a; L.x = p.x + Math.sin(h) * 6; L.z = p.z + Math.cos(h) * 6; L.y = p.y + 1.62 * p.scale + up * 6; p.look = L;
}
/** Work out the pose: hips along a path from the pavement to the seat, one foot in after the other, hands on the door and the wheel. */
export function seated(p, dt) {
  const S = p.seat, c = S.c, k = S.k, s = side(k), Q = c.V.seats, u = S.u, M = c.matrix(), zs = k < 2 ? Q.front : Q.rear, X = lerp(S.x ?? 0, s * Q.lx, smooth(.06, .64, u)), Z = lerp(S.z ?? 0, zs, smooth(0, S.mode === 'out' ? .42 : .55, u)), ey = smooth(.16, .70, u), hip = u >= 1 ? Q.hip : lerp(S.h0 + S.y, Q.hip, ey) - .07 * hump(0, .5, u) * S.h0;
  p.h = wrap(c.h + (S.a || 0) * (1 - smooth(.05, .62, u))); p.fh = p.h; const Y = u >= 1 ? Q.hip : lerp(hip, Q.hip, smooth(.8, 1, u)); p.x = M[12] + M[0] * X + M[4] * Y + M[8] * Z; p.z = M[14] + M[2] * X + M[6] * Y + M[10] * Z; const wy = u >= .5 ? M[13] + M[1] * X + M[5] * hip + M[9] * Z : c.y + hip; p.y = c.y; p.vx = p.vz = p.speed = 0; p.hips = [0, (wy - p.y) / p.scale, 0, 1];
  const fl = Q.floor + .10 * p.scale, dy = hip - fl, reach = k < 2 ? Math.sqrt(Math.max(.10, (.715 * p.scale) ** 2 - dy * dy)) : Math.min(.50, Math.sqrt(Math.max(.10, .5 - dy * dy))), inn = s > 0 ? 1 : 0; for (let i = 0; i < 2; i++) {
    const cx = s * Q.lx + (i ? -.12 : .12) * p.scale, cz = zs + reach + (k === 0 && i ? .05 : 0); let t; if (u >= 1) t = toBody(p, c, cx, fl, cz, 1); else { const e = i === inn ? smooth(.04, .46, u) : smooth(.50, .97, u), F = S.feet[i], late = i === inn ? smooth(.46, .95, u) : 1; t = toBody(p, c, lerp(F[0], cx, e), lerp(.10 * p.scale + S.y, fl, e) + .31 * Math.sin(Math.PI * e), lerp(F[1], lerp(zs + .30, cz, late), e), 1); }
    t[4] = u >= 1 ? (k < 2 ? .55 : .1) : .55 * smooth(.7, 1, u) * (k < 2 ? 1 : .2); if (i) p.toeR = t; else p.toeL = t; }
  // hips in first, head last and low, under the roof; the back door is lower
  const T = p.tuck || (p.tuck = [0, 0, 0]), away = 1 - smooth(.62, .98, u); T[0] = -Q.back * smooth(.5, 1, u) + (k > 1 ? .74 : .54) * smooth(.06, .44, u) * away; T[1] = -s * .70 * smooth(.08, .48, u) * away + (S.sy || 0) * (u >= 1 ? 1 : 0); T[2] = .5; if (u >= 1) T[0] += S.sx || 0; p.fade = smooth(.18, .92, u); if (u >= 1) p.fade = 1;
  const D = doorOf(Q, k), ajar = c.door ? c.door[k] : 0, L = (D[0] - D[1]), pull = u >= 1 ? smooth(.04, .3, ajar) : S.mode === 'in' ? 1 : smooth(.35, .75, u), hand = toBody(p, c, ...onDoor(c, k, L * .60, Q.hip + .26, -.10), pull); let A = s > 0 ? hand : null, B = s > 0 ? null : hand;
  if (k === 0) { // on the wheel, and turning with it
    const tw = clamp((c.steer || 0) * 3.0, -1.15, 1.15), grab = S.mode === 'sit' ? 1 : smooth(.45, .85, u), l = rim(p, c, .42 - tw, 1), r = rim(p, c, 2.72 - tw, grab); B = r; p.holdR = r.hold;
    if (pull < 1) { const q = 1 - pull; A = [0, 1, 2].map((i) => lerp(l[i], hand[i], pull)); A[3] = lerp(1, hand[3] || 1, pull); if (S.mode === 'out') A[3] = 1; l.hold[6] = q * q; p.holdL = l.hold; } else p.holdL = null; p.grip = u > .8 ? 3 : 0; } else p.holdL = p.holdR = null;
  p.reachL = A && A[3] > .01 ? A : null; p.reachR = B && B[3] > .01 ? B : null;
}
