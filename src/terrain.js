import * as THREE from 'three';
import { GL, mat } from './shade.js';
import * as K from './track.js';
import { clamp, lerp } from './util.js'; import { slice, built } from './load.js';

const VS = GL + /* glsl */`
in vec3 aT; in vec4 aMask; in vec2 aArc; out vec3 vP,vN,vT,vTg; out vec4 vM; out vec2 vA; invariant gl_Position;
uniform vec3 dummy;
void main(){vP=position;vN=normal;vT=aT;vM=aMask;vA=aArc;vTg=normalize(cross(normal,vec3(-normal.y,normal.x,0.)));gl_Position=projectionMatrix*(viewMatrix*vec4(position,1.));}`;

export const WATER = /* glsl */`
// thin fast film: returns normal offset xy (along s, across u), foam in z, crest height in w
vec4 film(vec2 p,float v){ // p=(s,u)
  float t=uTime; vec2 w=vec2(p.x,p.y+(nz(vec2((p.x-v*.5*t)*.05,p.y*.1)).x-.5)*.35);
  vec4 a=nz(vec2((w.x-v*t)*.12,w.y*.9)),b=nz(vec2((w.x-v*1.25*t)*.22+.3,w.y*2.4+.13)),c=nz(vec2((w.x-v*.8*t)*.50,w.y*5.2+.4)),d=nz(vec2((w.x-v*1.1*t)*1.15,w.y*9.));
  vec4 fix=nz(vec2(p.x*.21,p.y*.42+.21)),pat=nz(vec2(p.x*.045,p.y*.12+.6)); // riffles pinned to the rough slab
  float ph=(p.x-v*1.1*t)*3.1+abs(p.y)*2.4+a.x*9.; float roll=sin(ph)*.5+.5; roll*=roll*roll; float ph2=(p.x-v*.55*t)*7.3-abs(p.y)*4.+b.x*8.;
  vec2 n=(b.xy-.5)*.75+(c.xy-.5)*1.05+(d.xy-.5)*.95+(fix.zw-.5)*.5; n.x+=(roll-.3)*.34+cos(ph2)*.13;
  float h=b.z*.36+c.z*.40+d.z*.24; float rif=smoothstep(.42,.72,fix.x*.6+pat.y*.5)+.35*roll+.35*smoothstep(.55,1.,abs(p.y)); 
  float foam=smoothstep(.77,1.0,h+rif*.17)*(.35+.65*smoothstep(.40,.62,d.w+.25*c.y)); 
  return vec4(n,foam,h);}
`;
const FS = GL + WATER + /* glsl */`
in vec3 vP,vN,vT,vTg; in vec4 vM; in vec2 vA; out vec4 o; uniform sampler2DArray uTexA,uTexN; uniform float uWidth; uniform vec4 uBoat; uniform vec3 uBoatDir;
struct Mt{vec4 a;vec4 n;};
Mt tap(float l,vec2 uv){Mt m;m.a=texture(uTexA,vec3(uv,l));m.n=texture(uTexN,vec3(uv,l));return m;}
Mt mixm(Mt a,Mt b,float k){a.a=mix(a.a,b.a,k);a.n=mix(a.n,b.n,k);return a;}
float hb(float base,float top,float k){return smoothstep(0.,.28,k*1.28+(top-base)*.35*(1.-abs(2.*k-1.))-.14);}
void main(){
  vec3 N=normalize(vN),G=N; vec3 Tg=normalize(vTg-N*dot(vTg,N)),B=cross(N,Tg);
  vec2 q=vec2(vT.x,vA.x); float s=vT.x,u=vT.y,cw=vA.y; float wall=vM.w; float x=abs(u)-cw;
  vec4 n0=nz(q*.021),n1=nz(q*.09+.37),n2=nz(q*.41+.11),n3=nz(q*1.7);
  // --- old concrete
  Mt c=tap(1.,q*.31+n1.xy*.1), c2=tap(0.,q.yx*.27+.4+n1.zw*.1); c=mixm(c,c2,smoothstep(.42,.62,n1.x*.6+n0.y*.5)); 
  float tone=mix(.62,1.18,smoothstep(.25,.75,n0.z*.5+n1.y*.3+n2.z*.2)); vec3 cc=c.a.rgb; cc=mix(vec3(lum(cc)),cc,.55)*vec3(1.0,.965,.955)*tone*.92; c.a.rgb=cc;
  // exposed aggregate / worn patches
  float worn=smoothstep(.55,.7,n1.w+n2.y*.22-.1); c.a.rgb*=mix(1.,.72+.5*n3.x,worn);
  // slab joints and cracks
  float js=abs(fract(s/4.2)-.5)*4.2; js=2.1-js; float ju=abs(x-3.1); float wob=(n2.x-.5)*.05;
  float j=1.-smoothstep(.012,.045,min(js,ju)+wob*.5); float crack=1.-smoothstep(.0,.012,abs(n1.z-.5+(n2.w-.5)*.13)); crack*=smoothstep(.55,.7,n0.w)*.6; j=max(j,crack*.8)*step(0.,x)*(1.-wall);
  c.a.rgb*=1.-.72*j; 
  // water stains running down slope
  float st=nz(vec2(s*.55,vA.x*.03)).x*.6+nz(vec2(s*2.3,vA.x*.05)).y*.4; float stain=smoothstep(.45,.72,st); c.a.rgb*=mix(1.,.66,stain*(.55+.45*wall));
  if(wall>.01){Mt w=tap(9.,vec2(s,vA.x)*.3),w2=tap(10.,vec2(s,vA.x)*.22);w=mixm(w,w2,smoothstep(.35,.65,n1.x));vec3 wc=mix(vec3(lum(w.a.rgb)),w.a.rgb,.6)*mix(.9,.5,stain)*vec3(1.,.97,.96);w.a.rgb=wc;
    float fl=1.-smoothstep(.01,.035,min(abs(fract(vA.x/1.22)-.5)*1.22,abs(fract(s/2.44)-.5)*2.44)); w.a.rgb*=1.-.35*fl; c=mixm(c,w,smoothstep(.3,.7,wall));}
  Mt m=c;
  // --- moss
  float mk=vM.z; float mm=hb(m.a.a,n3.y*.6+n2.x*.5,sat(mk*1.05-.22+(n2.z-.5)*1.1+(n1.x-.5)*.8+(n3.z-.5)*.75+(nz(vec2(s*.35,vA.x*3.3)).y-.5)*.8+j*.5)); Mt ms=tap(5.,q*.5+n1.xy*.2),mt=tap(2.,q*.6);
  vec3 mg=mix(ms.a.rgb*vec3(.70,.98,.44),mt.a.rgb*vec3(1.1,1.12,.8),n2.y); mg=mix(mg,vec3(lum(mg))*vec3(.76,1.02,.42),smoothstep(.4,.7,n0.x+n2.x*.3-.15)*.7); ms.a.rgb=mg*(.25+1.15*n3.x)*(.55+.9*nz(q*5.3).y); ms.n.b=.95; ms.n.xy=mix(ms.n.xy,vec2(.5)+(n3.xy-.5)*1.1,.5);
  m=mixm(m,ms,mm*(1.-.4*wall));
  // --- leaf litter & soil
  float lk=vM.y; Mt lf=tap(4.,q*.42+n1.zw*.15),l2=tap(12.,q.yx*.5),so=tap(6.,q*.33); so.a.rgb*=1.9; {Mt lg=tap(4.,q.yx*.23+.31);lf=mixm(lf,lg,.45);} lf=mixm(lf,l2,smoothstep(.45,.65,n1.y)*.6); lf=mixm(so,lf,smoothstep(.3,.6,n2.w+.12)); lf.a.rgb=mix(vec3(lum(lf.a.rgb)),lf.a.rgb,.34)*vec3(.80,.73,.735)*.80;
  float lm=hb(m.a.a,lf.a.a*1.2,sat(lk*.98-.05+(n2.y-.5)*1.25*step(.02,lk)*(1.-lk*.6))); m=mixm(m,lf,lm);
  float iv=vM.x; Mt sl=mixm(so,tap(3.,q*.4),.4); sl.a.rgb*=.5; m=mixm(m,sl,smoothstep(.25,.8,iv)*(1.-.75*wall));
  {float shr=smoothstep(1146.,1158.,s)*smoothstep(8.6,10.5,abs(u));m.a.rgb=mix(m.a.rgb,ms.a.rgb*vec3(.55,.62,.42),shr);}
  // --- wetness + channel water
  float edge=cw*(.78+.22*(n1.x-.5)*2.)+(nz(vec2(s*.6,uTime*.15)).x-.5)*.20+(n2.x-.5)*.17+(n3.x-.5)*.10; edge+=(n3.y-.5)*.13+(nz(q*4.7).x-.5)*.07; float wa=smoothstep(edge+.03,edge-.09,abs(u))*step(${K.ORG.toFixed(1)}-2.,s); float dmp=smoothstep(edge+.16,edge+.02,abs(u));
  float damp_=max(smoothstep(edge+.75+n1.y*.6,edge,abs(u)),stain*.35); damp_*=1.-.6*lm;
  vec3 alb=m.a.rgb*mix(vec3(1.27,1.17,1.05),vec3(1.12,1.10,1.0),max(lm,mm)); float rough=m.n.b; alb*=mix(1.,.42,damp_)*mix(1.,.50,dmp); rough=mix(rough,.36,dmp*.6); rough=mix(rough,.17,damp_*.9);
  float sw=0.; ${K.seeps.map(q => `sw=max(sw,smoothstep(${q.a.toFixed(1)},${(q.a + 10).toFixed(1)},s)*smoothstep(${q.b.toFixed(1)},${(q.b - 10).toFixed(1)},s)*smoothstep(.98,.60,abs(u-(${q.u.toFixed(2)}))+(n2.x-.5)*.35+(n3.x-.5)*.16));`).join('')} if(sw>.01){float sg=nz(vec2((s-5.*uTime)*.30,u*8.)).x*.6+nz(vec2((s-6.5*uTime)*.8,u*15.)).y*.4;alb=mix(alb,alb*.42+vec3(.012,.014,.016),sw);alb=mix(alb,vec3(.70),sw*smoothstep(.45,.85,sg)*.13);rough=mix(rough,.13,sw);damp_=max(damp_,sw);}
  vec3 n=tnorm(m.n.xy,N,Tg,B,mix(1.25,.7,damp_)); float f0=.04,ao=mix(1.,.55+.6*m.a.a,max(lm,mm)*.7)*(1.-.45*j); ao*=mix(1.,.42,smoothstep(.3,.9,iv)*(1.-wall));
  float open=0.;
  if(wa>.001){
    float v=6.5; vec4 f=film(vec2(s,u),v); vec3 dx=dFdx(vP),dy=dFdy(vP);vec2 sx=dFdx(vA.xy*vec2(1.,0.)+vec2(0.,vT.x)),sy=dFdy(vA.xy*vec2(1.,0.)+vec2(0.,vT.x)); vec3 Fw=dy*sx.x-dx*sy.x; Fw*=sign(sx.x*sy.y-sy.x*sx.y); Fw=normalize(Fw+vec3(0.,0.,-1e-7)); gFwd=normalize(vec3(Fw.x,0.,Fw.z)); float rim_=sat((edge-abs(u))*5.); gGap=wa*rim_*mix(.26,.60,smoothstep(300.,900.,s))*mix(.34,1.,smoothstep(3.,34.,distance(vP,uCam)));
    // boat wake: push foam aside
    vec3 bd=vP-uBoat.xyz; float foam=f.z;
    vec3 wn=normalize(N-Tg*f.x*.30-B*f.y*.40);
    float depth=sat((edge-abs(u))*3.); vec3 bed=alb*mix(.70,.58,depth)*vec3(1.04,.97,.93)+vec3(.018,.020,.022); 
    float cd=distance(vP,uCam),dn=smoothstep(3.,28.,cd); float th=nz(vec2((s-v*uTime)*.33,u*9.+f.x*.25)).x*.55+nz(vec2((s-v*1.2*uTime)*.85+.4,u*17.)).y*.45; th=.82*smoothstep(.58,.73,th+.05*dn)*(.45+.55*smoothstep(.35,.6,nz(vec2((s-v*uTime)*.12,u*1.3)).z)); vec3 fo=vec3(.84,.82,.82)*(.7+.3*n3.x);
    alb=mix(alb,mix(bed,fo,.03+(foam*.20*dn+th*mix(.17,.38,dn))*rim_),wa); n=normalize(mix(n,wn,wa)); rough=mix(rough,mix(.07,.45,foam),wa); f0=mix(f0,.028,wa); ao=mix(ao,1.,wa);
  }
  {vec3 b=vP-uBoat.xyz;float l=clamp(dot(b,uBoatDir),-1.15,1.3);b-=uBoatDir*l;float d=length(b*vec3(1.,.6,1.));ao*=mix(.22,1.,smoothstep(.12,.75,d));}
  vec3 col=light(vP,alb,n,G,sat(rough),f0,0.,ao,vT,open);
  o=vec4(fog(col,vP,vT,open),1.-uBake);}
`;
const DFS = `precision highp float; out vec4 o; void main(){o=vec4(1.);}`;
export const depthFS = DFS;

export async function buildTerrain(scene) {
  const m = mat({ vs: VS, fs: FS }), dm = mat({ vs: VS, fs: DFS });
  const ds = .4, s0 = K.S_MIN + 2, rows = Math.round((K.LEN - s0) / ds), per = 50;
  // lateral template: fractions inside [cw, toe, top, top+34]
  const lat = (s, sg, out) => { const e = K.edges(s, sg), a = [];
    for (let i = 0; i <= 5; i++) a.push(e.cw * i / 5 * .92); a.push(e.cw * .98, e.cw + .04, e.cw + .12);
    for (let i = 1; i <= 15; i++) a.push(lerp(e.cw + .12, e.toe - .5, i / 15)); for (let i = 1; i <= 5; i++) a.push(e.toe - .5 + i * .2);
    const t0 = e.toe + .5, t1 = Math.max(e.top + .3, t0 + .4); for (let i = 1; i <= 12; i++) a.push(lerp(t0, t1, i / 12)); for (let i = 1; i <= 16; i++) a.push(t1 + 24 * (i / 16) ** 1.7);
    return a; };
  const nl = lat(0, 1).length, cols = nl * 2 - 1;
  const row = (s) => { const L = lat(s, -1), R = lat(s, 1); return [...L.slice(1).reverse().map(v => -v), ...R]; };
  const all = []; for (let i = 0; i <= rows; i++) all.push(row(s0 + i * ds));
  const c = {};
  for (let r = 0; r < rows; r += per) { built(.45 * r / rows); await slice();
    const n = Math.min(per, rows - r) + 1, g = new THREE.BufferGeometry(), P = new Float32Array(n * cols * 3), Nn = new Float32Array(n * cols * 3), T = new Float32Array(n * cols * 3), Mk = new Float32Array(n * cols * 4), A = new Float32Array(n * cols * 2);
    for (let i = 0; i < n; i++) {
      const s = s0 + (r + i) * ds, us = all[r + i]; K.centre(s, c); const ch = Math.cos(c.h), sh = Math.sin(c.h), cw = K.param('cw', s); let arc = 0, pu = 0, ph = 0; const mid = nl - 1; const arcs = new Float32Array(cols), hs = us.map(u => K.profile(s, u));
      for (const d of [1, -1]) { arc = 0; for (let j = mid + d; j >= 0 && j < cols; j += d) { arc += Math.hypot(us[j] - us[j - d], hs[j] - hs[j - d]); arcs[j] = arc * d; } }
      for (let j = 0; j < cols; j++) { const k = i * cols + j, u = us[j], h = hs[j]; P[k * 3] = c.x + ch * u; P[k * 3 + 1] = c.y + h; P[k * 3 + 2] = c.z + sh * u; T[k * 3] = s; T[k * 3 + 1] = u; T[k * 3 + 2] = h; A[k * 2] = arcs[j]; A[k * 2 + 1] = cw;
        const e = .08, hu = (K.profile(s, u + e) - K.profile(s, u - e)) / (2 * e), es = .2, hs2 = (K.height(s + es, u) - K.height(s - es, u)) / (2 * es) / Math.max(.3, 1 - K.curvature(s) * u);
        // normal = up - grad ; right=(ch,0,sh), fwd=(sh,0,-ch)
        let nx = -hu * ch - hs2 * sh, ny = 1, nz = -hu * sh + hs2 * ch; const l = Math.hypot(nx, ny, nz); Nn[k * 3] = nx / l; Nn[k * 3 + 1] = ny / l; Nn[k * 3 + 2] = nz / l;
        const d = K.dress(s, u), ed = K.edges(s, u); Mk[k * 4] = d.ivy; Mk[k * 4 + 1] = d.lit; Mk[k * 4 + 2] = d.moss; Mk[k * 4 + 3] = ed.steep && Math.abs(u) > ed.toe - .15 && Math.abs(u) < ed.top + .15 ? 1 : 0; if (ed.steep && Math.abs(u) > ed.toe) { Mk[k * 4 + 1] *= Math.abs(u) > ed.top ? 1 : 0; } } }
    const I = []; for (let i = 0; i < n - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + 1, d = a + cols, e = d + 1; I.push(a, b, d, b, e, d); }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T, 3)); g.setAttribute('aMask', new THREE.BufferAttribute(Mk, 4)); g.setAttribute('aArc', new THREE.BufferAttribute(A, 2)); g.setIndex(I);
    const me = new THREE.Mesh(g, m); me.userData = { depth: dm, s0: s0 + r * ds, s1: s0 + (r + n) * ds, kind: 'terrain' }; me.matrixAutoUpdate = false; scene.add(me);
  }
}
