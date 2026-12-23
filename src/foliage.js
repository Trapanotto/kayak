// Leaf-card vegetation. Every plant is a cluster of real leaf quads instanced along the ditch;
// density LOD happens per leaf in the vertex shader so nothing pops.
import * as THREE from 'three';
import { GL, mat, U } from './shade.js';
import { CELLS } from './leaves.js';
import * as K from './track.js';
import { rng, clamp, lerp, smooth, fbm, noise } from './util.js'; import { slice } from './load.js';

const VS = GL + /* glsl */`
in vec3 aC; in vec4 aM; in vec2 aUV; in vec4 iP; in vec4 iQ; in vec4 iC; in vec3 iT; uniform float uFar,uFlex; uniform vec2 uKm; uniform vec4 uBoat;
out vec3 vP,vN,vT,vG,vTg; out vec3 vUV; out vec4 vC; invariant gl_Position;
vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){
  vec3 wc=iP.xyz+rot(iQ,aC*iP.w); float d=distance(wc,uCam);
  float keep=clamp(uFar*uLod/max(d,1.),uKm.y,uKm.x); float k=smoothstep(0.,.12,keep-aM.y*.98); float sc=iP.w*k*min(1./sqrt(keep),1./sqrt(1.6*uKm.y));
  vec3 off=rot(iQ,position*sc); vec3 P=wc+off;
  float w=uFlex*aM.w; vec2 wn=vec2(sin(uTime*1.7+P.x*.6+aM.y*6.),cos(uTime*1.3+P.z*.5+aM.y*4.)); P.xz+=wn*w*.018;
  vec3 bd=P-uBoat.xyz; float bl=length(bd); float push=uBoat.w*smoothstep(1.9,.3,bl)*aM.w*uFlex; P+=vec3(bd.x,-.5,bd.z)/max(bl,.3)*push*.35+vec3(sin(uTime*31.+aM.y*40.),0.,cos(uTime*27.+aM.y*30.))*push*.05;
  vP=P;vN=rot(iQ,normal);vG=rot(iQ,normalize(aC+vec3(0.,.35,0.)));vTg=rot(iQ,vec3(aM.z,0.,0.)); vT=vec3(iT.xy,iT.z+aC.y*iP.w); vUV=vec3(aUV,aM.x); vC=vec4(iC.rgb,iC.a*mix(1.,aM.z,1.));
  gl_Position=projectionMatrix*(viewMatrix*vec4(P,1.)); if(k<=0.)gl_Position=vec4(0.,0.,2.,1.);}`;
const ALPHA = /* glsl */`uniform sampler2DArray uLeafA,uLeafN; float leafA(vec3 uv){float a=texture(uLeafN,uv).b; vec2 dx=dFdx(uv.xy)*1024.,dy=dFdy(uv.xy)*1024.; float l=.5*log2(max(max(dot(dx,dx),dot(dy,dy)),1.)); return a*(1.+l*.22);}`;
const FS = GL + ALPHA + /* glsl */`
in vec3 vP,vN,vT,vG,vTg; in vec3 vUV; in vec4 vC; out vec4 o; uniform float uTrans,uRough,uSoft,uOpen,uSat;
void main(){ float al=leafA(vUV); if((uBake>.5||uMir>.5)&&al<.4)discard; vec4 a=texture(uLeafA,vUV); vec2 nm=texture(uLeafN,vUV).xy;
  float f=gl_FrontFacing?1.:-1.; vec3 N=normalize(vN)*f; vec3 dpx=dFdx(vP),dpy=dFdy(vP); vec2 ux=dFdx(vUV.xy),uy=dFdy(vUV.xy); vec3 Tg=normalize(dpx*uy.y-dpy*ux.y+1e-6),B=normalize(cross(N,Tg));
  vec3 n=tnorm(nm,N,Tg,B,.8); n=normalize(mix(n,normalize(vG),uSoft));
  vec3 alb=a.rgb; alb=mix(vec3(lum(alb)),alb,uSat)*vC.rgb; if(f<0.)alb*=vec3(1.12,1.08,1.05);
  vec3 c=light(vP,alb,n,N,uRough,.035,uTrans,vC.a,vT,uOpen); o=vec4(fog(c,vP,vT,uOpen),1.-uBake);}`;
const DF = GL + ALPHA + `in vec3 vUV; out vec4 o; void main(){ if(leafA(vUV)<.45)discard; o=vec4(1.);}`;

// ---- leaf quad builder
class Geo { constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.i = []; this.L = []; }
  // centre c, stem direction d, face normal n, length len; bend droops the tip, fold creases the midrib
  leaf(c, d, n, len, layer, cell, rnd, ao, flex, bendv = .25, fold = .2, quad = false) { this.L.push({ c, d, n, len, layer, cell, rnd, ao, flex, bendv, fold, quad, lo: this.lo }); }
  build() { this.L.sort((a, b) => a.rnd - b.rnd); const v = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), R = new THREE.Vector3(), q = new THREE.Vector3();
    for (const l of this.L) { const C = CELLS[l.layer][l.cell % CELLS[l.layer].length], dir = C[4]; const lw = dir ? C[3] : C[2], ll = dir ? C[2] : C[3]; const len = l.len, w = len * lw / ll;
      D.copy(l.d).normalize(); N.copy(l.n); N.addScaledVector(D, -N.dot(D)).normalize(); R.crossVectors(D, N).normalize(); const b0 = this.p.length / 3; const rowsN = l.quad || l.lo ? 1 : 2, colsN = l.quad ? 1 : 2;
      for (let y = 0; y <= rowsN; y++) for (let x = 0; x <= colsN; x++) { const t = y / rowsN, s = x / colsN * 2 - 1; v.set(0, 0, 0).addScaledVector(D, t * len * (1 - l.bendv * .15 * t)).addScaledVector(R, s * w / 2).addScaledVector(N, -l.bendv * len * t * t + Math.abs(s) * l.fold * w * .5);
        q.copy(N).addScaledVector(D, 2 * l.bendv * t).addScaledVector(R, -s * l.fold).normalize();
        this.p.push(v.x, v.y, v.z); this.n.push(q.x, q.y, q.z); this.c.push(l.c.x, l.c.y, l.c.z); this.m.push(l.layer, l.rnd, l.ao, l.flex);
        const a = x / colsN, tt = t; let U, V; if (dir === 0) { U = C[0] + a * C[2]; V = C[1] + (1 - tt) * C[3]; } else if (dir === 1) { U = C[0] + tt * C[2]; V = C[1] + a * C[3]; } else { U = C[0] + (1 - tt) * C[2]; V = C[1] + a * C[3]; } this.uv.push(U, V); }
      const W = colsN + 1; for (let y = 0; y < rowsN; y++) for (let x = 0; x < colsN; x++) { const a = b0 + y * W + x; this.i.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); } }
    const g = new THREE.InstancedBufferGeometry(); const F = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); F('position', this.p, 3); F('normal', this.n, 3); F('aC', this.c, 3); F('aM', this.m, 4); F('aUV', this.uv, 2); const lo = []; { let b = 0; for (const l of this.L) { const c = l.quad ? 1 : 2, r = l.quad || l.lo ? 1 : 2, e = r * (c + 1); lo.push(b, b + c, b + e, b + c, b + e + c, b + e); b += (r + 1) * (c + 1); } } g.userData.full = this.i.length; for (const q of lo) this.i.push(q); g.setIndex(this.i); g.userData.leaves = this.L.length; g.userData.idx = this.L.map(l => l.quad ? 6 : l.lo ? 12 : 24); return g; } }
export const KM = { value: new THREE.Vector2(1, .08) }; // largest and smallest share of leaves drawn; the remaining ones grow to cover
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const sph = (r) => { const z = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - z * z); return V3(q * Math.cos(a), z, q * Math.sin(a)); };

const TYPES = {
  // creeping ivy: small dark leaves, low mat
  ivy: { seed: 1, far: 16, max: 150, flex: .4, trans: .35, rough: .42, soft: .25, sat: 1.0, make(g, r) { for (let i = 0; i < 190; i++) { const x = (r() - .5) * 1.7, z = (r() - .5) * 1.7, y = .03 + r() ** 1.5 * .20; const az = r() * 6.28, t = .15 + r() * .75; g.leaf(V3(x, y, z), V3(Math.cos(az), -.15 + r() * .3, Math.sin(az)), V3(Math.sin(az * 3) * t * .6, 1, Math.cos(az * 2) * t * .6), .075 + r() * .06, 0, i, r(), .35 + .65 * smooth(.02, .16, y), .5, .2, .2); } } },
  // big bright bindweed / knotweed leaves riding above the ivy
  broad: { seed: 2, far: 18, max: 170, flex: 1, trans: .6, rough: .45, soft: .25, sat: .9, make(g, r) { for (let i = 0; i < 150; i++) { const x = (r() - .5) * 1.8, z = (r() - .5) * 1.8, y = .08 + r() * .42 * (.5 + .5 * Math.sin(x * 3 + z * 2)) + .04; const az = r() * 6.28, t = r() * .9; g.leaf(V3(x, y, z), V3(Math.cos(az), -.25 + r() * .25, Math.sin(az)), V3((r() - .5) * t * 1.4, 1, (r() - .5) * t * 1.4), .11 + r() * .09, 1, i, r(), .28 + .72 * smooth(.05, .36, y), .9, .3, .25); } } },
  // understory shrub, dome of alder/hazel leaves
  bush: { seed: 3, far: 26, max: 240, flex: 1, trans: .5, rough: .5, soft: .35, sat: .8, make(g, r) { for (let i = 0; i < 520; i++) { const d = sph(r); d.y = Math.abs(d.y); const rad = .45 + .55 * r() ** .4; const lump = .8 + .35 * Math.sin(d.x * 5 + 1) * Math.sin(d.z * 5) + .15 * Math.sin(d.y * 9); const c = V3(d.x * rad * lump, d.y * rad * lump * .95, d.z * rad * lump); const dd = d.clone().multiplyScalar(.6).add(V3((r() - .5), -.35 + (r() - .5) * .5, (r() - .5))); g.leaf(c, dd, V3(d.x * .5 + (r() - .5) * .8, 1, d.z * .5 + (r() - .5) * .8), .10 + r() * .08, i % 5 ? 2 : 1, i, r(), .15 + .85 * smooth(.45, 1.05, rad * lump), 1, .3, .2); } } },
  // crown clumps for trees, twig sprays
  alder: { seed: 4, far: 26, max: 900, flex: .8, trans: .45, rough: .55, soft: .45, sat: .78, make(g, r) { clump(g, r, 120, 5, .36); } },
  maple: { seed: 5, far: 26, max: 900, flex: .8, trans: .55, rough: .5, soft: .45, sat: .78, make(g, r) { clump(g, r, 110, 6, .40); } },
  // western redcedar: drooping flat sprays along a bough. local +x = outward
  cedar: { seed: 6, far: 20, max: 1200, flex: .7, trans: .18, rough: .6, soft: .3, sat: .72, make(g, r) { for (let i = 0; i < 180; i++) { const t = r(), x = -.1 + t * 1.05, side = i % 2 ? 1 : -1, sp = (1 - t * .75) * .55; const y = -t * t * .28 + (r() - .5) * .10; const c = V3(x, y, side * r() * sp * .35); const d = V3(.75 + r() * .3, -.50 - r() * .65, side * (.25 + r() * .8) * (1 - t * .6)); g.leaf(c, d, V3((r() - .5) * .5, 1, (r() - .5) * .9), .125 + r() * .125, 4, 1 + i % 2, r(), .15 + .85 * smooth(.1, .85, t), .6, .22, .1, true); } } },
  // scattered dead leaves on the slabs
  dead: { seed: 7, far: 14, max: 60, flex: .05, trans: .1, rough: .7, soft: 0, sat: .35, make(g, r) { for (let i = 0; i < 26; i++) { const q = r() ** .7 * 1.1, a = r() * 6.28, az = r() * 6.28; g.leaf(V3(Math.cos(a) * q, .006 + r() * .012, Math.sin(a) * q), V3(Math.cos(az), r() * .25, Math.sin(az)), V3((r() - .5) * .5, 1, (r() - .5) * .5), .06 + r() * .07, [2, 3, 3, 2][i % 4], i, r(), .9, .02, r() * .5 - .15, r() * .5); } } },
};
function clump(g, r, n, layer, size) { for (let i = 0; i < n; i++) { const d = sph(r), rad = .35 + .5 * r() ** .5; const c = V3(d.x * rad, d.y * rad * .7, d.z * rad).addScaledVector(d, -.15); const dd = V3(d.x + (r() - .5) * .8, d.y * .5 - .1 + (r() - .5) * .5, d.z + (r() - .5) * .8); g.leaf(c, dd, V3(d.x * .5 + (r() - .5) * 1.1, .8, d.z * .5 + (r() - .5) * 1.1), size * (.7 + r() * .6), layer, 0, r(), .10 + .90 * smooth(.30, .82, rad) * (.55 + .45 * smooth(-.7, .5, d.y)), .8, .2, .15, true); } }

const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), UP = V3(0, 1, 0);
export class Foliage {
  constructor(scene) { this.scene = scene; this.inst = {}; for (const k in TYPES) this.inst[k] = new Map(); }
  // chunk key = s-block, so culling follows the ditch
  add(type, x, y, z, normal, yaw, scale, col, ao, T, quat, group) { Q.setFromUnitVectors(UP, normal || UP); Q2.setFromAxisAngle(UP, yaw); if (quat) Q.copy(quat); else Q.multiply(Q2);
    const key = group ?? Math.floor(T.s / 16) * 2 + (T.u > 0 ? 1 : 0); const m = this.inst[type]; if (!m.has(key)) m.set(key, []); m.get(key).push(x, y, z, scale, Q.x, Q.y, Q.z, Q.w, col[0], col[1], col[2], ao, T.s, T.u, T.h); }
  finish() { let tri = 0, n = 0; const box = new THREE.Box3(), v = V3();
    for (const k in TYPES) { const t = TYPES[k], g = new Geo(); g.lo = k === 'ivy' || k === 'bush' || k === 'dead'; t.make(g, rng(t.seed * 101)); const base = g.build(); const cum = [0]; for (const i of base.userData.idx) cum.push(cum[cum.length - 1] + i);
      const un = (o) => ({ uKm: KM, uFar: { value: t.far }, uFlex: { value: t.flex }, uTrans: { value: t.trans }, uRough: { value: t.rough }, uSoft: { value: t.soft }, uSat: { value: t.sat }, uOpen: { value: o } });
      const mm = [0, 1].map(o => mat({ vs: VS, fs: FS, uniforms: un(o), side: THREE.DoubleSide, defines: { LEAF: 1 } })), dm = mat({ vs: VS, fs: DF, uniforms: un(0), side: THREE.DoubleSide });
      for (const [key, a] of this.inst[k]) { const c = a.length / 15; n += c; const open = typeof key === 'string' && key.startsWith('open'); const geo = new THREE.InstancedBufferGeometry(); for (const nn in base.attributes) geo.setAttribute(nn, base.attributes[nn]); geo.setIndex(base.index); const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(a), 15); geo.setAttribute('iP', new THREE.InterleavedBufferAttribute(ib, 4, 0)); geo.setAttribute('iQ', new THREE.InterleavedBufferAttribute(ib, 4, 4)); geo.setAttribute('iC', new THREE.InterleavedBufferAttribute(ib, 4, 8)); geo.setAttribute('iT', new THREE.InterleavedBufferAttribute(ib, 3, 12)); geo.instanceCount = c;
        box.makeEmpty(); let ms = 0; for (let i = 0; i < c; i++) { v.set(a[i * 15], a[i * 15 + 1], a[i * 15 + 2]); box.expandByPoint(v); ms = Math.max(ms, a[i * 15 + 3]); } box.expandByScalar(ms * 1.8); geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); geo.boundingBox = box.clone();
        const me = new THREE.Mesh(geo, mm[open ? 1 : 0]); me.userData = { depth: dm, kind: 'leaf', type: k, far: t.far, max: t.max, cum, full: base.userData.full, box: box.clone(), open, near: a[12] > K.LEN - 90 }; me.matrixAutoUpdate = false; me.onBeforeRender = () => { }; this.scene.add(me); } }
    return n; }
  trim(m) { const u = m.userData, keep = clamp(u.far * U.uLod.value / Math.max(u.d || 1, 1), KM.value.y, KM.value.x), nl = u.cum.length - 1; return [u.full, 6 * Math.min(nl, Math.ceil(nl * keep / .98) + 1)]; }
  // per-frame: distance cull + trim index count to the leaves that can still be visible
  update(cam, bake) { for (const m of this.scene.children) { const u = m.userData; if (u.kind !== 'leaf') continue; if (bake) { m.visible = true; m.geometry.setDrawRange(0, u.full); continue; } const d = u.d = u.box.distanceToPoint(cam); m.visible = d < u.max; const keep = clamp(u.far * U.uLod.value / Math.max(d, 1), KM.value.y, KM.value.x); const nl = u.cum.length - 1, k = Math.min(nl, Math.ceil(nl * keep / .98) + 1); if (d > (this.near ?? 14)) m.geometry.setDrawRange(u.full, 6 * k); else m.geometry.setDrawRange(0, u.cum[k]); } }
}

export async function plant(F) {
  const r = rng(4242), w = {}, d = {}, n = V3();
  const place = (s, u) => { K.toWorld(s, u, w); const h = K.profile(s, u), e = .25, c = Math.cos(w.h), sn = Math.sin(w.h); const hu = clamp((K.profile(s, u + e) - K.profile(s, u - e)) / (2 * e), -5, 5), hs = (K.height(s + e, u) - K.height(s - e, u)) / (2 * e); n.set(-hu * c - hs * sn, 1, -hu * sn + hs * c).normalize(); return { x: w.x, y: w.y + h, z: w.z, h }; };
  const tint = (b, v) => { const q = b * (.78 + r() * .44); return [q * (1 + (r() - .5) * v), q, q * (1 + (r() - .5) * v)]; };
  // ground cover: walk the banks on a jittered grid
  for (let s = K.S_MIN + 4; s < K.LEN - 3; s += 1.0) for (const sg of [-1, 1]) { if (sg < 0) await slice(); const e = K.edges(s, sg); const end = e.top + 9;
    for (let a = e.cw + .3; a < end;) { const slope = a > e.toe && a < e.top ? e.s2 : .4; const st = 1.05 / Math.sqrt(1 + slope * slope); const ss = s + (r() - .5) * .9, uu = sg * (a + (r() - .5) * st); a += st; K.dress(ss, uu, d); if (r() > d.ivy * 1.15 - .1) { continue; }
      const p = place(ss, uu), T = { s: ss, u: uu, h: p.h }; const kind = fbm(ss * .06 + (sg > 0 ? 30 : 0), a * .15 + 4, 3); const yellow = noise(ss * .09, a * .3 + 8);
      const sc = .85 + r() * .4; const g = .9 + (yellow - .5) * .5;
      if (kind < .56 || r() < .25) F.add('ivy', p.x, p.y, p.z, n, r() * 6.28, sc, tint(.46 * g, .12), 1, T);
      if (kind > .44 && r() < .9) { const q = tint(.50 * g, .1); q[0] *= .82 + yellow * .5; F.add('broad', p.x, p.y, p.z, n, r() * 6.28, sc * lerp(.8, 1.25, smooth(.44, .7, kind)), q, 1, T); } } }
  // dead leaves scattered on slabs
  for (let s = K.S_MIN + 4; s < K.LEN - 30; s += .9) for (const sg of [-1, 1]) { const e = K.edges(s, sg); const a = e.cw + .2 + r() * (e.toe - e.cw + .6); K.dress(s, sg * a, d); if (r() < .15 + d.lit * .85 && d.ivy < .5 && a < e.toe + .5) { const p = place(s, sg * a); const b = .5 + r() * .5; F.add('dead', p.x, p.y, p.z, n, r() * 6.28, .7 + r() * .7, [b * 1.05, b * .85, b * .66], 1, { s, u: sg * a, h: p.h }); } }
  // shrubs along the upper banks
  for (let s = K.S_MIN + 4; s < K.LEN - 8; s += 1.15) for (const sg of [-1, 1]) { const e = K.edges(s, sg), dens = fbm(s * .05 + sg * 40, 2.2, 3); const nB = e.steep ? 1 : 2; for (let k = 0; k < nB; k++) { if (r() > .35 + dens * .7) continue; const a = e.steep ? e.top + .4 + r() * 3 : lerp(e.toe + (e.top - e.toe) * .25, e.top + 5, r() ** 1.1); const ss = s + r(), p = place(ss, sg * a); K.dress(ss, sg * a, d); n.lerp(UP, .6).normalize(); F.add('bush', p.x, p.y - .15, p.z, n, r() * 6.28, .7 + r() * 1.15 * (a > e.top ? 1.2 : .8), tint(.62, .14), 1, { s: ss, u: sg * a, h: p.h }); } }
  return place;
}
