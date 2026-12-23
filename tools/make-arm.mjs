// Sculpts an arm + fist (gripping a shaft along X) as a signed distance field and meshes it with surface nets.
// Pose: wrist at origin, hand towards -Z, forearm +Z to the elbow (.255), upper arm to .55. Back of hand is +Y. Thumb side = -X (left arm; mirrored for right).
import fs from 'fs';
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const cap = (p, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2]; const t = Math.min(1, Math.max(0, (x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz))); return Math.hypot(x - bx * t, y - by * t, z - bz * t) - (ra + (rb - ra) * t); };
const ell = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2]; const k = Math.hypot(x, y, z), g = Math.hypot(x / r[0], y / r[1], z / r[2]); return g > 0 ? k * (k - 1) / g : -Math.min(...r); };
const F = [[-.034, .0112, .000], [-.0115, .0116, .006], [.011, .0111, .002], [.0325, .0098, -.007]];
function hand(p) {
  let d = ell(p, [0, .0055, -.040], [.0415, .0185, .050]); d = smin(d, ell(p, [-.022, -.004, -.026], [.022, .02, .034]), .012); d = smin(d, ell(p, [.026, -.004, -.03], [.015, .017, .032]), .012);
  for (const [x, r, k] of F) { const K = [x, .0195 + k * .7, -.083 - k * .9], P = [x * .97, .0035 + k * .5, -.1125 - k * .5], D = [x * .93, -.0265, -.100], T = [x * .90, -.031, -.074];
    d = smin(d, cap(p, [x * .55, .0135, -.012], K, .006, .0082), .010); let f = cap(p, K, P, r * 1.06, r * .98); f = smin(f, ell(p, K, [r * 1.15, r * 1.12, r * 1.25]), .006); f = smin(f, ell(p, P, [r * 1.04, r * 1.05, r * 1.1]), .004); f = smin(f, cap(p, P, D, r * .97, r * .88), .004); f = smin(f, cap(p, D, T, r * .9, r * .8), .004); d = smin(d, f, .0055); }
  let t = cap(p, [-.024, -.007, -.012], [-.040, -.014, -.048], .0150, .0118); t = smin(t, cap(p, [-.040, -.014, -.048], [-.038, -.030, -.076], .0114, .0100), .006); t = smin(t, cap(p, [-.038, -.030, -.076], [-.016, -.040, -.096], .0098, .0082), .005); d = smin(d, t, .012);
  return d;
}
const ring = (z, zs) => { for (let i = 1; i < zs.length; i++) if (z < zs[i][0]) { const a = zs[i - 1], b = zs[i]; let t = (z - a[0]) / (b[0] - a[0]); t = t * t * (3 - 2 * t); return a.map((v, j) => v + (b[j] - v) * t); } return zs[zs.length - 1]; };
const R = [[-.02, .027, .0165, 0, .002], [.0, .0265, .0185, 0, .001], [.03, .0268, .0198, 0, 0], [.09, .0282, .0225, 0, 0], [.17, .0325, .0278, 0, 0], [.255, .0350, .0330, 0, 0], [.33, .0375, .0375, 0, 0], [.40, .0420, .044, 0, 0], [.46, .049, .055, 0, 0], [.55, .056, .060, 0, 0]];
function sdf(p) {
  const z = Math.min(.55, Math.max(-.02, p[2])), q = ring(z, R); const x = (p[0] - q[3]) / q[1], y = (p[1] - q[4]) / q[2]; const n = 2.2, k = (Math.abs(x) ** n + Math.abs(y) ** n) ** (1 / n); let a = (k - 1) * Math.min(q[1], q[2]); const e = Math.max(-.02 - p[2], p[2] - .55); if (e > 0) a = Math.hypot(Math.max(a, 0), e) + Math.min(a, 0) * .0;
  a = smin(a, ell(p, [.022, .008, .006], [.0085, .0085, .011]), .010); // ulna head
  a = smin(a, cap(p, [-.012, .017, .02], [-.016, .012, .24], .0035, .010), .03); a = smin(a, cap(p, [.012, .014, .03], [.016, .007, .25], .004, .010), .03); // extensor muscles
  return smin(a, hand(p), .016);
}
// surface nets
const h = .0021, o = [-.066, -.066, -.135], n = [Math.ceil(.132 / h), Math.ceil(.132 / h), Math.ceil(.70 / h)]; const g = new Float32Array(n[0] * n[1] * n[2]), I = (x, y, z) => x + n[0] * (y + n[1] * z);
for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) g[I(x, y, z)] = sdf([o[0] + x * h, o[1] + y * h, o[2] + z * h]);
const id = new Int32Array(g.length).fill(-1), P = [], T = [];
for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) { let c = 0, s = [0, 0, 0], m = 0; const v = []; for (let k = 0; k < 8; k++) { v[k] = g[I(x + (k & 1), y + (k >> 1 & 1), z + (k >> 2))]; if (v[k] < 0) m++; } if (m === 0 || m === 8) continue; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const q = a | b; if ((v[a] < 0) !== (v[q] < 0)) { const t = v[a] / (v[a] - v[q]); s[0] += (a & 1) + (b === 1 ? t : 0); s[1] += (a >> 1 & 1) + (b === 2 ? t : 0); s[2] += (a >> 2) + (b === 4 ? t : 0); c++; } } id[I(x, y, z)] = P.length / 3; P.push(o[0] + (x + s[0] / c) * h, o[1] + (y + s[1] / c) * h, o[2] + (z + s[2] / c) * h); }
for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) { const a = g[I(x, y, z)] < 0; const Q = (p, q, r, s, f) => { if (p < 0 || q < 0 || r < 0 || s < 0) return; f ? T.push(p, q, r, p, r, s) : T.push(p, r, q, p, s, r); };
  if (a !== g[I(x + 1, y, z)] < 0) Q(id[I(x, y - 1, z - 1)], id[I(x, y, z - 1)], id[I(x, y, z)], id[I(x, y - 1, z)], a); if (a !== g[I(x, y + 1, z)] < 0) Q(id[I(x - 1, y, z - 1)], id[I(x - 1, y, z)], id[I(x, y, z)], id[I(x, y, z - 1)], a); if (a !== g[I(x, y, z + 1)] < 0) Q(id[I(x - 1, y - 1, z)], id[I(x, y - 1, z)], id[I(x, y, z)], id[I(x - 1, y, z)], a); }
const nv = P.length / 3, out = new Float32Array(nv * 7); const e = .0008; for (let i = 0; i < nv; i++) { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; const G = [0, 1, 2].map(k => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return sdf(a) - sdf(b); }), l = Math.hypot(...G) || 1; let ao = 0; for (const q of [.004, .009, .018]) ao += Math.max(0, q - sdf(p.map((v, k) => v + G[k] / l * q))) / q; out.set([...p, ...G.map(v => v / l), Math.max(0, 1 - ao * .55)], i * 7); }
const hd = new Uint32Array([nv, T.length]); fs.writeFileSync('assets/arm.bin', Buffer.concat([Buffer.from(hd.buffer), Buffer.from(out.buffer), Buffer.from(new Uint32Array(T).buffer)])); console.log('verts', nv, 'tris', T.length / 3);
