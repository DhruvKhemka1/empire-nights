// The box truck and the city bus. The truck's cab is built like the cars; the bus is one long skin with its own drawing.
import { Kit, pad } from './build.js';
import { AW, AH, BLANK, Skin, corner, spline, brush } from './carbody.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const INK = '#070809', GLASS = '#0000ff', RED = '#e0170c', AMBER = '#ff8c1a', CHROME = '#cccccc';

export const TRUCK = {
  L: 2.16, W: 2.14, wb: 4.35, fo: .98, r: .44, H: 2.46, sill: .42, clad: .10, lipF: .36, lipR: .42, cF: .44, cR: .05, nF: 3, nR: 6, zc: 2.1, tall: 1, fin: 0, van: 1, mirror: [.20, .40, .11], pipes: [], rows: 1,
  side: [[0, .955], [.08, .985], [.20, .998], [.42, 1], [.60, .995], [.68, .999], [.76, .994], [.92, .976], [1, .958]],
  shoulder: [[3.155, 1.12], [2.9, 1.215], [2.6, 1.280], [2.2, 1.320], [1.0, 1.330]], deck: [[2.965, 1.12], [2.8, 1.235], [2.6, 1.330], [2.4, 1.395], [2.2, 1.430], [1.0, 1.36]],
  nose: [[0, -.06], [.10, -.012], [.20, 0], [.50, -.004], [.78, -.030], [.90, -.080], [1, -.19]], tail: [[0, 0], [1, 0]],
  zA: 2.42, zB: 1.86, zC: 1.14, zD: 1.05, cA: .30, cB: .20, cC: .07, cD: .05, tumble: .12, fall: .02, crown: .07, nG: 2.6, nGr: 6, wsK: .90, dloR: [1.40, 1.38], blank: 1.30, doorsAt: [[2.06, 1.24, 0]], handles: [1.38], hv: .78, hood: .34, plateF: .50,
  face: (M, t) => {
    const { part, seam, lamp, mesh, box, U, INK, CHROME } = t, { zf } = M;
    mesh([[-.3, .74], [U.f(.56), .74], [U.f(.64), .84], [U.f(.58), 1.01], [-.3, 1.03]], { bars: 4, rad: .05, frame: CHROME, fw: .022, col: '#6f7276', w: .022 });
    part([[-.3, .34], [U.s(zf - .43), .36], [U.s(zf - .44), .66], [-.3, .69]], '#1a1c1e', .03); mesh([[-.3, .42], [U.f(.52), .42], [U.f(.58), .60], [-.3, .61]], { bars: 3, rad: .04 }); part([[U.f(.74), .47], [U.f(.94), .47], [U.f(.94), .57], [U.f(.74), .57]], INK, .03); t.disc(U.f(.84), .52, .036, '#8f8f8f');
    lamp([[U.f(.70), .79], [U.f(.95), .80], [U.s(zf - .33), .86], [U.s(zf - .37), 1.02], [U.f(.93), .99], [U.f(.69), .95]], { rad: .04, eyes: [[U.f(.80), .875, .052]], drl: [[[U.f(.715), .804], [U.f(.95), .815]]], amber: [[U.f(.965), .84], [U.s(zf - .33), .885], [U.s(zf - .35), .985], [U.f(.965), .955]] });
    seam([[-.3, 1.07], [U.f(.66), 1.055], [U.f(.94), 1.10]], .008); seam([[U.s(zf - .37), 1.02], [U.s(zf - .39), .67]], .007); part(box(U.s(2.62), 1.16, U.s(2.50), 1.20), AMBER, .006);
  },
};
/** Everything behind the cab: chassis, cargo body, lamps and tail door. */
export function cargo(K, LO, coat, decal, sign, TAG) {
  const f = .90, b = -4.12, zc = (f + b) / 2, Lb = f - b, y0 = .96, y1 = 3.36, w = 1.17, alu = () => K.paint(0xa3a8ab, .38, .75);
  K.paint(0x101113, .85); for (const s of [1, -1]) K.box(.09, .20, 5.6, s * .42, .60, -1.0); K.box(2.0, .10, Lb - .1, 0, y0 - .10, zc);
  coat(K).box(w * 2, y1 - y0, Lb, 0, y0, zc, 'b'); alu(); for (const s of [1, -1]) { K.box(.035, .13, Lb + .02, s * (w + .004), y0 - .01, zc).box(.05, .07, Lb + .02, s * (w - .012), y1 - .045, zc).box(.05, y1 - y0, .05, s * (w - .012), y0, f - .02).box(.06, y1 - y0, .07, s * (w - .016), y0, b + .03); }
  K.box(w * 2, .07, .06, 0, y1 - .05, f - .01).box(w * 2, .10, .07, 0, y1 - .08, b + .03).box(w * 2, .12, .07, 0, y0 - .02, b + .03);
  if (!LO) { K.paint(0xb9bbb8, .5, .1); for (const s of [1, -1]) for (let i = 1; i < 9; i++) K.box(.006, y1 - y0 - .2, .022, s * (w + .001), y0 + .12, lerp(f, b, i / 9)); }
  for (let i = 0; i < 9; i++) { K.paint(i % 2 ? 0xd4d4cf : 0xdcdcd8, .5, .05).box(w * 2 - .14, .232, .014, 0, y0 + .11 + i * .238, b + .020 - (LO ? 0 : .004 * (i % 2)), 'f'); } K.paint(0x6f7477, .4, .8).box(.24, .05, .03, 0, y0 + .16, b - .002);
  for (const s of [1, -1]) decal(K, w + .008, 1.55, zc, 3.5, 1.15, 4, s);
  // roof fairing over the cab
  { const o = coat(K).p.length / 3, n = LO ? 3 : 8, A = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const u = j / n * 2 - 1, v = i / n, x = u * .92, z = lerp(1.86 - .26 * u * u, 1.02, v), y = 2.40 + (3.20 - 2.40) * Math.pow(v, .62) * (1 - .10 * Math.pow(Math.abs(u), 4)); A.push([x, y, z]); } const V = (i, j) => A[clamp(i, 0, n) * (n + 1) + clamp(j, 0, n)]; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const a = V(i - 1, j), c = V(i + 1, j), d = V(i, j - 1), e = V(i, j + 1), p = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = [e[0] - d[0], e[1] - d[1], e[2] - d[2]], m = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...m) || 1; K.vert(...V(i, j), -m[0] / l, -m[1] / l, -m[2] / l); } for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = o + i * (n + 1) + j, c = a + n + 1; K.i.push(a, a + 1, c, a + 1, c + 1, c); } for (const s of [1, -1]) { const P = []; for (let i = 0; i <= n; i++) P.push(V(i, s > 0 ? n : 0)); for (let i = 0; i < n; i++) { const q = [[P[i][0], 2.38, P[i][2]], [P[i + 1][0], 2.38, P[i + 1][2]], P[i + 1], P[i]]; K.quad(...(s > 0 ? q : q.reverse())); } } }
  // tail: bumper step, lamps, reflective tape, flaps
  K.paint(0x1b1d1f, .6, .4).box(2.2, .13, .24, 0, .44, b + .06).box(.10, .50, .10, .8, .46, b + .2).box(.10, .50, .10, -.8, .46, b + .2);
  for (const s of [1, -1]) { K.paint(0x9a0b0b, .14, 0, 1, TAG.TAIL).box(.24, .11, .03, s * .86, .74, b + .01); K.paint(0xff8a1a, .3, 0, 1, s > 0 ? TAG.IND_L : TAG.IND_R).box(.12, .11, .03, s * 1.06, .74, b + .01); K.paint(0x9a0b0b, .14, 0, 1, TAG.TAIL); for (const q of [.92, 1.06]) K.box(.06, .035, .02, s * q, y1 - .045, b - .01); K.paint(0xff8a1a, .3, 0, .6).box(.07, .035, .02, s * 1.02, y1 - .035, f + .025); K.paint(0x0b0b0c, .9).box(.52, .46, .02, s * .92, .22, -2.86); K.paint(0x8f9496, .35, .8); if (!LO) for (const y of [.48, .68]) K.box(.03, .05, 2.2, s * 1.08, y, -.55); for (let i = 0; i < 9; i++) { K.paint(i % 2 ? 0xd9d9d6 : 0xb3171a, .35).box(.004, .045, .28, s * (w + .024), y0 + .035, lerp(f - .3, b + .3, i / 8)); } }
  for (let i = 0; i < 9; i++) K.paint(i % 2 ? 0xd9d9d6 : 0xb3171a, .35).box(.23, .045, .004, lerp(-1, 1, i / 8), y0 + .02, b - .008); sign(K, .45, .50, b - .065, .305, .155, 3, -1);
  K.paint(0x2a2c2e, .35, .8).push(.98, .66, .62, Math.PI / 2).cyl(.21, .21, .72, LO ? 7 : 14, 0, -.36).pop(); K.paint(0x0a0a0a, .9); for (const s of [1, -1]) K.box(.62, .05, 1.2, s * .86, .99 - .05, -2.17);
}

/** Lamps, step and tape at the back of anything heavy. b: where it ends. */
function stern(K, b, sign, TAG, y = .74) {
  K.paint(0x1b1d1f, .6, .4).box(2.2, .13, .30, 0, .44, b + .06); for (const s of [1, -1]) { K.paint(0x9a0b0b, .14, 0, 1, TAG.TAIL).box(.24, .13, .03, s * .84, y, b - .012); K.paint(0xff8a1a, .3, 0, 1, s > 0 ? TAG.IND_L : TAG.IND_R).box(.12, .13, .03, s * 1.05, y, b - .012); K.paint(0x0b0b0c, .9).box(.52, .46, .02, s * .92, .22, -2.86); }
  for (let i = 0; i < 9; i++) K.paint(i % 2 ? 0xd9d9d6 : 0xb3171a, .35).box(.23, .045, .01, lerp(-1, 1, i / 8), .52, b - .095); sign(K, .45, .56, b - .10, .305, .155, 3, -1);
}
const beacon = (K, y, z, TAG, w = 1.5) => { K.paint(0x111214, .4, .4).box(w, .05, .30, 0, y, z); K.paint(0xff1a10, .2, 0, 1, TAG.RED).box(w * .42, .11, .25, w * .27, y + .05, z); K.paint(0xf4f4ff, .2, 0, 1, TAG.BLUE).box(w * .42, .11, .25, -w * .27, y + .05, z); };
/** A pumper: lockers with roller doors, the pump panel, hose bed and a ladder. */
export function engine(K, LO, coat, decal, sign, TAG) {
  const f = .86, b = -4.55, zc = (f + b) / 2, w = 1.18, y1 = 2.62, alu = (r = .30) => K.paint(0xb4b8ba, r, .9); K.paint(0x101113, .85); for (const s of [1, -1]) K.box(.09, .20, 5.8, s * .42, .60, -1.2);
  coat(K).box(w * 2, 1.05, f - b, 0, 1.56, zc).box(w * 2, .92, 1.45, 0, .66, .12).box(w * 2, .92, 1.10, 0, .66, -3.98); alu().box(w * 2 + .05, .06, f - b + .04, 0, y1 - .04, zc).box(w * 2 + .05, .05, f - b + .04, 0, 1.52, zc);
  for (const s of [1, -1]) {
    for (const [z, l, y, h] of [[-1.35, 1.25, 1.62, .90], [-2.72, 1.25, 1.62, .90], [-3.98, .95, .74, 1.76]]) { alu(.36); if (LO) K.box(.02, h, l, s * (w + .008), y, z); else for (let i = 0, n = Math.round(h / .10); i < n; i++) K.box(.02, .088, l, s * (w + .006 + (i % 2) * .003), y + i * h / n, z); alu(.2).box(.035, .035, l * .5, s * (w + .02), y + .02, z); }
    alu(.34).box(.03, 1.75, .92, s * (w + .006), .76, .22); if (!LO) { for (let i = 0; i < 6; i++) { K.push(s * (w + .024), 1.85 + (i > 2 ? .26 : 0), .02 + (i % 3) * .20, 0, s * Math.PI / 2); K.paint(0xd8dadb, .2, .9).box(.15, .15, .02, 0, -.075, 0).paint(0xf4f4ee, .4).box(.115, .115, .024, 0, -.058, 0).paint(0xb3171a, .4).box(.012, .05, .028, 0, 0, 0).pop(); } for (let i = 0; i < 4; i++) { K.paint([0xb3171a, 0x1c4fa0, 0xd8b12a, 0x2b8a3e][i], .4).box(.05, .06, .06, s * (w + .03), 1.45, -.02 + i * .16); } for (const z of [.02, .42]) K.paint(0xc6cacd, .16, 1).push(s * (w + .02), 1.10, z, 0, 0, -s * Math.PI / 2).cyl(.12, .12, .16, 12, 0, 0, 0).pop(); }
    K.paint(0xe9eae8, .35).box(.012, .22, f - b, s * (w + .004), 1.585, zc).box(.012, .10, 1.0, s * 1.075, 1.60, 1.70); decal(K, w + .016, 1.60, -.62 - 1.0, 2.7, .19, 12, s); K.paint(0x9da2a5, .3, .9).box(.10, .05, 2.2, s * 1.1, .55, .4); K.bar(s * (w + .05), 1.0, .80, s * (w + .05), 2.4, .80, .02, 6);
  }
  K.paint(0x16181a, .9).box(1.9, .10, 3.9, 0, y1 - .10, -2.4); for (let i = 0; i < (LO ? 3 : 9); i++) K.paint(i % 3 ? 0xd9c89a : 0xc7a94c, .95).box(.17, .22, 3.6, -.80 + i * (LO ? .8 : .2), y1 - .02, -2.45); alu(); for (const x of [.55, 1.0]) K.box(.05, .11, 5.0, x, y1 + .34, -1.9); for (let i = 0; i < (LO ? 6 : 15); i++) K.box(.45, .035, .035, .775, y1 + .37, -4.2 + i * (LO ? .85 : .33)); for (const z of [-3.9, -.1]) K.box(.55, .36, .05, .775, y1, z); K.paint(0xe9eae8, .4).box(.35, .30, .7, -.6, y1 + .02, .35);
  coat(K).box(1.9, .12, .7, 0, 2.44, 1.52); beacon(K, 2.55, 1.60, TAG, 1.7); K.paint(0xc6cacd, .16, 1).box(2.2, .22, .34, 0, .50, 3.16).push(0, .84, 3.18, Math.PI / 2).cyl(.16, .20, .16, 14, 0, 0, 0).pop(); stern(K, b, sign, TAG, .78); sign(K, 0, 2.10, b - .012, 1.6, .26, 12, -1); for (const s of [1, -1]) { K.paint(0xff1a10, .2, 0, 1, s > 0 ? TAG.RED : TAG.BLUE).box(.18, .18, .06, s * 1.0, 2.36, b - .02); }
}
/** The bin lorry: a ribbed box and the hopper that swallows whatever the street leaves out. */
export function packer(K, LO, coat, decal, sign, TAG) {
  const f = .78, m = -2.95, b = -4.62, w = 1.17, y0 = .86, y1 = 3.18; K.paint(0x101113, .85); for (const s of [1, -1]) K.box(.09, .24, 5.6, s * .42, .62, -1.0);
  coat(K).box(w * 2, y1 - y0, f - m, 0, y0, (f + m) / 2, 'b'); for (const s of [1, -1]) { if (!LO) for (let i = 0; i < 6; i++) K.box(.07, y1 - y0, .10, s * (w + .02), y0, lerp(f - .1, m + .1, i / 5)); K.box(.06, .10, f - m, s * (w + .02), y1 - .10, (f + m) / 2).box(.06, .10, f - m, s * (w + .02), y0, (f + m) / 2); decal(K, w + .06, 1.62, -1.08, 3.2, .62, 13, s); K.paint(0x2f7d46, .5).box(.012, .14, f - m, s * (w + .006), 1.30, (f + m) / 2); coat(K);
    const X = s * w, P = [[X, y0 - .22, m], [X, y1 + .10, m], [X, y1 + .02, -3.65], [X, 2.20, b], [X, 1.55, b], [X, .62, -4.42], [X, .55, m]]; for (let i = 1; i < P.length - 1; i++) { const t = [P[0], P[i], P[i + 1]]; K.quad(...(s > 0 ? [t[0], t[1], t[2], t[2]] : [t[2], t[1], t[0], t[0]])); K.quad(...(s > 0 ? [t[2], t[1], t[0], t[0]] : [t[0], t[1], t[2], t[2]])); } }
  const row = (a, c) => K.quad([w, a[0], a[1]], [-w, a[0], a[1]], [-w, c[0], c[1]], [w, c[0], c[1]], true); row([y1 + .10, m], [y1 + .02, -3.65]); row([y1 + .02, -3.65], [2.20, b]); K.quad([-w, y1 + .10, m], [w, y1 + .10, m], [w, y1 + .02, -3.65], [-w, y1 + .02, -3.65], true); K.paint(0x0c0d0e, .95).box(2.1, .70, .9, 0, 1.12, -4.05); coat(K).box(w * 2, .62, .10, 0, .56, -4.45); K.paint(0x3a3d40, .7, .5).push(0, 1.72, -4.30, .5).box(2.15, .10, .9).pop(); for (const s of [1, -1]) { K.paint(0x9a9ea1, .3, .9).bar(s * 1.24, 1.0, -3.1, s * 1.24, 2.7, -3.9, .05, 8); K.paint(0xe8b010, .5).box(.05, .9, .05, s * 1.2, 1.1, b + .02); }
  if (!LO) { K.paint(0x14161a, .5); for (const [x, y, z, r] of [[-.5, 1.30, -4.35, .28], [.25, 1.28, -4.40, .30], [.75, 1.24, -4.32, .24]]) { K.push(x, y, z); pad(K, r * 2, r * 1.5, r * 1.8, 0, 0, 0, .7, 10, 7); K.pop(); } } K.paint(0xffa21c, .3, 0, 1, TAG.IND_L).box(.20, .12, .20, .8, y1 + .10, m + .2); K.paint(0xffa21c, .3, 0, 1, TAG.IND_R).box(.20, .12, .20, -.8, y1 + .10, m + .2); stern(K, -4.50, sign, TAG, .72);
}

// ---- the bus
const B = { zf: 5.75, zr: -6.35, w: 1.275, H: 3.06, y0: .33, zw: [3.0, -3.2], r: .50, ra: .575, cF: .46, cR: .24 };
export const BUS = { L: 12.1, W: 2.55, wb: 6.2, r: .50, H: 3.05 };
const FR = corner(B.w, B.zf - B.cF, B.zf, 3.1, 40), RE = corner(B.w, B.zr + B.cR, B.zr, 3.4, 40), UF = FR[40][2], UR = RE[40][2], US = (B.zf - B.cF) - (B.zr + B.cR), UT = UF + US + UR;
const KX = spline([[.33, .982], [.60, 1], [1.10, 1], [2.50, .985], [2.76, .965], [2.90, .932], [3.0, .872], [3.06, .76]]), PF = spline([[.33, -.05], [.55, 0], [1.05, -.002], [1.60, -.030], [2.50, -.115], [2.80, -.155], [3.06, -.32]]), PR = spline([[.33, -.04], [.55, 0], [2.6, -.02], [2.85, -.05], [3.06, -.20]]);
const uz = (z) => UF + (B.zf - B.cF) - z, ux = (x) => { for (let i = 1; i < FR.length; i++) if (FR[i][0] >= x) { const f = (x - FR[i - 1][0]) / (FR[i][0] - FR[i - 1][0]); return lerp(FR[i - 1][2], FR[i][2], f); } return UF; }, ur = (x) => { for (let i = 1; i < RE.length; i++) if (RE[i][0] >= x) { const f = (x - RE[i - 1][0]) / (RE[i][0] - RE[i - 1][0]); return UT - lerp(RE[i - 1][2], RE[i][2], f); } return UT - UR; };

export function bus(LO, coat, decal, sign, driver, TAG, layer) {
  const K = new Kit(), GL = new Kit(), S = new Skin(), G = new Skin(), st = [], n = LO ? 4 : 10; for (const [x, z, u] of corner(B.w, B.zf - B.cF, B.zf, 3.1, n)) st.push({ x, z, u, f: (z - B.zf + B.cF) / B.cF, b: 0 });
  { const Z = []; for (const c of B.zw) for (const a of LO ? [1, .7, 0] : [1, .97, .88, .72, .5, .25, 0]) { Z.push(c + B.ra * a); if (a) Z.push(c - B.ra * a); } for (let z = 4.6; z > -5.9; z -= 1.3) Z.push(z); Z.push(B.zr + B.cR); for (const z of Z.sort((a, b) => b - a)) if (st[st.length - 1].z - z > .012) st.push({ x: B.w, z, u: uz(z), f: 0, b: 0 }); }
  for (const [x, z, u] of corner(B.w, B.zr + B.cR, B.zr, 3.4, LO ? 3 : 7).reverse().slice(1)) st.push({ x, z, u: UT - u, f: 0, b: (B.zr + B.cR - z) / B.cR });
  const yb = (z) => { let y = B.y0; for (const c of B.zw) { const d = Math.abs(z - c); if (d < B.ra) y = Math.max(y, B.r + Math.sqrt(B.ra * B.ra - d * d)); } return y; };
  const Y = LO ? [0, .55, 1.12, 2.50, 2.90, 3.06] : [0, .45, .62, .95, 1.12, 1.6, 2.1, 2.50, 2.70, 2.82, 2.91, 2.98, 3.03, 3.06], P = (s, y) => [s.x * KX(y), y, s.z + PF(y) * s.f - PR(y) * s.b], rows = (q) => st.map((s) => { const b = yb(s.z); return Y.map((y) => { const yy = Math.max(b, y || b), p = P(s, yy); return [[p[0] * q, p[1], p[2]], q > 0 ? [s.u / UT, .5 - yy / B.H * .5] : [1 - s.u / UT, 1 - yy / B.H * .5]]; }); });
  for (const q of [1, -1]) { S.half(rows(q), q); if (!LO) G.half(rows(q), q); const R = st.map((s) => { const e = P(s, 3.06); return [0, .3, .65, 1].map((t) => [[e[0] * (1 - t) * q, 3.06 + .035 * t * (2 - t), e[2]], BLANK]); }); S.half(R, q); } S.into(K, layer, TAG.PAINT); if (!LO) G.into(GL, layer, TAG.PAINT);
  K.paint(0x070707, .95).box(2.3, .06, 11.4, 0, .34, -.3); for (const c of B.zw) for (const s of [1, -1]) { const X = (B.w - .012) * s, I = (B.w - .42) * s, m = LO ? 5 : 10, A = (k) => { const a = Math.PI * k / m; return [B.r + Math.sin(a) * B.ra, c + Math.cos(a) * B.ra]; }; for (let k = 0; k < m; k++) { const [a0, b0] = A(k), [a1, b1] = A(k + 1), q = [[X, a0, b0], [I, a0, b0], [I, a1, b1], [X, a1, b1]], f = [[I, B.y0, b0], [I, B.y0, b1], [I, a1, b1], [I, a0, b0]]; K.quad(...(s > 0 ? q : q.reverse())).quad(...(s > 0 ? f.reverse() : f)); } }
  // roof gear, mirrors, signs
  coat(K, layer); pad(K, 1.9, .34, 3.2, 0, 3.12, -3.6, .22, 14); pad(K, 1.7, .26, 2.0, 0, 3.10, 1.4, .22, 14); K.paint(0x1a1c1e, .7); for (let i = 0; i < 3; i++) K.push(-.55 + i * .55, 3.29, -3.0).cyl(.20, .20, .015, 12).pop();
  for (const s of [1, -1]) { K.paint(0x0c0d0e, .45).tube([[s * 1.20, 2.62, 5.50], [s * 1.36, 2.60, 5.80], [s * 1.44, 2.36, 5.92]], .022, 6); pad(K, .24, .50, .10, s * 1.45, 2.10, 5.92, .5, 10); K.paint(0x9aa4ac, .05, 1).box(.19, .42, .004, s * 1.45, 1.89, 5.868); }
  sign(K, 0, 2.565, B.zf - .118, 1.86, .235, 8, 1); sign(K, 0, 2.62, B.zr - .006 + .02, .60, .19, 9, -1); decal(K, B.w * .992, 2.535, 4.55, .62, .16, 9, 1); decal(K, B.w * .992, 2.535, 3.35, .92, .16, 8, -1); decal(K, B.w * .996 + .004, 2.52, -1.9, 4.4, .26, 6, 1); sign(K, 0, .47, B.zr - .012, .305, .155, 3, -1); decal(K, B.w + .006, .60, -.3, 2.4, .20, 10, 1); decal(K, B.w + .006, .60, -1.9, 2.4, .20, 10, -1);
  if (!LO) { // inside: floor, seats, poles, lights and a few people on their way home
    K.paint(0x2a2d30, .8).box(2.4, .05, 11.2, 0, .40, -.4); K.paint(0xfff2d6, .4, 0, 1.2); for (const s of [1, -1]) K.box(.16, .03, 10.4, s * .78, 2.72, -.5); K.paint(0xb7bbbe, .6).box(2.2, .02, 11, 0, 2.77, -.4);
    const seats = []; for (let i = 0; i < 9; i++) for (const s of [1, -1]) { const z = 2.3 - i * .92; if (s < 0 && z < .9 && z > -1.1) continue; seats.push([s, z]); K.paint(0x1f4f7a, .75); pad(K, .84, .09, .42, s * .76, .92, z, .4, 10); K.push(s * .76, .96, z - .23, .14); pad(K, .84, .62, .07, 0, .28, 0, .4, 10); K.pop(); }
    K.paint(0xe0b526, .35, .2); for (let i = 0; i < 6; i++) for (const s of [1, -1]) K.bar(s * .34, .42, 3.6 - i * 1.7, s * .34, 2.74, 3.6 - i * 1.7, .017, 6); K.bar(.34, 2.05, 3.7, .34, 2.05, -4.9, .015, 5).bar(-.34, 2.05, 3.7, -.34, 2.05, -4.9, .015, 5);
    const coats = [0x2c3a4a, 0x6b2d2a, 0x3d4a35, 0x8a7a5c, 0x1d1f24, 0x54406b, 0x9a4f2a], skin = [0xc08d6c, 0x8a5a3c, 0x5a3825, 0xd0a184], hair = [0x17110d, 0x3a2616, 0x0d0b0a, 0x6a5a48]; for (const [k, i] of [0, 3, 4, 7, 9, 10, 12, 14].entries()) { const q = seats[i]; if (!q) continue; const x = q[0] * .76 + (k % 2 ? .20 : -.20), z = q[1] - .06, y = 1.0; sitter(K, x, y, z, coats[k % 7], skin[(k * 3) % 4], hair[k % 4], k); }
    K.paint(0x17181a, .75); pad(K, 2.2, .30, .50, 0, 1.06, 5.18, .3, 14); K.paint(0x0c0d0e, .55).push(.62, 1.22, 4.92, -.75); { const R = []; for (let i = 0; i <= 18; i++) R.push([Math.cos(i / 18 * 6.2832) * .23, 0, Math.sin(i / 18 * 6.2832) * .23]); K.tube(R, .018, 6); K.box(.42, .02, .05, 0, -.01, 0); } K.pop(); K.paint(0x202327, .8).box(.55, .75, .12, .62, .5, 4.14).box(.04, 1.4, .9, .18, .45, 4.3); }
  else K.paint(0x0d0e10, .9).box(2.2, 1.2, 10.8, 0, .5, -.4);
  return { K, GL, drv: driver(.62, .98, B.zf - 1.42) };
}

/** Somebody in a bus seat, hands in their lap or round a phone. */
function sitter(K, x, y, z, coat, skin, hair, k) {
  const phone = k % 3 === 0, long = k % 2, T = (P, r, r2) => K.tube(P.map(([a, b, c]) => [x + a, y + b, z + c]), r, 7, r2); K.paint(coat, .9); pad(K, .35, .54, .225, x, y + .25, z, .75, 11, 7); pad(K, .40, .25, .21, x, y + .44, z, .82, 11, 7); pad(K, .17, .09, .16, x, y + .595, z, .9, 9, 5);
  for (const q of [-1, 1]) { K.paint(coat, .9); K.sphere(.068, x + q * .184, y + .50, z, 8, 6, 1); T([[q * .19, .50, 0], [q * .235, .36, .02], [q * .235, .25, .07]], .054, .046); const h = phone ? [q * .05, .36, .27] : [q * .07, .16, .29]; T([[q * .235, .25, .07], [q * .16, (.25 + h[1]) / 2, .19], h], .045, .032); K.paint(skin, .6).sphere(.037, x + h[0], y + h[1], z + h[2] + .03, 7, 5, 1); K.paint(0x20242b, .9); T([[q * .09, .03, .02], [q * .11, .06, .24], [q * .11, .03, .44]], .080, .062); T([[q * .11, .03, .44], [q * .11, -.25, .46], [q * .11, -.50, .44]], .058, .045); }
  if (phone) { K.paint(0x9fc4ff, .3, 0, .7); K.push(x, y + .40, z + .31, -.9).box(.07, .006, .13).pop(); } const d = phone ? .03 : 0, hy = y + .735 - d * .6, hz = z + .035 + d; K.paint(skin, .6).cyl(.048, .046, .12, 8, x, y + .625, z + .005); pad(K, .145, .205, .18, x, hy, hz, .95, 12, 8); pad(K, .096, .08, .11, x, hy - .087, hz + .030, .9, 8, 5); K.sphere(.0145, x, hy - .019, hz + .096, 6, 4, 1.5); K.paint(0x120d0b, .5); for (const q of [-1, 1]) K.sphere(.008, x + q * .03, hy + .007, hz + .084, 5, 4, .7);
  K.paint(hair, .85); pad(K, .162, .12, .194, x, hy + .063, hz - .02, .95, 12, 7); pad(K, .154, long ? .26 : .15, .08, x, hy - (long ? .045 : -.005), hz - .08, .9, 10, 6);
}
/** The bus, unrolled: driver's side on top, door side below, each from the middle of the front to the middle of the back. */
export function busArt() {
  const { g, m, tools, done } = brush(), H = AH / 2, TEAL = '#0b4a55', LINE = '#e07b28';
  for (const right of [false, true]) {
    const { part, seam, mesh, lamp, rearLamp, hoop, box, disc } = tools; for (const q of [g, m]) { q.save(); q.beginPath(); q.rect(0, right ? H : 0, AW, H); q.clip(); right ? q.setTransform(-AW / UT, 0, 0, -H / B.H, AW, AH) : q.setTransform(AW / UT, 0, 0, -H / B.H, 0, H); }
    const a = ux(1.275) - .02;
    part([[a - .55, .30], [UT + .1, .30], [UT + .1, .92], [a - .55, .92]], TEAL, .001); part([[-.1, .62], [a - .54, .62], [a - .54, .92], [-.1, .92]], TEAL, .001); part([[-.1, .92], [UT + .1, .92], [UT + .1, .962], [-.1, .962]], LINE, .001);
    for (let i = 0; i < 9; i++) seam([[uz(4.4 - i * 1.32), .34], [uz(4.4 - i * 1.32), .92]], .010); seam([[uz(5.2), .60], [uz(-6.0), .60]], .008);
    for (const c of B.zw) { g.beginPath(); g.arc(uz(c), B.r, B.ra + .03, 0, 7); g.strokeStyle = '#101112'; g.lineWidth = .06; g.stroke(); m.beginPath(); m.arc(uz(c), B.r, B.ra + .03, 0, 7); m.strokeStyle = '#000'; m.lineWidth = .06; m.stroke(); }
    // window band
    part([[ux(1.2), 1.08], [uz(-5.62), 1.08], [uz(-5.62), 2.52], [ux(1.2), 2.52]], INK, .04); const W = []; for (let z = 5.02, w = 1.10; z > -5.4; z -= w + .10, w = 1.38) { const e = Math.max(z - w, -5.5); if (z - e > .5) W.push([z, e]); }
    const doors = right ? [[5.10, 3.98], [.56, -.80]] : []; for (const [z, e] of W) { if (doors.some(([p, q]) => z > q - .04 && e < p + .04)) continue; part(box(uz(z), 1.15, uz(e), 2.46), GLASS, .06); part(box(uz(z) - .01, 2.10, uz(e) + .01, 2.135), INK, .001); }
    if (right) for (const [z, e] of [[3.86, 3.62], [3.52, .70], [-.92, -2.28], [-2.38, -3.76], [-3.86, -5.24]]) { if (z - e > 1.6) { const c = (z + e) / 2; for (const [p, q] of [[z, c + .05], [c - .05, e]]) { part(box(uz(p), 1.15, uz(q), 2.46), GLASS, .06); part(box(uz(p) - .01, 2.10, uz(q) + .01, 2.135), INK, .001); } } else part(box(uz(z), 1.15, uz(e), 2.46), GLASS, .05); }
    for (const [z, e] of doors) { part(box(uz(z), .36, uz(e), 2.52), '#0c0d0e', .02); const c = (z + e) / 2; for (const [p, q] of [[z - .06, c + .035], [c - .035, e + .06]]) { part(box(uz(p), .50, uz(q), 2.42), GLASS, .05); part([[uz(lerp(p, q, .2)), 1.10], [uz(lerp(p, q, .8)), 1.10], [uz(lerp(p, q, .8)), 1.135], [uz(lerp(p, q, .2)), 1.135]], '#caa52a', .004); } }
    // front
    part([[-.1, .28], [a - .10, .28], [a - .10, .56], [-.1, .58]], '#121314', .03); part([[-.1, 1.00], [ux(1.24), 1.00], [ux(1.262), 2.52], [-.1, 2.52]], INK, .05); part([[-.1, 1.05], [ux(1.17), 1.07], [ux(1.20), 2.46], [-.1, 2.46]], GLASS, .06); part(box(-.1, 2.52, ux(1.16), 2.86), '#0a0b0c', .03); part(box(-.02, 1.0, .018, 2.52), INK, .001);
    lamp([[ux(.66), .655], [ux(1.10), .655], [ux(1.16), .84], [ux(.70), .86]], { rad: .05, eyes: [[ux(.80), .755, .062], [ux(.97), .755, .062]], drl: [[[ux(.69), .675], [ux(1.10), .675]]], amber: box(ux(1.075), .70, ux(1.13), .82) }); mesh([[-.1, .66], [ux(.44), .66], [ux(.50), .82], [-.1, .84]], { bars: 3, rad: .03 });
    // back
    part([[ur(1.24), .28], [UT + .1, .28], [UT + .1, .56], [ur(1.24), .56]], '#121314', .02); mesh([[ur(.82), 1.10], [UT + .1, 1.10], [UT + .1, 1.86], [ur(.82), 1.86]], { bars: 10, rad: .03, col: '#24272a', w: .03 }); seam([[ur(.98), .62], [ur(.98), 2.34], [UT + .1, 2.34]], .012);
    rearLamp([[ur(1.20), .98], [ur(1.06), .98], [ur(1.06), 1.72], [ur(1.20), 1.72]].reverse(), { rad: .03, led: [[[ur(1.13), 1.44], [ur(1.13), 1.67]]], lw: .09, amber: box(ur(1.18), 1.20, ur(1.08), 1.36), white: box(ur(1.18), 1.03, ur(1.08), 1.16) }); part(box(ur(.42), 2.40, UT + .1, 2.44), RED, .004); part([[ur(.98), 1.92], [UT + .1, 1.92], [UT + .1, 2.28], [ur(.98), 2.28]], '#101820', .02);
    for (const q of [g, m]) q.restore();
  }
  return done();
}
