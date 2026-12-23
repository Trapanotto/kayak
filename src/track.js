// The course: one continuous drainage ditch, described in track space.
//   s = metres down the ditch, u = metres right of the channel centre.
// Every system (terrain mesh, foliage, physics, light probes) reads the same functions.
import { clamp, lerp, smooth, noise, fbm } from './util.js';

// The put-in ledge is at ORG and the sea at LEN: a 700 m ride that gets steeper, faster and bumpier all the way down.
export const ORG = 480, LEN = 1180, DS = 0.5, SEA = 0, LIP = 2.1;
const S0 = ORG - 30, M = Math.ceil((LEN + 60 - S0) / DS) + 2;
export const S_MIN = S0;

// keyframes: [s, value] eased between
const key = (ks) => (s) => { if (s <= ks[0][0]) return ks[0][1]; for (let i = 1; i < ks.length; i++) if (s < ks[i][0]) return lerp(ks[i - 1][1], ks[i][1], smooth(ks[i - 1][0], ks[i][0], s)); return ks[ks.length - 1][1]; };

const slopeK = key([[450, .05], [480, .09], [494, .27], [560, .28], [600, .265], [690, .25], [770, .25], [800, .225], [850, .23], [930, .235], [1010, .245], [1090, .25], [1150, .255], [1168, .17], [1180, .10]]);
// bends: [centre s, half length, total angle deg] (+ = right)
const bends = [[522, 26, 9], [566, 26, -15], [618, 32, 44], [682, 36, -72], [748, 34, 56], [872, 32, -36], [926, 26, 24]];
// launches: the slab kicks up, then drops away. [s of the edge, drop below the old line, ramp length, kick height]
export const sills = [[652, .45, 1.6, .16], [836, .9, 2.0, .34], [968, 1.0, 2.2, .40], [1044, 1.1, 2.2, .48], [1122, 1.25, 2.4, .56]];

const P = {
  cw:  key([[480, .66], [600, .74], [770, .70], [790, .66], [830, .70], [960, .76], [1100, .80], [1150, .84], [1180, 1.2]]),   // water channel half width
  cd:  key([[480, .12], [560, .10], [700, .07], [790, .08], [900, .07], [1180, .06]]),                                         // channel recess
  // lower bank slope and width. The outer side of each bend is dished up into a wall you can ride
  l1:  key([[480, .30], [530, .34], [575, .38], [604, .58], [636, .58], [660, .42], [712, .42], [732, .60], [764, .60], [784, .36], [830, .36], [860, .42], [900, .44], [916, .54], [938, .50], [970, .38], [1120, .36], [1165, .28], [1180, .2]]),
  r1:  key([[480, .22], [540, .36], [580, .38], [640, .40], [662, .62], [704, .64], [724, .42], [784, .36], [830, .36], [856, .56], [890, .56], [910, .40], [970, .38], [1120, .36], [1165, .28], [1180, .2]]),
  lw:  key([[480, 5.5], [540, 4.2], [600, 5.4], [640, 5.4], [690, 4.6], [735, 5.6], [765, 5.2], [788, 3.3], [830, 3.3], [856, 4.6], [920, 5.4], [1000, 5.4], [1090, 4.8], [1150, 6.6], [1180, 8.2]]),
  rw:  key([[480, 4.6], [540, 4.6], [600, 4.6], [660, 5.6], [705, 5.6], [740, 4.8], [765, 4.8], [788, 3.3], [830, 3.3], [856, 5.4], [890, 5.4], [1000, 5.2], [1090, 4.8], [1150, 6.6], [1180, 8.2]]),
  l2:  key([[480, .7], [540, .9], [600, 1.05], [690, 1.0], [765, 1.05], [780, 6], [834, 6], [852, 1.1], [950, 1.1], [1040, 1.0], [1130, 1.6], [1152, 5], [1180, 6]]),        // upper bank slope
  r2:  key([[450, 5.5], [514, 5.5], [538, 1.1], [680, 1.05], [765, 1.1], [780, 6], [834, 6], [852, 1.0], [934, 1.1], [948, 5], [986, 5], [1002, 1.1], [1040, 1.05], [1130, 1.6], [1152, 5], [1180, 6]]),
  lh:  key([[480, 5], [540, 5.5], [680, 6], [765, 5.6], [836, 5.6], [950, 6.2], [1120, 5.6], [1150, 4.2], [1180, 3.4]]),                                                    // rise of upper bank
  rh:  key([[480, 5.2], [520, 5.2], [540, 5.5], [680, 6], [765, 5.6], [836, 5.6], [950, 6], [1120, 5.6], [1150, 4.2], [1180, 3.4]]),
  // surface dressing 0..1
  ivL: key([[480, .75], [510, .85], [545, 1], [585, .8], [606, .40], [640, .38], [672, .85], [712, .85], [732, .35], [764, .35], [780, .25], [832, .15], [862, .85], [900, .8], [922, .4], [1000, .6], [1100, .45], [1180, .12]]),
  ivR: key([[480, .12], [525, .12], [555, .45], [590, .85], [640, .9], [662, .35], [704, .35], [728, .85], [766, .7], [780, .2], [832, .25], [856, .4], [892, .4], [914, .85], [945, .3], [990, .3], [1010, .75], [1060, .75], [1130, .5], [1180, .15]]),
  liL: key([[480, .2], [540, .3], [600, .3], [690, .5], [760, .25], [790, .25], [840, .3], [890, .7], [960, .7], [1020, .45], [1100, .3], [1180, .1]]),   // leaf litter
  liR: key([[480, .5], [530, .9], [580, .8], [640, .45], [690, .25], [760, .45], [790, .2], [860, .3], [930, .45], [1040, .5], [1100, .6], [1180, .15]]),
  mo:  key([[480, .35], [560, .6], [690, .7], [770, .75], [800, .55], [840, .45], [900, .75], [960, .55], [1100, .4], [1165, .5], [1180, 1]]),              // moss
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
  for (let i = 0; i < M; i++) { const s = S0 + i * DS; for (const [a, d, l, k] of sills) T.y[i] += k * smooth(a - 6, a, s) ** 1.5 * (s <= a ? 1 : 0) + (s > a ? k : 0) - (d + k) * smooth(a, a + l, s); }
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

// all section values at s. Callers ask for the same few s over and over, so the last ones are kept
const SEC = ['cw', 'cd', 'l1', 'r1', 'lw', 'rw', 'l2', 'r2', 'lh', 'rh'].map(n => T[n]), ring = Array.from({ length: 8 }, () => ({ s: NaN, v: new Float64Array(10) })); let rp = 0;
function sec(s) { for (let i = 0; i < 8; i++) if (ring[i].s === s) return ring[i].v; const e = ring[rp = (rp + 1) & 7], f = clamp((s - S0) / DS, 0, M - 1.001), i = f | 0, t = f - i; e.s = s; for (let k = 0; k < 10; k++) { const a = SEC[k]; e.v[k] = a[i] + (a[i + 1] - a[i]) * t; } return e.v; }

// softplus-like bend with radius r
const bend = (x, r) => x <= -r ? 0 : x >= r ? x : (x + r) * (x + r) / (4 * r);

// cross-section, height above channel datum. detail=false → the smooth design surface
export function profile(s, u, detail = true) {
  const L = u < 0, a = Math.abs(u);
  const v = sec(s), q = L ? 0 : 1, cw = v[0], cd = v[1], s1 = v[2 + q], w1 = v[4 + q], s2 = v[6 + q], H = v[8 + q];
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
export const edges = (s, sgn) => { const v = sec(s), q = sgn < 0 ? 0 : 1, cw = v[0], w1 = v[4 + q], s2 = v[6 + q], H = v[8 + q]; return { cw, toe: cw + w1, top: cw + w1 + H / s2, steep: s2 > 3.2, H, s2 }; };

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
  o.wet = s > 586 && s < 782 ? seep(s, u) : 0; if (o.wet > 0) { const k = 1 - o.wet; o.ivy *= k; o.lit *= k; o.moss *= k; }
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
  { s: 578, w: 9, y: 6.6, kind: 'road' }, { s: 706, w: 5, y: 7.2, kind: 'foot' },
  { s: 940, w: 6, y: 6.6, kind: 'rail' }, { s: 1020, w: 7, y: 7.0, kind: 'road' }, { s: 1090, w: 5, y: 7.4, kind: 'foot' }, { s: 1142, w: 8, y: 7.2, kind: 'road' },
];
export const tunnel = { a: 788, b: 830, y: 5.0 };

// Things that end runs. u placement leaves a rideable line every time; r = collision radius.
export const obstacles = [
  { s: 546, u: 2.5, kind: 'log', len: 3.2, yaw: 1.1, r: .13 }, { s: 588, u: .72, kind: 'rock', r: .28 }, { s: 596, u: 2.4, kind: 'rock', r: .4 },
  { s: 622, u: .7, kind: 'log', len: 2.4, yaw: 1.2, r: .13 }, { s: 640, u: 2.2, kind: 'rock', r: .4 }, { s: 684, u: -1.1, kind: 'log', len: 2.8, yaw: -.9, r: .15 },
  { s: 722, u: -.45, kind: 'rock', r: .28 }, { s: 750, u: 1.2, kind: 'rock', r: .38 }, { s: 806, u: .55, kind: 'rock', r: .28 },
  { s: 872, u: -1.3, kind: 'log', len: 3.2, yaw: -.7, r: .15 }, { s: 902, u: .45, kind: 'rock', r: .28 }, { s: 928, u: 1.9, kind: 'rock', r: .4 },
  { s: 1014, u: -.76, kind: 'rock', r: .26 }, { s: 1034, u: 2.0, kind: 'log', len: 3.4, yaw: .7, r: .15 }, { s: 1086, u: 1.15, kind: 'rock', r: .3 }, { s: 1106, u: -2.0, kind: 'log', len: 3, yaw: -.6, r: .14 },
];
// Water seeping down the outer wall of the three big bends. Ride it like a berm: slicker than anything else, but narrow and close to the rocks.
export const seeps = [{ a: 588, b: 650, u: -1.7 }, { a: 654, b: 716, u: 1.9 }, { a: 720, b: 780, u: -1.8 }];
export function seep(s, u) { let w = 0; for (const q of seeps) if (s > q.a && s < q.b) w = Math.max(w, smooth(q.a, q.a + 10, s) * smooth(q.b, q.b - 10, s) * smooth(.95, .6, Math.abs(u - q.u))); return w; }
export const splits = [652, 788, 968];
