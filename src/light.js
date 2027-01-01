// One lighting model for the whole city, injected into three.js' physical materials:
//  - sun shadows from two maps: a crisp one around you, and a wide one for the building canyons, refreshed rarely
//  - ambient light scaled by how much sky each spot can really see (baked from the true building heights)
//  - street lamps and shop windows lighting pavement, people and cars at night, also baked
//  - the nearest street lamps as real lights at night, so there are pools under them and streaks on wet asphalt
//  - soft occlusion and sharp reflections looked up in the previous frame, where this spot was a sixtieth of a second ago
//  - reflections of the street you are standing in, captured as you move
//  - aerial haze that takes the colour of the sky in the direction you look
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 }, uDash: { value: new THREE.Vector4(0, 0, 0, 720) }, tMir: { value: null }, uMir: { value: 0 }, uHour: { value: 12 }, uNight: { value: 0 }, uWet: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: new THREE.Color(0.7, 0.8, 0.9) }, uHazeSun: { value: new THREE.Color(1, 0.9, 0.7) },
  uHazeD: { value: 0.00035 }, tCity: { value: null }, uCity: { value: new THREE.Vector4() }, uCovA: { value: new THREE.Vector4() }, uCovB: { value: new THREE.Vector4() },   // the covered stretch of street nearest to you: middle and direction; half length, half width, ceiling, its slope
 
  tShN: { value: null }, tShF: { value: null }, uShN: { value: new THREE.Matrix4() }, uShF: { value: new THREE.Matrix4() }, uShT: { value: new THREE.Vector4(1 / 2048, 1 / 2048, 2.4, 1.6) },
  uLamp: { value: new THREE.Color(1.0, 0.79, 0.56) }, uShop: { value: new THREE.Color(1.0, 0.86, 0.72) }, uSkyA: { value: new THREE.Color(1, 1, 1) },
  uZen: { value: new THREE.Color(.2, .4, .9) }, uHor: { value: new THREE.Color(.7, .8, 1) }, uHorS: { value: new THREE.Color(.7, .8, 1) }, uHorF: { value: new THREE.Color(.7, .8, 1) }, uSunAz: { value: new THREE.Vector2(1, 0) },   // the horizon all round, by the sun and opposite it; the level direction to the sun
  uFrame: { value: 0 }, uBias: { value: 0 },
  tCube: { value: null }, tAO: { value: null }, tLD: { value: null }, tCol: { value: null }, uPVP: { value: new THREE.Matrix4() }, tMove: { value: null }, uCamWas: { value: new THREE.Vector3() }, uScr: { value: new THREE.Vector4(1, 1, 0, 0) },
  uGlow: { value: 0 }, tLamp: { value: null }, uLG: { value: new THREE.Vector4(0, 0, 0, 1) },
};
/** Let a see-through surface blend its colour but leave the hidden channel (which object is this pixel?) alone. `react` marks things that change too fast to be averaged over time. */
export function thru(m, src = THREE.SrcAlphaFactor, dst = THREE.OneMinusSrcAlphaFactor, react = 0) {
  Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: src, blendDst: dst, blendEquationAlpha: THREE.ReverseSubtractEquation, blendSrcAlpha: react ? THREE.ConstantAlphaFactor : THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, blendAlpha: react }); return m;
}

const V_PARS = 'varying vec3 vWPos;\n';
const V_BODY = `#include <project_vertex>
  { vec4 wp_ = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp_ = instanceMatrix * wp_;
  #endif
  vWPos = (modelMatrix * wp_).xyz; }`;

const F_PARS = `
varying vec3 vWPos;
float in_ = 0.0;   // inside something: a car seen in a mirror has no shading of its own
uniform float uTime, uNight, uWet, uHazeD, uGlow;
uniform vec3 uSunDir, uSunCol, uHaze, uHazeSun, uLamp, uShop, uSkyA, uZen, uHor, uHorS, uHorF; uniform vec2 uSunAz;
uniform float uFrame, uBias; uniform highp samplerCube tCube; uniform mediump sampler2D tAO, tCol; uniform highp sampler2D tLD, tLamp; uniform mat4 uPVP; uniform vec4 uScr, uLG; uniform highp sampler2D tMove; uniform vec3 uCamWas;
float oid_ = 0.0;                     // which moving thing this pixel belongs to; 0 is the city itself
#undef texture2D
#define texture2D(s_, u_) texture(s_, u_, uBias)
uniform sampler2D tCity; uniform vec4 uCity, uCovA, uCovB;
uniform mediump sampler2DShadow tShN; uniform mediump sampler2DShadow tShF;
uniform mat4 uShN, uShF; uniform vec4 uShT;
float ign_(vec2 p) { return fract(52.9829189 * fract(dot(p + 5.588238 * uFrame, vec2(0.06711056, 0.00583715)))); }
float tap_(mediump sampler2DShadow t, vec3 c, float r, float n) {
  float a = n * 6.2831853, s = 0.0;
  for (int i = 0; i < 6; i++) { float k = float(i) + 0.5; float q = sqrt(k / 6.0) * r; float b = a + k * 2.39996; s += texture(t, vec3(c.xy + vec2(cos(b), sin(b)) * q, c.z)); }
  return s / 6.0;
}
float cityShadow(vec3 n) {
  float nl = clamp(dot(n, uSunDir), 0.0, 1.0);
  if (nl <= 0.0) return 0.0;
  vec3 p = vWPos + n * (0.035 + 0.05 * (1.0 - nl));
  vec3 c = (uShN * vec4(p, 1.0)).xyz;
  float e = max(abs(c.x - 0.5), abs(c.y - 0.5));
  float w = smoothstep(0.44, 0.495, e), s = 1.0, nse = ign_(gl_FragCoord.xy);
  if (w < 1.0) s = tap_(tShN, c, uShT.x * uShT.z, nse);
  if (w > 0.0) {
    vec3 f = (uShF * vec4(vWPos + n * 0.9, 1.0)).xyz;
    float o = max(abs(f.x - 0.5), abs(f.y - 0.5));
    float sf = o < 0.497 ? tap_(tShF, f, uShT.y * uShT.w, nse) : 1.0;
    s = mix(s, sf, w);
  }
  return s;
}
/** Where a point of moving thing i was one frame ago. The city itself stands still. */
vec3 ago_(vec3 p, int i) { if (i < 1 || i > 255) return p; vec4 h = vec4(p - cameraPosition, 1.0); return vec3(dot(texelFetch(tMove, ivec2(0, i), 0), h), dot(texelFetch(tMove, ivec2(1, i), 0), h), dot(texelFetch(tMove, ivec2(2, i), 0), h)) + uCamWas; }
/** Where a point was on screen in the last frame, and how deep. */
vec3 was_(vec3 p) { vec4 c = uPVP * vec4(p, 1.0); return vec3(c.xy / c.w * 0.5 + 0.5, c.w); }
float occl_() {
  if (uScr.z < 0.5) return 1.0 - 0.74 * in_;
  vec3 s = was_(ago_(vWPos, int(oid_ + 0.5))); if (s.z < 0.05 || any(greaterThan(abs(s.xy - 0.5), vec2(0.499)))) return 1.0;
  vec2 u = s.xy * uScr.xy; float tol = 0.30 + s.z * 0.03; vec4 a = textureLod(tAO, u, 0.0); if (abs(a.g - s.z) < tol * 0.3) return a.r;
  a = texelFetch(tAO, ivec2(u * vec2(textureSize(tAO, 0))), 0); return s.z > a.g + tol ? a.b : abs(a.g - s.z) < tol ? a.r : 1.0;      // on an outline: one texel by itself, or the shade that lies behind it
}
float side_(vec3 r) { float s = dot(r.xz, uSunAz) / max(length(r.xz), 1e-3) * 0.5 + 0.5; return s * s * s; }   // 1 toward the sun, 0 away from it
vec3 skyAt_(vec3 r) { float y = max(r.y, 0.0), s = max(dot(r, uSunDir), 0.0); vec3 c = mix(uZen, mix(uHorF, uHorS, side_(r)), pow(1.0 - y, 3.2)); return (c + uSunCol * (pow(s, 5.0) * 0.035 + pow(s, 48.0) * 0.09)) * (r.y < 0.0 ? 0.35 : 1.0); }
/** What a surface sees along r: the captured street, giving way to open sky for windows high above it. */
vec3 env_(vec3 r, float rough, float up) {
  vec3 c = textureLod(tCube, r, 0.6 + clamp(6.6 * pow(rough, 0.62), 0.0, 6.0)).rgb; return up > 0.01 ? mix(c, mix(skyAt_(r), uHor * 0.75, rough * 0.4), up * up * smoothstep(-0.25, 0.05, r.y)) : c;
}
/** Follow a mirror ray through last frame's picture. rgb: what it hit, a: how sure. */
vec4 mirror_(vec3 p, vec3 r, float lod, float reach) {
  if (uScr.w < 0.5) return vec4(0.0);
  p = ago_(p, int(oid_ + 0.5)); vec4 a = uPVP * vec4(p, 1.0), b = uPVP * vec4(p + r * reach, 1.0); if (b.w < 0.2) { float t = (a.w - 0.2) / max(a.w - b.w, 1e-3); b = mix(a, b, clamp(t, 0.0, 1.0)); }
  vec3 A = vec3(a.xy / a.w * 0.5 + 0.5, 1.0 / a.w), B = vec3(b.xy / b.w * 0.5 + 0.5, 1.0 / b.w); float n = ign_(gl_FragCoord.xy + 17.0), t0 = 0.0, hit = -1.0;
  for (int i = 0; i < 18; i++) {
    float t = pow((float(i) + 0.3 + n) / 18.0, 1.35); vec3 q = mix(A, B, t); if (any(greaterThan(abs(q.xy - 0.5), vec2(0.5)))) break;
    float z = 1.0 / q.z, d = textureLod(tLD, q.xy * uScr.xy, 0.0).r, g = z - d; if (g > 0.03 + z * 0.002 && g < 0.9 + z * 0.10) { hit = t; break; } t0 = t;
  }
  if (hit < 0.0) return vec4(0.0);
  for (int i = 0; i < 5; i++) { float m = (t0 + hit) * 0.5; vec3 q = mix(A, B, m); if (1.0 / q.z > textureLod(tLD, q.xy * uScr.xy, 0.0).r + 0.02) hit = m; else t0 = m; }
  vec2 u = mix(A, B, hit).xy, e = abs(u - 0.5) * 2.0; float k = smoothstep(1.0, 0.62, max(e.x, e.y)); return vec4(min(textureLod(tCol, u, lod).rgb, vec3(30.0)), k);
}
struct CityLight { float sky, up, cov; vec3 night; vec3 bounce; };
CityLight cityLight(vec3 n) {
  vec4 c = texture2D(tCity, (vWPos.xz - uCity.xy) * uCity.zw);
  float wall = c.a * c.a * 200.0, up = clamp((vWPos.y - 2.0) / max(wall, 4.0), 0.0, 1.0);
  CityLight L; L.up = up;
  L.sky = mix(0.36 + 0.64 * c.r, 1.0, up * up);
  L.bounce = uSunCol * max(uSunDir.y, 0.0) * (0.034 + 0.050 * c.r) * (1.0 - up * 0.6) * (1.0 - 0.35 * n.y);
  float low = exp(-max(vWPos.y - 26.0 * 0.0 - 4.0, 0.0) * 0.045);
  float lamp = pow(c.g, 1.6667) * 2.2, shop = pow(c.b, 1.6667) * 5.0;
  float face = 0.62 + 0.38 * n.y;
  vec2 lg = abs((vWPos.xz - uLG.xy) * uLG.z / uLG.w - 0.5); lamp *= mix(0.24, 1.0, uLG.z > 0.0 ? smoothstep(0.42, 0.49, max(lg.x, lg.y)) : 1.0);     // near lamps are lit one by one
  vec3 scr = uGlow > 0.001 ? uGlow * textureLod(tCube, n, 6.0).rgb * exp(-max(vWPos.y - 24.0, 0.0) * 0.03) : vec3(0.0);   // big screens colour everything near them
  L.night = scr + uNight * (uLamp * lamp * face * exp(-max(vWPos.y - 9.0, 0.0) * 0.11) * 0.62 + uShop * shop * (0.85 - 0.25 * n.y) * exp(-max(vWPos.y - 5.0, 0.0) * 0.16) * 0.42) + uNight * uLamp * 0.028 * low;
  L.cov = 0.0;
  if (uCovB.x > 0.0) {                                      // under a building: no sky, its own lights, day and night
    vec2 q = vWPos.xz - uCovA.xy; float s = dot(q, uCovA.zw), a = uCovB.x - abs(s), b = uCovB.y + 0.4 - abs(q.y * uCovA.z - q.x * uCovA.w);
    if (a > 0.0 && b > 0.0 && vWPos.y < uCovB.z + uCovB.w * s) {
      L.cov = smoothstep(0.0, 11.0, a); L.sky *= 1.0 - 0.93 * L.cov; L.bounce *= 1.0 - 0.9 * L.cov; L.up = 0.0;
      L.night = mix(L.night, vec3(0.40, 0.37, 0.315) * (0.72 + 0.28 * n.y) * (1.0 + 0.45 * uNight), smoothstep(0.0, 5.0, a));
    }
  }
  return L;
}
vec3 haze(vec3 col) {
  vec3 v = vWPos - cameraPosition; float d = length(v); v /= max(d, 1e-3);
  float h = max(cameraPosition.y, 0.0), fy = v.y;
  float k = uHazeD * exp(-h * 0.0022);
  float t = abs(fy) > 1e-3 ? k * (1.0 - exp(-d * fy * 0.0022)) / (fy * 0.0022) : k * d;
  float f = 1.0 - exp(-max(t, 0.0));
  float sd = pow(clamp(dot(v, uSunDir) * 0.5 + 0.5, 0.0, 1.0), 6.0);
  col = mix(col, mix(uHaze, uHazeSun, max(sd, side_(v))), f);
  return (floatBitsToUint(col.r + col.g + col.b) & 0x7f800000u) == 0x7f800000u ? vec3(0.0) : clamp(col, 0.0, 900.0);      // one broken pixel would spread to every reflection and stay there
}
`;

const F_LIGHT = `
vec3 geometryPosition = -vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = normalize(vViewPosition);
vec3 geometryClearcoatNormal = vec3(0.0);
#ifdef USE_CLEARCOAT
  geometryClearcoatNormal = clearcoatNormal;
#endif
vec3 wN = inverseTransformDirection(normal, viewMatrix);
CityLight cl_ = cityLight(wN);
IncidentLight directLight;
#if (NUM_DIR_LIGHTS > 0) && defined(RE_Direct)
{
  DirectionalLight dl_ = directionalLights[0];
  getDirectionalLightInfo(dl_, directLight);
  #ifdef LEAF
    float thin_ = LEAF, sh_ = cityShadow(thin_ > 0.0 ? normalize(wN + uSunDir * 1.6) : wN);                       // leaves glow when the sun is behind them
    if (thin_ > 0.0) { float b_ = max(dot(geometryViewDir, -directLight.direction), 0.0), nl_ = dot(geometryNormal, directLight.direction); reflectedLight.directDiffuse += directLight.color * sh_ * diffuseColor.rgb * vec3(1.45, 1.40, 0.70) * 0.3183 * (0.42 * clamp(0.65 - nl_, 0.0, 1.0) + 1.5 * b_ * b_ * b_ * b_) * (0.35 + 0.65 * thin_); }
    directLight.color *= sh_;
  #elif defined(FLESH)
    float fl_ = FLESH, hr_ = HAIRY, raw_ = dot(geometryNormal, directLight.direction); directLight.color *= cityShadow(fl_ > 0.01 ? normalize(wN + uSunDir * 0.6 * fl_) : wN);
    if (fl_ > 0.01) { vec3 w_ = vec3(0.40, 0.14, 0.07) * fl_; reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * 0.3183 * (clamp((raw_ + w_) / (1.0 + w_), 0.0, 1.0) - max(raw_, 0.0)); }   // light creeps round under skin
    if (hr_ > 0.01) {                                      // hair shines in bands across the strands, not in spots
      vec3 dn_ = (viewMatrix * vec4(0.0, -1.0, 0.0, 0.0)).xyz, t_ = dn_ - geometryNormal * dot(dn_, geometryNormal), h_ = normalize(directLight.direction + geometryViewDir); float tl_ = length(t_); t_ /= max(tl_, 1e-3);
      float a_ = dot(normalize(t_ + geometryNormal * (STRAND - 0.10)), h_), b_ = dot(normalize(t_ + geometryNormal * (STRAND + 0.18)), h_);
      reflectedLight.directSpecular += directLight.color * (hr_ * smoothstep(0.0, 0.4, raw_) * tl_) * ((vec3(0.0035) + diffuseColor.rgb * 0.10) * pow(max(1.0 - a_ * a_, 0.0), 60.0) + diffuseColor.rgb * 0.22 * pow(max(1.0 - b_ * b_, 0.0), 14.0));
    }
  #else
    directLight.color *= cityShadow(wN);
  #endif
  #ifdef SUNK
    directLight.color *= SUNK;                        // small shadows the material works out for itself
  #endif
  RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}
#endif
#if defined(RE_Direct)
if (uNight > 0.02 && uLG.z > 0.0) {                       // of the three nearest street lamps two shine, and each fades before the third takes its place: no edges
  vec2 g_ = (vWPos.xz - uLG.xy) * uLG.z; float ed_ = smoothstep(0.49, 0.42, max(abs(g_.x / uLG.w - 0.5), abs(g_.y / uLG.w - 0.5)));
  if (ed_ > 0.0) {
    vec4 Q_[3]; float L_[3], far_ = 0.0, spare_ = 0.0; int out_ = 2;
    for (int i = 2; i >= 0; i--) { Q_[i] = texelFetch(tLamp, ivec2(int(g_.x) * 3 + i, int(g_.y)), 0); L_[i] = Q_[i].w > 0.0 ? distance(Q_[i].xyz, vWPos) : 60.0; if (L_[i] > far_) { far_ = L_[i]; out_ = i; } }
    for (int i = 0; i < 3; i++) {
      if (i == out_ || Q_[i].w <= 0.0) continue; float l_ = L_[i]; vec3 d_ = (Q_[i].xyz - vWPos) / l_; float c_ = max(d_.y, 0.0), f_ = 1.0 - smoothstep(0.70, 1.0, l_ / far_);
      float k_ = Q_[i].w * ed_ * uNight * (0.25 + 0.75 * smoothstep(0.05, 0.55, c_)) * smoothstep(0.0, 0.10, c_ + 0.02) * smoothstep(34.0, 20.0, l_) / (l_ * l_ + 6.0);
      #ifdef LEAF
        k_ /= 1.0 + k_ * 0.30;                            // a lamp right in the crown must not burn the leaves white
      #endif
      spare_ += k_ * (1.0 - f_) * c_; k_ *= f_; if (k_ < 1e-5) continue;
      #ifdef LEAF
        if (LEAF > 0.0) { reflectedLight.directDiffuse += uLamp * k_ * (0.35 + 0.65 * abs(dot(normal, (viewMatrix * vec4(d_, 0.0)).xyz))) * BRDF_Lambert(material.diffuseColor); continue; }      // light goes through leaves; they never shine white
      #endif
      directLight.direction = normalize((viewMatrix * vec4(d_, 0.0)).xyz); directLight.color = uLamp * k_; directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
    reflectedLight.directDiffuse += uLamp * spare_ * (0.3 + 0.7 * max((vec4(normal, 0.0) * viewMatrix).y, 0.0)) * BRDF_Lambert(material.diffuseColor);      // what they lose on the way arrives as soft light from above
  }
}
#endif
#if (NUM_POINT_LIGHTS > 0) && defined(RE_Direct)
  PointLight pointLight;
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    pointLight = pointLights[i];
    getPointLightInfo(pointLight, geometryPosition, directLight);
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  #pragma unroll_loop_end
#endif
#if (NUM_SPOT_LIGHTS > 0) && defined(RE_Direct)
  SpotLight spotLight;
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_SPOT_LIGHTS; i++) {
    spotLight = spotLights[i];
    getSpotLightInfo(spotLight, geometryPosition, directLight);
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  #pragma unroll_loop_end
#endif
#if defined(RE_IndirectDiffuse)
  vec3 iblIrradiance = vec3(0.0);
  vec3 irradiance = getAmbientLightIrradiance(ambientLightColor);
  #if (NUM_HEMI_LIGHTS > 0)
    irradiance += getHemisphereLightIrradiance(hemisphereLights[0], geometryNormal);
  #endif
#endif
#if defined(RE_IndirectSpecular)
  vec3 radiance = vec3(0.0);
  vec3 clearcoatRadiance = vec3(0.0);
#endif
`;
// reflections: the captured street, or the sky for anything high above it
const F_MAPS = `
#if defined(RE_IndirectSpecular)
  { vec3 r_ = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix); radiance += env_(normalize(mix(r_, wN, material.roughness * material.roughness)), material.roughness, cl_.up); }
  #ifdef USE_CLEARCOAT
    clearcoatRadiance += env_(inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix), material.clearcoatRoughness, cl_.up);
  #endif
  #ifdef GLOSS
  { float gk_ = GLOSS; if (gk_ > 0.01) { vec3 j_ = vec3(ign_(gl_FragCoord.xy + 3.0), fract(ign_(gl_FragCoord.yx + 29.0) + uFrame * 0.7548777), fract(ign_(gl_FragCoord.xy * vec2(1.0, -1.0) + 61.0) + uFrame * 0.5698403)) - 0.5, r_ = inverseTransformDirection(reflect(-geometryViewDir, normalize(geometryNormal + j_ * material.roughness * material.roughness * 1.9)), viewMatrix); vec4 m_ = mirror_(vWPos + wN * 0.03, r_, material.roughness * 7.0, 70.0); radiance = mix(radiance, m_.rgb, m_.a * gk_); } }
  #endif
#endif
`;
const F_AO = `
{ float ao_ = occl_(), sk_ = cl_.sky * ao_;
  reflectedLight.indirectDiffuse *= sk_;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (1.0 - metalnessFactor) * (cl_.night * (0.35 + 0.65 * ao_) + cl_.bounce * ao_);
  reflectedLight.directDiffuse *= 0.55 + 0.45 * ao_;
  float so_ = clamp(pow(max(dot(geometryNormal, geometryViewDir), 0.0) + ao_, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + ao_, 0.0, 1.0) * (0.55 + 0.45 * cl_.sky) * (1.0 - 0.9 * cl_.cov);
  reflectedLight.indirectSpecular *= so_;
  reflectedLight.indirectSpecular += material.specularColor * cl_.night * 0.30;
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= so_;
  #endif
}`;

/** Give a three.js Standard/Physical material the city lighting. `edit(shader)` may add more on top. */
export function lit(m, edit, key = '') {
  const prev = edit; if (m.transparent) thru(m);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = V_PARS + s.vertexShader.replace('#include <project_vertex>', V_BODY)
      .replace('#include <shadowmap_pars_vertex>', '').replace('#include <shadowmap_vertex>', '').replace('#include <fog_vertex>', '').replace('#include <fog_pars_vertex>', '');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + F_PARS)
      .replace('#include <shadowmap_pars_fragment>', '').replace('#include <fog_pars_fragment>', '')
      .replace('#include <lights_fragment_begin>', F_LIGHT).replace('#include <lights_fragment_maps>', F_MAPS).replace('#include <aomap_fragment>', F_AO)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb);').replace('#include <dithering_fragment>', m.transparent ? '' : 'gl_FragColor.a = oid_;');
    if (prev) prev(s);
  };
  m.customProgramCacheKey = () => 'lit' + key;
  return m;
}
/** Unlit/emissive surfaces only need the haze. */
export function hazed(m, edit, key = '') {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = V_PARS + s.vertexShader.replace('#include <project_vertex>', V_BODY).replace('#include <fog_vertex>', '').replace('#include <fog_pars_vertex>', '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + F_PARS).replace('#include <fog_pars_fragment>', '')
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb);').replace('#include <dithering_fragment>', m.transparent ? '' : 'gl_FragColor.a = oid_;');
    if (edit) edit(s);
  };
  m.customProgramCacheKey = () => 'haze' + key;
  return m;
}
export { V_BODY };
