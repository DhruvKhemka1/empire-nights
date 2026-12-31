// The front steps of a brownstone, up to the parlour floor: treads, cheek walls and iron railings.
import { Kit } from './build.js';

/** Colour of the steps by what the house is made of: smooth brownstone, cut stone, brick or unknown. */
export const STEP = [[.150, .082, .058], [.36, .34, .30], [.21, .185, .165]];
const RISE = .18, RUN = .29, HALF = .62;

/** n steps up. The door is at z = 0, the street is +z, the ground is y = 0. */
export function stoopModel(n) {
  const K = new Kit(), top = n * RISE, deep = n * RUN + .35, stone = (k = 1) => K.paint(0xffffff, .88, 0, 0, 1), iron = () => K.paint(0x0c0d0e, .5, .5);
  for (let i = 0; i < n; i++) { const y = (i + 1) * RISE, z1 = deep - i * RUN; stone().box(HALF * 2, RISE, z1 - .02, 0, y - RISE, (z1 - .02) / 2); K.paint(0xffffff, .8, 0, 0, 1).box(HALF * 2 + .05, .045, RUN + .03, 0, y - .044, z1 - RUN / 2 + .015); }
  for (const s of [1, -1]) {
    if (n > 4) { for (let i = 0; i < n; i += 1) { const z1 = deep - i * RUN; stone().box(.20, (i + 1) * RISE + .16 - i * RISE, RUN + .02, s * (HALF + .10), i * RISE, z1 - RUN / 2); if (i) stone().box(.20, i * RISE, RUN + .01, s * (HALF + .10), 0, z1 - RUN / 2); } stone().box(.24, 1.18, .24, s * (HALF + .10), 0, deep + .10); K.box(.32, .10, .32, s * (HALF + .10), 1.18, deep + .10); }
    const x = s * (HALF + (n > 4 ? .10 : -.02)), y0 = n > 4 ? .22 : 0, H = n > 4 ? .82 : .88, z0 = deep - .05, z1 = .12, at = (t) => [z0 + (z1 - z0) * t, y0 + top * Math.min(1, t * 1.10)], m = Math.round((z0 - z1) / .145);
    iron(); for (let i = 0; i <= m; i++) { const [z, y] = at(i / m); K.box(.018, H, .018, x, y, z); } const a = at(0), b = at(1 / 1.10), c = at(1); for (const h of [H, .10]) { K.bar(x, a[1] + h, a[0], x, b[1] + h, b[0], h > .5 ? .026 : .013, 6); K.bar(x, b[1] + h, b[0], x, c[1] + h, c[0], h > .5 ? .026 : .013, 6); }
    K.box(.05, H + .16, .05, x, a[1], a[0]); K.sphere(.045, x, a[1] + H + .20, a[0], 8, 6);
  }
  return K;
}

/** 1.2 m of the low iron fence in front of an old house: spear-headed bars on a stone kerb. */
export function fenceModel() {
  const K = new Kit(); K.paint(0x6d675d, .9).box(1.2, .13, .16); K.paint(0x0c0d0e, .5, .5).box(1.2, .035, .028, 0, .27, 0).box(1.2, .035, .028, 0, .82, 0);
  for (let i = 0; i < 9; i++) { const x = -.6 + (i + .5) * 1.2 / 9; K.box(.017, .84, .017, x, .13, 0); K.cyl(.020, .001, .09, 4, x, .96, 0, false); } K.box(.05, 1.0, .05, -.6, .06, 0); K.sphere(.035, -.6, 1.09, 0, 7, 5); return K;
}
