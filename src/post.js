// Everything that happens to a picture after the city has been drawn into it.
//   resolve  - rebuilds a sharp full-size image from small, slightly shifted frames, following whatever moved
//   depth/ao - how enclosed each spot is, kept for the next frame's lighting
//   air      - sun shafts between buildings, halos round street lamps
//   glow     - light spilling round bright things
//   finish   - focus, sharpening, film curve, grade
import * as THREE from 'three';
import { U } from './light.js';
import { raw, val } from './sky.js';
import { steamPasses } from './steam.js';

const V2 = () => val(new THREE.Vector2()), V3 = () => val(new THREE.Vector3()), V4 = () => val(new THREE.Vector4()), M3 = () => val(new THREE.Matrix3());
const LIN = 'uniform vec2 nf; float lin(float d) { return 2.0 * nf.x * nf.y / (nf.y + nf.x - (d * 2.0 - 1.0) * (nf.y - nf.x)); }\n';
const IGN = 'float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n';

export function passes() {
  const nf = V2(), tan = V2(), inr = V4(), rot = M3(), frame = U.uFrame, tD = val();
  const resolve = raw(`uniform highp sampler2D tD, tO; uniform sampler2D tC, tH, tV; uniform vec4 inr; uniform vec2 jit, outr, tan_, ptan, vs; uniform mat3 rot, prot; uniform vec3 dcam; uniform float fresh, ks;
    ${LIN}
    vec3 enc(vec3 c) { if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); c = clamp(c, 0.0, 80.0); c /= 1.0 + max(c.r, max(c.g, c.b)); return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
    vec3 dec(vec3 c) { float t = c.x - c.z; vec3 r = max(vec3(t + c.y, c.x + c.z, t - c.y), 0.0); return r / max(1.0 - max(r.r, max(r.g, r.b)), 0.0123); }
    vec4 cat(vec2 u) { // history, kept crisp
      vec2 s = u * outr, c = floor(s - 0.5) + 0.5, f = s - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), wm = w1 + w2, a = (c - 1.0) / outr, b = (c + w2 / wm) / outr, d = (c + 2.0) / outr;
      float w = wm.x * wm.y, ww = w; vec3 r = textureLod(tH, b, 0.0).rgb * w; w = wm.x * w0.y; r += textureLod(tH, vec2(b.x, a.y), 0.0).rgb * w; ww += w; w = w0.x * wm.y; r += textureLod(tH, vec2(a.x, b.y), 0.0).rgb * w; ww += w;
      w = w3.x * wm.y; r += textureLod(tH, vec2(d.x, b.y), 0.0).rgb * w; ww += w; w = wm.x * w3.y; r += textureLod(tH, vec2(b.x, d.y), 0.0).rgb * w; ww += w; return vec4(max(r / ww, 0.0), texelFetch(tH, ivec2(clamp(s, vec2(0.0), outr - 1.0)), 0).a); }
    void main() {
      vec2 q = uv * inr.xy + jit; ivec2 c = ivec2(floor(q)), M = ivec2(inr.xy) - 1, at = c; vec4 V = texture(tV, uv * vs);
      vec3 m1 = vec3(0.0), m2 = vec3(0.0), S = vec3(0.0); float W = 0.0, X = 0.0, zc = 2.0, id = 0.0, re = 0.0, mid = 0.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        ivec2 t = clamp(c + ivec2(x, y), ivec2(0), M); vec4 s = texelFetch(tC, t, 0); float d = texelFetch(tD, t, 0).r; vec3 k = enc(s.rgb * V.a + V.rgb); vec2 e = vec2(t) + 0.5 - q; float ee = dot(e, e), w = exp(-ee * ks), b = exp(-ee * 0.75);
        S += k * w; W += w; X += b; m1 += k * b; m2 += k * k * b; if (d < zc) { zc = d; at = t; id = s.a; } if (x == 0 && y == 0) { re = ceil(s.a) - s.a; mid = w; }
      }
      vec3 cur = S / W; m1 /= X; vec3 sd = sqrt(max(m2 / X - m1 * m1, 0.0));   // weighted round this very spot, so the limits below never step from texel to texel
      vec2 nd = (vec2(at) + 0.5 - jit) / inr.xy * 2.0 - 1.0; float z = lin(zc); vec3 r = rot * vec3(nd * tan_ * z, -z); int I = int(ceil(id - 0.001) + 0.5); float me = I > 0 ? float(1 + (I - 1) % 63) * 32.0 : 0.0;
      if (I > 0 && I < 256) { vec4 h = vec4(r, 1.0); r = vec3(dot(texelFetch(tO, ivec2(0, I), 0), h), dot(texelFetch(tO, ivec2(1, I), 0), h), dot(texelFetch(tO, ivec2(2, I), 0), h)); } else r += dcam;
      vec3 pv = prot * r; vec2 mv = (nd - pv.xy / max(-pv.z, 0.02) / ptan) * 0.5, h = uv - mv; float px = length(mv * outr);
      if (fresh > 0.5 || pv.z > -0.05 || any(lessThan(h, vec2(0.0))) || any(greaterThan(h, vec2(1.0)))) { o = vec4(dec(m1), 1.0 + me); return; }
      vec4 H = cat(h); float who = floor(H.a / 32.0 + 0.001) * 32.0, n = clamp(H.a - who, 1.0, 30.0); if (abs(who - me) > 1.0) { o = vec4(dec(m1), 1.0 + me); return; }   // something else was here: start again
      vec3 hc = enc(H.rgb); float g = mix(I > 0 ? 1.3 : 1.9, 1.15, smoothstep(0.5, 12.0, px)); vec3 dv = hc - m1, u = abs(dv) / max(sd * g, 1e-4); float k = max(u.x, max(u.y, u.z)); if (k > 1.0) { float bad = smoothstep(1.6, 4.5, k) * smoothstep(0.3, 2.5, px); hc = m1 + dv / k * (1.0 - bad); n = mix(n, min(n, 5.0 - 3.0 * bad), clamp((k - 1.0) * 0.7, 0.0, 1.0)); }
      cur = mix(m1, cur, smoothstep(1.5, 9.0, n) * (I > 63 ? 0.6 : 1.0));           // no history to lean on: spread this frame out instead
      float a = max(mix(0.035, 0.115, mid) + 0.05 * smoothstep(3.0, 30.0, px), 1.0 / (n + 1.0)); a = max(a, clamp(re * 9.0, 0.0, 0.85));
      o = vec4(dec(mix(hc, cur, a)), min(floor(n + 1.5), 30.0) + me);
    }`, { tD, tO: val(), tC: val(), tH: val(), tV: val(), inr, jit: V2(), outr: V2(), tan_: tan, ptan: V2(), vs: V2(), rot, prot: M3(), dcam: V3(), fresh: val(1), ks: val(2.3), nf });

  const depth = raw(`uniform highp sampler2D tD; uniform vec4 inr; ${LIN} void main() { ivec2 c = ivec2(gl_FragCoord.xy) * 2, M = ivec2(inr.xy) - 1; float a = texelFetch(tD, min(c, M), 0).r, b = texelFetch(tD, min(c + 1, M), 0).r; o = vec4(lin(min(a, b)), 0.0, 0.0, 1.0); }  // always the nearer one: taking turns makes flat ground look bumpy from a low angle`, { tD, inr, nf });

  const ao = raw(`uniform highp sampler2D tZ; uniform vec2 zs, zp, tan_; uniform float frame; ${IGN}
    vec3 P(vec2 u) { u = clamp(u, vec2(0.0), vec2(1.0)); float z = textureLod(tZ, u * zs, 0.0).r; return vec3((u * 2.0 - 1.0) * tan_ * z, -z); }
    void main() {
      vec3 p = P(uv); float z = -p.z; if (z > 150.0) { o = vec4(1.0, z, 0.0, 1.0); return; }
      vec3 l = p - P(uv - vec2(zp.x, 0.0)), r = P(uv + vec2(zp.x, 0.0)) - p, b = p - P(uv - vec2(0.0, zp.y)), t = P(uv + vec2(0.0, zp.y)) - p; vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t)), v = normalize(-p);
      float R = min(1.5, 0.10 + z * 0.32) + z * 0.012, rad = clamp(R / (tan_.y * z * 2.0), 0.006, 0.17), as = tan_.y / tan_.x, sum = 0.0; ivec2 g = ivec2(gl_FragCoord.xy) & 3; float n1 = fract((float(((g.x + g.y) & 3) * 4 + g.x) + 0.5) / 16.0 + frame * 0.7548777), n2 = fract((float((g.y - g.x) & 3) + 0.5) / 4.0 + frame * 0.5698403);     // a 4 by 4 tile: the blur after this adds up to exactly one tile, so flat things stay flat
      for (int s = 0; s < 2; s++) {
        float f = (float(s) + n1) * 1.5707963; vec2 d = vec2(cos(f), sin(f)); vec3 D = vec3(d, 0.0), ax = normalize(cross(D, v)), pn = n - ax * dot(n, ax); float pl = max(length(pn), 1e-4), cn = clamp(dot(pn, v) / pl, 0.0, 1.0), ga = (dot(D - v * dot(D, v), pn) < 0.0 ? -1.0 : 1.0) * acos(cn); vec2 H;
        for (int q = 0; q < 2; q++) { float sg = q == 0 ? -1.0 : 1.0, lo = cos(clamp(ga + sg * 1.5707963, -3.14, 3.14)), c = lo;
          for (int k = 0; k < 4; k++) { float w = (float(k) + n2) / 4.0; w = w * w + 0.012; vec3 e = P(uv + sg * d * vec2(as, 1.0) * rad * w) - p; float L = length(e), fa = clamp(1.6 - L / R * 1.6, 0.0, 1.0); c = max(c, mix(lo, dot(e, v) / max(L, 1e-4), fa)); }
          float h = sg * acos(clamp(c, -1.0, 1.0)); H[q] = ga + clamp(h - ga, -1.5707963, 1.5707963); }
        sum += pl * 0.25 * ((cn + 2.0 * H.x * sin(ga) - cos(2.0 * H.x - ga)) + (cn + 2.0 * H.y * sin(ga) - cos(2.0 * H.y - ga)));
      }
      o = vec4(mix(pow(clamp(sum * 0.5, 0.0, 1.0), 1.45), 1.0, smoothstep(90.0, 150.0, z)), z, 0.0, 1.0);
    }`, { tZ: val(), zs: V2(), zp: V2(), tan_: tan, frame });
  // smooth it, and beside each spot keep the shade of whatever lies just behind: a passing car uncovers road the last picture never saw
  const aoBlur = raw(`uniform highp sampler2D t, tO; uniform sampler2D tC; uniform vec2 zs, zp, tan_; uniform mat3 rot; uniform vec3 dcam; uniform float frame; ${IGN}
    vec2 at(vec2 u) { return textureLod(t, clamp(u, zp, 1.0 - zp) * zs, 0.0).rg; }
    void main() {
      vec2 c = textureLod(t, uv * zs, 0.0).rg; float s = 0.0, w = 0.0, z = c.y, tol = 0.30 + z * 0.03, S = 0.0, Z = 0.0, W = 0.0;
      for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) { vec2 q = at(uv + (vec2(x, y) + 0.5) * zp); float k = 1.0 / (1.0 + abs(q.y - z) / (0.04 + z * 0.012) * 2.0); s += q.x * k; w += k; }
      int k = int(ceil(texelFetch(tC, ivec2(gl_FragCoord.xy) * 2, 0).a - 0.001) + 0.5);
      if (k > 0 && k < 256) {                              // part of something that moves: look back along its path for the ground it is about to leave
        vec3 v = vec3((uv * 2.0 - 1.0) * tan_ * z, -z); vec4 h = vec4(rot * v, 1.0); v += (vec3(dot(texelFetch(tO, ivec2(0, k), 0), h), dot(texelFetch(tO, ivec2(1, k), 0), h), dot(texelFetch(tO, ivec2(2, k), 0), h)) - h.xyz - dcam) * rot;
        vec2 d = v.xy / max(-v.z, 0.1) / tan_ * 0.5 + 0.5 - uv; float L = length(d / zp), j = ign(gl_FragCoord.xy + frame * 5.588238);
        if (L > 0.5) for (int i = 0; i < 7 && W < 0.5; i++) { vec2 u = uv + d * (float(i) + 0.4 + j) / 6.0; if (at(u).y > z + tol * 0.5) { u += d / L * 2.0; for (int e = 0; e < 4; e++) { vec2 q = at(u + vec2(e % 2 * 2 - 1, e / 2 * 2 - 1) * zp); if (q.y > z + tol * 0.5) { S += q.x; Z += q.y; W += 1.0; } } } }
      }
      if (W < 0.5) for (int i = 0; i < 8; i++) { float f = float(i) * 0.7853982; vec2 q = at(uv + vec2(cos(f), sin(f)) * zp * (i % 2 == 0 ? 1.7 : 3.1)); if (q.y > z + tol) { S += q.x; Z += q.y; W += 1.0; } }
      o = vec4(s / w, z, W > 0.5 ? S / W : s / w, 1.0); }`, { t: val(), tO: U.tMove, tC: val(), zs: V2(), zp: V2(), tan_: tan, rot, dcam: V3(), frame });

  const air = raw(`uniform highp sampler2D tD, tLamp; uniform mediump sampler2DShadow tShN, tShF; uniform mat4 uShN, uShF; uniform vec4 uLG; uniform vec2 ds, tan_; uniform mat3 rot; uniform vec3 cam, uSunDir, uSunCol, uLamp, amb; uniform float frame, uNight, dens; ${LIN}${IGN}
    float hg(float c, float g) { float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (k * sqrt(k)); }
    void main() {
      float z = lin(textureLod(tD, uv * ds, 0.0).r); vec3 r = rot * vec3((uv * 2.0 - 1.0) * tan_, -1.0); float k = length(r), L = min(z * k, 260.0); r /= k; float n = ign(gl_FragCoord.xy + frame * 5.588238), ph = 0.055 * hg(dot(r, uSunDir), 0.68) + 0.035; vec3 S = vec3(0.0); const int N = 14;
      for (int i = 0; i < N; i++) {
        float a = (float(i) + n) / float(N), t = L * a * a, dt = L * 2.0 * a / float(N); vec3 w = cam + r * t, e = amb * 0.05; float h = exp(-max(w.y - cam.y + 2.0, 0.0) * 0.020);
        if (uNight < 0.98) { vec3 f = (uShF * vec4(w, 1.0)).xyz, g = (uShN * vec4(w, 1.0)).xyz; float s = max(abs(f.x - 0.5), abs(f.y - 0.5)) < 0.49 ? texture(tShF, f) : 1.0; if (max(abs(g.x - 0.5), abs(g.y - 0.5)) < 0.49) s = min(s, texture(tShN, g)); e += uSunCol * s * ph; }
        if (uNight > 0.02 && uLG.z > 0.0) { vec2 g = (w.xz - uLG.xy) * uLG.z; if (all(greaterThan(g, vec2(0.0))) && all(lessThan(g, vec2(uLG.w)))) for (int j = 0; j < 2; j++) { vec4 q = texelFetch(tLamp, ivec2(int(g.x) * 3 + j, int(g.y)), 0); vec3 d = q.xyz - w; float l = dot(d, d), c = max(d.y / sqrt(l), 0.0); e += uLamp * q.w * uNight * (0.05 + 0.95 * c * c) / (l + 2.5) * 0.30; } }
        S += e * h * dt;
      }
      o = vec4(S * dens, 1.0);
    }`, { tD, tLamp: U.tLamp, tShN: U.tShN, tShF: U.tShF, uShN: U.uShN, uShF: U.uShF, uLG: U.uLG, ds: V2(), tan_: tan, rot, cam: V3(), uSunDir: U.uSunDir, uSunCol: U.uSunCol, uLamp: U.uLamp, amb: U.uSkyA, frame, uNight: U.uNight, dens: val(.0012), nf });
  const airBlur = raw(`uniform sampler2D t; uniform vec2 zs, zp; void main() { vec3 s = vec3(0.0); float w = 0.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { float k = exp(-float(x * x + y * y) * 0.28); s += textureLod(t, clamp(uv + vec2(x, y) * zp, zp, 1.0 - zp) * zs, 0.0).rgb * k; w += k; } o = vec4(s / w, 1.0); }`, { t: val(), zs: V2(), zp: V2() });

  const half = raw(`uniform sampler2D t; uniform vec2 px; void main() { o = vec4((textureLod(t, uv + px * vec2(-0.5, -0.5), 0.0).rgb + textureLod(t, uv + px * vec2(0.5, -0.5), 0.0).rgb + textureLod(t, uv + px * vec2(-0.5, 0.5), 0.0).rgb + textureLod(t, uv + px * 0.5, 0.0).rgb) * 0.25, 1.0); }`, { t: val(), px: V2() });
  const down = raw(`uniform sampler2D t; uniform vec2 px; uniform float first;
    vec3 g(vec2 q) { vec3 c = textureLod(t, q, 0.0).rgb; return first > 0.5 ? min(c, vec3(40.0)) / (1.0 + max(c.r, max(c.g, c.b)) * 0.02) : c; }
    void main() { vec3 c = g(uv) * 4.0 + g(uv + px * vec2(-1, -1)) + g(uv + px * vec2(1, -1)) + g(uv + px * vec2(-1, 1)) + g(uv + px); o = vec4(c / 8.0, 1.0); }`, { t: val(), px: V2(), first: val(0) });
  const up = raw(`uniform sampler2D t, b; uniform vec2 px; uniform float k;
    void main() { vec3 c = (textureLod(t, uv + px * vec2(-1, 0), 0.0).rgb + textureLod(t, uv + px * vec2(1, 0), 0.0).rgb + textureLod(t, uv + px * vec2(0, 1), 0.0).rgb + textureLod(t, uv - px * vec2(0, 1), 0.0).rgb) * 2.0 + textureLod(t, uv + px, 0.0).rgb + textureLod(t, uv - px, 0.0).rgb + textureLod(t, uv + px * vec2(-1, 1), 0.0).rgb + textureLod(t, uv + px * vec2(1, -1), 0.0).rgb; o = vec4(mix(textureLod(b, uv, 0.0).rgb, c / 12.0, k), 1.0); }`, { t: val(), b: val(), px: V2(), k: val(.62) });

  // the light meter: how bright the middle of the picture is, followed quickly into the light and slowly into the dark
  const meter = raw(`uniform sampler2D t, p; uniform vec2 k; uniform float base; uniform vec4 key;
    void main() { float s = 0.0, w = 0.0; for (int y = 0; y < 9; y++) for (int x = 0; x < 14; x++) { vec2 q = (vec2(x, y) + 0.5) / vec2(14.0, 9.0), d = (q - vec2(0.5, 0.42)) * vec2(1.3, 1.9); float l = dot(textureLod(t, q, 0.0).rgb, vec3(0.2126, 0.7152, 0.0722)), a = exp(-dot(d, d) * 1.6); s += log(max(l, 1e-3)) * a; w += a; }
      float L = exp(s / w) * base, g = clamp(key.y * log(key.x / L), key.z, key.w), v = textureLod(p, vec2(0.5), 0.0).r; if (isnan(v) || isinf(v)) v = 0.0; o = vec4(mix(v, g, g < v ? k.x : k.y), L, 0.0, 1.0); }`, { t: val(), p: val(), k: V2(), base: val(1), key: V4() });

  const out = raw(`uniform sampler2D t, b, tM, tE; uniform highp sampler2D tD; uniform float exposure, bloom, time, hurt, fade, desat, aspect, night, sharp; uniform vec2 px, ds; uniform vec3 dof; ${LIN}${IGN}
    vec3 aces(vec3 x) { // fitted filmic curve with a soft shoulder
      const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
      x = A * x; x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081); return clamp(B * x, 0.0, 1.0); }
    float n(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
    float coc(float z) { return clamp(abs(z - dof.x) / max(z, 0.1) * dof.y, 0.0, dof.z); }
    void main() {
      vec3 c = textureLod(t, uv, 0.0).rgb;
      vec3 e0 = textureLod(t, uv + vec2(px.x, 0.0), 0.0).rgb, e1 = textureLod(t, uv - vec2(px.x, 0.0), 0.0).rgb, e2 = textureLod(t, uv + vec2(0.0, px.y), 0.0).rgb, e3 = textureLod(t, uv - vec2(0.0, px.y), 0.0).rgb;
      vec3 lo = min(c, min(min(e0, e1), min(e2, e3))), hi = max(c, max(max(e0, e1), max(e2, e3))), am = sqrt(clamp(min(lo, 1.0 / max(hi, 1e-3) * 0.5) / max(hi, 1e-4), 0.0, 1.0)) * -sharp; c = max((c + (e0 + e1 + e2 + e3) * am) / (1.0 + 4.0 * am), 0.0);        // adaptive: soft areas get more, edges never ring
      if (dof.y > 0.0) { // a longer lens for close conversations and photographs
        float z = lin(textureLod(tD, uv * ds, 0.0).r), r = coc(z); if (r > 0.0006) { vec3 s = c * 0.6; float w = 0.6, a0 = ign(gl_FragCoord.xy) * 6.2831853; for (int i = 0; i < 28; i++) { float f = sqrt((float(i) + 0.5) / 28.0), a = a0 + float(i) * 2.3999632; vec2 q = uv + vec2(cos(a) / aspect, sin(a)) * f * r; float zz = lin(textureLod(tD, clamp(q, 0.0, 1.0) * ds, 0.0).r), rr = coc(zz), k = zz > z - 0.3 ? smoothstep(0.0, 1.0, (min(rr, r) - f * r * 0.5) / (r * 0.25)) : smoothstep(0.0, 1.0, (rr - f * r) / (r * 0.25) + 0.5); vec3 v = min(textureLod(tM, q, 1.0).rgb, vec3(14.0)); s += v * k; w += k; } c = mix(c, s / w, smoothstep(0.0006, 0.002, r)); } }
      c = mix(c, textureLod(b, uv, 0.0).rgb, bloom);
      vec2 q = uv - 0.5; float r = dot(q * vec2(min(aspect, 1.9) * 0.62, 1.0), q * vec2(min(aspect, 1.9) * 0.62, 1.0));
      c *= exposure * exp(textureLod(tE, vec2(0.5), 0.0).r) * (1.0 - r * 0.55); c = aces(c * 1.75);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.08 - desat);
      c = mix(c, c * vec3(1.02, 1.0, 0.965) + vec3(0.0, 0.003, 0.010) * (1.0 - l), 0.8);         // warm highlights, cool shadows
      c = mix(c, vec3(l * 1.1, l * 0.12, l * 0.08), hurt * smoothstep(0.05, 0.42, r));
      c = mix(12.92 * c, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c += (n(uv) - 0.5) * (0.012 + night * 0.010); o = vec4(c * (1.0 - fade), 1.0);
    }`, { t: val(), b: val(), tM: val(), tE: val(), tD, exposure: val(1), bloom: val(.06), time: val(0), hurt: val(0), fade: val(0), desat: val(0), aspect: val(1), night: val(0), sharp: val(.17), px: V2(), ds: V2(), dof: V3(), nf });
  return { ...steamPasses({ nf, tan, rot, tD }), meter, resolve, depth, ao, aoBlur, air, airBlur, half, down, up, out, shared: { nf, tan, inr, rot, tD } };
}
