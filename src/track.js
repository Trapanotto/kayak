// The course: one continuous drainage ditch, described in track space.
//   s = metres down the ditch, u = metres right of the channel centre.
// Every system (terrain mesh, foliage, physics, light probes) reads the same functions.
import { clamp, lerp, smooth, noise, fbm } from './util.js';

export const LEN = 1180, DS = 0.5, SEA = 0, LIP = 1.35;
const N = Math.ceil((LEN + 60) / DS) + 2, S0 = -30, M = N + Math.ceil(-S0 / DS);
export const S_MIN = S0;

// keyframes: [s, value] eased between
const key = (ks) => (s) => { if (s <= ks[0][0]) return ks[0][1]; for (let i = 1; i < ks.length; i++) if (s < ks[i][0]) return lerp(ks[i - 1][1], ks[i][1], smooth(ks[i - 1][0], ks[i][0], s)); return ks[ks.length - 1][1]; };

const slopeK = key([[-30, .05], [0, .09], [18, .2], [70, .21], [170, .165], [260, .135], [330, .15], [430, .17], [500, .125], [560, .13], [620, .165], [760, .155], [860, .15], [960, .14], [1090, .15], [1150, .165], [1180, .12]]);
// bends: [centre s, half length, total angle deg] (+ = right)
const bends = [[42, 26, 9], [100, 34, -20], [215, 42, 24], [345, 30, -20], [408, 34, 26], [590, 34, 38], [662, 38, -62], [738, 36, 48], [845, 34, -22], [915, 30, 12]];
// concrete drop sills: [s, height, ramp length]
export const sills = [[152, .35, 1.6], [452, .7, 2.0], [566, .5, 1.6], [806, .95, 2.4], [884, .5, 1.6], [1012, .45, 1.6]];

const P = {
  cw:  key([[0, .66], [260, .72], [470, .68], [560, .80], [800, .74], [1000, .70], [1140, .82], [1180, 1.2]]),       // water channel half width
  cd:  key([[0, .12], [120, .11], [300, .09], [480, .08], [560, .07], [800, .08], [1180, .06]]),                          // channel recess
  l1:  key([[0, .30], [60, .34], [250, .38], [330, .42], [480, .34], [560, .36], [660, .46], [800, .38], [950, .36], [1120, .36], [1165, .28], [1180, .2]]),  // lower bank slope L
  r1:  key([[0, .22], [60, .36], [250, .36], [330, .44], [480, .34], [560, .40], [600, .42], [660, .44], [800, .4], [950, .37], [1120, .36], [1165, .28], [1180, .2]]),
  lw:  key([[0, 5.5], [60, 4.2], [250, 4.6], [330, 3.6], [470, 3.4], [500, 3.3], [560, 4.6], [660, 5.6], [800, 4.8], [900, 5.2], [1040, 6], [1150, 7], [1180, 8.2]]), // lower bank width L
  rw:  key([[0, 4.6], [60, 4.6], [250, 4.4], [330, 3.5], [470, 3.4], [500, 3.3], [560, 5.0], [660, 5.4], [740, 5.4], [800, 5], [900, 5.4], [1040, 6], [1150, 7], [1180, 8.2]]),
  l2:  key([[0, .7], [60, .85], [250, 1.1], [330, 1.05], [460, 1.1], [486, 6], [556, 6], [580, 1.2], [700, .95], [800, 1.1], [950, 1.2], [1040, 1.0], [1130, 1.6], [1152, 5], [1180, 6]]),   // upper bank slope L
  r2:  key([[-30, 5.5], [34, 5.5], [58, 1.1], [250, 1.0], [330, 1.15], [460, 1.1], [486, 6], [556, 6], [585, 1.0], [690, 1.3], [800, 1.0], [890, 1.1], [905, 5], [948, 5], [965, 1.1], [1040, 1.05], [1130, 1.6], [1152, 5], [1180, 6]]),
  lh:  key([[0, 5], [60, 5.5], [250, 6], [330, 5], [480, 5.6], [560, 5.6], [660, 5.5], [800, 6], [950, 6.2], [1120, 5.6], [1150, 4.2], [1180, 3.4]]),             // rise of upper bank L
  rh:  key([[0, 5.2], [40, 5.2], [60, 5.5], [250, 6], [330, 5], [480, 5.6], [560, 5.6], [660, 6], [800, 5.6], [900, 6], [950, 6], [1120, 5.6], [1150, 4.2], [1180, 3.4]]),
  // surface dressing 0..1
  ivL: key([[0, .75], [30, .85], [70, 1], [235, .95], [262, .35], [320, .5], [345, 1], [462, 1], [484, .25], [560, .12], [600, .5], [700, .55], [790, .4], [830, .6], [940, .5], [1000, .55], [1100, .4], [1180, .12]]),
  ivR: key([[0, .12], [45, .12], [80, .35], [150, .45], [200, .7], [262, .35], [330, .85], [462, 1], [484, .2], [560, .3], [620, .8], [700, .5], [790, .6], [880, .55], [905, .25], [960, .7], [1060, .75], [1130, .5], [1180, .15]]),
  liL: key([[0, .2], [60, .2], [200, .3], [260, .6], [330, .3], [470, .3], [560, .2], [640, .35], [800, .75], [930, .75], [1000, .45], [1100, .3], [1180, .1]]),    // leaf litter
  liR: key([[0, .5], [50, .9], [190, .9], [260, .5], [330, .2], [560, .15], [700, .45], [800, .55], [930, .35], [1040, .5], [1100, .6], [1180, .15]]),
  mo:  key([[0, .35], [80, .5], [230, .8], [330, .85], [470, .8], [520, .55], [560, .35], [700, .45], [820, .8], [950, .55], [1100, .4], [1165, .5], [1180, 1]]),       // moss
};
const names = Object.keys(P);

const T = { x: new Float64Array(M), z: new Float64Array(M), y: new Float64Array(M), h: new Float64Array(M), k: new Float64Array(M) };
for (const n of names) T[n] = new Float32Array(M);
{
  const curv = (s) => { let k = 0; for (const [c, w, a] of bends) { const t = (s - c) / w; if (Math.abs(t) < 1) k += a * Math.PI / 180 / (2 * w) * (1 + Math.cos(Math.PI * t)); } return k; };
  let x = 0, z = 0, h = 0, y = 0;
  for (let i = 0; i < M; i++) {
    const s = S0 + i * DS; const k = curv(s);
    T.x[i] = x; T.z[i] = z; T.h[i] = h; T.k[i] = k; T.y[i] = y;
    h += k * DS; x += Math.sin(h) * DS; z -= Math.cos(h) * DS;
    y -= s < LEN ? slopeK(s) * DS : 0;
    for (const n of names) T[n][i] = P[n](s);
  }
  // smooth waviness of old concrete, sill drops, then shift so the lip sits LIP above the sea
  for (let i = 0; i < M; i++) { const s = S0 + i * DS; for (const [a, d, l] of sills) T.y[i] -= d * smooth(a, a + l, s); }
  const e = T.y[Math.round((LEN - S0) / DS)];
  for (let i = 0; i < M; i++) T.y[i] += LIP - e;
}
const at = (a, s) => { const f = clamp((s - S0) / DS, 0, M - 1.001), i = f | 0; return a[i] + (a[i + 1] - a[i]) * (f - i); };
export const param = (n, s) => at(T[n], s);
export const heading = (s) => at(T.h, s);
export const curvature = (s) => at(T.k, s);
export const floorY = (s) => { // finer than the table around sills
  return at(T.y, s);
};
export const centre = (s, o = {}) => { o.x = at(T.x, s); o.z = at(T.z, s); o.h = at(T.h, s); o.y = at(T.y, s); return o; };

// softplus-like bend with radius r
const bend = (x, r) => x <= -r ? 0 : x >= r ? x : (x + r) * (x + r) / (4 * r);

// cross-section, height above channel datum. detail=false → the smooth design surface
export function profile(s, u, detail = true) {
  const L = u < 0, a = Math.abs(u);
  const cw = at(T.cw, s), cd = at(T.cd, s), s1 = at(L ? T.l1 : T.r1, s), w1 = at(L ? T.lw : T.rw, s), s2 = at(L ? T.l2 : T.r2, s), H = at(L ? T.lh : T.rh, s);
  const x = a - cw;
  let h = -cd * (1 - smooth(-.26, .22, x)) + Math.min(a / cw, 1) ** 2 * .03;
  if (x > 0) h += s1 * .72 * bend(x, .5) + s1 * .28 * x * x / Math.max(w1, 1);          // slightly dished slab
  const run = H / s2, b = Math.min(.7, run * .45);
  h += (s2 - s1) * bend(x - w1, b) - (s2 - .05) * bend(x - w1 - run, Math.max(b, .25));
  if (detail) {
    const o = L ? 91.7 : 13.3, slab = clamp(x / .4);
    if (x > 0) {
      h += slab * (noise(s * .23 + o, a * .5) - .5) * .06 + slab * (noise(s * .9 + o, a * 1.4 + 5) - .5) * .02;
      const j = Math.floor(s / 4.2); h += slab * (noise(j * 7.3 + o, 3.1) - .5) * .022;              // heaved slabs
      const wild = smooth(w1 * .45, w1 * 1.1, x) * (s2 > 3.2 ? .25 : 1);
      h += wild * (fbm(s * .35 + o, a * .45, 4) - .42) * .7;                                          // soil and litter mounds
      if (x > w1 + run) h += (fbm(s * .11 + o, a * .13, 4) - .45) * 1.6 * smooth(0, 5, x - w1 - run);
    } else h += (noise(s * .7, u * 1.6 + 40) - .5) * .03 + (noise(s * 2.1, u * 3 + 11) - .5) * .012;
  }
  if (s > 1120 && a > cw + w1 + run + .8) h = lerp(h, coastY(s, u) - at(T.y, s), smooth(1120, 1150, s) * smooth(.8, 2.5, a - cw - w1 - run));
  return h;
}
// shoreline: land height near the sea in absolute metres (f = metres past the ditch mouth)
export const shoreWob = (u) => (fbm(u * .035 + 3, 1.5, 3) - .5) * 14 * smooth(16, 40, Math.abs(u)) - 1.5;
export function coastY(s, u) { const f = s - LEN - shoreWob(u); const land = 4.6 + Math.max(0, -f - 8) * .10 + (fbm(s * .06, u * .06 + 9, 4) - .5) * 2.4 * smooth(10, 20, Math.abs(u)) + smooth(30, 160, -f) * 8; return lerp(land, -3, smooth(-9, 3, f)); }
export const height = (s, u) => at(T.y, s) + profile(s, u);

// where the lower slab ends / upper bank tops out, on side sgn
export const edges = (s, sgn) => { const L = sgn < 0, cw = at(T.cw, s), w1 = at(L ? T.lw : T.rw, s), s2 = at(L ? T.l2 : T.r2, s), H = at(L ? T.lh : T.rh, s); return { cw, toe: cw + w1, top: cw + w1 + H / s2, steep: s2 > 3.2, H, s2 }; };

// surface dressing masks at (s,u): ivy, litter, moss
export function dress(s, u, o = {}) {
  const L = u < 0, a = Math.abs(u), e = edges(s, u), x = a - e.cw, t = x / Math.max(e.toe - e.cw, .1), off = L ? 50 : 0;
  const n1 = fbm(s * .13 + off, a * .32, 3), n2 = fbm(s * .4 + off + 9, a * .8, 3);
  const iv = at(L ? T.ivL : T.ivR, s), li = at(L ? T.liL : T.liR, s), mo = at(T.mo, s);
  // ivy creeps down from the top; how far depends on iv
  const front = lerp(1.35, .12, iv) + (n1 - .5) * 1.5 + (n2 - .5) * .5;
  o.ivy = x <= .12 ? 0 : smooth(front - .10, front + .12, t) * (iv > .02 ? 1 : 0);
  if (a > e.top + .5) o.ivy *= .75;
  if (e.steep && x > e.toe - e.cw - .1 && a < e.top + .3) { const hang = fbm(s * .22 + off, 7.7, 3); o.ivy = smooth(.62, .7, hang + iv * .22 + (n2 - .5) * .25); }
  o.lit = x <= 0 ? 0 : clamp(smooth(.95 - li, 1.25 - li, t * .55 + n1 * .75 + (n2 - .5) * .5));
  o.moss = x <= -.15 ? smooth(.55, .9, mo) * .3 : clamp(mo * .52 - .24 - smooth(.0, .9, t) * .5 + (n1 - .5) * 1.25 + (n2 - .5) * .9 + 1.05 * smooth((.55 + (n2 - .5) * .8) * (.25 + 1.9 * smooth(.32, .68, fbm(s * .16 + off, 2.7, 3))), .02, x));
  o.wet = s > 560 && s < 774 ? seep(s, u) : 0; if (o.wet > 0) { const k = 1 - o.wet; o.ivy *= k; o.lit *= k; o.moss *= k; }
  return o;
}

// world <-> track
export function toWorld(s, u, o = {}) { const c = centre(s); o.x = c.x + Math.cos(c.h) * u; o.z = c.z + Math.sin(c.h) * u; o.y = c.y; o.h = c.h; return o; }
export function project(x, z, s) {
  let u = 0;
  for (let i = 0; i < 4; i++) { const c = centre(s), dx = x - c.x, dz = z - c.z; const f = dx * Math.sin(c.h) - dz * Math.cos(c.h); u = dx * Math.cos(c.h) + dz * Math.sin(c.h); s = clamp(s + f / Math.max(.35, 1 - at(T.k, s) * u), S0, LEN + 59); }
  return { s, u };
}
export function project0(x, z) { let b = 1e9, bs = 0; for (let i = 0; i < M; i += 8) { const d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (d < b) { b = d; bs = S0 + i * DS; } } return project(x, z, bs); }
export const bridges = [
  { s: 268, w: 9, y: 6.6, kind: 'road' }, { s: 292, w: 6, y: 6.2, kind: 'rail' },
  { s: 700, w: 5, y: 7.2, kind: 'foot' },
  { s: 978, w: 7, y: 7.0, kind: 'road' }, { s: 1062, w: 5, y: 6.6, kind: 'rail' }, { s: 1132, w: 8, y: 7.2, kind: 'road' },
];
export const tunnel = { a: 506, b: 544, y: 5.0 };

// Things that end runs. u placement leaves a rideable line every time; r = collision radius.
export const obstacles = [
  { s: 128, u: 2.6, kind: 'log', len: 3.2, yaw: 1.1, r: .13 }, { s: 176, u: -1.7, kind: 'rock', r: .36 }, { s: 214, u: 1.9, kind: 'log', len: 3.4, yaw: .5, r: .12 }, { s: 244, u: -.6, kind: 'rock', r: .26 },
  { s: 318, u: .35, kind: 'rock', r: .28 }, { s: 366, u: -1.8, kind: 'log', len: 3.2, yaw: -.7, r: .15 }, { s: 402, u: 1.7, kind: 'rock', r: .42 }, { s: 478, u: -.4, kind: 'rock', r: .27 },
  { s: 520, u: .8, kind: 'rock', r: .28 }, { s: 536, u: -1.7, kind: 'rock', r: .34 },
  { s: 604, u: .3, kind: 'log', len: 2.6, yaw: 1.2, r: .13 }, { s: 640, u: -1.5, kind: 'rock', r: .45 }, { s: 676, u: 3.05, kind: 'rock', r: .38 }, { s: 722, u: 1.8, kind: 'log', len: 3.6, yaw: .8, r: .16 }, { s: 794, u: .5, kind: 'rock', r: .28 },
  { s: 838, u: 1.2, kind: 'rock', r: .4 }, { s: 862, u: -2.1, kind: 'log', len: 3.8, yaw: -.6, r: .16 }, { s: 926, u: .5, kind: 'rock', r: .3 }, { s: 966, u: -.45, kind: 'rock', r: .3 },
  { s: 1028, u: 1.6, kind: 'log', len: 3.4, yaw: .7, r: .15 }, { s: 1052, u: .5, kind: 'rock', r: .27 }, { s: 1096, u: -.5, kind: 'rock', r: .28 },
];
// Water seeping down the outer wall of the three big bends. Ride it like a berm: slicker than anything else, but narrow and close to the rocks.
export const seeps = [{ a: 560, b: 632, u: -1.3 }, { a: 628, b: 700, u: 1.35 }, { a: 702, b: 774, u: -1.35 }];
export function seep(s, u) { let w = 0; for (const q of seeps) if (s > q.a && s < q.b) w = Math.max(w, smooth(q.a, q.a + 10, s) * smooth(q.b, q.b - 10, s) * smooth(.95, .6, Math.abs(u - q.u))); return w; }
export const splits = [268, 506, 700, 978];
