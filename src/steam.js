// Steam from the street: the orange chimneys and the manhole covers that leak. Each plume is a real volume of air, walked through
// bit by bit for every pixel that looks at it, so it curls, thins out, wraps round whatever stands in it and is lit from behind.
import * as THREE from 'three';
import { U } from './light.js';
import { raw, val } from './sky.js';
import { G } from './g.js';
import { clamp, damp, lerp, smooth } from './core.js';

export const MAX = 6;
const V2 = () => val(new THREE.Vector2()), V3 = () => val(new THREE.Vector3()), list = () => val(Array.from({ length: MAX }, () => new THREE.Vector4()));

/** Tiling cloud: four sizes of soft noise added up, 64 to a side. */
function cloud() {
  const n = 64, out = new Uint8Array(n ** 3), S = new Float32Array(n ** 3); let amp = .5;
  for (const k of [6, 12, 24, 48]) {
    const L = new Float32Array(k ** 3); for (let i = 0; i < L.length; i++) L[i] = Math.random(); const I = [], J = [], F = [];
    for (let x = 0; x < n; x++) { const f = x / n * k, i = f | 0, t = f - i; I.push(i % k); J.push((i + 1) % k); F.push(t * t * (3 - 2 * t)); }
    for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) { const a = (I[z] * k + I[y]) * k, b = (I[z] * k + J[y]) * k, c = (J[z] * k + I[y]) * k, d = (J[z] * k + J[y]) * k, fy = F[y], fz = F[z]; for (let x = 0; x < n; x++, o++) { const i = I[x], j = J[x], t = F[x], p = L[a + i] + (L[a + j] - L[a + i]) * t, q = L[b + i] + (L[b + j] - L[b + i]) * t, r = L[c + i] + (L[c + j] - L[c + i]) * t, s = L[d + i] + (L[d + j] - L[d + i]) * t, u = p + (q - p) * fy, v = r + (s - r) * fy; S[o] += (u + (v - u) * fz) * amp; } } amp *= .5;
  }
  let lo = 9, hi = -9; for (const v of S) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < S.length; i++) out[i] = clamp(((S[i] - lo) / (hi - lo) - .5) * 1.35 + .5, 0, 1) * 255;
  const t = new THREE.Data3DTexture(out, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/** What draws it. nf, tan, rot, tD: the same as for everything else that is done to the picture. */
export function steamPasses({ nf, tan, rot, tD }) {
  const march = raw(`uniform highp sampler2D tD, tLamp; uniform mediump sampler2DShadow tShN, tShF; uniform sampler2D tCity; uniform mediump sampler3D tN; uniform mat4 uShN, uShF; uniform vec4 uLG, uCity; uniform vec2 ds, tan_, nf; uniform mat3 rot; uniform vec3 cam, uSunDir, uSunCol, uLamp, amb; uniform float frame, uNight, time; uniform int count, steps;
    uniform vec4 A[${MAX}], B[${MAX}], C[${MAX}], H[${MAX}];   // A: foot and height. B: width at the foot, spread, thickness, seed. C: where the wind and passing cars lean it. H: a headlamp shining at it
    float lin(float d) { return 2.0 * nf.x * nf.y / (nf.y + nf.x - (d * 2.0 - 1.0) * (nf.y - nf.x)); }
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    float hg(float c, float g) { float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (k * sqrt(k)); }
    vec2 lean(int i, float h) { float u = h / A[i].w, s = B[i].w; return A[i].xz + C[i].xy * pow(u, 1.45) + C[i].zw * (1.0 - exp(-h * 1.6)) + vec2(sin(h * 1.15 - time * 1.35 + s), cos(h * 0.9 - time * 1.1 + s * 2.3)) * 0.075 * h * (1.0 - 0.4 * u); }
    float dens(vec3 w, int i, bool fine) {
      float h = w.y - A[i].y; if (h < 0.0 || h > A[i].w) return 0.0; float u = h / A[i].w, R = B[i].x + B[i].y * h; vec2 q = (w.xz - lean(i, h)) / R; float d = dot(q, q); if (d > 1.0) return 0.0;
      float k = B[i].y * 0.28, s = log(1.0 + k * h / B[i].x) / k, rise = time * (0.95 / B[i].x) * 0.42; vec3 p = vec3(q.x, s * 0.62 - rise, q.y) * 0.17 + B[i].w; float e = texture(tN, p).r;
      float hole = step(0.32, B[i].x); if (fine) { float f = texture(tN, p * 2.63 + vec3(e * 0.30, -time * 0.05, 0.37)).r; e = e * 0.62 + f * 0.38 - abs(f - 0.5) * 0.16 * (0.4 + u); }
      float pulse = mix(0.80, 0.55, step(0.32, B[i].x)) + mix(0.4, 0.9, step(0.32, B[i].x)) * texture(tN, vec3(0.31, (s - rise / 0.62) * 0.028, B[i].w)).r, wear = mix(mix(0.80, 1.55, hole), mix(1.42, 1.95, hole), smoothstep(0.0, 0.6, u)), v = (1.0 - d * mix(1.0, 0.75, hole)) * mix(1.10, 1.0, hole) - (1.0 - e) * wear + mix(0.16, 0.30, hole);
      v *= mix(1.0, smoothstep(0.15, 0.75, d + h * 1.1), hole);           // a cover leaks round its rim and through its holes, not through the iron
      return clamp(v * mix(1.7, 1.25, hole), 0.0, 1.0) * smoothstep(1.0, 0.72, d) * pulse * smoothstep(0.0, 0.05, h) * pow(1.0 - u, 1.25) * pow(B[i].x / R, 0.62) * B[i].z;
    }
    void main() {
      float z = lin(textureLod(tD, uv * ds, 0.0).r); vec3 r = rot * vec3((uv * 2.0 - 1.0) * tan_, -1.0); float k = length(r), L = z * k; r /= k; float n = ign(gl_FragCoord.xy + frame * 5.588238), T = 1.0; vec3 S = vec3(0.0);
      float mu = dot(r, uSunDir), ph = 0.55 * hg(mu, 0.72) + 0.45 * hg(mu, -0.15);
      for (int i = 0; i < count; i++) {
        float top = A[i].w, R1 = B[i].x + B[i].y * top + 0.25; vec2 a0 = A[i].xz, a1 = a0 + C[i].xy, c = C[i].zw; vec3 lo = vec3(min(a0, min(a1, a1 + c)) - R1, A[i].y).xzy, hi = vec3(max(a0, max(a1, a1 + c)) + R1, A[i].y + top).xzy;
        vec3 iv = 1.0 / (r + vec3(1e-5)), x = (lo - cam) * iv, y = (hi - cam) * iv, m0 = min(x, y), m1 = max(x, y); float t0 = max(max(m0.x, max(m0.y, m0.z)), 0.05), t1 = min(min(m1.x, min(m1.y, m1.z)), L); if (t1 <= t0) continue;
        // tighten to the slanted cone: nothing outside it is worth a step
        float dt = (t1 - t0) / float(steps); vec3 mid = vec3(A[i].x, A[i].y + top * 0.35, A[i].z); vec2 cell = (mid.xz - uCity.xy) * uCity.zw; vec4 q = texture(tCity, cell); float open = 0.5 + 0.5 * q.r;
        for (int j = 0; j < steps; j++) {
          float t = t0 + dt * (float(j) + n); vec3 w = cam + r * t; float h = w.y - A[i].y; vec2 g = w.xz - lean(i, max(h, 0.0)); float R = B[i].x + B[i].y * max(h, 0.0); if (dot(g, g) > R * R) continue; float v = dens(w, i, true); if (v < 0.004) continue;
          float u = h / top; vec3 e = amb * open * (0.62 + 0.42 * exp(-dens(w + vec3(0.0, 0.45 * R + 0.1, 0.0), i, false) * R * 3.0));
          if (uNight < 0.98) { vec3 f = (uShF * vec4(w, 1.0)).xyz, b = (uShN * vec4(w, 1.0)).xyz; float s = max(abs(f.x - 0.5), abs(f.y - 0.5)) < 0.49 ? texture(tShF, f) : 1.0; if (max(abs(b.x - 0.5), abs(b.y - 0.5)) < 0.49) s = min(s, texture(tShN, b)); if (s > 0.0) { float o = (dens(w + uSunDir * R * 0.35, i, false) + dens(w + uSunDir * R * 0.9, i, false)) * R; e += uSunCol * s * ph * (0.8 * exp(-o * 2.4) + 0.2 * exp(-o * 0.5)) * 0.27; } }
          if (uNight > 0.02) { e += uNight * uLamp * (pow(q.g, 1.66) * 0.55 + 0.035) * (1.0 - 0.35 * u);
            if (uLG.z > 0.0) { vec2 b = (w.xz - uLG.xy) * uLG.z; if (all(greaterThan(b, vec2(0.0))) && all(lessThan(b, vec2(uLG.w)))) for (int m = 0; m < 2; m++) { vec4 l = texelFetch(tLamp, ivec2(int(b.x) * 3 + m, int(b.y)), 0); vec3 d = l.xyz - w; float l2 = dot(d, d), c2 = max(d.y / sqrt(l2), 0.0); e += uLamp * l.w * uNight * (0.05 + 0.95 * c2 * c2) / (l2 + 2.5) * 0.30 * (0.6 + 0.5 * hg(dot(r, d) / sqrt(l2), 0.5)); } }
            if (H[i].w > 0.0) { vec3 d = H[i].xyz - w; float l2 = dot(d, d); e += vec3(1.0, 0.93, 0.80) * H[i].w * uNight / (l2 + 3.0) * (0.25 + hg(dot(r, d) / sqrt(l2), 0.68)); } }
          float x2 = exp(-v * dt * 3.4); S += T * (1.0 - x2) * e; T *= x2; if (T < 0.015) break;
        }
      }
      o = vec4(S, T);
    }`, { tD, tLamp: U.tLamp, tShN: U.tShN, tShF: U.tShF, uShN: U.uShN, uShF: U.uShF, uLG: U.uLG, tCity: U.tCity, uCity: U.uCity, tN: val(), ds: V2(), tan_: tan, nf, rot, cam: V3(), uSunDir: U.uSunDir, uSunCol: U.uSunCol, uLamp: U.uLamp, amb: U.uSkyA, frame: U.uFrame, uNight: U.uNight, time: U.uTime, count: val(0), steps: val(20), A: list(), B: list(), C: list(), H: list() });
  /** Smooths the grain away and lays it over the light in the air. */
  const join = raw(`uniform sampler2D t, tA; uniform vec2 zs, zp, za; void main() { vec4 s = vec4(0.0); float w = 0.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { float k = exp(-float(x * x + y * y) * 0.42); s += textureLod(t, clamp(uv + vec2(x, y) * zp, zp, 1.0 - zp) * zs, 0.0) * k; w += k; } s /= w; o = vec4(textureLod(tA, uv * za, 0.0).rgb * mix(1.0, s.a, 0.5) + s.rgb, s.a); }`, { t: val(), tA: val(), zs: V2(), zp: V2(), za: V2() });
  return { march, join };
}

const hash = (x, z) => Math.abs(Math.sin(x * 12.9 + z * 78.2));
/** Finds the plumes worth drawing, and says how each one stands this moment. */
export class Steam {
  constructor(view) { this.view = view; this.L = []; this.t = 0; this.push = new Map(); this.time = 0; }
  update(dt) {
    const u = this.view.p.march.uniforms, cam = this.view.camera, at = cam.position; if (G.city.room) { u.count.value = 0; this.L.length = 0; this.t = 0; return; } this.time += dt;
    if ((this.t -= dt) < 0) { this.t = .3; const L = this.L = []; G.street.each('p_steam', 150, (a, i) => L.push({ x: a[i], y: a[i + 1] + 2.66, z: a[i + 2], pipe: true })); G.street.each('p_manhole', 85, (a, i) => { const h = hash(a[i], a[i + 2]); if (h < .30) L.push({ x: a[i], y: a[i + 1] + .01, z: a[i + 2], h }); }); for (const s of L) s.key = `${s.x.toFixed(1)},${s.z.toFixed(1)}`; if (this.push.size > 40) for (const k of this.push.keys()) if (!L.some((s) => s.key === k)) this.push.delete(k); }
    const hr = U.uHour.value, cold = Math.max(1 - smooth(7.5, 10.5, hr), smooth(17, 20, hr), Math.min(1, U.uWet.value * 1.6)), e = cam.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10], T = this.time;
    const wa = .37 + Math.sin(T * .021) * .5 + Math.sin(T * .13) * .12, blow = .55 + .25 * Math.sin(T * .31) + .2 * Math.sin(T * .83 + 1.3), see = [];
    for (const s of this.L) {
      const k = s.pipe ? 1 : .30 + .70 * smooth(s.h * 2.2, s.h * 2.2 + .34, cold); const H = s.pipe ? 9 : lerp(2.4, 4.4, (s.h * 37) % 1), dx = s.x - at.x, dy = s.y + H * .5 - at.y, dz = s.z - at.z, d = Math.hypot(dx, dy, dz), far = s.pipe ? 135 : 72; if (!s.pipe && s.h > .11 && cold < .05) continue; if (d > far || d > H * 1.6 && (dx * fx + dy * fy + dz * fz) < d * .30 - H) continue;
      see.push({ s, H, d, k: k * smooth(far, far * .72, d) });
    }
    see.sort((a, b) => a.d - b.d); see.length = Math.min(see.length, MAX); u.count.value = see.length; if (!see.length) return;
    see.forEach((q, i) => {
      const s = q.s, sd = hash(s.z, s.x) * 9.7; let p = this.push.get(s.key); if (!p) this.push.set(s.key, p = { x: 0, z: 0 }); let hl = null, hb = 0; const night = U.uNight.value;
      for (const c of G.fleet.cars) { const dx = s.x - c.x, dz = s.z - c.z, d = Math.hypot(dx, dz); if (d > 34) continue; if (d < 3.6 && c.speed > 1.5) { const k = (1 - d / 3.6) * dt * 1.5; p.x += c.vx * k; p.z += c.vz * k; } if (night > .05 && d > 2.2 && !c.dead && (c.driver || c.mode === 'rail' || c === G.player.car)) { const f = (dx * c.fx + dz * c.fz) / d, b = smooth(.80, .99, f) * 90 / (d * d + 60); if (b > hb) { hb = b; hl = c; } } }
      const m = Math.hypot(p.x, p.z); if (m > 1.6) { p.x *= 1.6 / m; p.z *= 1.6 / m; } p.x = damp(p.x, 0, 1.0, dt); p.z = damp(p.z, 0, 1.0, dt); q.hl = damp(s.hl || 0, hl ? hb : 0, 5, dt); s.hl = q.hl; if (hl) s.hp = [hl.x + hl.fx * hl.hl, hl.y + .7, hl.z + hl.fz * hl.hl];
      const w = (s.pipe ? .46 : .85) * blow * q.H, an = wa + Math.sin(sd) * .25; u.A.value[i].set(s.x, s.y, s.z, q.H * (1 - .18 * U.uWet.value)); u.B.value[i].set(s.pipe ? .30 : .36, s.pipe ? .25 : .40, q.k * (s.pipe ? 1.35 : .62), sd); u.C.value[i].set(Math.cos(an) * w, Math.sin(an) * w, p.x, p.z); if (s.hp) u.H.value[i].set(s.hp[0], s.hp[1], s.hp[2], q.hl * 3.2); else u.H.value[i].set(0, 0, 0, 0);
    });
  }
  /** Called with the rest of the finishing work. Gives back the picture to lay over the frame, or null when there is no steam about. */
  draw(pass, sx, sy, W, H, air, az) {
    const V = this.view, m = V.p.march, u = m.uniforms; if (!u.count.value) return null; if (!u.tN.value) u.tN.value = cloud(); const [a, b] = V.steamT, d = V.q.air ? 2 : 3, w = Math.ceil(W / d), h = Math.ceil(H / d); u.steps.value = V.q.air ? 22 : 12; u.ds.value.set(sx, sy); u.cam.value.copy(V.camera.position); pass(m, a, w, h);
    const j = V.p.join.uniforms; j.t.value = a.texture; j.tA.value = air; j.za.value.copy(az); j.zs.value.set(w / a.width, h / a.height); j.zp.value.set(1 / w, 1 / h); pass(V.p.join, b, w, h); this.z ||= new THREE.Vector2(); this.z.set(w / b.width, h / b.height); return b.texture;
  }
}
