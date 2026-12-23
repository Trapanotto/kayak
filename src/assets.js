import * as THREE from 'three';
import { HDRLoader } from './../lib/addons/loaders/HDRLoader.js';
import { U } from './shade.js';
import { rng } from './util.js';
export const TEX = ['dirty_concrete', 'concrete_floor_worn_001', 'concrete_moss', 'brown_mud_leaves_01', 'forest_leaves_04', 'forrest_ground_01', 'mud_forest', 'bark_brown_02', 'ribbed_concrete_wall', 'concrete_wall_006', 'worn_mossy_plasterwall', 'concrete_layers_02', 'leaves_forest_ground'];
export const LEAF = ['017', '023', '024', '010', '019'];
const img = async (u) => createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
async function pixels(u, sz) { const b = await img(u); const c = new OffscreenCanvas(sz, sz), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0, sz, sz); return x.getImageData(0, 0, sz, sz).data; }
function arr(data, sz, n, srgb, aniso = 8) { const t = new THREE.DataArrayTexture(data, sz, sz, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; }

// composite scanned leaves into twig sprays → extra layers of the leaf atlas
function twig(A, Nm, sz, src, cells, seed, n, len) {
  const r = rng(seed), mk = (d) => { const c = new OffscreenCanvas(sz, sz); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d), sz, sz), 0, 0); return c; };
  // premask colour with opacity
  const a = new Uint8ClampedArray(A[src]), nn = Nm[src], op = new Uint8ClampedArray(A[src].length);
  for (let i = 0; i < a.length; i += 4) { const o = nn[i + 2]; a[i + 3] = o; op[i] = op[i + 1] = op[i + 2] = 255; op[i + 3] = o; }
  const ca = mk(a), co = mk(op);
  const out = new OffscreenCanvas(sz, sz), x = out.getContext('2d', { willReadFrequently: true }), oo = new OffscreenCanvas(sz, sz), y = oo.getContext('2d', { willReadFrequently: true });
  let mean = [0, 0, 0], w = 0; for (let i = 0; i < a.length; i += 64) if (a[i + 3] > 128) { mean[0] += a[i]; mean[1] += a[i + 1]; mean[2] += a[i + 2]; w++; } mean = mean.map(v => v / w | 0);
  x.fillStyle = `rgb(${mean})`; x.fillRect(0, 0, sz, sz); y.fillStyle = '#000'; y.fillRect(0, 0, sz, sz);
  const L = []; const stems = [[0.5, .99, -Math.PI / 2, .93, 1]]; for (let i = 0; i < 5; i++) { const t = .15 + i * .15; stems.push([.5 + (r() - .5) * .03, .99 - t * .93, -Math.PI / 2 + (i % 2 ? 1 : -1) * (.6 + r() * .4), .42 * (1 - t * .5), .6]); }
  for (const [sx, sy, an, l, th] of stems) { for (const [q, col] of [[x, '#3b3222'], [y, '#fff']]) { q.strokeStyle = col; q.lineWidth = sz * .006 * th + 1; q.beginPath(); q.moveTo(sx * sz, sy * sz); q.lineTo((sx + Math.cos(an) * l) * sz, (sy + Math.sin(an) * l) * sz); q.stroke(); }
    const m = Math.round(n * l); for (let i = 0; i < m; i++) { const t = (i + .5) / m; L.push([sx + Math.cos(an) * l * t, sy + Math.sin(an) * l * t, an + (i % 2 ? 1 : -1) * (1.0 - t * .5) + (r() - .5) * .5, r()]); } L.push([sx + Math.cos(an) * l, sy + Math.sin(an) * l, an, r()]); }
  for (const [px, py, an, q] of L) { const c = cells[Math.floor(q * cells.length)], s = len * (.75 + .5 * r()) * sz, w2 = s * (c[2] / c[3]); const sh = .62 + .5 * r();
    for (const [g, im] of [[x, ca], [y, co]]) { g.save(); g.translate(px * sz, py * sz); g.rotate(an + Math.PI / 2); g.scale(.75 + .3 * r(), 1); if (g === x) g.filter = `brightness(${sh})`; g.drawImage(im, c[0] * sz, c[1] * sz, c[2] * sz, c[3] * sz, -w2 / 2, -s, w2, s); g.restore(); } }
  const da = x.getImageData(0, 0, sz, sz).data, dm = y.getImageData(0, 0, sz, sz).data, dn = new Uint8ClampedArray(da.length);
  for (let j = 0; j < sz; j++) for (let i = 0; i < sz; i++) { const k = (j * sz + i) * 4, gl = da[k + 1], gx = da[(j * sz + Math.min(i + 2, sz - 1)) * 4 + 1] - gl, gy = da[(Math.min(j + 2, sz - 1) * sz + i) * 4 + 1] - gl; dn[k] = 128 - gx * 1.2; dn[k + 1] = 128 + gy * 1.2; dn[k + 2] = dm[k]; dn[k + 3] = 255; }
  return [da, dn];
}
export async function loadTextures(progress = () => {}) {
  const sz = 1024, tick = (p) => p.then(v => { progress(); return v; });
  const [ta, tn, th, la, ln] = await Promise.all([
    Promise.all(TEX.map(n => tick(pixels(`assets/tex/${n}.a.webp`, sz)))), Promise.all(TEX.map(n => pixels(`assets/tex/${n}.n.webp`, sz))), Promise.all(TEX.map(n => pixels(`assets/tex/${n}.h.jpg`, sz))),
    Promise.all(LEAF.map(n => tick(pixels(`assets/leaf/${n}.a.webp`, sz)))), Promise.all(LEAF.map(n => pixels(`assets/leaf/${n}.n.webp`, sz)))]);
  const S = sz * sz * 4, A = new Uint8Array(S * TEX.length), N = new Uint8Array(S * TEX.length);
  TEX.forEach((_, i) => { A.set(ta[i], S * i); N.set(tn[i], S * i); for (let k = 3; k < S; k += 4) { A[S * i + k] = th[i][k - 3]; N[S * i + k] = 255; } });
  U.uTexA.value = arr(A, sz, TEX.length, true); U.uTexN.value = arr(N, sz, TEX.length, false);
  const { CELLS } = await import('./leaves.js');
  const up = (c) => c.filter(q => q[4] === 0);
  const t1 = twig(la, ln, sz, 2, up(CELLS[2]), 5, 17, .2), t2 = twig(la, ln, sz, 3, up(CELLS[3]), 9, 12, .3);
  la.push(t1[0], t2[0]); ln.push(t1[1], t2[1]);
  const n = la.length, LA = new Uint8Array(S * n), LN = new Uint8Array(S * n);
  for (let i = 0; i < n; i++) { LA.set(la[i], S * i); LN.set(ln[i], S * i); for (let k = 3; k < S; k += 4) { LA[S * i + k] = ln[i][k - 1]; LN[S * i + k] = 255; } }
  U.uLeafA.value = arr(LA, sz, n, true, 4); U.uLeafN.value = arr(LN, sz, n, false, 2);
  // tiling noise: 4 independent channels of multi-octave value noise
  const ns = 512, nd = new Uint8Array(ns * ns * 4);
  for (let c = 0; c < 4; c++) { const f = new Float32Array(ns * ns); let amp = 1; const R = rng(77 + c); for (let o = 8; o <= 256; o *= 2, amp *= .55) { const g = Float32Array.from({ length: o * o }, R); for (let y = 0; y < ns; y++) for (let x = 0; x < ns; x++) { const u = x / ns * o, v = y / ns * o, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const i1 = (i + 1) % o, j1 = (j + 1) % o; f[y * ns + x] += amp * ((g[j * o + i] * (1 - a) + g[j * o + i1] * a) * (1 - b) + (g[j1 * o + i] * (1 - a) + g[j1 * o + i1] * a) * b); } }
    let lo = 1e9, hi = -1e9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < f.length; i++) nd[i * 4 + c] = (f[i] - lo) / (hi - lo) * 255; }
  const nt = new THREE.DataTexture(nd, ns, ns); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.magFilter = THREE.LinearFilter; nt.generateMipmaps = true; nt.anisotropy = 8; nt.needsUpdate = true; U.uNoise.value = nt;
  // sky
  const h = new HDRLoader(); h.setDataType(THREE.FloatType); const hdr = await h.loadAsync('assets/sky/kloofendal_overcast_puresky.hdr'); progress(); return hdr;
}
// Downsample + clamp the sky, find the sun glow, project to SH
export function prepareSky(hdr, sunAz) {
  const { data, width: W, height: H } = hdr.image, w = 2048, hh = 1024, q = W / w, out = new Float32Array(w * hh * 4);
  let best = 0, bi = 0; for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const k = ((y * q + j) * W + x * q + i) * 4; r += data[k]; g += data[k + 1]; b += data[k + 2]; } const m = 1 / q / q, k = (y * w + x) * 4; out[k] = r * m; out[k + 1] = g * m; out[k + 2] = b * m; out[k + 3] = 1; const l = (r + g + b) * m; if (l > best && y < hh / 2) { best = l; bi = y * w + x; } }
  const sx = (bi % w + .5) / w, sy = (Math.floor(bi / w) + .5) / hh, az = (sx - .5) * 2 * Math.PI, pol = sy * Math.PI;
  // rotate so sun azimuth (heading, 0=-Z, + right) = sunAz: world atan(z,x) for heading h is h-PI/2
  const target = sunAz - Math.PI / 2; const rot = az - target;
  { const sd = [Math.sin(pol) * Math.cos(az), Math.cos(pol), Math.sin(pol) * Math.sin(az)]; let mean = 0, mn = 0; for (let y = hh * .1 | 0; y < hh / 2; y += 8) for (let x = 0; x < w; x += 8) { const k = (y * w + x) * 4; mean += Math.min(out[k + 1], 3); mn++; } mean /= mn; const S = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    for (let y = 0; y < hh; y++) { const th = (y + .5) / hh * Math.PI, dy = Math.cos(th), st = Math.sin(th), el = Math.abs(dy); for (let x = 0; x < w; x++) { const ph = ((x + .5) / w - .5) * 2 * Math.PI, k = (y * w + x) * 4, g = Math.max(0, st * Math.cos(ph) * sd[0] + dy * sd[1] + st * Math.sin(ph) * sd[2]); const l = Math.min(out[k + 1] / mean, 3.5); const cl = S(.55, 1.5, l) * .75 * S(.0, .25, el) + .25, hz = Math.exp(-el * 5.5); const halo = 1.5 * Math.pow(g, 4) + 4.5 * Math.pow(g, 18) + 16 * Math.pow(g, 140) + 90 * Math.pow(g, 1600); const bl = [.50 + .55 * hz, .82 + .38 * hz, 1.42 + .02 * hz], wt = 1.15 + .55 * Math.min(l, 2); for (let c = 0; c < 3; c++) out[k + c] = bl[c] * (1 - cl) + wt * [.98, 1, 1.03][c] * cl + halo * [1, .955, .88][c]; } } }
  const t = new THREE.DataTexture(out, w, hh, THREE.RGBAFormat, THREE.FloatType); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  const sh = [0, 1, 2, 3].map(() => [0, 0, 0]); let tot = 0; for (let y = 0; y < hh; y += 4) for (let x = 0; x < w; x += 4) { const th = (y + .5) / hh * Math.PI, ph = ((x + .5) / w - .5) * 2 * Math.PI - rot, d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)], om = Math.sin(th) * (Math.PI / hh * 4) * (2 * Math.PI / w * 4); const k = (y * w + x) * 4; const B = [.2820948, .4886025 * d[0], .4886025 * d[1], .4886025 * d[2]]; const g = d[1] < 0 ? .25 : 1; tot += om * out[k + 1] * (d[1] > 0 ? 1 : 0); for (let c = 0; c < 3; c++) for (let i = 0; i < 4; i++) sh[i][c] += out[k + c] * g * B[i] * om; }
  return { tex: t, rot, elev: Math.PI / 2 - pol, sh, mean: tot / (2 * Math.PI), peak: best / 3 };
}
