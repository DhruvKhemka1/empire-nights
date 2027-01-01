// What you see through a window from indoors. The city is put away while you are inside, so on the way in the game takes
// pictures of the real street from that very window, at eight times of day, and the glass shows whichever the clock asks for.
// The picture hangs in the air where the houses opposite stand, so it shifts as you walk past the window.
import * as THREE from 'three';
import { G } from './g.js';
import { clamp, lerp, smooth } from './core.js';

const HOURS = [5.2, 7.15, 9.6, 13, 16.6, 18.15, 18.85, 20.6], W = 1280, H = 720, TAN = 1.43;
const blank = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1); blank.needsUpdate = true;
export const OUT = { tOut: { value: blank }, uOutO: { value: new THREE.Vector4(0, 0, 0, 20) }, uOutL: { value: new THREE.Vector4() }, uOutP: { value: new THREE.Vector4(TAN, TAN * H / W, 0, 0) } };
/** How far up each kind of room is, in metres from the pavement. */
const UP = { flat: 11, loft: (D) => [5, 9, 9, 7, 62][(['bk', 'dumbo', 'chelsea', 'heights', 'pent'].indexOf(D.home) + 5) % 5] ?? 8, office: 8.5, nowak: 1.5, shop: 1.5, bar: 1.5, tea: 1.5, lobby: 1.6, bank: 1.6, depot: 1.6 };
const beat = () => new Promise((r) => setTimeout(r, 0));

/** Take the pictures for the room D behind the door w. The screen must be dark. */
export async function outlook(D, w) {
  const V = G.view, C = G.city, was = OUT.now; if (!(D.room in UP)) return; const u = UP[D.room], up = typeof u === 'function' ? u(D) : u, id = D.id + up; if (was && was.id === id && Math.abs(was.cloud - V.cloud) < .3 && Math.abs(was.rain - G.rain) < .3) return;
  const g = C.ground(w.x, w.z), free = (y, a, m) => C.ray(w.x, y, w.z, Math.sin(a), 0, Math.cos(a), m); let best = 1e9, a0 = (w.h || 0) + Math.PI; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, d = free(g + 2, a, 30); if (d < best) { best = d; a0 = a; } } if (best > 14) { a0 = (w.h || 0) + Math.PI; best = 0; }
  const h = a0 + Math.PI, s = Math.sin(h), k = Math.cos(h), y = g + up; let back = Math.min(best, free(y, a0, 30)) - .35; const x = w.x - s * back, z = w.z - k * back, across = clamp(C.ray(x, y, z, s, 0, k, 70), 7, 60);
  const cam = V.camera, r = V.r, old = { p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov, h: V.hour, up: cam.up.clone() }, hide = [G.fleet.root, G.people.root, G.fx.root].filter((m) => m && m.visible), c = document.createElement('canvas'), q = c.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(W * H * 4 * HOURS.length); c.width = W; c.height = H;
  for (const m of hide) m.visible = false; const F = new THREE.Vector3(x, g, z), scale = V.scale; V.scale = 1; try {
    for (let i = 0; i < HOURS.length; i++) {
      cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.fov = 2 * Math.atan(Math.max(TAN / cam.aspect, TAN * H / W)) * 57.29578; cam.lookAt(x + s * 10, y, z + k * 10); cam.updateProjectionMatrix(); V.hour = HOURS[i]; V.daylight(0); V.look(F); V.fresh = V.dry = true; V.farAt.x = 1e9; for (let n = 0; n < 3; n++) V.render(1 / 60, F);
      const e = r.domElement, tv = Math.tan(cam.fov / 114.59156), sw = e.width * TAN / (tv * cam.aspect), sh = e.height * (TAN * H / W) / tv; q.drawImage(e, (e.width - sw) / 2, (e.height - sh) / 2, sw, sh, 0, 0, W, H); data.set(q.getImageData(0, 0, W, H).data, i * W * H * 4); await beat();
    }
  } finally { for (const m of hide) m.visible = true; cam.position.copy(old.p); cam.quaternion.copy(old.q); cam.up.copy(old.up); cam.fov = old.f; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); V.hour = old.h; V.scale = scale; V.daylight(0); V.fresh = V.dry = true; V.farAt.x = 1e9; }
  const t = new THREE.DataArrayTexture(data, W, H, HOURS.length); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; if (OUT.tOut.value !== blank) OUT.tOut.value.dispose(); OUT.tOut.value = t; OUT.now = { id, cloud: V.cloud, rain: G.rain, across };
}
/** Hang them behind the windows of room R. */
export function hang(R) { const o = OUT.now, L = R.outs; OUT.uOutP.value.z = o && L.length ? 1 : 0; if (!o || !L.length) return; const m = L[0], a = (m.a + m.b) / 2, n = m.side === 'n' || m.side === 's'; OUT.uOutO.value.set(R.x + (n ? a : m.at), R.y + Math.max(1.5, m.y0 + .6), R.z + (n ? m.at : a), o.across); R.daylit = -1; glass(R); }
/** Keep the glass, and the light that comes through it, with the clock. */
export function glass(R) {
  const h = (G.hour + 24) % 24; let i = HOURS.length - 1; while (i >= 0 && HOURS[i] > h) i--; const a = (i + HOURS.length) % HOURS.length, b = (a + 1) % HOURS.length, x = HOURS[a], span = (HOURS[b] - x + 24) % 24, t = ((h - x + 24) % 24) / span, day = smooth(6.4, 8.4, h) * (1 - smooth(16.9, 18.9, h)); OUT.uOutL.value.set(a, b, smooth(0, 1, t), lerp(.75, 1.9, day)); OUT.uOutP.value.w = G.rain;
  if (!OUT.uOutP.value.z) return; if (Math.abs((R.daylit ?? -1) - day) > .03) { R.daylit = day; for (const q of R.panes || []) R.lamps[q.i] = q.p * day; G.view.lamps(R.lamps, R.mid[0], R.mid[1]); }
}
