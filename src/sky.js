// The sky: real volumetric clouds, worked out a thin slice at a time.
// A full picture of the clouds takes about a second to finish; the dome fades from one finished picture to the next, so the
// drift looks continuous while each frame only pays for one slice.
import * as THREE from 'three';
import { U } from './light.js';
import { ATMOS } from './atmos.js';

const TRI = 'out vec2 uv; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }';
export const raw = (frag, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: TRI, fragmentShader: 'precision highp float; precision highp int; precision highp sampler3D; in vec2 uv; out vec4 o;\n' + frag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
export const val = (v = null) => ({ value: v });

/** Direction <-> place on the cloud picture. The zenith is in the middle, the horizon on the rim. */
const MAP = `
vec2 toMap(vec3 v) { float r = acos(clamp(v.y, 0.0, 1.0)) * 0.63662; vec2 d = normalize(v.xz + 1e-6); return d * pow(r, 1.35) * 0.49 + 0.5; }
vec3 toDir(vec2 u) { vec2 q = (u - 0.5) / 0.49; float r = pow(min(length(q), 1.0), 1.0 / 1.35) * 1.5708; vec2 d = normalize(q + 1e-6); return vec3(d.x * sin(r), cos(r), d.y * sin(r)); }`;

const SIZE = 1536, SLICES = 64;

export class Sky {
  constructor(renderer, scene, noise) {
    this.r = renderer; this.at = 0; this.t0 = 0;
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), null); this.quad.frustumCulled = false;
    this.s = new THREE.Scene(); this.s.add(this.quad); this.c = new THREE.Camera();
    this.maps = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
    const u = this.u = { zen: U.uZen, hor: U.uHor, sun: val(new THREE.Color()), dir: U.uSunDir, cover: val(.4), time: U.uTime, night: U.uNight, glow: val(0), tA: val(), tB: val(), mixAB: val(0), tN: val(noise), disc: val(1), horS: U.uHorS, horF: U.uHorF, away: U.uSunAz, tS: val(), slot: val(0), plain: val(1) };
    this.mCloud = raw(`${MAP}
      uniform sampler3D tV; uniform vec3 zen, horS, horF, sun, dir; uniform vec2 away; uniform float cover, t0, night, glow;
      const float LO = 1150.0, HI = 2950.0, R = 260000.0;
      float hg(float c, float g) { float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (12.566 * k * sqrt(k)); }
      float field(vec2 q) { return texture(tV, vec3(q / 17000.0, 0.37)).r * 0.7 + texture(tV, vec3(q / 6100.0, 0.71)).r * 0.3; }
      float dens(vec3 p, bool fine) { // heaped clouds: flat undersides, tops that boil up highest in the middle of each heap
        float h = clamp((p.y - LO) / (HI - LO), 0.0, 1.0); vec3 q = p + vec3(t0 * 9.0, 0.0, t0 * 5.0);
        float c = clamp((field(q.xz) - 0.70 + cover * 0.62) * 2.6, 0.0, 1.0); if (c <= 0.0) return 0.0;
        float top = mix(0.10, 0.96, c * c * (3.0 - 2.0 * c)), shape = smoothstep(0.0, 0.045, h) * smoothstep(top, top * 0.45, h); if (shape <= 0.0) return 0.0;
        vec4 a = texture(tV, q / vec3(3300.0, 2500.0, 3300.0)); float d = clamp((a.r * 0.55 + a.g * 0.45) * 1.15 + shape * 0.75 + c * 0.35 - 1.12, 0.0, 1.0) * shape; if (d <= 0.0) return 0.0;
        if (fine) { vec4 e = texture(tV, q / 860.0 + a.b * 0.10), f = texture(tV, q / 310.0); float k = mix(1.0 - e.b, e.b, clamp(h * 5.0, 0.0, 1.0)) * 0.55 + e.g * 0.25 + f.b * 0.20; d = clamp((d - k * 0.34 * (1.0 - d * 0.6)) * 1.75, 0.0, 1.0); } else d = clamp((d - 0.13) * 1.6, 0.0, 1.0);
        return d;
      }
      float shell(vec3 v, float h) { float b = R * v.y; return -b + sqrt(b * b + 2.0 * R * h + h * h); }
      void main() {
        if (length(uv - 0.5) > 0.499) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec3 v = toDir(uv); v.y = max(v.y, 0.012); float side = dot(normalize(v.xz + 1e-6), away) * 0.5 + 0.5; vec3 hor = mix(horF, horS, side * side * side); float a = shell(v, LO), b = min(shell(v, HI), a + 14000.0); const int N = 52; float st = (b - a) / float(N), n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), top = min((b - a) / max(shell(v, HI) - a, 1.0), 1.0);
        float T = 1.0, c = dot(v, dir), ph = mix(hg(c, 0.74), hg(c, -0.16), 0.5) * 2.7 + 0.11; vec3 L = vec3(0.0); vec3 up = mix(hor, zen, 0.50) * 1.0 + vec3(1.0, 0.70, 0.48) * glow * 0.040, lo = mix(hor, zen, 0.35) * 0.50 + vec3(1.0, 0.68, 0.45) * glow * 0.075;
        for (int i = 0; i < N; i++) {
          float f = (float(i) + n) / float(N); vec3 p = v * (a + f * (b - a)); p.y = LO + (HI - LO) * f * top; float d = dens(p, true); if (d < 0.004) continue;
          float s = 0.0, q0 = 0.0; for (int k = 0; k < 5; k++) { float q = 55.0 * exp2(float(k)); s += dens(p + dir * (q0 + q * 0.5), k < 2) * q; q0 += q; }
          float h = (p.y - LO) / (HI - LO), be = exp(-s * 0.012) * 0.72 + exp(-s * 0.0030) * 0.24 + exp(-s * 0.0008) * 0.04, pw = 1.0 - exp(-d * 7.0 - h * 1.5) * 0.65, x = exp(-d * st * 0.020);
          vec3 e = sun * be * pw * ph * 5.4 + mix(lo, up, clamp(0.12 + h * 1.5, 0.0, 1.0)) * (0.55 + 0.45 * exp(-d * 1.5)); L += T * (1.0 - x) * e; T *= x; if (T < 0.012) break;
        }
        { // a thin veil of ice cloud far above, combed out by the wind
          vec3 p = v * shell(v, 8200.0); vec2 q = p.xz + vec2(t0 * 16.0, t0 * 6.0); q = mat2(0.86, 0.51, -0.51, 0.86) * q; float w = texture(tV, vec3(q / vec2(52000.0, 21000.0), 0.13)).r, k = texture(tV, vec3(q / vec2(17000.0, 3100.0) + w * 0.5, 0.55)).a * 0.6 + texture(tV, vec3(q / vec2(7000.0, 900.0) + w, 0.83)).b * 0.4;
          float d = smoothstep(0.48, 0.80, w + (cover - 0.3) * 0.25) * smoothstep(0.30, 0.85, k) * 0.42 * (1.0 - smoothstep(0.6, 0.9, cover)); L += T * d * (sun * (hg(c, 0.6) * 1.6 + 0.10) + up * 0.55); T *= 1.0 - d;
        }
        float far = smoothstep(0.015, 0.13, v.y); T = mix(1.0, T, far); L *= far; float hz = exp(-a * 0.000021); L = mix(hor * (1.0 - T), L, hz);
        o = vec4(sqrt(L / 12.0) + (n - 0.5) / 255.0, T + (n - 0.5) / 255.0);
      }`, { tV: val(), zen: val(new THREE.Color()), horS: val(new THREE.Color()), horF: val(new THREE.Color()), away: val(new THREE.Vector2(1, 0)), sun: val(new THREE.Color()), dir: val(new THREE.Vector3(0, 1, 0)), cover: val(.4), t0: val(0), night: val(0), glow: val(0) });
    const m = new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform vec3 zen, hor, sun, dir; uniform float cover, time, night, mixAB, glow, disc; uniform sampler2D tA, tB, tN; uniform highp sampler3D tS; uniform vec2 away; uniform float slot, plain; ${MAP}
        ${ATMOS}
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        vec4 soft(sampler2D t, vec2 p) { const vec2 e = vec2(0.80, 0.35) / ${SIZE}.0; return (texture2D(t, p + e) + texture2D(t, p - e) + texture2D(t, p + vec2(-e.y, e.x)) + texture2D(t, p + vec2(e.y, -e.x))) * 0.25; }   // evens out the grain of the ray steps
        void main() {
          vec3 v = normalize(d); float y = max(v.y, 0.0), s = max(dot(v, dir), 0.0), vis = smoothstep(-0.08, 0.02, dir.y) * (1.0 - night);
          vec3 c = mix(zen, hor, pow(1.0 - y, 3.2)); if (plain < 0.999) c = mix(clearSky(tS, v, away, slot), c, plain); c += vec3(1.0, 0.67, 0.42) * glow * 0.028 * exp(-y * 5.0);
          c += sun * vis * (pow(s, 5.0) * mix(0.012, 0.035, plain) * (1.0 - y) + pow(s, 48.0) * 0.09 + disc * (pow(s, 900.0) * 0.9 + smoothstep(0.99985, 0.99995, s) * 60.0));
          if (night > 0.05 && y > 0.02) { vec2 q = v.xz / (v.y + 0.35) * 190.0, i = floor(q), f = fract(q) - 0.5; c += vec3(0.8, 0.88, 1.0) * step(0.9965, h2(i)) * smoothstep(0.32, 0.0, length(f)) * night * 0.35 * smoothstep(0.05, 0.4, y);
            float mo = dot(v, dir); c += vec3(0.9, 0.93, 1.0) * night * (smoothstep(0.99990, 0.99994, mo) * 1.6 + pow(max(mo, 0.0), 700.0) * 0.05); }
          if (y > 0.004) {
            vec2 p = toMap(v), w = v.xz / (v.y + 0.10) + time * 0.0003; vec4 e = texture2D(tN, w * 1.1), g = texture2D(tN, w * 3.7 + 0.31);         // finer billows than the picture itself can hold
            vec2 s2 = (vec2(e.b, e.a) - 0.5) * 0.0016 + (vec2(g.b, g.a) - 0.5) * 0.0008; vec4 k = mix(soft(tA, p + s2), soft(tB, p + s2), mixAB); k.rgb *= k.rgb * 12.0;
            float t = clamp(k.a + ((e.a * 0.5 + g.a * 0.5) - 0.5) * 1.5 * k.a * (1.0 - k.a), 0.0, 1.0); k.rgb *= (1.0 - t) / max(1.0 - k.a, 0.03); c = c * t + k.rgb;
          }
          gl_FragColor = vec4(c, 0.0);
        }` });
    const b = this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); b.frustumCulled = false; b.renderOrder = 50; b.layers.enable(2); scene.add(b);
  }

  /** A block of tiling cloud noise, made once on the graphics chip: r billows, g finer billows, b and a wisps. */
  _volume() {
    const n = 64, t = this.vol = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false }); const x = t.texture; x.wrapS = x.wrapT = x.wrapR = THREE.RepeatWrapping; x.minFilter = x.magFilter = THREE.LinearFilter; x.generateMipmaps = false;
    const m = raw(`uniform float z;
      vec3 h3(vec3 p, float n) { p = mod(p, n); p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
      float worley(vec3 p, float n) { p *= n; vec3 i = floor(p), f = fract(p); float d = 1.0; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) { vec3 g = vec3(a, b, c), q = g + h3(i + g, n) - f; d = min(d, dot(q, q)); } return 1.0 - sqrt(d); }
      float val3(vec3 p, float n) { p *= n; vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float r = 0.0; for (int a = 0; a <= 1; a++) for (int b = 0; b <= 1; b++) for (int c = 0; c <= 1; c++) { vec3 g = vec3(a, b, c), w = mix(1.0 - f, f, g); r += h3(i + g, n).x * w.x * w.y * w.z; } return r; }
      void main() { vec3 p = vec3(uv, z); float v = val3(p, 4.0) * 0.5 + val3(p + 0.3, 8.0) * 0.3 + val3(p + 0.7, 16.0) * 0.2; float w = worley(p, 4.0) * 0.6 + worley(p, 8.0) * 0.28 + worley(p, 16.0) * 0.12;
        o = vec4(clamp(mix(v, w, 0.62) * 1.25 - 0.10, 0.0, 1.0), worley(p, 8.0) * 0.65 + worley(p, 16.0) * 0.35, worley(p, 12.0) * 0.6 + worley(p, 24.0) * 0.4, val3(p, 24.0) * 0.55 + val3(p, 12.0) * 0.45); }`, { z: val(0) });
    this.quad.material = m; for (let i = 0; i < n; i++) { m.uniforms.z.value = (i + .5) / n; this.r.setRenderTarget(t, i); this.r.render(this.s, this.c); } m.dispose(); this.mCloud.uniforms.tV.value = x;
  }

  _begin() { const c = this.mCloud.uniforms, u = this.u; c.zen.value.copy(u.zen.value); c.horS.value.copy(u.horS.value); c.horF.value.copy(u.horF.value); c.away.value.copy(u.away.value); c.sun.value.copy(u.sun.value).multiplyScalar(1 - u.night.value * .7); c.dir.value.copy(u.dir.value); c.cover.value = u.cover.value; c.t0.value = u.time.value % 40000; c.night.value = u.night.value; c.glow.value = u.glow.value; }
  _slice(i) { const t = this.maps[2], h = SIZE / SLICES; t.scissorTest = true; t.scissor.set(0, Math.floor(i * h), SIZE, Math.ceil(h) + 1); this.quad.material = this.mCloud; this.r.setRenderTarget(t); this.r.render(this.s, this.c); }
  _turn() { const [a, b, c] = this.maps; this.maps = [b, c, a]; this.u.tA.value = this.maps[0].texture; this.u.tB.value = this.maps[1].texture; this.at = 0; this._begin(); }

  update() {
    if (!this.vol) this._volume(); const c = this.mCloud.uniforms, u = this.u; if (c.dir.value.dot(u.dir.value) < .996 || Math.abs(c.night.value - u.night.value) > .12 || Math.abs(c.cover.value - u.cover.value) > .12) this.stale = true;   // the clock jumped
    if (!this.u.tA.value || this.stale) { this.stale = false; for (let k = 0; k < 3; k++) { this._begin(); for (let i = 0; i < SLICES; i++) this._slice(i); this._turn(); } }
    this._slice(this.at++); this.u.mixAB.value = this.at / SLICES; if (this.at >= SLICES) { this._turn(); this.u.mixAB.value = 0; }
  }
}
