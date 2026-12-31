// Streets, pavements, parks and road paint.
import * as THREE from 'three';
import { lit } from './light.js';

const PARS = `
precision highp sampler2DArray;
uniform sampler2DArray tGA, tGN; uniform sampler2D tN;
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float line1(float d, float half_, float w) { return clamp((half_ - abs(d)) / max(w, 1e-4) + 0.5, 0.0, 1.0) * min(1.0, half_ * 2.0 / max(w, 1e-4)); }
vec2 turn4(vec2 q, float r) { return r < 0.25 ? q : r < 0.5 ? vec2(-q.y, q.x) : r < 0.75 ? -q : vec2(q.y, -q.x); }
`;

export function groundMaterial(tGA, tGN, tN) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  return lit(m, (s) => {
    Object.assign(s.uniforms, { tGA: { value: tGA }, tGN: { value: tGN }, tN: { value: tN } });
    s.vertexShader = 'attribute vec4 aSur; flat varying vec4 vSur; flat varying vec3 vNw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSur = aSur; vNw = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n #define GLOSS gGloss\n flat varying vec4 vSur; flat varying vec3 vNw;\n' + PARS)
      .replace('#include <color_fragment>', `
      float gRough = 0.9, gWet = 0.0, gGloss = 0.0; vec3 gN = vNw;
      {
        int id = int(vSur.x + 0.5); float shade = vSur.y / 255.0, a = vSur.w / 255.0 * 1.5707963;
        vec2 w = vWPos.xz; float ca = cos(a), sa = sin(a); vec2 p = vec2(w.x * ca + w.y * sa, -w.x * sa + w.y * ca);   // aligned with the nearest street
        float dist = length(vWPos - cameraPosition);
        vec4 nz = texture2D(tN, w * 0.0107), nz2 = texture2D(tN, w * 0.061 + 0.3);
        vec3 c; vec2 nt = vec2(0.0); vec4 t; float lay = 2.0, sc = 2.0, ns = 0.6;
        float fw = max(fwidth(p.x), fwidth(p.y));
        if (abs(vNw.y) < 0.5) {                                        // kerb faces and the sea wall
          float along = dot(w, vec2(-vNw.z, vNw.x));
          if (id == 12) { c = vec3(0.30, 0.295, 0.285) * (0.8 + 0.4 * nz2.b); c *= 1.0 - 0.45 * line1(fract(along / 2.4) - 0.5, 0.004, fwidth(along / 2.4)); c *= mix(0.55, 1.0, smoothstep(0.0, 0.08, fract(vWPos.y * 0.0 + 0.5))); gRough = 0.75; }
          else { vec2 q = vec2(along, vWPos.y); float row = floor(q.y / 0.7); c = vec3(0.23, 0.225, 0.21) * (0.7 + 0.6 * h2(vec2(row, floor((q.x + mod(row, 2.0) * 0.8) / 1.6)))) * (0.75 + 0.5 * nz2.b); c *= 1.0 - 0.5 * line1(fract(q.y / 0.7) - 0.5, 0.02, fwidth(q.y / 0.7)); c = mix(vec3(0.05, 0.07, 0.045), c, smoothstep(0.2, 1.4, vWPos.y)); gRough = 0.85; }
        } else {
          if (id == 0 || id == 9 || id == 11) {                        // asphalt: patched, sealed and polished by tyres
            sc = 2.6; t = texture(tGA, vec3(p / sc, 0.0)); vec4 t2 = texture(tGA, vec3(p / 4.0 + 0.37, 1.0));
            float worn = smoothstep(0.52, 0.72, nz.g * 0.6 + nz2.r * 0.45); c = mix(t.rgb, t2.rgb * 0.92, worn * 0.85); gRough = mix(t.a, t2.a, worn);
            nt = mix(texture(tGN, vec3(p / sc, 0.0)).rg, texture(tGN, vec3(p / 4.0 + 0.37, 1.0)).rg, worn) * 2.0 - 1.0; ns = 0.75;
            vec2 g = vec2(p.x / 9.0, p.y / 3.1), gi = floor(g), gf = fract(g); float r = h2(gi);       // utility cuts
            if (r > 0.80) { vec2 sz = vec2(0.25 + 0.6 * h2(gi + 3.1), 0.3 + 0.6 * h2(gi + 7.7)); vec2 q = abs(gf - 0.5) - sz * 0.5; float d = max(q.x * 9.0, q.y * 3.1), in_ = clamp(0.5 - d / max(fw, 0.01), 0.0, 1.0); c = mix(c, c * (r > 0.91 ? 0.72 : 1.16), in_); c *= 1.0 - 0.5 * line1(d, 0.035, fw); }
            if (id != 11) c = c * vec3(2.05, 1.98, 1.90) + vec3(0.022, 0.0212, 0.0198) * smoothstep(0.35, 0.7, nz.g);   // years of sun bleach a street to mid grey
            if (id != 11) { // resurfaced a stretch at a time: every strip its own age, a seam where two passes meet
              vec2 k = p / vec2(38.0, 3.4), ki = floor(k), kf = fract(k); float kr = h2(ki + 5.3); c *= kr > 0.80 ? 0.70 : kr < 0.16 ? 1.13 : 0.97 + 0.06 * kr; float sm = line1(kf.y * 3.4 - 0.02, 0.014 + 0.010 * nz2.b, fw) * step(0.30, nz2.r); c *= 1.0 - 0.45 * sm;
            }
            c *= 0.80 + 0.42 * nz.b; c *= 1.0 - 0.25 * smoothstep(0.66, 0.82, nz2.a * 0.6 + nz.r * 0.5);
            if (dist < 90.0 && id != 11) {
              vec4 cz = texture2D(tN, p * vec2(0.021, 0.034) + 0.61); float tk = cz.b - 0.5 + (nz2.b - 0.5) * 0.10, td = abs(tk) * fw / max(fwidth(tk), 1e-5), tar = line1(td, 0.014 + 0.013 * nz2.g, fw) * smoothstep(0.50, 0.56, cz.r * 0.55 + nz.a * 0.5);   // cracks run over with hot tar
              c = mix(c, vec3(0.024, 0.023, 0.022), tar * 0.86); gRough = mix(gRough, 0.58, tar * 0.8);
              if (dist < 45.0) { float ck = cz.g - 0.52 + (nz2.a - 0.5) * 0.22 + (texture2D(tN, p * 0.47).b - 0.5) * 0.05, cd = abs(ck) * fw / max(fwidth(ck), 1e-5); c *= 1.0 - 0.55 * line1(cd, 0.006, fw) * smoothstep(0.42, 0.55, nz.b); }   // and the ones nobody has got to
              if (r > 0.80 && r < 0.87 && dist < 40.0) { vec2 q = (gf - 0.5) * vec2(9.0, 3.1); float n3 = texture2D(tN, p * 0.9).b, sp = line1(q.y - 0.95 + (n3 - 0.5) * 0.10, 0.028, fw) * step(abs(q.x), 1.5) + line1(q.x - 1.5 + (n3 - 0.5) * 0.08, 0.026, fw) * step(abs(q.y - 0.95), 0.24) + line1(q.x + 0.4 + q.y - 1.4, 0.024, fw) * step(abs(q.y - 1.2), 0.18); c = mix(c, r < 0.82 ? vec3(0.62, 0.17, 0.02) : r < 0.84 ? vec3(0.60) : r < 0.855 ? vec3(0.05, 0.20, 0.55) : vec3(0.60, 0.10, 0.30), min(sp, 1.0) * (0.35 + 0.5 * n3)); }   // where the gas company means to dig
              float grit = texture2D(tN, p * 3.1).b; if (dist < 18.0) c *= 1.0 + (grit - 0.5) * 0.55 * smoothstep(18.0, 6.0, dist);
            }
            if (id != 11) {
              vec4 st = texture2D(tN, vec2(p.x * 0.0041, p.y * 0.083)), s2 = texture2D(tN, vec2(p.x * 0.013 + 0.4, p.y * 0.31));                      // polished and oiled along the way the traffic runs
              float oil = smoothstep(0.52, 0.80, st.b * 0.65 + s2.g * 0.42), pol = smoothstep(0.55, 0.82, st.g * 0.6 + s2.b * 0.42); c *= 1.0 - 0.30 * oil; gRough = mix(gRough, 0.62, oil * 0.6); c = mix(c, c * 1.17 + 0.008, pol * 0.7);
              if (dist < 60.0) { // drips under standing cars
                vec2 g = p / 1.9, gi = floor(g); float q = h2(gi + 41.0); if (q > 0.62) { vec2 o = (fract(g) - 0.5 - (vec2(h2(gi + 2.9), h2(gi + 6.1)) - 0.5) * 0.6) * 1.9; float d = length(o * vec2(1.0, 1.25)) + (nz2.b - 0.5) * 0.22; c *= 1.0 - (0.30 + 0.35 * h2(gi + 9.0)) * smoothstep(0.10 + 0.28 * fract(q * 37.0), 0.02, d); }
              }
            }
            if (id == 11) { float d = (p.x + p.y) / 1.7; float st = line1(fract(d) - 0.5, 0.16, fwidth(d)); c = mix(c, vec3(0.52), st * 0.75 * (0.6 + 0.5 * nz2.b)); }
            gWet = 1.0;
          } else if (id == 1 || id == 5 || id == 4) {                  // cast concrete flags, five feet square, with a century of chewing gum
            vec2 f = p / 1.524, fi = floor(f), ff = fract(f) - 0.5; float r = h2(fi), r2 = h2(fi + 31.0), r3 = h2(fi - 17.0); sc = 2.05; if (id != 1) { ff = f; r2 = 0.0; }
            { vec2 u = turn4(ff, r2) * 1.524 / sc + (id == 1 ? vec2(r, r3) : vec2(0.0)), gx = dFdx(p) / sc, gy = dFdy(p) / sc; gx = turn4(gx, r2); gy = turn4(gy, r2); t = textureGrad(tGA, vec3(u, 2.0), gx, gy); nt = turn4(textureGrad(tGN, vec3(u, 2.0), gx, gy).rg * 2.0 - 1.0, r2 == 0.0 ? 0.0 : 1.0 - r2); }   // every slab is its own pour
            c = t.rgb; gRough = t.a; ns = 0.62;
            if (id == 1) {
              c *= 0.86 + 0.22 * r; if (r > 0.93) c *= vec3(0.78, 0.78, 0.80); else if (r < 0.05) c *= vec3(1.10, 1.09, 1.06);
              vec2 e2 = 0.5 - abs(ff); float ed = min(e2.x, e2.y) * 1.524; c *= 1.0 - 0.20 * smoothstep(0.10, 0.0, ed + (nz2.b - 0.5) * 0.06); if (dist < 14.0) nt -= (e2.x < e2.y ? vec2(sign(ff.x), 0.0) : vec2(0.0, sign(ff.y))) * smoothstep(0.018, 0.004, ed) * 0.9;
              float run = h2(floor(f / vec2(7.0, 40.0)) + 3.0);
              if (run > 0.66 || r2 > 0.93) { vec4 g4 = texture2D(tN, p * 7.3), g5 = texture2D(tN, p * 15.1 + 0.3); float peb = smoothstep(0.42, 0.72, g4.b * 0.5 + g5.b * 0.55), k = smoothstep(26.0, 5.0, dist); peb = mix(0.45, peb, k); c = mix(c, mix(vec3(0.135, 0.125, 0.112), vec3(0.36, 0.335, 0.285), peb) * (0.86 + 0.2 * r), 0.62); gRough = 0.92; }   // the old mix, worn down to its pebbles
              if (r > 0.945 && r3 < 0.45) { c = vec3(0.066, 0.065, 0.064) * (0.8 + 0.5 * nz2.b); gRough = 0.9; }                                       // a hole filled with whatever was on the truck
              if (r2 > 0.485 && r2 < 0.497 && dist < 60.0) { vec2 q = abs(ff) * 1.524, s4 = abs(fract(p / vec2(0.034, 0.30)) - 0.5); float in_ = step(max(q.x, q.y), 0.70), bar = max(smoothstep(0.24, 0.32, s4.x), smoothstep(0.455, 0.47, s4.y)); bar = mix(bar, 0.42, smoothstep(0.010, 0.030, fw)); c = mix(c, mix(vec3(0.006), vec3(0.17, 0.165, 0.16), bar), in_); c = mix(c, vec3(0.13, 0.125, 0.12), step(0.66, max(q.x, q.y)) * in_); gRough = mix(gRough, 0.5, in_); nt *= 1.0 - in_; }   // vents over the cellars and the trains
              if (r3 > 0.80 && dist < 50.0) { // a slab that has given way: one crack, wandering, sometimes forked
                vec2 q = turn4(ff, r2) * 1.524; vec4 cn = texture2D(tN, q * 0.31 + r), cm = texture2D(tN, q * 1.7 + r2); float bend = (cn.r - 0.5) * 0.55 + (cn.b - 0.5) * 0.10 + (cm.b - 0.5) * 0.028, k1 = q.x * (r - 0.5) * 1.6 + q.y - (r2 - 0.5) * 0.5 + bend, w1 = 0.0022 + 0.0030 * cm.a;
                float ck = line1(k1, w1, fw); if (r3 > 0.91 && k1 > 0.0) ck = max(ck, line1(q.x + (r3 - 0.95) * 9.0 + (cn.g - 0.5) * 0.30 + (cm.g - 0.5) * 0.05, w1 * 0.8, fw)); c *= 1.0 - 0.72 * ck; c *= 1.0 - 0.10 * smoothstep(0.05, 0.0, abs(k1)); }
              if (r > 0.45 && r < 0.475 && dist < 40.0) { vec2 q = (ff - (vec2(r2, r3) - 0.5) * 0.55) * 1.524; float d = length(q), in_ = clamp((0.088 - d) / fw + 0.5, 0.0, 1.0), tr = smoothstep(0.36, 0.2, max(abs(fract(q.x / 0.026) - 0.5), abs(fract(q.y / 0.026) - 0.5))) * step(d, 0.072); c = mix(c, vec3(0.10, 0.095, 0.09) + tr * 0.08, in_); c *= 1.0 - 0.6 * line1(d - 0.090, 0.004, fw); gRough = mix(gRough, 0.45, in_); }   // gas and water valves
              float j = max(line1(0.5 - abs(ff.x), 0.0045, fw / 1.524), line1(0.5 - abs(ff.y), 0.0045, fw / 1.524)); c *= 1.0 - 0.55 * j;
              if (dist < 45.0) { vec2 g = p / 0.31, gi = floor(g); float q = h2(gi + 11.0); vec2 o = vec2(h2(gi + 1.7), h2(gi + 5.3)) * 0.7 + 0.15; float d = length(fract(g) - o) * 0.31; float gm = step(0.80, q) * (1.0 - smoothstep(0.010 + 0.010 * fract(q * 71.0), 0.018 + 0.010 * fract(q * 71.0) + 0.5 * fw, d + (nz2.a - 0.5) * 0.006)); c = mix(c, vec3(0.085, 0.082, 0.080), gm * (0.45 + 0.4 * fract(q * 23.0))); gRough = mix(gRough, 0.55, gm); }
            } else if (id == 4) { c *= 0.62; vec2 f = p / 3.2; float j = max(line1(0.5 - abs(fract(f.x) - 0.5), 0.004, fw / 3.2), line1(0.5 - abs(fract(f.y) - 0.5), 0.004, fw / 3.2)); c *= 1.0 - 0.35 * j; }
            else c *= 1.08;
            c *= 0.84 + 0.32 * nz.b; c = mix(c, c * vec3(0.70, 0.67, 0.62), smoothstep(0.58, 0.85, nz2.g * 0.7 + nz.a * 0.4) * 0.65); { vec4 dr = texture2D(tN, p * vec2(0.23, 0.047) + 0.17); c *= 1.0 - 0.24 * smoothstep(0.62, 0.86, dr.b * 0.6 + nz2.r * 0.45); }   // spills and drag marks
            gWet = 0.85;
          } else {
            lay = id == 2 ? 3.0 : id == 3 ? 4.0 : id == 7 ? 5.0 : id == 8 ? 6.0 : 2.0; sc = id == 2 ? 3.0 : id == 3 ? 3.4 : id == 7 ? 2.0 : id == 8 ? 2.2 : 2.6;
            t = texture(tGA, vec3((id == 3 ? w : p) / sc, lay)); c = t.rgb; gRough = t.a; nt = texture(tGN, vec3((id == 3 ? w : p) / sc, lay)).rg * 2.0 - 1.0; ns = 0.9;
            if (id == 3) { c = mix(c, vec3(0.085, 0.13, 0.035), 0.55) * (0.62 + 0.75 * nz.b) ; c = mix(c, vec3(0.20, 0.16, 0.10), smoothstep(0.60, 0.82, nz.g * 0.6 + nz2.r * 0.4) * 0.8); { vec4 n4 = texture2D(tN, w * 0.9), n5 = texture2D(tN, w * 0.19 + 0.4); c *= 0.72 + 0.62 * n4.b; c = mix(c, vec3(0.15, 0.17, 0.045) * (0.7 + 0.6 * n4.g), smoothstep(0.52, 0.74, n5.b) * 0.55); if (dist < 55.0) { vec2 g = w / 0.34, gi = floor(g); float q = h2(gi); vec2 o = fract(g) - 0.25 - 0.5 * vec2(h2(gi + 1.3), h2(gi + 4.1)); float an = q * 40.0; o = vec2(o.x * cos(an) + o.y * sin(an), o.y * cos(an) - o.x * sin(an)); float lf = clamp((0.13 - length(o * vec2(1.0, 1.9))) * 0.34 / max(fw, 0.004) + 0.5, 0.0, 1.0) * step(1.0 - 0.34 * smoothstep(0.42, 0.62, nz2.g), q); c = mix(c, fract(q * 91.0) < 0.5 ? vec3(0.34, 0.21, 0.03) : vec3(0.17, 0.085, 0.03), lf * 0.85); } } gRough = 0.95; }
            else if (id == 6) { c = vec3(0.255, 0.235, 0.205) * (0.75 + 0.5 * nz2.b); vec2 h = p / 0.2; h.x += 0.5 * mod(floor(h.y), 2.0); c *= 0.80 + 0.32 * h2(floor(h)); { vec2 e = 0.5 - abs(fract(h) - 0.5); c *= 1.0 - 0.42 * max(line1(e.x, 0.045, fw / 0.2), line1(e.y, 0.045, fw / 0.2)); vec4 dm = texture2D(tN, p * 0.043 + 0.2); c *= 1.0 - 0.34 * smoothstep(0.55, 0.80, dm.b * 0.6 + nz.g * 0.4); } gRough = 0.88; gWet = 0.6; }
            else if (id == 10) { float r = shade; c = (r < 0.4 ? vec3(0.09, 0.19, 0.12) : r < 0.7 ? vec3(0.10, 0.16, 0.27) : vec3(0.26, 0.27, 0.27)) * (0.85 + 0.3 * nz2.b); nt *= 0.3; gRough = 0.8; gWet = 0.8; }
            else if (id == 12) { c = vec3(0.285, 0.280, 0.268) * (0.74 + 0.5 * nz2.b) * (0.86 + 0.28 * t.g / 0.3); c *= 1.0 - 0.5 * smoothstep(0.60, 0.85, nz2.a * 0.6 + nz.g * 0.5); nt *= 0.5; gRough = 0.66; gWet = 0.8; }
            else if (id == 14) { c = vec3(0.115, 0.115, 0.10); nt *= 0.0; }
            else { c *= 0.82 + 0.36 * nz.b; gWet = 0.75; }
          }
          nt *= ns * smoothstep(70.0, 12.0, dist);
          float pud = smoothstep(0.56, 0.70, nz.g * 0.55 + nz2.g * 0.3 + nz.b * 0.22) * gWet, wet = uWet * gWet;       // rain darkens, then pools
          c *= 1.0 - 0.52 * wet; gRough = mix(gRough, 0.15 + 0.17 * nz2.b, wet * 0.93); gRough = mix(gRough, 0.045, pud * wet); nt *= (1.0 - 0.5 * wet) * (1.0 - pud * wet);
          if (uWet > 0.35 && pud > 0.3 && dist < 22.0) { float near = smoothstep(22.0, 7.0, dist); if (near > 0.0) for (int k = 0; k < 2; k++) { float fk = float(k); vec2 g = w * (6.5 + fk * 2.6) + fk * 17.3, gi = floor(g); float q = h2(gi + fk), tt = uTime * 1.9 + q * 7.0, ph = fract(tt), n = floor(tt); vec2 o = 0.5 + 0.28 * (vec2(h2(gi + n * 1.7), h2(gi - n * 2.3 + 5.0)) - 0.5), v = fract(g) - o; float d = length(v); nt += v / (d + 1e-3) * smoothstep(0.055, 0.0, abs(d - ph * 0.34)) * (1.0 - ph) * (1.0 - ph) * 0.20 * uWet * near * pud; } }
          gN = normalize(vec3(nt.x * ca - nt.y * sa, 1.0, nt.x * sa + nt.y * ca));
        }
        gGloss = smoothstep(0.50, 0.26, gRough) * smoothstep(0.90, 0.60, (cameraPosition.y - vWPos.y) / max(dist, 0.1)); diffuseColor.rgb = c;
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, 0.04, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);');
  }, 'ground');
}

/** Lane arrows are drawn once into a small strip: straight, left, right, straight+left, straight+right. */
function glyphs() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 15; g.lineJoin = 'miter';
  const head = (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -42); g.lineTo(24, 6); g.lineTo(-24, 6); g.fill(); g.restore(); };
  const stem = (pts) => { g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p); g.stroke(); };
  for (let i = 0; i < 5; i++) {
    const x = i * 128 + 64; const S = i === 0 || i > 2, L = i === 1 || i === 3, R = i === 2 || i === 4;
    if (S) { stem([[x, 236], [x, 62]]); head(x, 58, 0); }
    if (L) { stem([[x, 236], [x, 160], [x - 26, 134]]); head(x - 30, 130, -Math.PI / 3); }
    if (R) { stem([[x, 236], [x, 160], [x + 26, 134]]); head(x + 30, 130, Math.PI / 3); }
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

export function paintMaterial(tGA, tN) {
  const m = new THREE.MeshStandardMaterial({ roughness: .7, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return lit(m, (s) => {
    Object.assign(s.uniforms, { tN: { value: tN }, tGA: { value: tGA }, tGl: { value: glyphs() } });
    s.vertexShader = 'attribute vec4 aMk; varying vec4 vMk;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMk = vec4(aMk.x * 0.02, aMk.y * 0.002, aMk.z * 0.002, aMk.w * 0.1);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; varying vec4 vMk; uniform sampler2D tN, tGl; uniform sampler2DArray tGA;
      float line1(float d, float half_, float w) { return clamp((half_ - abs(d)) / max(w, 1e-4) + 0.5, 0.0, 1.0) * min(1.0, half_ * 2.0 / max(w, 1e-4)); }`)
      .replace('#include <color_fragment>', `
      { int k = int(vMk.w + 0.01); float s = vMk.x, x = vMk.y, hw = vMk.z, fx = fwidth(x), fs = fwidth(s), a = 0.0; vec3 c = vec3(0.62, 0.62, 0.60);
        vec4 nz = texture2D(tN, vWPos.xz * 0.21), n2 = texture2D(tN, vWPos.xz * 0.027);
        vec4 as = texture(tGA, vec3(vWPos.xz / 2.6, 0.0)), n3 = texture2D(tN, vWPos.xz * 1.3); float grain = dot(as.rgb, vec3(0.333)) / 0.068, tired = 0.26 + 0.62 * smoothstep(0.34, 0.80, n2.g * 0.6 + nz.b * 0.45), track = 0.0;
        if (k == 0) a = line1(x, hw, fx);
        else if (k == 1) { float d = mod(s, 9.14) - 1.52; a = line1(x, hw, fx) * line1(d, 1.52, fs); }
        else if (k == 2) { c = vec3(0.60, 0.40, 0.055); a = line1(abs(x) - 0.13, 0.055, fx); }
        else if (k == 3) { float d = mod(x, 1.22) - 0.61; a = mix(line1(d, 0.30, fx), 0.5, smoothstep(0.4, 1.0, fx)) * step(0.02, s); track = smoothstep(0.35, 1.0, 0.5 + 0.5 * cos(x * 3.80 + 0.9)) * (0.45 + 0.7 * nz.g); }
        else if (k == 4) a = 0.95;
        else if (k == 5) { c = vec3(0.045, 0.21, 0.105); a = 0.80; }
        else if (k == 6) { c = vec3(0.26, 0.050, 0.035); a = 0.72; }
        else { int g = int((vMk.w - 7.0) * 10.0 + 0.5); a = texture2D(tGl, vec2((float(g) + clamp(x, 0.02, 0.98)) / 5.0, 1.0 - clamp(1.0 - s, 0.0, 1.0))).a; }
        tired += track * 0.42; float chip = smoothstep(tired * 1.05 - 0.10, tired * 1.05 + 0.22, 1.62 - grain * 0.42 - n3.b * 0.42 + nz.r * 0.16), seam = line1(abs(nz.a - 0.5) - 0.0, 0.010, fwidth(nz.a)) * step(0.45, n2.b);   // it goes first where wheels run and stones stand proud
        c *= 0.72 + 0.42 * nz.b; c *= mix(1.0, 0.62 + 0.38 * chip, track); c *= 1.0 - 0.3 * uWet; float wear = (0.10 + 0.88 * chip) * (1.0 - 0.6 * seam); if (k == 5 || k == 6) wear = mix(0.50, 1.0, wear);
        diffuseColor = vec4(c, a * wear); if (diffuseColor.a < 0.01) discard;
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.60, 0.22, uWet);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  }, 'paint');
}

/** Rivers: moving ripples that catch the sky. */
export function waterMaterial(tN) {
  const m = new THREE.MeshStandardMaterial({ color: 0x0c1f1f, roughness: .08, metalness: 0 });
  return lit(m, (s) => {
    s.uniforms.tN = { value: tN };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tN;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= 0.75 + 0.6 * texture2D(tN, vWPos.xz * 0.0019).r;')
      .replace('#include <normal_fragment_maps>', `
      { // a tidal river in a light breeze: ten trains of waves, from long swell to ripples. Waves too small to see from here do not vanish, they make the surface rougher.
        vec2 w = vWPos.xz, p = w, sl = vec2(0.0); vec3 V = normalize(cameraPosition - vWPos); float px = max(length(dFdx(vWPos.xz)), length(dFdy(vWPos.xz))), f = 0.26, a = 0.070, lost = 0.0;
        vec4 gust = texture2D(tN, w * 0.0047 + uTime * 0.0016); a *= 0.62 + 0.80 * gust.g; float n0 = texture2D(tN, w * 0.0031).b * 0.8;
        for (int i = 0; i < 10; i++) {
          float an = 0.9 + sin(float(i) * 2.4) * 1.25; vec2 D = vec2(sin(an), cos(an)); float x = dot(D, p) * f + uTime * sqrt(9.8 * f) * 0.85 + float(i) * 1.9 + n0, e = exp(sin(x) - 1.0), g = e * cos(x), k = 1.0 - smoothstep(0.5, 2.2, f * px);
          sl += D * g * a * k; lost += a * a * 0.11 * (1.0 - k * k); p -= D * g * 0.22 / f; f *= 1.56; a *= i < 4 ? 1.22 : 0.93;
        }
        float tilt = min(0.22, lost * 0.9 / max(V.y, 0.04)); normal = normalize((viewMatrix * vec4(normalize(vec3(sl.x, 1.0, sl.y) + vec3(V.x, 0.0, V.z) * tilt), 0.0)).xyz);
        roughnessFactor = clamp(sqrt(sqrt(0.00005 + 2.0 * lost)), 0.06, 0.55); }`)
      .replace('#include <emissivemap_fragment>', `
      if (uNight > 0.02) { // after dark every bright thing across the river draws a long trembling streak: all the small faces of the waves that happen to be tilted just right
        vec3 V_ = normalize(vWPos - cameraPosition), n_ = (vec4(normal, 0.0) * viewMatrix).xyz; float al = asin(clamp(-V_.y, 0.002, 0.999)); vec2 az = normalize(V_.xz), la = vec2(-az.y, az.x); az = normalize(az + la * dot(n_.xz, la) * (0.25 + 1.6 * al));
        float na = dot(n_.xz, az), v2 = 0.0030 + roughnessFactor * roughnessFactor * roughnessFactor * roughnessFactor * 0.5; vec3 L_ = vec3(0.0);
        for (int i = 0; i < 8; i++) { float e = (float(i) + 0.5) * 0.048, t = (al - e) * 0.5 - na, c = 1.0 - sin((al + e) * 0.5); L_ += max(textureLod(tCube, vec3(az.x, e, az.y), 1.6).rgb - 0.02, 0.0) * exp(-t * t / (2.0 * v2)) * (0.02 + 0.98 * c * c * c * c * c); }
        totalEmissiveRadiance += L_ * 0.056 / sqrt(6.2832 * v2) * uNight; }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = vec3(0.028);');
  }, 'water');
}
