// Loading: every download is counted in bytes, so the percentage on screen is real.
const boot = globalThis.P; if (boot) boot.taken = 1;
export const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && matchMedia('(pointer:coarse)').matches);
const SIZE = mobile ? 2.9e6 : 3.87e6; // bytes needed before the start
let want = 0, got = 0, part = [0, 0], cb = () => {}, top = 0; const base = boot?.v || 0;
// after the code: 50 % download, 25 % building the course, 25 % preparing shaders
const tell = () => { const d = Math.min(1, got / Math.max(want, SIZE)); top = Math.max(top, base + (1 - base) * (d * .5 + part[0] * .25 + part[1] * .25)); cb(top); };
export const onProgress = (f) => { cb = f; }; export const built = (f) => { part[0] = f; tell(); }; export const prepared = (f) => { part[1] = f; tell(); }; export const downloaded = () => { got = want = Math.max(want, SIZE); tell(); };
export async function grab(url, quiet) { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); if (quiet || !r.body) return r.blob(); const rd = r.body.getReader(), c = []; for (;;) { const { done, value } = await rd.read(); if (done) break; c.push(value); got += value.length; tell(); } return new Blob(c); }
// long jobs call this between steps: it lets the page draw whenever 40 ms have passed
let last = 0; export const slice = () => { if (performance.now() - last < 40) return; return new Promise(r => { const go = () => { clearTimeout(t); setTimeout(() => { last = performance.now(); r(); }); }, t = setTimeout(go, 60); requestAnimationFrame(go); }); };
export const bytes = async (url) => (await grab(url)).arrayBuffer();
