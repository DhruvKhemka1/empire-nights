// Draws every vehicle in the city with a couple of dozen draw calls, whatever the traffic.
import { picture } from './art.js';
import { CRUSH, dentAt, split, panels } from './dents.js';
import * as THREE from 'three';
import { fleet, wheel, farWheel, pictures, LAYER, PRIVACY, NOSE } from './carmodels.js';
import { AW, AH } from './carbody.js';
import { lit, U } from './light.js';
import { HINGE } from './doors.js';
import { DASH, dashArt } from './cabin.js';
import { settle, EVER } from './build.js';

const PLATES = ['KLR 4821', 'HBN 7306', 'JTE 1958', 'LMV 6640', 'GZA 2217', 'KDP 9034'];
const TEXT = { // rows of the decal sheet; vehicles pick a variant from their own number
  0: [['TAXI', '#111', 700]], 1: [['LICENSED CAB', '#111', 700]], 2: [['POLICE', '#0c2f7d', 900]], 3: PLATES.map((t) => [t, '#14235a', 700, '#e2ab36']),
  4: [['HUDSON MOVING CO.', '#1d4b7a', 800], ['MERIDIAN FRESH FOODS', '#2e7d32', 800], ['RIVERSIDE LINEN', '#7a1f1f', 800], ['ATLAS FURNITURE', '#b05a00', 800], ['', '#000', 700]],
  5: [['SWIFT PARCEL', '#c62828', 800], ['KESTREL PLUMBING', '#1565c0', 800], ['BRIGHT SPARK ELECTRIC', '#ef6c00', 800], ['PETAL & STEM', '#2e7d32', 800], ['', '#000', 700], ['', '#000', 700]],
  6: [['SEE THE ORPHEON THIS FALL', '#fff', 800, '#7c0f14'], ['HALCYON  \u2014  NEW SEASON', '#111', 700, '#e9e6df'], ['FIVE POINTS BANK. YOUR CORNER.', '#fff', 700, '#12325c'], ['DAYBREAK COFFEE. WAKE UP.', '#2f3b36', 800, '#f1d9a8']],
  7: [['EVERY BLOCK. EVERY NIGHT.', '#0c2f7d', 700]],
  8: ['M15  SOUTH FERRY', 'M14  UNION SQUARE', 'M20  LINCOLN CENTER', 'M8  EAST 10 STREET', 'M34  WATERSIDE', 'NOT IN SERVICE'].map((t) => [t, '#ffa21c', 700, '#0a0806']), 9: ['M15', 'M14', 'M20', 'M8', 'M34', '\u2014'].map((t) => [t, '#ffa21c', 700, '#0a0806']),
  10: [['MANHATTAN SURFACE LINES', '#e9efe9', 600]],
  11: [['AMBULANCE', '#b3171a', 900]], 12: [['FIRE  DEPARTMENT', '#8f1411', 900]], 13: [['KEEP IT CLEAN', '#1f6b3a', 900], ['CITY SANITATION', '#1f6b3a', 900]],
};
const ROWS = 14;
function decals() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = ROWS * 128; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; const big = (r) => r === '2' || r === '0' || r === '8' || r === '9';
  for (const r in TEXT) TEXT[r].forEach(([t, col, w, bg], i) => { const W = 2048 / 6, x = i * W, y = r * 128; if (bg) { g.fillStyle = bg; g.fillRect(x, y, W, 128); } g.fillStyle = col;
    if (r === '3') { g.save(); g.beginPath(); g.rect(x, y, W, 128); g.clip(); g.fillStyle = '#14235a'; g.fillRect(x, y, W, 26); g.fillRect(x, y + 106, W, 22); g.fillStyle = '#e2ab36'; g.font = '700 21px "Helvetica Neue", Arial, sans-serif'; g.fillText('N E W   Y O R K', x + W / 2, y + 14); g.fillStyle = col; g.font = '700 82px "DIN Condensed", "Arial Narrow", "Helvetica Neue", sans-serif'; g.translate(x + W / 2, y + 71); g.scale((W - 40) / Math.max(1, g.measureText(t).width), 1); g.fillText(t, 0, 0); g.restore(); g.fillStyle = '#6b5a2a'; for (const [a, b] of [[.12, 13], [.88, 13], [.12, 117], [.88, 117]]) { g.beginPath(); g.arc(x + W * a, y + b, 5, 0, 7); g.fill(); } return; }
    g.font = `${w} ${big(r) ? 92 : 46}px "Helvetica Neue", Arial, sans-serif`; const m = g.measureText(t).width; g.save(); g.translate(x + W / 2, y + 66); g.scale(Math.min(big(r) ? 1.35 : 1.2, (W - 26) / Math.max(m, 1)), r === '4' || r === '5' ? 1.25 : 1); g.fillText(t, 0, 0); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const COUNT = Array.from({ length: ROWS }, (_, r) => TEXT[r].length);
/** One drawn skin per model, stacked. */
function skins() {
  const L = pictures(), d = new Uint8Array(AW * AH * 4 * L.length); L.forEach((a, i) => d.set(a, i * AW * AH * 4)); const t = new THREE.DataArrayTexture(d, AW, AH, L.length);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const NL = Object.keys(LAYER).length, HEAVY = new Set(['bus', 'truck', 'fire', 'garbage']); const GLSL = (a) => `float[${a.length}](${a.map((v) => v.toFixed(2)).join(', ')})`, SOLID = [LAYER.taxi, LAYER.police, LAYER.van, LAYER.truck, LAYER.bus];

let dash = null;
function carMaterial(tD, tB, tN, near) {
  const m = near ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .035, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial(); m.shadowSide = THREE.BackSide;
  return lit(m, (s) => {
    s.uniforms.tD = { value: tD }; s.uniforms.tB = { value: tB }; s.uniforms.tN = { value: tN }; if (near) { s.uniforms.tI = { value: dash || (dash = dashArt()) }; s.uniforms.uDash = U.uDash; s.uniforms.tMir = U.tMir; s.uniforms.uMir = U.uMir; }
    s.vertexShader = 'attribute vec3 aC; attribute vec4 aM, aTint, aLit; attribute float aId; attribute vec4 aSt; ' + (near ? 'attribute vec4 aHole; flat varying vec4 vH; ' : '') + 'varying vec3 vC, vO; varying vec4 vM; flat varying vec4 vT, vL; flat varying float vId;\n#define aTintW_ aTint.w\n' + CRUSH.pars + (near ? HINGE.pars : '') + s.vertexShader.replace('#include <beginnormal_vertex>', (near ? HINGE.normal : '#include <beginnormal_vertex>').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + (near ? 'rg_ = floor(aM.w / 32.0);\n' + CRUSH.normal : ''))).replace('#include <begin_vertex>', `#include <begin_vertex>
      vC = aC; vM = vec4(aM.xyz, mod(aM.w, 32.0)); vT = aTint; vL = aLit; vO = position; vId = aId; vP = aSt.z; ${near ? 'vH = aHole; ' : ''}transformed = crush_(transformed, aSt, floor(aTint.w), vG, vD);${near ? HINGE.swing : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vC, vO; varying vec4 vM; flat varying vec4 vT, vL; flat varying float vId; ${near ? 'flat varying vec4 vH; ' : ''}uniform sampler2D tD, tN; uniform mediump sampler2DArray tB; ${CRUSH.frag}${near ? DASH.pars : ''}
      const float KINDS[${ROWS}] = ${GLSL(COUNT)}, METAL[${NL}] = ${GLSL(Object.values(LAYER).map((l) => (SOLID.includes(l) ? 0 : 1)))}, LAMPS[${NL}] = float[${NL}](0.80, 0.80, 0.95, 0.95, 0.83, 0.80, 1.06, 1.06, 0.92, 0.74, 0.80), LAMPS0[${NL}] = float[${NL}](0.575, 0.575, 0.725, 0.725, 0.585, 0.51, 0.68, 0.78, 0.645, 0.58, 0.575), LAMPZ[${NL}] = ${GLSL(NOSE)};      // top, bottom and back end of the headlamps: from afar the edge of a window or a chrome bar blends into the same pale blue that marks an LED
      bool blink_(bool left, float seed, float tm) { return (vL.z > 1.5 || (left ? vL.z > 0.25 && vL.z < 0.75 : vL.z > 0.75 && vL.z < 1.25)) && fract(tm * 1.45 + seed * 0.13) > 0.5; }`)
      .replace('#include <color_fragment>', `
      oid_ = vId; int tag = int(vM.w + 0.5); vec3 cc = vC; float cR = vM.x, cM = vM.y, coatK = 0.0, flake = 0.0; vec3 cE = vec3(0.0); float seed = floor(vT.w), dmg = fract(vT.w), ok_ = 1.0 - smoothstep(0.34, 0.42, vD);
      if (tag == 1) {                                                        // the painted skin, with its lamps, trim and shut lines
        vec4 t = texture(tB, vM.xyz, uBias); float gl = clamp(t.b - 4.0 * max(t.r, t.g), 0.0, 1.0), hard = 1.0 - t.a, met = METAL[int(vM.z + 0.5)];
        ${near ? 'if (gl > 0.5) discard;' : ''} t.b -= gl;
        vec4 nz = texture2D(tN, vO.zy * vec2(0.41, 0.63) + vec2(vO.x * 0.3 + seed * 0.137, seed * 0.071)); float road = smoothstep(0.85, 0.20, vO.y), film = clamp(road * (0.10 + 0.75 * nz.b) * (0.35 + 0.65 * fract(seed * 0.317)) + 0.05 * nz.g, 0.0, 1.0);
        cc = t.rgb * mix(vec3(1.0), vT.rgb, t.a); cc = mix(cc, vec3(0.115, 0.105, 0.092), film * 0.55 * mix(0.6, 1.0, t.a));
        float br = smoothstep(0.25, 0.50, min(t.r, min(t.g, t.b))); cR = mix(mix(0.44, 0.14, br), mix(0.46, 0.34, met), t.a) + film * 0.30; cM = mix(br, 0.55 * met, t.a) * (1.0 - film * 0.7); coatK = mix(smoothstep(0.40, 0.54, vO.y) * 0.9 * smoothstep(0.0036, 0.0075, max(t.r, t.b)), 1.0, t.a) * (1.0 - film * 0.8); flake = met * t.a;
        ${CRUSH.paint}
        float led = hard * clamp((t.b - t.r - 0.2 * t.g) * 2.97, 0.0, 1.0) * clamp(t.g / (t.b + 1e-4) * 2.0, 0.0, 1.0) * smoothstep(0.05, 0.24, t.r), amb = hard * clamp((min(t.r, t.g * 3.8) - t.b) * 1.02, 0.0, 1.0), red = hard * clamp((t.r - 3.0 * t.g - t.b) * 1.40, 0.0, 1.0) * (1.0 - amb);
        led *= step(LAMPZ[int(vM.z + 0.5)], vO.z) * (1.0 - smoothstep(0.0, 0.05, vO.y - LAMPS[int(vM.z + 0.5)])) * smoothstep(-0.03, 0.0, vO.y - LAMPS0[int(vM.z + 0.5)]); red *= step(vO.z, 0.0); if (vM.z > 7.5) amb *= 1.0 - step(0.90, vO.y) * step(vO.y, 0.98);      // the orange line round a bus is paint, not an indicator
        cc = mix(cc, cc * 0.42, amb); cE = vec3(1.0, 0.95, 0.86) * led * vL.x * 15.0 + vec3(1.0, 0.030, 0.018) * red * (vL.x * 1.5 + vL.y * 9.0); if (amb > 0.02 && blink_(vO.x > 0.0, seed, uTime)) cE += vec3(1.0, 0.36, 0.02) * amb * 7.0; cE *= ok_; { float gone_ = (1.0 - ok_) * clamp(led * 1.5 + hard * step(0.05, amb + red), 0.0, 1.0); cc = mix(cc, vec3(0.02) + 0.10 * step(0.80, n3_(vO * 40.0)), gone_ * 0.85); }
        ${near ? 'if (!gl_FrontFacing) { cc = mix(vec3(0.030, 0.031, 0.033), vec3(0.50, 0.475, 0.43), step(0.374, vM.y) * (1.0 - smoothstep(0.530, 0.552, vM.y) * step(vM.y, 0.585)) * smoothstep(0.80, 1.0, t.a)); cR = 0.90; cM = 0.0; coatK = 0.0; flake = 0.0; cE = vec3(0.0); }' : 'if (gl > 0.1) { cc = mix(cc, vec3(0.010, 0.013, 0.015), min(gl * 1.5, 1.0)); cR = mix(cR, 0.05, min(gl * 1.5, 1.0)); cM = 0.0; }'}
      }
      else if (tag == 9) {
        if (vG.y > 0.5 || vG.x > 0.5 && vD > 0.8) discard;
        float cell = vM.z, row = cell > 19.5 ? 0.0 : floor(cell + 0.5), v = mod(seed, KINDS[int(row)]); vec4 t = texture2D(tD, vec2((v + clamp(vM.x, 0.01, 0.99)) / 6.0, 1.0 - (row + 1.0 - clamp(vM.y, 0.02, 0.98)) / ${ROWS}.0));
        vec3 base = cell > 19.5 ? vec3(0.95, 0.80, 0.50) : row > 3.5 && row < 4.5 ? vec3(0.80, 0.79, 0.75) : row > 5.5 && row < 6.5 ? vec3(0.03) : vT.rgb; if (cell < 2.5 || row > 3.5 && row < 5.5 || row > 6.5 && row < 7.5 || row > 9.5) { if (t.a < 0.4) discard; } cc = mix(base, t.rgb, t.a); cR = 0.45; cM = 0.05; coatK = row > 3.5 ? 0.0 : 0.8;
        cE = row > 5.5 && row < 6.5 ? cc * uNight * 0.25 : row == 3.0 ? cc * vL.x * 0.16 * step(vO.z, 0.0) * uNight : cell > 19.5 && vL.w > 1.5 ? cc * mix(0.45, 1.25, uNight) : row > 7.5 && row < 9.5 ? cc * mix(3.2, 2.0, uNight) : vec3(0.0);
      }
      else if (tag == 10) { cc = vT.rgb * (0.8 + 0.4 * texture2D(tN, vO.xy * 3.0 + vO.z).b); cR = 0.9; cM = 0.0; }
      else if (tag == 11) { float q = fract(seed * 0.37 + vT.r * 7.0 + vT.g * 13.0); cc = q < 0.34 ? vec3(0.42, 0.235, 0.155) : q < 0.67 ? vec3(0.235, 0.120, 0.070) : vec3(0.095, 0.048, 0.030); cR = 0.55; cM = 0.0; }
      else if (tag == 2) { cE = vec3(1.0, 0.95, 0.84) * (vL.x * 6.0) * ok_; float q = step(0.5, fract(vO.x * 9.0)); cc = mix(vec3(0.30), vec3(0.62), q); cM = 0.75; cR = 0.12; }
      else if (tag == 3) { cE = vec3(1.0, 0.035, 0.02) * (vL.x * 0.55 + vL.y * 5.5) * ok_; }
      else if (tag == 4 || tag == 5) { cE = blink_(tag == 4, seed, uTime) ? vec3(1.0, 0.36, 0.02) * 5.0 : vec3(0.0); cc *= 0.5; }
      else if (tag == 6 || tag == 7) { float p = fract(uTime * 2.6 + (tag == 6 ? 0.0 : 0.5)); float on = vL.w > 0.5 && vL.w < 1.5 ? step(p, 0.5) * step(0.25, fract(p * 6.0)) : 0.0; cE = cc * on * 26.0; cc *= 0.35; }
      else if (tag == 8) { cE = cc * (vL.w > 1.5 ? 1.0 : 0.0) * mix(0.35, 2.4, uNight); }
      ${near ? DASH.main + 'if (tag == 1 ? !gl_FrontFacing : (tag == 0 || tag == 12) && abs(vO.x) < 0.70 && vO.y > 0.25 && vO.z < 1.0 && vO.z > -1.9) in_ = 1.0;' : ''}
      ${near ? CRUSH.holes : ''}
      ${CRUSH.burnt}
      diffuseColor.rgb = cc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(cR, 0.04, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cM;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cE;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n material.clearcoat = coatK;\n#endif');
    if (near) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'float px_ = length(fwidth(vO)) * 900.0; if (flake > 0.01 && px_ < 1.8) { uvec3 h_ = uvec3(ivec3(floor(vO * 900.0)) + 8192) * 1664525u + 1013904223u; h_.x += h_.y * h_.z; h_.y += h_.z * h_.x; h_.z += h_.x * h_.y; h_ ^= h_ >> 16u; h_.x += h_.y * h_.z; h_.y += h_.z * h_.x; h_.z += h_.x * h_.y; normal = normalize(normal + (vec3(h_ >> 8u) / 16777215.0 - 0.5) * 0.09 * flake * smoothstep(1.8, 0.6, px_)); } if (vD > 0.01) normal = bent_(normal, vViewPosition, -0.030 * vD * (n3_(vO * 13.0) + 0.5 * n3_(vO * 29.0)), faceDirection);').replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n if (vD > 0.01) clearcoatNormal = normal;');
  }, 'car' + (near ? 1 : 0));
}
function glassMaterial(tB, clear) {
  const m = new THREE.MeshStandardMaterial({ roughness: .04, metalness: 0, transparent: clear, opacity: .46, depthWrite: !clear });
  return lit(m, (s) => {
    s.uniforms.tB = { value: tB };
    s.vertexShader = 'attribute vec3 aC; attribute vec4 aM; attribute float aId; attribute vec4 aSt, aHole; flat varying vec4 vH; varying vec3 vC, vO; varying vec4 vM; varying float vZ; flat varying float vId;\n' + CRUSH.pars + HINGE.pars + s.vertexShader.replace('#include <beginnormal_vertex>', HINGE.normal).replace('#include <begin_vertex>', '#include <begin_vertex>\n vC = aC; vM = aM; vZ = position.z; vO = position; vId = aId; vP = aSt.z; vH = aHole; transformed = crush_(transformed, aSt, 0.0, vG, vD);' + HINGE.swing);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vC, vO; varying vec4 vM; varying float vZ, vD; varying vec3 vG; flat varying float vId, vP; flat varying vec4 vH; uniform mediump sampler2DArray tB; bool bit_(float f, float b) { return mod(floor(f / b), 2.0) > 0.5; } const float DARK[${NL}] = ${GLSL(PRIVACY)};\n${CRUSH.glass}`)
      .replace('#include <color_fragment>', 'oid_ = vId; float body_ = 0.50, rough_ = vM.x; diffuseColor.rgb = vC * 0.6; if (vM.w > 0.5) { vec4 t = texture(tB, vM.xyz, uBias); if (t.b - 4.0 * max(t.r, t.g) < 0.5) discard; diffuseColor.rgb = vec3(0.008, 0.011, 0.012); rough_ = 0.04; body_ = vZ < DARK[int(vM.z + 0.5)] ? 0.90 : 0.40; if (vD > 0.10) { vec2 p_ = vec2(vO.z + vO.x * 0.83, vO.y * 1.15 - vO.x * 0.21), q_ = craze_(p_ * 5.0), s_ = craze_(p_ * 31.0); float o_ = smoothstep(0.10, 0.40, vD); if (q_.y + (s_.y - 0.5) * 0.35 < (vD - 0.58) * 2.9) discard; float k_ = max((1.0 - smoothstep(0.006, 0.030, q_.x)) * 0.9, ((1.0 - smoothstep(0.05, 0.16, s_.x)) * 0.55 + 0.14) * smoothstep(0.55, 0.15, q_.y + 0.45 - vD)) * o_; body_ = mix(body_, 0.88, k_); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.45, 0.44), k_); rough_ = mix(rough_, 0.55, k_); } if (vZ > 0.15 && abs(vO.x) < 0.70 && bit_(vP, 64.0)) { float k_ = star_(vec2(vO.x - 0.26, (vO.y - 1.10) * 1.5), 3.0); if (bit_(vP, 128.0)) { k_ = max(k_, star_(vec2(vO.x + 0.33, (vO.y - 1.16) * 1.5), 8.0)); vec2 s_ = craze_(vec2(vO.x, vO.y * 1.4) * 24.0); k_ = max(k_, (1.0 - smoothstep(0.04, 0.15, s_.x)) * 0.5 + 0.10); } body_ = mix(body_, 0.90, k_); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.51, 0.50), k_); rough_ = mix(rough_, 0.6, k_); } for (int i_ = 0; i_ < 4; i_++) { float h_ = vH[i_]; if (h_ < 1.0) continue; h_ -= 1.0; vec3 c_ = vec3(mod(h_, 256.0) / 80.0 - 1.5, mod(floor(h_ / 256.0), 128.0) / 48.0, floor(h_ / 32768.0) / 40.0 - 6.4), e_ = vO - c_; float r_ = length(e_); if (r_ > 0.40) continue; if (r_ < 0.018) discard; float k_ = star_(vec2(e_.x + e_.z, e_.y) * 2.3, h_ * 0.01); body_ = mix(body_, 0.90, k_); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.51, 0.50), k_); rough_ = mix(rough_, 0.6, k_); } }').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough_;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = vec3(0.045, 0.055, 0.068);')
      .replace('#include <opaque_fragment>', clear ? 'float fr_ = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0); diffuseColor.a = clamp(body_ + fr_ * 0.42 + dot(outgoingLight, vec3(0.12)), 0.0, 0.96);\n#include <opaque_fragment>' : '#include <opaque_fragment>');
  }, 'glass' + (clear ? 1 : 0));
}

class CarPool { // like Pool, with full orientation (cars pitch and roll) and light state
  constructor(root, g, m, cap, order, shadow, doors) { settle(g); const M = this.mesh = new THREE.InstancedMesh(g, m, cap); this.cap = cap; M.frustumCulled = false; M.boundingSphere = EVER; M.castShadow = shadow; M.renderOrder = order; M.matrixAutoUpdate = false; M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.t = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.l = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); for (const a of [this.t, this.l]) a.setUsage(THREE.DynamicDrawUsage); this.d = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); this.d.setUsage(THREE.DynamicDrawUsage); this.st = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.st.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aSt', this.st); if (doors) { this.hl = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.hl.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aHole', this.hl); } g.setAttribute('aTint', this.t); g.setAttribute('aLit', this.l); g.setAttribute('aId', this.d); if (doors) { this.o = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.o.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aOp', this.o); if (!g.getAttribute('aH')) g.setAttribute('aH', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3), 3)); } root.add(M); this.n = 0; }
  add(m, t, l, id = 0, o = null, st = 0, dn = 0, pt = 0, ly = 0, hl = null) { if (this.n >= this.cap) return; this.d.array[this.n] = id; { const S = this.st.array, i = this.n * 4; S[i] = st; S[i + 1] = dn; S[i + 2] = pt; S[i + 3] = ly; } if (this.hl) { if (hl) this.hl.array.set(hl, this.n * 4); else this.hl.array.fill(0, this.n * 4, this.n * 4 + 4); } if (this.o) { if (o) this.o.array.set(o, this.n * 4); else this.o.array.fill(0, this.n * 4, this.n * 4 + 4); } this.mesh.instanceMatrix.array.set(m, this.n * 16); if (t) this.t.array.set(t, this.n * 4); if (l) this.l.array.set(l, this.n * 4); this.n++; }
  end() { const M = this.mesh; M.count = this.n; M.visible = this.n > 0; if (this.n) for (const [a, k] of [[M.instanceMatrix, 16], [this.t, 4], [this.l, 4], [this.d, 1], [this.st, 4], ...(this.o ? [[this.o, 4], [this.hl, 4]] : [])]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * k); a.needsUpdate = true; } this.n = 0; }
}

/** Shapes that are only ever seen by the sun: what a car or wheel throws on the ground does not need door handles. */
class Shade {
  constructor(root, geo, cap) { const g = new THREE.BufferGeometry(); g.setAttribute('position', geo.attributes.position); g.setIndex(geo.index); const M = this.mesh = new THREE.InstancedMesh(g, Shade.mat || (Shade.mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.FrontSide, shadowSide: THREE.BackSide })), cap); M.frustumCulled = false; M.boundingSphere = EVER; M.castShadow = true; M.matrixAutoUpdate = false; M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.cap = cap; this.n = this.k = 0; M.onBeforeRender = () => { M.count = 0; }; M.onAfterRender = () => { M.count = this.k; }; root.add(M); }
  add(m) { if (this.n < this.cap) this.mesh.instanceMatrix.array.set(m, this.n++ * 16); }
  end() { const M = this.mesh, i = M.instanceMatrix; this.k = M.count = this.n; M.visible = this.n > 0; if (this.n) { i.clearUpdateRanges(); i.addUpdateRange(0, this.n * 16); i.needsUpdate = true; } this.n = 0; }
}

export class CarView {
  constructor(root, noise) {
    this.types = fleet(); const tD = picture('decals', decals), tB = this.tB = picture('skins', skins), near = carMaterial(tD, tB, noise, true), far = carMaterial(tD, tB, noise, false), gN = glassMaterial(tB, true); this.p = {}; this.w = [];
    for (const k in this.types) { const t = this.types[k], big = HEAVY.has(k), n = big ? 14 : 36, cap = big ? 40 : 130; const hl = t.L / 2, out_ = (P, a, b, c) => [a, b, c].some((q) => Math.abs(P[q * 3]) > .58 || Math.abs(P[q * 3 + 2]) > hl * .40); const raw = new THREE.BufferGeometry(); for (const a in t.body.attributes) raw.setAttribute(a, t.body.attributes[a]); raw.setIndex(t.body.index); t.body = split(panels(t.body, LAYER[k]), big ? .26 : .105, out_); if (t.glass) t.glass = split(t.glass, .20, out_); this.p[k] = { near: new CarPool(root, t.body, near, n, 8, false, true), mid: new CarPool(root, raw, near, n, 8, false, true), shd: new Shade(root, t.far, big ? 20 : 60), far: new CarPool(root, t.far, far, cap, 8, false), gN: new CarPool(root, t.glass, gN, n, 40, false, true), drv: new CarPool(root, t.drv, far, n, 8, false) }; }
    for (let i = 0; i < 4; i++) this.w.push(new CarPool(root, wheel(i).geometry(), far, 360, 8, false)); this.ws = new Shade(root, farWheel().geometry(), 360); this.w.push(new CarPool(root, farWheel().geometry(), far, 1400, 8, false));
    this._w = new Float32Array(16); this._tw = new Float32Array([1, 1, 1, 0]); this._lw = new Float32Array(4); this._dt = new Float32Array(4);
  }
  /** Queue one car for this frame. m: column-major 4x4; steer/spin in radians; dist picks the level of detail. */
  draw(type, m, tint, light, { steer = 0, spin = 0, dist = 0, driver = null, susp = null, id = 0, door = null, dents = 0, parts = 0, holes = null, flat = null, see = true } = {}) {
    const p = this.p[type], t = this.types[type], near = dist < 58, sun = dist < 74; if (sun) p.shd.add(m);
    // every fold and dent up close; the same car without the extra corners further off; a plain one in the distance
    if (see) { (near ? dents && dist < 40 ? p.near : p.mid : p.far).add(m, tint, light, id, door, Math.max(-1.15, Math.min(1.15, steer * 3)), dents, parts, LAYER[type], holes); if (near) p.gN.add(m, null, null, id, door, 0, dents, parts, LAYER[type], holes); if (near && driver) p.drv.add(m, driver, light, id); }
    if (dist > (see ? 150 : 74)) return; const w = this._w, r = t.r, pool = this.w[dist < 32 ? t.wheel : 4], ash = tint[3] % 1 > .965, cS = Math.cos(steer), sS = Math.sin(steer), c = Math.cos(spin), s = Math.sin(spin), off = t.axle || 0;
    for (let i = 0; i < 4; i++) {
      const lx = i % 2 ? -t.track : t.track, lz = (i < 2 ? t.wb / 2 : -t.wb / 2) + off, ly = r * (flat && flat[i] ? .83 : 1) + (susp ? susp[i] : 0), f = i < 2, a = f ? cS : 1, b = f ? sS : 0, k = (i % 2 ? -1 : 1) * r;
      // wheel basis in car space: axle, up, forward; rolled by spin and turned by steer; mirrored on the right
      const X = [a * k, 0, -b * k], F = [b * r, 0, a * r], sg = i % 2 ? -1 : 1, Y = [F[0] * s, r * c, F[2] * s], Z = [F[0] * c * sg, -r * s * sg, F[2] * c * sg]; const P = [X, Y, Z]; if (dents && dist < 40) { const bd = Math.max(0, dentAt(dents, i < 2 ? i : i + 2) - .45) * .42 * sg; if (bd) { const cb = Math.cos(bd), sb = Math.sin(bd); for (const v of P) { const x = v[0]; v[0] = x * cb - v[1] * sb; v[1] = x * sb + v[1] * cb; } } }
      for (let q = 0; q < 3; q++) for (let e = 0; e < 3; e++) w[q * 4 + e] = m[e] * P[q][0] + m[4 + e] * P[q][1] + m[8 + e] * P[q][2]; for (let e = 0; e < 3; e++) w[12 + e] = m[e] * lx + m[4 + e] * ly + m[8 + e] * lz + m[12 + e]; w[3] = w[7] = w[11] = 0; w[15] = 1; this._tw[3] = ash ? .98 : 0; if (see) pool.add(w, this._tw, this._lw, id); if (sun) this.ws.add(w);
    }
  }
  end() { for (const k in this.p) for (const q in this.p[k]) this.p[k][q].end(); for (const w of this.w) w.end(); this.ws.end(); }
}
export const PAINT = { muscle: [[.55, .10, .012], [.30, .012, .012], [.012, .012, .014], [.03, .07, .22], [.62, .42, .02], [.06, .16, .05], [.40, .41, .42]], limo: [[.008, .008, .009], [.008, .008, .009], [.70, .70, .68]], ambulance: [[.74, .74, .72]], fire: [[.42, .012, .010]], garbage: [[.70, .71, .70]], sedan: [[.012, .013, .015], [.40, .41, .43], [.60, .60, .58], [.16, .012, .014], [.018, .040, .11], [.10, .105, .115], [.055, .07, .055], [.24, .20, .15], [.02, .02, .022], [.30, .31, .32]], suv: [[.010, .010, .012], [.014, .015, .017], [.62, .62, .60], [.09, .10, .11], [.02, .035, .07], [.13, .012, .015], [.33, .33, .34]], hatch: [[.50, .05, .03], [.03, .12, .30], [.55, .55, .53], [.10, .30, .24], [.62, .38, .03], [.09, .09, .10], [.30, .42, .48]], coupe: [[.42, .012, .012], [.012, .012, .014], [.60, .22, .01], [.02, .05, .22], [.55, .55, .54], [.03, .14, .09]], taxi: [[.78, .42, .012]], police: [[.66, .67, .68]], van: [[.70, .70, .68], [.70, .70, .68], [.035, .05, .09], [.22, .23, .24], [.45, .30, .16]], truck: [[.66, .66, .64], [.55, .06, .04], [.05, .12, .30], [.60, .42, .05]], bus: [[.72, .73, .74]] };
