// Pictures the game draws for itself (shop signs, car paint, adverts, leaves), stored in assets/art ready for the graphics
// chip: a quarter of the memory, and nothing to draw at the start. When they are missing, or with ?draw in the address,
// the game draws them on the spot instead. After changing the artwork, store it again: tools/dev/bake.js, tools/bake_art.py.
import * as THREE from 'three';
import { unpack } from './core.js';

const NAMES = ['signs', 'rooms', 'skins', 'decals', 'blades', 'leaves', 'tall', 'wide', 'ticker', 'walls'], READY = new Map();
export async function loadArt(on) { if (on && !/[?&]draw\b/.test(location.search)) await Promise.all(NAMES.map((n) => unpack(`assets/art/${n}.bin`).then((p) => READY.set(n, p)).catch(() => {}))); }
export const stored = (n) => READY.has(n);

/** Hand back the copy in system memory once the chip has the picture. */
export function lean(t) { t.onUpdate = () => { for (const m of t.mipmaps) m.data = null; }; return t; }

/** The stored picture called n, or whatever draw() makes. */
export function picture(n, draw) {
  const p = READY.get(n); if (!p) { const t = draw(); (window.ART || (window.ART = {}))[n] = t; return t; } READY.delete(n);
  const { w, h, layers, mips, srgb } = p.meta, M = mips.map(([a, b], i) => ({ data: p['m' + i], width: a, height: b })), t = layers > 1 ? new THREE.CompressedArrayTexture(M, w, h, layers, THREE.RGBA_ASTC_4x4_Format, THREE.UnsignedByteType) : new THREE.CompressedTexture(M, w, h, THREE.RGBA_ASTC_4x4_Format);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.anisotropy = 8; t.needsUpdate = true; return lean(t);
}
