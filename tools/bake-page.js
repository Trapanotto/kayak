// Offline step, runs in a browser page served from the project root. Produces the files the game loads:
// leaf sprays (assets/leaf/tw1|tw2) and the cloud map (assets/sky/cloud.webp) with its constants (src/skydata.js).
import { HDRLoader } from '../lib/addons/loaders/HDRLoader.js'; import * as THREE from 'three'; import { rng } from '../src/util.js'; import { CELLS } from '../src/leaves.js';
const img = async (u) => createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
async function pixels(u, sz) { const b = await img(u); const c = new OffscreenCanvas(sz, sz), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0, sz, sz); return x.getImageData(0, 0, sz, sz).data; }
// composite scanned leaves into twig sprays → extra layers of the leaf atlas
export function twig(A, Nm, sz, src, cells, seed, n, len) {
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
export async function sprays() { const L = ['017', '023', '024', '010'], sz = 1024, la = await Promise.all(L.map(n => pixels(`../assets/leaf/${n}.a.webp`, sz))), ln = await Promise.all(L.map(n => pixels(`../assets/leaf/${n}.n.webp`, sz))); const up = (c) => c.filter(q => q[4] === 0); return [...twig(la, ln, sz, 2, up(CELLS[2]), 5, 17, .2), ...twig(la, ln, sz, 3, up(CELLS[3]), 9, 12, .3)]; }
// brightness of the clouds relative to the mean, square-root coded to 8 bits, plus where the sun glow sits
export async function cloud() { const h = new HDRLoader(); h.setDataType(THREE.FloatType); const { data, width: W, height: H } = (await h.loadAsync('source/kloofendal_overcast_puresky.hdr')).image, w = 2048, hh = 1024, q = W / w, G = new Float32Array(w * hh); let best = 0, bi = 0;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0; for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const k = ((y * q + j) * W + x * q + i) * 4; r += data[k]; g += data[k + 1]; b += data[k + 2]; } const m = 1 / q / q, l = (r + g + b) * m; G[y * w + x] = g * m; if (l > best && y < hh / 2) { best = l; bi = y * w + x; } }
  let mean = 0, mn = 0; for (let y = hh * .1 | 0; y < hh / 2; y += 8) for (let x = 0; x < w; x += 8) { mean += Math.min(G[y * w + x], 3); mn++; } mean /= mn; const o = new Uint8ClampedArray(w * hh * 4); for (let i = 0; i < G.length; i++) { const v = Math.sqrt(Math.min(G[i] / mean, 3.5) / 3.5) * 255; o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = v; o[i * 4 + 3] = 255; }
  return { px: o, az: ((bi % w + .5) / w - .5) * 2 * Math.PI, pol: (Math.floor(bi / w) + .5) / hh * Math.PI }; }
