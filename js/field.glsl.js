// Every point's position is computed on the GPU from its index: no geometry is uploaded.
export const pointVertex = /* glsl */`precision highp float;
uniform float uT,uMix,uIntro,uDpr,uH,uAspect,uFocal,uBokeh,uAlpha,uSide,uPulse,uTurb,uPortrait;
uniform int uA,uB;
uniform mat4 uVP;
uniform vec2 uShift,uPtr,uPulseAt;
uniform float uPart[6];
uniform vec3 uC1,uC2;
uniform float uN;
out vec4 vCol;
out float vSoft;
const float TAU=6.2831853;
uint st;
float rnd(){st=st*747796405u+2891336453u;uint w=((st>>((st>>28u)+4u))^st)*277803737u;w=(w>>22u)^w;return float(w)/4294967295.;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float wav(vec2 p){return sin(p.x*1.1+sin(p.y*.7)*1.3)*.5+sin(p.y*1.7+p.x*.6)*.3+sin(p.x*2.9-p.y*1.3)*.16+sin(p.x*6.1+p.y*3.7)*.07;}
vec4 q,r; float gA,gS;

// 0. Swarm: nested orbits whose tilt precesses ring by ring
vec4 swarm(){
  if(r.w<.10){float a=q.x*TAU+uT*.2,z=q.y*2.-1.;return vec4(vec3(cos(a)*sqrt(1.-z*z),z,sin(a)*sqrt(1.-z*z))*(.42+.05*sin(a*5.+z*9.+uT)),1.);}
  if(r.w<.16){vec3 d=normalize(q.xyz-.5+1e-4);gA=.5;return vec4(d*(4.+r.x*9.),.25);}
  float k=floor(q.x*72.)/72.;
  float R=mix(.8,3.5,pow(k,.85));
  float a=q.y*TAU+uT*.34/R; a+=.16*sin(a*5.+k*31.);
  vec3 p=vec3(cos(a),0.,sin(a))*R+(r.xyz-.5)*.018;
  p.yz*=rot(k*3.7+uT*.035); p.xy*=rot(k*2.1+.35);
  float run=pow(.5+.5*sin(a*3.-uT*1.1+k*44.),14.);
  gA=.5+run*1.3;
  return vec4(p,run*.9+smoothstep(.35,0.,k)*.5);
}
// 1. Two worlds, one either side
vec4 binary(){
  float s=r.w<.5?-1.:1.,grow=1.+.16*max(0.,s*uSide)-.1*max(0.,-s*uSide);
  float z=q.x*2.-1.,a=q.y*TAU; vec3 p;
  if(s<0.){ // agents: many meridians
    float m=floor(q.y*48.)/48.*TAU; a=m+uT*.12;
    p=vec3(cos(a)*sqrt(1.-z*z),z,sin(a)*sqrt(1.-z*z))*1.18;
    if(r.x<.3){float b=q.y*TAU-uT*.3;float R=1.42+floor(r.y*7.)*.075;p=vec3(cos(b)*R,0.,sin(b)*R);p.xy*=rot(.42);}
  }else{      // assets: stacked strata
    z=(floor(q.x*30.)+.5)/15.-1.; a+=uT*.12*(1.+z);
    p=vec3(cos(a)*sqrt(1.-z*z),z,sin(a)*sqrt(1.-z*z))*(1.18+.09*wav(vec2(a*2.,z*5.+uT*.3)));
    p.xy*=rot(-.3);
  }
  p*=grow; p+=mix(vec3(s*2.05,0.,0.),vec3(0.,-s*2.38,0.),uPortrait);
  if(uPortrait>.5)p*=.7;
  gA=.8;
  return vec4(p,s<0.?.04:.96);
}
// 2. Concert hall: tiers of players around one conductor
vec4 hall(){
  if(r.w<.03){gA=1.6;float a=q.x*TAU+q.y*9.-uT;float R=.1*pow(r.x,2.5);return vec4(cos(a)*R,q.y*q.y*6.-.1,sin(a)*R,1.);}
  if(r.w<.07){gA=.4;return vec4((q.xyz-.5)*vec3(16.,7.,14.)+vec3(0.,2.,0.),.2);}
  float row=floor(sqrt(q.x*.97+.03)*30.); float R=1.+row*.17;
  float seats=floor(R*42.); float u=(floor(q.y*seats)+.5)/seats;
  float sec=floor(u*6.); float inS=abs(fract(u*6.)-.5);
  float a=mix(-.16,3.3016,u);
  int si=int(clamp(sec,0.,5.)); float f=uPart[si];
  float w=pow(.5+.5*sin(R*3.4-uT*1.7+sec*.9),3.);
  float h=.05+w*.13+f*(.22+.3*pow(.5+.5*sin(R*5.-uT*3.+u*50.),2.));
  if(inS>.46)h*=.1;
  vec3 p=vec3(cos(a)*R,row*.085+q.z*h,-sin(a)*R);
  p.xz+=(r.xy-.5)*.02;
  float any=max(max(max(uPart[0],uPart[1]),max(uPart[2],uPart[3])),max(uPart[4],uPart[5]));
  gA=mix(.5+w*.5,.22+w*.14,any)+f*.95; gS=1.+f*.35;
  return vec4(p,f*.95+(1.-any)*w*.35);
}
// 3. Tunnel: work in transit
vec4 tunnel(){
  float lane=floor(q.x*90.),a=lane/90.*TAU; float sp=.5+fract(lane*.618)*1.;
  float z=fract(q.y+uT*.022*sp);
  float R=2.5+.55*sin(a*3.+z*7.+uT*.15)+floor(r.x*3.)*.8; a+=z*1.1;
  float run=pow(.5+.5*sin(z*60.+lane*2.4),10.);
  gA=(.3+run*1.5)*smoothstep(1.,.93,z)*smoothstep(0.,.12,z);
  return vec4(cos(a)*R+r.y*.01,sin(a)*R,mix(-34.,9.,z),run*(fract(lane*.37)>.72?1.:.15));
}
// 4. Terrain: a market drawn as mountain ranges
vec4 terrain(){
  float n=64.; float zi=floor(q.y*n); float x=(q.x-.5)*mix(34.,15.,q.y);
  float z=(zi+fract(uT*.22))/n; float wz=zi-floor(uT*.22); 
  float amp=.5+1.9*smoothstep(.75,.0,z);
  float y=wav(vec2(x*.55,wz*.16))*.8+wav(vec2(x*1.9+7.,wz*.31))*.28+.05*sin(x*17.+wz*3.);
  y=max(y,-.35)*amp;
  float drop=r.x<.22?r.y*r.y*.55:0.;
  gA=(r.x<.22?.35*(1.-r.y):.95)*smoothstep(0.,.05,z)*smoothstep(1.,.95,z);
  return vec4(x,y-drop,mix(-22.,7.,z),smoothstep(.4,1.4,y));
}
// 5. Lattice: exact, checkable structure
vec4 lattice(){
  float n=6.,L=8.; vec3 g=(floor(q.xyz*n)+.5)/n-.5; float ax=floor(r.x*3.); float l=r.y-.5;
  vec3 p=ax<.5?vec3(l,g.yz):ax<1.5?vec3(g.x,l,g.z):vec3(g.xy,l);
  p+=(vec3(q.w,r.w,fract(q.w*17.))-.5)*.004; float node=smoothstep(.07,0.,abs(fract(r.y*n)-.5));
  float run=pow(.5+.5*sin(r.y*20.-uT*1.2+dot(g,vec3(31.,17.,23.))),24.);
  p*=L; p.xz*=rot(uT*.03+.5); p.yz*=rot(.42);
  gA=.55+node*.9+run*1.2; gS=1.+node*.9+run*.6;
  return vec4(p,run);
}
// 6. The mark: a monumental M
vec4 mark(){
  if(r.w<.17){float a=q.x*TAU+uT*.05,R=3.3+pow(q.y,1.6)*9.;gA=.5;return vec4(cos(a)*R,-1.35+(r.x-.5)*.03+.05*sin(R*4.-uT),sin(a)*R,.1+.6*step(.96,r.y));}
  float w=.5,h=1.3; vec2 p; float v=q.y; float e=(floor(q.x*16.)+.5)/16.-.5;
  if(r.x<.25)p=vec2(-1.5+e*w,mix(-h,h,v));
  else if(r.x<.5)p=vec2(1.5+e*w,mix(-h,h,v));
  else{float s=r.x<.75?-1.:1.;p=vec2(s*mix(1.5,0.,v)+e*w*1.12,mix(h,-.75,v));}
  float d=(floor(q.z*9.)/8.-.5)*.95;
  vec3 o=vec3(p,d)+(vec3(r.y,r.z,fract(r.y*7.))-.5)*.008;
  float run=pow(.5+.5*sin(v*9.-uT*1.4+d*6.),16.);
  o.xz*=rot(sin(uT*.22)*.32);
  gA=.5+run*1.3; return vec4(o,.82+run*.18);
}
vec4 shape(int i){
  gA=1.;gS=1.;
  if(i==0)return swarm(); if(i==1)return binary(); if(i==2)return hall(); if(i==3)return tunnel();
  if(i==4)return terrain(); if(i==5)return lattice(); return mark();
}
void main(){
  st=uint(gl_VertexID)*1973u+9277u; rnd();
  q=vec4(rnd(),rnd(),rnd(),rnd()); r=vec4(rnd(),rnd(),rnd(),rnd());
  vec4 a=shape(uA); float aA=gA,sA=gS,m=0.;
  if(uA!=uB&&uMix>0.){
    m=smoothstep(0.,1.,clamp(uMix*1.7-q.w*.7,0.,1.));
    vec4 b=shape(uB); a=mix(a,b,m); aA=mix(aA,gA,m); sA=mix(sA,gS,m);
    float k=sin(m*3.14159)*uTurb;
    a.xyz+=k*vec3(sin(a.y*1.7+q.x*5.),cos(a.z*1.3+q.y*5.),sin(a.x*1.9+q.z*5.))*.9;
  }
  float it=clamp(uIntro*1.5-q.w*.5,0.,1.); it=1.-pow(1.-it,4.);
  a.xyz*=it;
  vec4 c=uVP*vec4(a.xyz,1.);
  float depth=c.w; vec2 ndc=c.xy/max(depth,.001);
  ndc+=uShift;
  vec2 asp=vec2(uAspect,1.);
  vec2 d=(ndc-uPtr)*asp; float g=exp(-dot(d,d)*16.);
  ndc+=normalize(d+1e-5)*g*.075/asp;
  vec2 e=(ndc-uPulseAt)*asp; float el=length(e);
  float ring=exp(-pow((el-uPulse*1.5)*7.,2.))*exp(-uPulse*1.4)*step(uPulse,6.);
  ndc+=normalize(e+1e-5)*ring*.13/asp;
  float px=uH*.0052*sA/max(depth,.05);
  float coc=min(abs(1./uFocal-1./max(depth,.05))*uBokeh*uH,30.*uDpr)*step(.86,q.w);
  float s=max(px+coc,1.15*uDpr);
  float en=clamp(px*px/(s*s),.012,1.); en=mix(en,1.,.18*step(coc,.5));
  vCol=vec4(mix(uC1,uC2,clamp(a.w,0.,1.)),uAlpha*aA*en*(1.+g*.8+ring*4.)*it);
  vCol.a*=smoothstep(.15,.9,depth);
  vSoft=clamp(coc/s,0.,1.);
  gl_Position=depth<.1?vec4(9.,9.,9.,1.):vec4(ndc,0.,1.);
  gl_PointSize=s;
}`;

export const pointFragment = /* glsl */`precision highp float;
in vec4 vCol; in float vSoft; uniform float uInk; out vec4 o;
void main(){
  float d=length(gl_PointCoord-.5)*2.;
  float a=mix(smoothstep(1.,.3,d),smoothstep(1.,.86,d)*(.7+.3*d),vSoft);
  a=min(a*vCol.a,1.); o=vec4(vCol.rgb*a,a*uInk);
}`;

export const glowFragment = /* glsl */`precision highp float;
uniform vec2 uRes,uAt; uniform vec3 uG; uniform float uStar,uHaze,uInk,uT; out vec4 o;
void main(){
  vec2 p=(gl_FragCoord.xy/uRes*2.-1.-uAt)*vec2(uRes.x/uRes.y,1.); float d=length(p);
  float s=uStar*(.035/(d*d*3.+.05)+.10*exp(-d*2.2)); 
  float h=uHaze*exp(-d*1.15)*.34;
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  vec3 c=uG*(h+s)+vec3(1.,.95,.86)*uStar*.012/(d*d*9.+.03); c+=n/170.*step(.001,h+s);
  o=vec4(max(c,0.),clamp(h+s,0.,1.)*uInk);
}`;
