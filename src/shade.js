// Shared uniforms + GLSL lighting model used by every surface in the world.
import * as THREE from 'three';
export const U = {
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2(1, 1) },
  uSunDir: { value: new THREE.Vector3(.3, .4, -1).normalize() }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uSky: { value: null }, uSkyRot: { value: 0 }, uSkyGain: { value: 1 },
  uP0: { value: null }, uP1: { value: null }, uP2: { value: null }, uP3: { value: null }, uProbeOn: { value: 0 },
  uPMin: { value: new THREE.Vector3() }, uPSize: { value: new THREE.Vector3(1, 1, 1) },
  uSkySH: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowTexel: { value: 1 / 4096 },
  uAO: { value: null }, uAOOn: { value: 0 }, uNoise: { value: null }, uFog: { value: .0011 }, uBake: { value: 0 },
  uLeafA: { value: null }, uLeafN: { value: null }, uTexA: { value: null }, uTexN: { value: null },
  uBoat: { value: new THREE.Vector4(0, -999, 0, 0) }, uBoatDir: { value: new THREE.Vector3(0, 0, -1) }, uFrame: { value: 0 }, uSR: { value: null }, uVPj: { value: new THREE.Matrix4() }, uVPp: { value: new THREE.Matrix4() }, uSROn: { value: 0 }, uVol: { value: null }, uVolOn: { value: 0 }, uMir: { value: 0 }, uLod: { value: 1 },
};
export const pick = (...n) => Object.fromEntries(n.map(k => [k, U[k]]));
export const GL = /* glsl */`
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2DArray; precision highp sampler2DShadow;
#define PI 3.14159265
uniform float uTime,uSkyRot,uSkyGain,uProbeOn,uShadowOn,uShadowTexel,uAOOn,uFog,uBake,uFrame,uMir,uLod; uniform vec3 uCam,uSunDir,uSunCol,uPMin,uPSize; uniform vec2 uRes;
uniform sampler2D uSky,uAO,uNoise,uSR,uVol; uniform mat4 uVPj,uVPp; uniform float uSROn,uVolOn; uniform sampler3D uP0,uP1,uP2,uP3; uniform vec3 uSkySH[4]; uniform sampler2DShadow uShadow; uniform mat4 uShadowM;
vec4 nz(vec2 p){return texture(uNoise,p);}
float sat(float x){return clamp(x,0.,1.);} float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ign(vec2 p){p+=5.588238*mod(uFrame,64.);return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec2 skyUV(vec3 d){float a=atan(d.z,d.x)+uSkyRot;return vec2(a/(2.*PI)+.5,acos(clamp(d.y,-1.,1.))/PI);}
vec3 sky(vec3 d,float lod){d.y=abs(d.y)*.985+.012;return textureLod(uSky,skyUV(normalize(d)),lod).rgb*uSkyGain;}
float gGap=0.; vec3 gFwd=vec3(0.,0.,-1.);
struct SH{vec3 a,x,y,z;float sun;};
SH openSH(){SH s;s.a=uSkySH[0];s.x=uSkySH[1];s.y=uSkySH[2];s.z=uSkySH[3];s.a+=uSunCol*.16;s.y-=uSunCol*.05;s.sun=1.;return s;}
SH probe(vec3 T,float open){
  SH s=openSH(); if(uProbeOn<.5){float v=.30+.35*sat(T.z/8.);if(open<.5){s.a*=v;s.x*=v;s.y*=v;s.z*=v;}return s;}
  vec3 c=(T-uPMin)/uPSize; vec4 q=texture(uP0,c); float o=max(open,smoothstep(.985,1.,c.x));
  s.a=mix(q.rgb,s.a,o);s.x=mix(texture(uP1,c).rgb,s.x,o);s.y=mix(texture(uP2,c).rgb,s.y,o);s.z=mix(texture(uP3,c).rgb,s.z,o);s.sun=mix(q.a,1.,open); float dk=mix(uBake>.5?1.:mix(.22,1.,max(smoothstep(1085.,1176.,T.x),smoothstep(4.,10.,T.z)*smoothstep(1010.,1110.,T.x))),1.,o);s.a*=dk;s.x*=dk;s.y*=dk;s.z*=dk;return s;}
// irradiance / PI (so multiply by albedo) and radiance from L1 SH
vec3 irr(SH s,vec3 n){return max(s.a*.2820948+.6666667*.4886025*(s.x*n.x+s.y*n.y+s.z*n.z),s.a*.03);}
vec3 rad(SH s,vec3 n){return max(s.a*.2820948+.4886025*(s.x*n.x+s.y*n.y+s.z*n.z),s.a*.02);}
float shadow(vec3 p,vec3 n){
  if(uShadowOn<.5)return 1.; vec4 q=uShadowM*vec4(p+n*.05,1.); vec3 c=q.xyz*.5+.5; if(any(lessThan(c,vec3(.002)))||any(greaterThan(c,vec3(.998))))return -1.;
  float a=ign(FC.xy)*6.283,sv=0.; mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));
  const vec2 k[6]=vec2[6](vec2(.0,.2),vec2(.75,.3),vec2(-.5,.7),vec2(-.7,-.4),vec2(.3,-.85),vec2(.2,.9));
  #ifdef BOAT
 for(int i=0;i<24;i++){float fi=float(i)+.5,rr=sqrt(fi/24.),th=fi*2.39996+a*.12;sv+=texture(uShadow,vec3(c.xy+vec2(cos(th),sin(th))*rr*uShadowTexel*8.,c.z-.0014))*.25;}
#else
 for(int i=0;i<6;i++)sv+=texture(uShadow,vec3(c.xy+r*k[i]*uShadowTexel*3.5,c.z-.0006));
#endif

  vec2 e=smoothstep(.8,1.,abs(q.xy)); return mix(sv/6.,-1.,step(.999,max(e.x,e.y)));}
float D_GGX(float a,float nh){float a2=a*a;float d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d+1e-6);}
// environment BRDF (split-sum, analytic fit): how much of the HDRI a surface of this roughness returns at this angle
vec2 envB(float r,float nv){vec4 q=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;return vec2(-1.04,1.04)*a+q.zw;}
// screen-space reflections: march the half-resolution depth, read the hit from last frame
vec4 ssr(vec3 P,vec3 R,float rough){
  float j=ign(FC.xy+17.3),t0=.05,t=0.; vec2 hr=uRes*.5;
  for(int i=0;i<18;i++){ t=.10+pow((float(i)+j)/18.,1.9)*26.; vec4 q=uVPj*vec4(P+R*t,1.); if(q.w<.15)return vec4(0.); vec2 u=q.xy/q.w*.5+.5; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))return vec4(0.);
    float df=q.w-texelFetch(uAO,ivec2(u*hr),0).g; if(df>.03&&df<.35+(t-t0)*1.3){
      for(int k=0;k<4;k++){float m=(t0+t)*.5;q=uVPj*vec4(P+R*m,1.);u=q.xy/q.w*.5+.5;if(q.w-texelFetch(uAO,ivec2(u*hr),0).g>.03)t=m;else t0=m;}
      vec4 h=uVPp*vec4(P+R*t,1.); if(h.w<.1)return vec4(0.); vec2 v=h.xy/h.w*.5+.5,e=smoothstep(vec2(0.),vec2(.10),v)*smoothstep(vec2(1.),vec2(.90),v);
      return vec4(min(texture(uSR,v).rgb,vec3(12.)),e.x*e.y*smoothstep(26.,16.,t)); } t0=t; }
  return vec4(0.);}
vec3 light(vec3 P,vec3 alb,vec3 N,vec3 G,float rough,float f0,float trans,float ao,vec3 T,float open){
  MIRCUT vec3 V=normalize(uCam-P); SH s=probe(T,open);
  float ssao=1.; if(uAOOn>.5)ssao=texture(uAO,FC.xy/uRes).r; float A=min(ao,ssao); A=ao*mix(1.,ssao,.9);
  vec3 msA=vec3(A)/(vec3(A)+(1.-A)*(1.-alb*.8)); // interreflection-tinted occlusion
  vec3 c=irr(s,N)*alb*msA;
  if(trans>0.)c+=irr(s,-N)*alb*vec3(.9,1.05,.45)*trans*A;
  float nv=max(dot(N,V),.02); vec3 R=reflect(-V,N); R=normalize(mix(R,N,rough*rough*.6));
  float a=max(rough*rough,.02);
  if(uBake<.5){
    vec2 eb=envB(rough,nv);
#ifdef BOAT
    float gz=smoothstep(.02,.34,nv);
#else
    float gz=smoothstep(.0,mix(.10,.38,smoothstep(.18,.45,rough)),nv);
#endif
    float F=f0*eb.x+eb.y*(gGap>0.?1.:gz); vec3 full=rad(openSH(),R),got=rad(s,R); float vis=sat(lum(got)/max(lum(full),1e-4));
    if(gGap>0.){float az=atan(dot(R,vec3(-gFwd.z,0.,gFwd.x)),dot(R,gFwd));float gv=gGap*smoothstep(.95,.10,abs(az))*smoothstep(.02,.10,R.y)*smoothstep(1.35,.55,R.y);vis=mix(vis,1.,gv);got=mix(got,full,gv);} vec3 sp=mix(got,sky(R,1.+rough*7.)*vis,smoothstep(.75,.15,rough)*sat(vis*2.)); 
#ifndef LEAF
    if(uSROn>.5&&uAOOn>.5&&rough<.42){vec4 sr=ssr(P+G*.02,R,rough);sp=mix(sp,sr.rgb,sr.a*smoothstep(.42,.22,rough));}
#endif
   
#ifdef BOAT
    sp*=min(1.,2.6/max(lum(sp),1e-4));
#endif
    c+=sp*F*mix(1.,A*A,.8)*sat(1.+dot(R,G)*3.);
  }
  float gate=open>.5?1.:mix(.10,1.,smoothstep(760.,1060.,T.x+T.z*9.))+.30*smoothstep(.60,.75,nz(vec2(T.x*.006,.31)).x)*smoothstep(1000.,300.,T.x); float sh=uBake>.5?-1.:shadow(P,G); sh=sh<0.?smoothstep(.1,.6,s.sun):sh*mix(1.,smoothstep(0.,.12,s.sun),.0+.6);
  if(uAOOn>.5)sh*=texture(uAO,FC.xy/uRes).b;
  sh*=min(gate,1.); if(trans>0.)sh*=mix(.12,1.,smoothstep(.25,.80,ao)); if(sh>0.){vec3 L=uSunDir;float nl=dot(N,L);vec3 H=normalize(L+V);
    float sd=mix(.62,1.,max(open,smoothstep(1000.,1170.,T.x)));sh*=sd; c+=uSunCol*sh*alb*(trans>0.?vec3(.92,1.0,.62):vec3(1.))*(max(nl,0.)+trans*1.3*vec3(1.,1.1,.4)*max(-nl,0.)*(.5+.8*pow(sat(dot(-V,L)),4.)))/PI;
    if(uBake<.5&&nl>0.){float F=f0+(1.-f0)*pow(1.-max(dot(H,V),0.),5.);
#ifdef BOAT
    F*=smoothstep(.04,.30,nv);
#endif
    c+=uSunCol*sh*nl*min(D_GGX(a,max(dot(N,H),0.)),gGap>0.?60.:trans>0.?.7:9.)*F*.25/max(mix(nv*nl,1.,a),.05);}}

#ifdef BOAT
  c=min(c,vec3(6.));
#endif
  return c;}
vec3 fog(vec3 c,vec3 P,vec3 T,float open){
  if(uBake>.5)return c; vec3 d=P-uCam;float l=length(d);d/=l; float f=1.-exp(-l*l/(l+mix(70.,12.,open))*uFog*mix(.55,1.,open)); SH s=probe(T,open);
  float g=pow(sat(dot(d,uSunDir)*.5+.5),6.); vec3 h=mix(s.a*.2820948*.9,sky(vec3(d.x,abs(d.y)*.5+.12,d.z),6.),mix(.06+.24*g,.25+.55*g,open));
  c=mix(c,h,f*(1.+.8*g)/(1.+.8*g*f)); if(uVolOn>.5&&uAOOn>.5)c+=uSunCol*texture(uVol,FC.xy/uRes).r; return c;}
vec3 tnorm(vec2 n,vec3 N,vec3 Tg,vec3 B,float k){n=(n*2.-1.)*k;return normalize(Tg*n.x+B*n.y+N*sqrt(max(.05,1.-dot(n,n))));}
`;
export function mat(o) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: '#define FC vec4(0.)\n#define MIRCUT\n' + o.vs, fragmentShader: '#define FC gl_FragCoord\n#define MIRCUT if(uMir>.5&&P.y<-.02)discard;\n' + o.fs, uniforms: { ...U, ...(o.uniforms || {}) }, side: o.side ?? THREE.FrontSide, defines: o.defines || {}, transparent: !!o.transparent, depthWrite: o.depthWrite ?? true, depthTest: o.depthTest ?? true, blending: o.blending ?? THREE.NormalBlending });
}
