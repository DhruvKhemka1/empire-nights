// The one shared object every system hangs off, plus the keyboard and mouse.
export const G = { mode: 'title', time: 0, hour: 9, day: 1, money: 140, rain: 0, prompt: null, slow: 1, stats: { fares: 0, talks: 0, miles: 0, jobs: 0 } };
export const key = new Set(), hit = new Set();
export const mouse = { dx: 0, dy: 0, l: false, r: false, lh: false, wheel: 0, locked: false };
export function bindInput(canvas) {
  const skip = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash', 'AltLeft']);
  addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey && e.code !== 'ControlLeft') return; if (e.target.tagName === 'INPUT' && e.target.type === 'text') return; if (skip.has(e.code)) e.preventDefault(); if (!e.repeat) hit.add(e.code); key.add(e.code); }); addEventListener('keyup', (e) => { key.delete(e.code); if (e.key === 'Meta') key.clear(); }); addEventListener('blur', () => { key.clear(); mouse.l = mouse.r = false; });
  let lx = null, ly = null; addEventListener('mousemove', (e) => { if (mouse.locked) { mouse.dx += e.movementX; mouse.dy += e.movementY; } else if (G.mode === 'play' && !G.ui?.pointer) { if (lx !== null) { mouse.dx += (e.clientX - lx) * 1.5; mouse.dy += (e.clientY - ly) * 1.5; } } lx = e.clientX; ly = e.clientY; }); addEventListener('mouseout', (e) => { if (!e.relatedTarget) lx = null; });
  canvas.addEventListener('mousedown', (e) => { if (G.mode !== 'play') return; if (!mouse.locked) lock(canvas); if (e.button === 0) { mouse.l = true; mouse.lh = true; } if (e.button === 2) mouse.r = true; }); addEventListener('mouseup', (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; }); addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('wheel', (e) => { mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { const was = mouse.locked; mouse.locked = document.pointerLockElement === canvas; if (was && !mouse.locked && G.mode === 'play' && !G.ui?.pointer) G.ui?.pause?.(true); });
}
export function lock(canvas) { if (document.pointerLockElement || !canvas.requestPointerLock) return; try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch { /* panes without pointer lock still work with plain mouse movement */ } }
export function unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
export function endInput() { hit.clear(); mouse.dx = mouse.dy = 0; mouse.lh = false; mouse.wheel = 0; }
