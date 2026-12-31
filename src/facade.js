// The building material: everything between the pavement and the roofline is drawn from real metres, not photos.
import * as THREE from 'three';
import { lit, U } from './light.js';

// per style: bay width, floor height, window width, window height | sill, ground floor height, recess, layer (0 brick 1 stone 2 painted)
export const P = [
  [2.15, 3.40, 1.00, 1.95, .72, 3.9, .20, 2], // row house
  [1.95, 3.15, .92, 1.72, .78, 4.2, .17, 0],  // tenement
  [2.70, 3.10, 1.42, 1.62, .82, 4.4, .16, 0], // prewar apartments
  [3.40, 2.85, 2.20, 1.45, .88, 4.0, .08, 0], // postwar apartments
  [3.00, 3.15, 2.78, 2.45, .38, 4.8, .05, 1], // modern residential
  [2.45, 3.70, 1.50, 2.15, .86, 5.2, .28, 1], // prewar office
  [2.00, 4.05, 1.46, 2.85, .58, 4.8, .36, 2], // cast iron
  [1.60, 3.75, 1.46, 2.25, 1.0, 5.2, .06, 1], // mid-century curtain wall
  [1.52, 3.95, 1.45, 3.05, .55, 6.0, .02, 1], // glass tower
  [3.10, 3.60, 2.30, 1.60, .98, 4.6, .32, 1], // concrete
  [3.30, 4.60, 1.45, 2.80, .98, 5.4, .36, 1], // civic stone
  [3.40, 4.10, 2.50, 2.30, 1.1, 4.8, .22, 0], // warehouse
  [3.00, 3.30, .80, 1.20, 1.0, 4.0, .10, 0],  // plain
  [3, 3, 0, 0, 0, 0, 0, 1], [3, 3, 0, 0, 0, 0, 0, 2],
  [4.40, 9.50, 1.55, 6.40, 1.9, 2.0, .45, 1], // church
  [5.20, 3.95, 4.30, 2.75, .92, 5.0, .20, 2], // concrete loft: a frame filled with steel windows
];
/** The same dice in here and in the shader, so real objects land on the windows that were drawn for them. */
export const hi = (a, b, c, d) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177) + Math.imul(d, 1103515245)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) & 65535) / 65535; };
/** Share of windows with an air conditioner in them. */
export const AC = [.07, .20, .17, 0, 0, .04, 0, 0, 0, 0, 0, .06, 0, 0, 0, 0, 0];
/** Pale stone for the trim of building `s`, or a darker cut of its own wall colour. */
/** Fired clay is browner than you remember it: the same correction the shader makes. */
export const clay = (s, r, g, b) => { const k = .27 + .16 * (s * .6180339 % 1); return [r * (g < r * k ? .86 : 1), Math.max(g, r * k), Math.max(b, r * k * .7)]; };
export const stoneOf = (s) => { const t = hi(s, 0, 0, 77); return [.40 + .10 * t, .375 + .10 * t, .33 + .10 * t]; };
export const trimOf = (s, c) => hi(s, 0, 0, 13) < .6 ? stoneOf(s) : c.map((v) => v * .62);
const v4 = (a, i) => a.map((r) => `vec4(${r.slice(i, i + 4).map((x) => x.toFixed(3)).join(',')})`).join(',');

export function facadeMaterial(tFac, tN) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0 });
  return lit(m, (s) => {
    s.uniforms.tFac = { value: tFac }; s.uniforms.tN = { value: tN };
    s.vertexShader = `attribute vec4 aFac, aSty, aCol; varying vec4 vFac; flat varying vec4 vSty; flat varying vec3 vCol; flat varying vec3 vNw;\n` + s.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vFac = aFac * 0.02 - vec4(0.0, 10.0, 0.0, 10.0); vSty = aSty; vCol = pow(aCol.rgb, vec3(2.2)); { float k_ = 0.27 + 0.16 * fract(aSty.y * 0.6180339); vCol = vec3(vCol.r * mix(0.86, 1.0, step(vCol.r * k_, vCol.g)), max(vCol.g, vCol.r * k_), max(vCol.b, vCol.r * k_ * 0.70)); } vNw = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      #define SUNK fSh
      precision highp sampler2DArray;
      varying vec4 vFac; flat varying vec4 vSty; flat varying vec3 vCol; flat varying vec3 vNw;
      uniform sampler2DArray tFac; uniform sampler2D tN;
      const vec4 SA[17] = vec4[17](${v4(P, 0)});
      const vec4 SB[17] = vec4[17](${v4(P, 4)});
      const float SAC[17] = float[17](${AC.map((v) => v.toFixed(2)).join(',')});
      float hi(int a, int b, int c, int d) { uint h = uint(a) * 374761393u + uint(b) * 668265263u + uint(c) * 1274126177u + uint(d) * 1103515245u; h = (h ^ (h >> 13u)) * 1274126177u; return float((h ^ (h >> 16u)) & 65535u) / 65535.0; }
      /** Is q shaded by a ledge? The ledge is a rectangle (centre c, half size h) standing out of the wall; m is how far its shadow is thrown. */
      float hid(vec2 q, vec2 c, vec2 h, vec2 m, float w) { m += vec2(1e-4); vec2 a = (c - h - q) / m, b = (c + h - q) / m, lo = min(a, b), up = max(a, b); return clamp((min(min(up.x, up.y), 1.0) - max(max(lo.x, lo.y), 0.0)) * length(m) / max(w, 1e-3), 0.0, 1.0); }
      float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float box1(float d, float w) { return clamp(0.5 - d / max(w, 1e-4), 0.0, 1.0); }
      float line1(float d, float half_, float w) { return clamp((half_ - abs(d)) / max(w, 1e-4) + 0.5, 0.0, 1.0) * min(1.0, half_ * 2.0 / max(w, 1e-4)); }`)
      .replace('#include <color_fragment>', `
      vec3 fN = vNw; float fRough = 0.9, fGlass = 0.0, fF0 = 0.04, fSh = 1.0; vec3 fF0c = vec3(0.04), fEmit = vec3(0.0);
      {
        int st = int(vSty.x + 0.5), fl = int(vSty.z + 0.5);
        float seed = vSty.y / 255.0, shade = vSty.w / 255.0;
        float u = vFac.x, v = vFac.y, L = vFac.z, top = vFac.w;
        vec3 toP = vWPos - cameraPosition; float dist = length(toP); vec3 V = toP / max(dist, 1e-3);
        vec3 col = vCol * (0.88 + 0.24 * seed);
        vec4 nz = texture2D(tN, vWPos.xz * 0.013 + vWPos.y * vec2(0.011, 0.007));
        if (st == 13) {                                                   // roofs
          bool steep = (fl & 1) != 0;
          float r = h1(seed * 91.7 + 3.0);
          if (steep) { col = r < 0.3 ? vec3(0.20, 0.36, 0.30) : r < 0.65 ? vec3(0.075, 0.08, 0.09) : vCol * 0.7; float ln = line1(fract(vWPos.y / 0.35) - 0.5, 0.06, fwidth(vWPos.y / 0.35)); col *= 1.0 - 0.3 * ln; fRough = 0.7; }
          else { col = r < 0.45 ? vec3(0.085, 0.083, 0.082) : r < 0.8 ? vec3(0.20, 0.195, 0.19) : vec3(0.42, 0.42, 0.41); vec2 g = vWPos.xz; float sm = line1(fract(g.x / 2.4 + seed) - 0.5, 0.012, fwidth(g.x / 2.4)); col *= (0.7 + 0.6 * nz.b) * (1.0 - 0.35 * sm); fRough = 0.95; }
        } else if (st == 14 || abs(vNw.y) > 0.5) {                        // cornices, metalwork
          col *= 0.82 + 0.3 * nz.b; fRough = 0.62;
          if ((fl & 8) != 0) { fEmit = vec3(1.0, 0.92, 0.78) * (1.5 + 3.0 * (1.0 - uNight)); }                // a strip light
          else if ((fl & 16) != 0) {                                      // inside a covered street: glazed tile, painted concrete
            vec2 g = abs(vNw.y) > 0.5 ? vWPos.xz : vec2(dot(vWPos.xz, vec2(vNw.z, -vNw.x)), vWPos.y); vec2 w = max(fwidth(g), vec2(1e-4)); float dirt = texture2D(tN, g * vec2(0.09, 0.021)).a;
            if (abs(vNw.y) > 0.5) col *= (1.0 - 0.3 * line1(fract(g.x / 1.2) - 0.5, 0.008, w.x / 1.2)) * (0.72 + 0.5 * texture2D(tN, g * 0.07).b);
            else { float j = max(line1(fract(g.x / 0.30) - 0.5, 0.014, w.x / 0.30), line1(fract(g.y / 0.15) - 0.5, 0.028, w.y / 0.15)); col *= (1.0 - 0.32 * j) * (0.93 + 0.14 * h2(floor(g / vec2(0.30, 0.15) + 0.5))); fRough = 0.34; }
            col *= 1.0 - 0.26 * smoothstep(0.45, 0.95, dirt);
          } else {
          float cu = vFac.x, cw = fwidth(cu) / 0.62, far = smoothstep(0.7, 0.2, cw), br = line1(fract(cu / 0.62) - 0.5, 0.19, cw);
          if (vNw.y < -0.3) col *= mix(0.62, mix(0.42, 1.08, br), far);                                  // brackets under the overhang
          else if (abs(vNw.y) < 0.3) { col *= mix(1.0, 0.86 + 0.18 * line1(fract(cu / 0.155) - 0.5, 0.27, cw * 4.0), smoothstep(0.7, 0.2, cw * 4.0)); }
          col *= 1.0 - 0.35 * smoothstep(0.52, 0.72, texture2D(tN, vec2(cu * 0.11 + seed * 9.0, vWPos.y * 0.03)).a); }
        } else {
          vec4 A = SA[st], B = SB[st];
          vec3 T = vec3(vNw.z, 0.0, -vNw.x);
          bool street = (fl & 1) != 0, party = (fl & 2) != 0, roofbox = (fl & 4) != 0;
          bool curtain = st == 7 || st == 8 || st == 4;
          float fu = fwidth(u), fv = fwidth(v);
          float nb = max(1.0, floor(L / A.x + 0.5)), bw = L / nb;
          bool win = L > A.x * 0.72 && !roofbox && st != 12;
          float par = top > 9.0 ? (curtain ? 0.5 : 1.15) : 0.7;
          float gf = min(B.y, top * 0.55);
          float nf = max(1.0, floor((top - gf - par) / A.y + 0.5)), fh = max((top - gf - par) / nf, 2.4);
          float fi = floor((v - gf) / fh), fy = v - gf - fi * fh, hF = fh, sill = B.x, wh = min(A.w, fh - sill - 0.25);
          if (v < gf) { fi = -1.0; fy = v; hF = gf; sill = curtain ? 0.25 : 1.15; wh = curtain ? gf - 1.1 : min(A.w + 0.2, gf - sill - 0.9); if (v < 0.0) win = false; }
          if (v > top - par * 0.86) win = false;
          float bi = floor(u / bw), bx = u - (bi + 0.5) * bw;
          vec2 cell = vec2(bi + floor(seed * 97.0) + floor(vNw.x * 7.0) * 13.0, fi + floor(seed * 53.0));
          float rn = h2(cell), rn2 = h2(cell + 17.3), rn3 = h2(cell + 41.9);
          if (party && rn > 0.10) win = false;
          float ww = min(A.z, bw * (curtain ? 0.97 : 0.80));
          float cy = sill + wh * 0.5, dx = abs(bx) - ww * 0.5, dy = abs(fy - cy) - wh * 0.5;
          if (st == 15) { float ax = abs(bx) / (ww * 0.5); dy = max(dy, fy - (sill + wh) + (ax * ax) * ww * 0.55); }   // arched church windows
          if (st == 6) { float ax = abs(bx) / (ww * 0.5); dy = max(dy, fy - (sill + wh) + pow(ax, 4.0) * 0.32); }
          float lod = smoothstep(0.22, 0.62, max(fu / bw, fv / hF));
          float open = win ? box1(dx, fu) * box1(dy, fv) : 0.0;
          float cover = win ? mix(open, clamp(ww * wh / (bw * hF), 0.0, 1.0), lod) : 0.0;

          // ---- masonry
          int layer = int(B.w + 0.5); if (st == 0 && h1(seed * 31.0) > 0.55) layer = 0; int known = (fl >> 5) & 3; if (known > 0) layer = known - 1;   // what the city's records say it is made of
          bool stoneBase = (st == 2 || st == 5) && v < gf + (nf > 7.0 ? fh : 0.0) + 0.02;
          int sd = int(vSty.y + 0.5); vec3 stone = mix(vec3(0.40, 0.375, 0.33), vec3(0.50, 0.475, 0.43), hi(sd, 0, 0, 77));
          vec3 wall = stoneBase ? stone : col; if (stoneBase) layer = 1;
          vec2 tuv = vec2(u + seed * 40.0, v) / (layer == 0 ? 0.95 : layer == 1 ? 2.6 : 2.0);
          vec4 dt = texture(tFac, vec3(tuv, float(layer)));
          float k = dt.r * 2.0; wall *= mix(1.0, k, layer == 0 ? 0.95 : 0.7);
          vec2 nt = (dt.gb * 2.0 - 1.0) * (layer == 0 ? 0.75 : 0.5) * smoothstep(90.0, 25.0, dist);
          fRough = mix(0.88, dt.a, 0.5);
          if (layer == 1 && !curtain) { float row = floor(v / 0.62); float jx = fract((u + mod(row, 2.0) * 0.62) / 1.24) - 0.5, jy = fract(v / 0.62) - 0.5; float j = max(line1(0.5 - abs(jx), 0.008, fu / 1.24), line1(0.5 - abs(jy), 0.014, fv / 0.62)); wall *= (1.0 - 0.42 * j) * (0.94 + 0.12 * h2(vec2(row, floor((u + mod(row, 2.0) * 0.62) / 1.24)))); }
          bool trimmed = street && (st <= 2 || st == 5 || st == 10 || st == 6);
          if (st == 6 && layer != 0 && street) {                          // cast iron: a half-round column between every two windows, a moulding over every floor
            float cd = abs(bx) - bw * 0.5, cw_ = 0.17, on = box1(abs(cd) - cw_, fu) * (1.0 - smoothstep(0.25, 0.7, fu / 0.2)), capl = box1(abs(fy - hF + 0.62) - 0.11, fv), foot = box1(fy - 0.22, fv) * box1(-fy, fv);
            float s_ = clamp(cd * sign(bx) / cw_, -1.0, 1.0); nt = mix(nt, vec2(s_ * 0.95, 0.0), on * (1.0 - max(capl, foot))); wall *= 1.0 - on * 0.30 * smoothstep(0.55, 1.0, abs(s_)); wall *= 1.0 + 0.10 * max(capl, foot) * on;
            float mo = hF - fy; wall *= 1.0 - 0.34 * box1(abs(mo - 0.40) - 0.025, fv) - 0.24 * box1(abs(mo - 0.14) - 0.02, fv); fRough = 0.55;
          }
          vec2 wq = vec2(u + seed * 61.0, v); vec4 wa = texture2D(tN, wq * vec2(0.031, 0.043)), wb = texture2D(tN, wq * vec2(0.17, 0.021) + 0.37);
          if (!curtain) {
            vec2 pc = floor(wq / vec2(3.7, 2.6)); vec2 pf = fract(wq / vec2(3.7, 2.6)); float hp = h2(pc + 0.5);
            if (layer == 0 && hp < 0.10 && pf.x < 0.35 + hp * 5.0 && pf.y < 0.45 + hp * 4.0) wall *= mix(vec3(1.16, 1.12, 1.06), vec3(0.80, 0.83, 0.88), step(0.05, hp));   // repointed
            wall *= mix(vec3(1.0), vec3(1.10, 1.06, 1.00), smoothstep(0.45, 0.75, wa.r)); wall *= mix(vec3(1.0), vec3(0.80, 0.79, 0.80), smoothstep(0.50, 0.80, wa.g));
            if (layer == 0) wall = mix(wall, vec3(0.44, 0.42, 0.39), 0.32 * smoothstep(0.60, 0.78, wa.b * 0.6 + wb.b * 0.4) * smoothstep(top - 5.0, top, v));                 // salts leaching out below the parapet
          }
          vec2 sl = vec2(dot(uSunDir, T), uSunDir.y) / max(dot(uSunDir, vNw), 0.10); float pw = max(fu, fv), nr = 1.0 - lod;   // how far a shadow slides per metre of depth
          vec2 cS = vec2(0.0, sill - 0.06), hS = vec2(ww * 0.5 + 0.09, 0.06), cL = vec2(0.0, sill + wh + 0.13), hL = vec2(ww * 0.5 + 0.14, 0.13);
          bool ac = win && street && fi >= 0.0 && dist < 260.0 && hi(int(bi), int(fi), sd, 5) < SAC[st];
          if (trimmed && win) {                                           // lintels, sills and belt courses
            vec3 tc = hi(sd, 0, 0, 13) < 0.6 ? stone : col * 0.62;
            float lt = box1(abs(bx) - ww * 0.5 - 0.14, fu) * box1(abs(fy - (sill + wh + 0.13)) - 0.13, fv);
            float sl_ = box1(abs(bx) - ww * 0.5 - 0.09, fu) * box1(abs(fy - (sill - 0.06)) - 0.06, fv);
            wall = mix(wall, tc * (0.9 + 0.2 * k), max(lt, sl_) * (1.0 - lod));
            float under = sill - 0.12 - fy, ends = line1(abs(bx) - ww * 0.5 - 0.02, 0.05 + 0.03 * wb.g, fu);
            if (under > 0.0) wall *= 1.0 - nr * (0.22 * box1(abs(bx) - ww * 0.5 - 0.09, fu) * smoothstep(0.5, 0.0, under) + 0.40 * ends * exp(-under * 1.7) * smoothstep(0.25, 0.7, wb.a));   // rain runs off the ends of the sills
            fSh = 1.0 - nr * (1.0 - max(lt, sl_)) * max(hid(vec2(bx, fy), cS, hS, sl * 0.10, pw), hid(vec2(bx, fy), cL, hL, sl * 0.05, pw));
          }
          if (ac) { float un = sill - 0.12 - fy; if (un > 0.0) wall *= mix(vec3(1.0), vec3(0.66, 0.52, 0.40), nr * line1(bx + 0.1 * (wb.b - 0.5), 0.07 + 0.10 * wb.g, fu) * exp(-un * 0.9) * 0.9); }
          if (st == 3 && win && street && nr > 0.0) { vec2 gq = abs(vec2(bx, fy - sill + 0.36)) - vec2(0.34, 0.20); float g = box1(max(gq.x, gq.y), pw) * nr; wall = mix(wall, vec3(0.30, 0.295, 0.28) * (0.55 + 0.45 * step(0.45, fract(fy / 0.045)) + 0.45 * smoothstep(0.015, 0.05, fv)), g); }   // through-wall units
          if (trimmed) { float belt = box1(abs(v - gf + 0.05) - 0.16, fv), bd = gf - 0.21 - v; wall = mix(wall, stone * 0.95, belt); if (bd > 0.0) fSh *= 1.0 - box1(bd - sl.y * 0.12, fv) * nr; }
          float streak = texture2D(tN, vec2(u * 0.09 + seed, v * 0.008)).a;
          wall *= mix(0.80, 1.06, streak) * mix(0.72, 1.0, smoothstep(-0.3, 2.6, v)) * (1.0 - 0.22 * smoothstep(top - 1.6, top - 0.3, v) * float(trimmed));
          if (party) wall *= 0.86;

          // ---- glass, frames and the rooms behind
          vec3 glassC = vec3(0.0), behind = vec3(0.0); vec3 emit = vec3(0.0); float gl = cover, f0 = 0.09; vec3 tint = vec3(1.0); vec2 pane = vec2(0.0);
          if (cover > 0.001) {
            float vn = max(-dot(V, vNw), 0.12), vt = dot(V, T), vb = V.y;
            float rec = B.z * smoothstep(130.0, 60.0, dist);
            vec2 off = rec * vec2(vt, vb) / vn; float gx = bx + off.x, gy = fy + off.y;
            float ix = abs(gx) - ww * 0.5, iy = abs(gy - cy) - wh * 0.5;
            float reveal = open * (1.0 - box1(ix, fu) * box1(iy, fv)) * nr;
            vec2 ts = vec2(off.x > 0.0 ? ww * 0.5 - bx : -ww * 0.5 - bx, off.y > 0.0 ? sill + wh - fy : sill - fy) / (off + sign(off + 1e-6) * 1e-4); bool side = ts.x < ts.y; float tr = clamp(min(ts.x, ts.y), 0.0, 1.0);
            vec2 hp = mix(vec2(gx, gy), vec2(bx, fy) + off * tr, reveal) + sl * rec * mix(1.0, tr, reveal);                // where the way to the sun leaves the hole
            float inS = box1(abs(hp.x) - ww * 0.5, pw + 0.004) * box1(abs(hp.y - cy) - wh * 0.5, pw + 0.004); if (trimmed) inS *= 1.0 - hid(hp, cL, hL, sl * 0.05, pw);
            fSh = mix(fSh, mix(1.0, inS, nr), open);
            vec3 rvN = side ? -sign(off.x) * T : vec3(0.0, -sign(off.y), 0.0);
            float fw = curtain ? 0.028 : 0.055;
            float frame = 1.0 - box1(ix + fw, fu) * box1(iy + fw, fv); bool low = gy < cy + (st == 6 ? wh * 0.12 : 0.0);
            if (!curtain && st != 15) { frame = max(frame, line1(gy - cy - (st == 6 ? wh * 0.12 : 0.0), 0.028, fv)); if (ww > 1.7) frame = max(frame, line1(abs(gx) - ww * 0.17, 0.03, fu)); }
            if (st == 11 || st == 15 || st == 16) { frame = max(frame, line1(fract(gx / 0.42) - 0.5, 0.05, fu / 0.42)); frame = max(frame, line1(fract(gy / 0.5) - 0.5, 0.045, fv / 0.5)); }
            if (st == 4 || st == 3) frame = max(frame, line1(gx - ww * 0.18, 0.03, fu));
            frame *= (1.0 - lod) * (1.0 - reveal);
            vec3 frameC = curtain ? mix(vec3(0.05), vec3(0.42), h1(seed * 5.0)) : h1(seed * 19.0) < 0.5 ? vec3(0.60, 0.58, 0.54) : h1(seed * 23.0) < 0.5 ? vec3(0.055, 0.06, 0.06) : vec3(0.20, 0.13, 0.09); if (!curtain && low) frameC *= 0.80;
            // who is home?
            bool office = st == 5 || st == 7 || st == 8 || st == 9 || st == 10;
            float litP = office ? 0.26 + 0.45 * step(0.78, h2(vec2(cell.y, seed * 9.0))) : 0.36;
            if (fi < 0.0) litP = 0.8;
            float isLit = step(rn2, litP) * uNight;
            vec3 lampC = office ? mix(vec3(1.0, 0.88, 0.68), vec3(0.86, 0.94, 1.0), step(0.6, h1(seed * 41.0))) : mix(vec3(1.0, 0.66, 0.36), vec3(1.0, 0.85, 0.64), rn3);
            float bright = (0.10 + 0.50 * rn * rn * rn) * (office ? 1.05 : 0.95); if (!office && rn3 > 0.90) { lampC = vec3(0.42, 0.62, 1.0); bright = 0.20 + 0.16 * sin(uTime * 2.3 + rn * 60.0) * sin(uTime * 5.1 + rn2 * 40.0); }
            vec3 room;
            if (dist < 170.0) {                                           // trace into a furnished box
              float rw = bw, rd = 3.4 + 2.6 * rn3; vec3 D = normalize(vec3(vt, vb, vn)), O = vec3(gx + rw * 0.5, gy, 0.0);
              float tx = ((D.x > 0.0 ? rw : 0.0) - O.x) / (abs(D.x) < 1e-3 ? 1e-3 : D.x), ty = ((D.y > 0.0 ? hF : 0.0) - O.y) / (abs(D.y) < 1e-3 ? 1e-3 : D.y), tz = rd / D.z;
              float t = min(min(abs(tx), abs(ty)), tz); vec3 H = O + D * t;
              vec3 wallC = mix(vec3(0.62, 0.58, 0.50), vec3(0.45, 0.50, 0.52), rn); if (rn2 > 0.8) wallC = vec3(0.55, 0.36, 0.30);
              if (t == tz) { room = wallC; float a = H.x / rw, b = H.y / hF; if (b < 0.32 && a > 0.12 && a < 0.12 + 0.6 * rn3 + 0.15) room *= 0.38; if (b > 0.46 && b < 0.70 && abs(a - 0.35 - 0.35 * rn) < 0.12) room = mix(vec3(0.30, 0.24, 0.20), vec3(0.24, 0.32, 0.42), rn3); }
              else if (t == abs(ty)) room = D.y > 0.0 ? vec3(0.78) + step(length(H.xz - vec2(rw * 0.5, rd * 0.45)), 0.28) * 2.4 * isLit : vec3(0.24, 0.18, 0.13);
              else room = wallC * 0.72;
              room *= 0.35 + 0.65 / (1.0 + H.z * H.z * 0.12);
            } else room = vec3(0.42, 0.39, 0.34);
            float drop = rn3 < 0.62 ? h2(cell + 5.1) * 0.85 : 0.0; if (curtain && st != 4) drop = h2(cell + 5.1) < 0.45 ? h2(cell + 7.7) * 0.7 : 0.0;
            float blind = (dist < 260.0 ? step(cy + wh * 0.5 - gy, drop * wh) : drop) * (fi < 0.0 ? 0.35 : 1.0);
            vec3 blindC = mix(vec3(0.60, 0.57, 0.50), vec3(0.44, 0.43, 0.42), h1(seed * 3.0 + rn)); if (dist < 40.0) blindC *= 0.88 + 0.12 * step(0.35, fract(gy / 0.05));
            if (!office && fi >= 0.0 && rn3 > 0.40 && rn3 < 0.74) {                       // a pair of curtains instead
              float fold = sin(gx * 46.0 + 2.0 * sin(gy * 1.3 + rn * 9.0)), hang = ww * (0.20 + 0.24 * rn) + 0.022 * fold + 0.05 * (gy - cy); blind = box1(hang * 0.0 + (ww * 0.5 - hang) - abs(gx), fu + 0.01);
              blindC = (rn < 0.45 ? vec3(0.62, 0.60, 0.56) : rn < 0.62 ? vec3(0.36, 0.13, 0.10) : rn < 0.80 ? vec3(0.12, 0.18, 0.26) : vec3(0.42, 0.36, 0.22)) * (0.80 + 0.20 * fold * smoothstep(0.05, 0.01, fu));
            }
            float calm = smoothstep(200.0, 800.0, dist); blind = mix(blind, 0.28, calm * 0.75);   // far away the eye takes a wall of windows as one
            float dayIn = (1.0 - uNight) * 0.95;
            glassC = room * 0.055 * (1.0 - blind) * dayIn * uSkyA; behind = blindC * 0.62 * blind;
            emit = lampC * isLit * mix(room * 1.35, blindC * 0.62, blind) * bright;
            if (curtain) { tint = mix(vec3(1.0), vCol * 1.9, 0.55); f0 = st == 8 ? 0.22 : 0.13; vec2 pn = vec2(h2(cell + 3.3), h2(cell + 8.8)) - 0.5; nt = pn * 0.022 * (1.0 - 0.75 * smoothstep(140.0, 520.0, dist)); if (st != 4) behind *= mix(vec3(0.34), vCol * 0.9, 0.5) * (1.0 - 0.35 * lod); }
            if (!curtain) { vec2 pt = vec2(h2(cell + (low ? 3.3 : 5.9)), h2(cell + (low ? 8.8 : 2.2))) - 0.5; pane = pt * 0.030 + (texture2D(tN, vec2(gx, gy) * 0.21 + cell * 0.31).rg - 0.5) * 0.012; }   // old panes are never quite flat
            if (reveal > 0.5) { fN = rvN; wall *= mix(0.92, 0.55, tr); nt *= 0.0; }
            wall = mix(wall, frameC, frame * open);
            if (ac) { vec2 aq = vec2(gx, gy - sill); float un = open * nr * box1(abs(aq.x) - ww * 0.5 + 0.02, pw) * box1(aq.y - 0.41, pw), bd = box1(abs(aq.x) - 0.31, pw); frame = max(frame, un); wall = mix(wall, bd > 0.5 ? vec3(0.42, 0.41, 0.37) * (0.35 + 0.65 * step(0.5, fract(aq.y / 0.05))) : frameC * 0.9, un); }
            gl = cover * (1.0 - reveal) * (1.0 - frame);
          } else if (curtain && !roofbox) nt *= 0.3;
          if (curtain && !roofbox && v > 0.0) {                           // spandrel panels between floors
            float mull = line1(abs(bx) - bw * 0.5, 0.032, fu) * (1.0 - lod);
            wall = mix(vCol * (st == 7 ? 0.55 : 0.42), vec3(0.30), mull) * (0.92 + 0.16 * h2(cell)); fRough = mix(0.22, 0.45, mull);
            fF0 = 0.12 * (1.0 - mull);
          }
          col = mix(wall, behind * (1.0 - uNight * 0.6), gl); fGlass = gl; fEmit = (glassC + emit) * gl;
          fF0c = mix(vec3(max(fF0, 0.04)), vec3(f0) * tint, gl); fRough = mix(fRough, mix(0.05, 0.20, uNight), gl);
          if (!curtain) nt = mix(nt, pane, gl);
          fN = normalize(fN + T * nt.x + vec3(0.0, nt.y, 0.0));
        }
        diffuseColor.rgb = col;
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(fRough, 0.04, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(fN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += fEmit;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = fF0c; material.roughness = max(roughnessFactor, 0.045);');
  }, 'facade');
}
