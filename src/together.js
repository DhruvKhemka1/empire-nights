// The way into a shared city: the panel on the title screen, the Friends page, name tags, and what keeps the game going while nobody is looking at it.
import { G, key, lock } from './g.js';
import { $, clamp } from './core.js';
import { CAST } from './people.js';
import { newCode, tidy, MAX } from './link.js';
import { Multi, cleanName, colour } from './multi.js';

const PREF = 'empire-nights-friends', CROWD = /^(Police|Security|Chef|Construction|Delivery)/;
const WHY = {
  library: 'Part of the game did not load. Reload the page and try again.', service: 'The service that connects players cannot be reached. Check your internet connection, or try again in a few minutes.', taken: 'That code is in use. Try again.', nobody: 'No room with that code. Check the code, and that your friend still has the room open.',
  browser: 'This browser cannot connect to other players. Use a current version of Chrome, Edge or Safari.', blocked: 'Your computers could not reach each other. Some work, school and phone networks block this. Try another network.', version: 'Your friend has a different version of the game. Both of you should reload the page.', full: `That room is full. ${MAX} players is the limit.`,
};
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };
export const why = (e) => WHY[e?.kind] || 'That did not work. Please try again.';

/** Put the player in somebody else's clothes. */
export async function dress(name) {
  const P = G.people, old = G.player.p; if (!P.chars[name] || old.av.name === name) return; await P.avatar(name, false); if (G.player.p !== old || G.multi?.live) return;
  const p = P.add(name, { kind: 'player', tone: 0, scale: 1, seed: .5, x: old.x, z: old.z, h: old.h }); if (!p) return; const L = P.list; P.remove(old); L.splice(L.indexOf(p), 1); L.unshift(p); p.y = old.y; p.fh = old.fh; p.hp = old.hp; p.title = 'Danny'; p.walk = p.g === 'm' ? 'walk_cool_01' : 'walk_neutral'; p.rest = 'idle_neutral_01'; p.av.keep = true; if (old.av.name !== CAST.danny && !old.av.users) old.av.keep = false; G.player.p = p; P.player = p;
}

/** Into the city together. code: null to open a room, or the code of somebody else's. */
export async function enter(name, look, code, seen) {
  const M = new Multi(name, look); let made = code; if (code) await M.join(code); else for (let i = 0; ; i++) try { made = newCode(); await M.host(made); break; } catch (e) { M.close(); if (e.kind !== 'taken' || i > 3) throw e; }
  await dress(look); const P = G.player; G.together = new Together(M); M.begin(); seen?.();
  if (code) { // start next to whoever has been here longest
    const first = () => M.mates.get(M.room.first), t0 = performance.now(); while (!(first()?.at && M.set) && performance.now() - t0 < 9000) await new Promise((r) => setTimeout(r, 40)); const m = first(); if (m?.at) { const a = Math.random() * 6.28, w = G.net.walkSpot(m.x + Math.sin(a) * 9, m.z + Math.cos(a) * 9, 1.8); await G.move(w.x, w.z, Math.atan2(m.x - w.x, m.z - w.z)); const k = G.net.kerbSpot(w.x + 16 + M.n * 3, w.z + 8); G.putCab(k.x, k.z, k.h); }
  }
  document.body.classList.add('playing'); G.audio.start(); G.mode = 'play'; G.cine = null; P.cam.snap = true; lock(G.view.canvas); G.ui.notice(code ? 'You are in. Esc shows who is here' : `Your room code is ${made}. Esc shows it again`, 'soft'); return M;
}

export class Together {
  constructor(M) {
    this.M = M; this.tags = new Map(); M.onchange = () => { if (G.ui.pageOpen === 'pause') this.fill(); }; addEventListener('pagehide', () => M.close());
    if (!G.sim) { // browsers stop drawing a page that is hidden or covered, but the others still need our half of the city
      let last = performance.now(); const w = this.clock = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' }))); w.onmessage = () => { const t = performance.now(); if (t - (G.drawnAt || 0) < 400) { last = Math.max(last, G.drawnAt); return; } const dt = Math.min(1, (t - last) / 1000); last = t; key.clear(); try { for (let left = dt; left > .001; left -= .05) G.step(Math.min(.05, left)); } catch (e) { console.error(e); } };
    }
  }
  /** Names over heads, and how far away their owners are. */
  update() {
    const M = this.M, P = G.player, show = !G.cine && !G.photoOn && !G.black; for (const [n, e] of this.tags) if (!M.mates.has(n)) { e.remove(); this.tags.delete(n); }
    for (const m of M.mates.values()) { let e = this.tags.get(m.n); if (!e) { e = el('div', 'tag', G.ui.root); el('b', '', e, m.name).style.color = colour(m.n); el('i', '', e); this.tags.set(m.n, e); } const p = m.p; if (!show || !p || !m.at) { e.style.opacity = 0; continue; } const c = p.in_, d = Math.hypot(p.x - P.x, p.z - P.z), y = c ? c.y + (c.V.H || 1.6) + .55 + (p.k_ || 0) * .28 : p.y + (p.down ? .9 : 2.12) * p.scale; e.lastChild.textContent = d > 60 ? `${Math.round(d / 10) * 10} m` : ''; G.ui._pin(e, p.x, y, p.z, 420); if (+e.style.opacity) e.style.opacity = clamp(1.4 - d / 420, .45, 1); }
  }
  link() { return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}#join=${this.M.code}`; }
  /** The Friends page, in place of the overview. */
  page(main) { this.main = main; this.fill(); }
  fill() {
    const M = this.M, m = this.main; if (!m) return; m.textContent = ''; const a = el('section', '', m), b = el('section', '', m), c = el('section', '', m); el('h3', '', a, 'Room code'); el('p', 'code', a, M.code); const local = /^(localhost|127\.|\[::1\])/.test(location.host); el('p', 'small', a, local ? 'Friends on another computer need the public version of the game: this address only works on this Mac.' : 'Friends open the game, choose Play with friends and type this code. Or send them the link.'); const k = el('button', '', a, local ? 'Copy the code' : 'Copy the invite link'); k.dataset.room = 'copy';
    el('h3', '', b, `Players, ${M.mates.size + 1} of ${MAX}`); const L = el('ul', 'mates', b), row = (n, name, note) => { const r = el('li', '', L), s = el('u', '', r); s.style.background = colour(n); el('b', '', r, name); el('i', '', r, note); }; row(M.n, `${M.card.name} (you)`, M.leads ? 'Host' : ''); for (const q of [...M.mates.values()].sort((x, y) => x.n - y.n)) row(q.n, q.name, [q.n === M.room.first ? 'Host' : '', q.at ? `${Math.round(Math.hypot(q.x - G.player.x, q.z - G.player.z) / 10) * 10} m away` : 'joining'].filter(Boolean).join(', '));
    el('h3', '', c, 'This room'); const sw = (id, t, on) => { const q = el('button', on ? 'sel' : '', c, `${t}: ${on ? 'on' : 'off'}`); q.dataset.room = id; if (!M.leads) q.disabled = true; }; sw('pvp', 'Players can hurt each other', M.pvp); sw('cheats', 'Cheats', M.cheats); el('p', 'small', c, `${M.leads ? '' : 'Only the host can change these. '}There are no missions here and nothing is saved. Your own story waits where you left it.`); const s = el('button', '', c, 'Get unstuck'); s.dataset.go = 'unstick'; const q = el('button', '', c, 'Leave the room'); q.dataset.room = 'leave';
  }
  click(b) { const M = this.M, k = b.dataset.room; if (k === 'copy') { const t = b.textContent.includes('link') ? this.link() : M.code; navigator.clipboard?.writeText(t).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = t; }); } else if (k === 'leave') { M.close(); history.replaceState(null, '', location.pathname + location.search); location.reload(); } else if (M.leads && k === 'pvp') { M.pvp = !M.pvp; M.wt = 0; this.fill(); } else if (M.leads && k === 'cheats') { M.cheats = !M.cheats; if (!M.cheats) for (const id of [...G.cheats.on]) G.cheats.toggle(id); M.wt = 0; this.fill(); } }
}

/** The panel on the title screen. */
export function panel() {
  const menu = $('menu'), box = $('party'), open = $('friends'); if (!box || !open) return; let pf = {}; try { pf = JSON.parse(localStorage.getItem(PREF)) || {}; } catch { /* first time */ }
  const looks = [CAST.danny, ...Object.keys(G.people.chars).filter((n) => !Object.values(CAST).includes(n) && !CROWD.test(n)).sort()]; let at = Math.max(0, looks.indexOf(pf.look)), busy = false; const name = $('p-name'), code = $('p-code'), say = $('p-say'), no = $('p-look'); name.value = cleanName(pf.name || '');
  const wear = () => { no.textContent = `${at + 1} of ${looks.length}`; dress(looks[at]); }, turn = (d) => { if (busy) return; at = (at + d + looks.length) % looks.length; wear(); }, show = (on) => { box.hidden = !on; menu.hidden = on; say.textContent = ''; if (on) { wear(); (name.value ? code : name).focus(); } else dress(CAST.danny); };
  const go = async (c) => { if (busy) return; const who = cleanName(name.value); if (!who) { say.textContent = 'Type a name first, so the others know who you are.'; name.focus(); return; } if (c === null) { say.textContent = 'A room code has six letters and numbers.'; code.focus(); return; } busy = true; box.classList.add('busy'); say.textContent = c ? 'Knocking…' : 'Opening a room…'; try { localStorage.setItem(PREF, JSON.stringify({ name: who, look: looks[at] })); } catch { /* private window */ } try { await enter(who, looks[at], c || undefined, () => { say.textContent = c ? 'You are in. Finding your friends…' : 'Your room is open.'; }); document.activeElement?.blur(); } catch (e) { if (!e.kind) console.error(e); say.textContent = why(e); busy = false; } box.classList.remove('busy'); };
  open.onclick = () => show(true); $('p-back').onclick = () => { if (!busy) show(false); }; $('p-prev').onclick = () => turn(-1); $('p-next').onclick = () => turn(1); $('p-make').onclick = () => go(undefined); $('p-join').onclick = () => go(tidy(code.value)); code.onkeydown = (e) => { if (e.key === 'Enter') go(tidy(code.value)); }; name.onkeydown = (e) => { if (e.key === 'Enter') code.focus(); };
  const inv = /^#join=([A-Za-z0-9-]{6,8})$/.exec(location.hash); if (inv && tidy(inv[1])) { code.value = tidy(inv[1]); show(true); say.textContent = 'You have an invitation. Type your name and press Join.'; }
}
