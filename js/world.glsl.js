// One sky function lights everything: the dome, the fog on every object, and the sea.
export const common = /* glsl */`
precision highp float;
uniform float uT,uPulse; uniform vec3 uGate;
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec3 air(vec3 d){
  float h=max(d.y,0.),az=pow(max(dot(normalize(d.xz+1e-5),vec2(0.,-1.)),0.),16.);
  vec3 c=mix(vec3(.012,.060,.110),vec3(.003,.011,.036),smoothstep(0.,.55,h));
  c+=vec3(.020,.085,.115)*exp(-h*7.);
  c+=vec3(.74,.30,.07)*exp(-h*10.)*(az*.62+.035);
  return c;
}
vec3 fog(vec3 c,vec3 w,float k){
  vec3 v=w-cameraPosition; float d=length(v); v/=d; v.y=max(v.y,.0);
  float f=1.-exp(-pow(d*k,1.5)); f=max(f,exp(-max(w.y,0.)*.42)*smoothstep(20.,120.,d)*.75);
  return mix(c,air(v),clamp(f,0.,1.));
}`;

export const skyVertex = /* glsl */`varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`;
export const skyFragment = common + /* glsl */`
varying vec3 vD;
void main(){
  vec3 d=normalize(vD); vec3 c=air(d); float h=d.y;
  // stars
  vec2 sp=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)))*70.; vec2 id=floor(sp); float r=h21(id);
  vec2 o=fract(sp)-.5-(vec2(h21(id+7.),h21(id+13.))-.5)*.6;
  c+=smoothstep(.07,.0,length(o))*step(.86,r)*(.5+.5*sin(uT*(.6+r*2.)+r*90.))*smoothstep(.12,.45,h)*vec3(.9,1.05,1.2)*1.5;
  // aurora: hanging curtains
  float x=atan(d.x,-d.z);
  for(int i=0;i<2;i++){
    float k=float(i),b=.27+k*.13+.07*sin(x*2.3+uT*.05+k*2.)+.06*(vn(vec2(x*3.+uT*.06,k*9.))-.5);
    float y=h-b, ray=.35+.65*vn(vec2(x*46.+k*31.,uT*.12)), wide=vn(vec2(x*2.2-uT*.04,k*5.+uT*.03));
    float a=smoothstep(-.012,.012,y)*exp(-y*8.5)*ray*smoothstep(.25,.8,wide);
    c+=a*mix(vec3(.06,.80,.58),vec3(.06,.26,.80),clamp(y*5.,0.,1.))*(.50-k*.16);
  }
  // the ringed world, lit from below the horizon
  vec3 pd=normalize(vec3(-.43,.235,-1.)),ux=normalize(cross(vec3(0,1,0),pd)),uy=cross(pd,ux);
  if(dot(d,pd)>.5){
    vec2 q=vec2(dot(d,ux),dot(d,uy))/dot(d,pd)/.165; q.x=-q.x; float rr=dot(q,q);
    float tl=-.42; vec2 e=mat2(cos(tl),-sin(tl),sin(tl),cos(tl))*q; vec2 ring=vec2(e.x,e.y/.20); float rl=length(ring);
    float band=smoothstep(1.32,1.38,rl)*smoothstep(2.25,2.05,rl)*(.45+.55*vn(vec2(rl*26.,1.)))*(1.-.85*smoothstep(.03,.0,abs(rl-1.82)));
    vec3 pc=vec3(0.); float pa=smoothstep(1.02,.985,sqrt(rr));
    if(rr<1.05){
      vec3 n=vec3(q,sqrt(max(0.,1.-rr))); float l=max(dot(n,normalize(vec3(.72,-.55,.28))),0.);
      float st=fbm(vec2(e.x*1.2+fbm(e*3.)*1.1,e.y*7.));
      pc=mix(vec3(.55,.30,.17),vec3(1.0,.74,.46),st)*l*.62+air(d)*.9+vec3(.12,.4,.5)*pow(1.-n.z,3.)*.35;
    }
    float front=step(e.y,0.);
    vec3 rc=vec3(1.,.78,.52)*band*.34; float shade=1.-.9*(1.-front)*0.;
    c=mix(c,c+rc*shade,1.-front); c=mix(c,pc,pa); c=mix(c,c*(1.-band*.45)+rc,front);
  }
  // high cloud, catching the dawn
  if(h>.0){vec2 cp=d.xz/(h+.16)*1.15+vec2(uT*.006,0.);float cl=smoothstep(.50,.88,fbm(cp*vec2(.8,2.2)));c=mix(c,air(vec3(d.x,h*.3,d.z))*1.2+vec3(.05,.022,.008),cl*.42*smoothstep(.0,.08,h)*smoothstep(.7,.2,h));}
  gl_FragColor=vec4(c,1.);
}`;

// kind 0 rock, 1 tower, 2 gate block
export const solidVertex = common + /* glsl */`
attribute float aSeed; uniform float uBob; varying vec3 vW,vL,vN; varying float vS;
void main(){
  mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=modelMatrix*instanceMatrix; vS=aSeed;
  #else
  vS=uBob;
  #endif
  vec4 w=m*vec4(position,1.); vL=position*vec3(length(m[0].xyz),length(m[1].xyz),length(m[2].xyz));
  #ifdef USE_INSTANCING
  w.y+=uBob*sin(uT*.35+vS*40.)*.5;
  #endif
  vec3 sc=vec3(length(m[0].xyz),length(m[1].xyz),length(m[2].xyz)); vN=mat3(m)*(normal/(sc*sc)); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
}`;
export const solidFragment = common + /* glsl */`
uniform float uKind,uGlow; varying vec3 vW,vL,vN; varying float vS;
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,s=b-a;return length(q-s*clamp(dot(q,s)/max(dot(s,s),1e-4),0.,1.));}
float glyph(vec2 p,float s){float d=9.;for(int i=0;i<4;i++){float k=s*17.+float(i)*3.7;vec2 a=floor(vec2(h11(k),h11(k+1.3))*3.)*.5,b=floor(vec2(h11(k+2.1),h11(k+4.9))*3.)*.5;d=min(d,seg(p,a*vec2(.62,.8)+vec2(.19,.1),b*vec2(.62,.8)+vec2(.19,.1)));}return smoothstep(.065,.03,d);}
void main(){
  vec3 N=normalize(uKind<.5?cross(dFdx(vW),dFdy(vW)):vN),V=normalize(vW-cameraPosition); if(dot(N,V)>0.)N=-N;
  float n=fbm(vL.xy*.9+vL.z*.7+vS*9.);
  vec3 alb=mix(vec3(.05,.075,.095),vec3(.15,.18,.20),n);
  vec3 L=uGate-vW; float d2=dot(L,L); L=normalize(L);
  vec3 c=alb*(vec3(.06,.15,.22)*(.55+.45*N.y)+vec3(.55,1.05,1.15)*max(dot(N,L)*.75+.25,0.)*uGlow*75./(120.+d2));
  c+=alb*vec3(1.0,.48,.18)*max(dot(N,normalize(vec3(.12,.10,-1.))),0.)*1.7;
  c+=vec3(1.,.52,.20)*pow(1.-abs(dot(N,V)),4.)*max(-V.z,0.)*.14;
  if(uKind<.5){ // rock: luminous moss on the upper faces
    float top=smoothstep(.45,.85,N.y); c=mix(c,vec3(.02,.10,.09)*(1.+n),top*.8);
    c+=top*vec3(.15,.95,.70)*smoothstep(.72,.80,vn(vL.xz*2.3+vS*7.))*.55;
  }else if(uKind<1.5){ // tower: lit windows
    float a=atan(vL.x,vL.z)/6.2832*18.; vec2 g=vec2(a,vL.y*1.15),id=floor(g),f=fract(g);
    float on=step(.70,h21(id+floor(vS*91.)))*step(.22,f.x)*step(f.x,.62)*step(.25,f.y)*step(f.y,.72)*step(abs(N.y),.5);
    float dd=length(vW-cameraPosition); on*=smoothstep(150.,30.,dd); on+=.085*smoothstep(40.,140.,dd)*step(abs(N.y),.5);
    c+=mix(vec3(1.7,.92,.36),vec3(.45,1.5,1.6),step(.86,h11(id.y+vS*50.)))*on*1.15;
  }else{ // gate: runes that light in sequence around the ring
    float face=step(.8,abs(normal_z(N))); vec2 p=vL.xy; float ang=atan(vW.y-uGate.y,vW.x);
    vec2 g=vec2(p.x*.95,p.y*.95)+.5; vec2 id=floor(g); float gl=glyph(fract(g),h21(id+vS*53.))*step(abs(p.y),1.02);
    float run=pow(.5+.5*sin(ang*2.-uT*.8),6.),hit=exp(-pow((uPulse*1.6-1.)*2.,2.));
    c+=face*gl*mix(vec3(1.9,1.05,.38),vec3(.5,1.8,2.),run)*(.55+run*2.2+hit*3.)*uGlow;
    c+=vec3(.35,1.15,1.35)*smoothstep(.55,1.,dot(N,L))*uGlow*.28;
  }
  gl_FragColor=vec4(fog(c,vW,uKind>1.5?.0035:.0078),1.);
}`.replace('normal_z(N)', 'N.z');

// a serpent of light: every scale finds its own place on a looping path
export const serpentVertex = common + /* glsl */`
attribute float aSeed; uniform float uCount; varying vec3 vN,vW; varying float vS,vK,vA;
vec3 path(float a){return vec3(cos(a)*31.+sin(a*3.)*3.,15.-sin(a)*4.5+sin(a*2.+.6)*4.5+sin(a*7.)*.7,-9.+sin(a)*24.);}
void main(){
  float s=aSeed; float a=uT*.115-s*2.5-1.0;
  vec3 p=path(a),t=normalize(path(a+.01)-p),r=normalize(cross(t,vec3(0,1,0))),u=cross(r,t);
  float w=mix(.5,1.,smoothstep(0.,.07,s))*pow(1.-s,.7)*.86+.06; w*=1.+.16*exp(-pow((s-.09)*16.,2.));
  vec3 q=position; float fin=step(1.5,q.y); q.y=fin>.5?1.+(q.y-1.)*(1.+.5*sin(s*60.))*smoothstep(.03,.12,s):q.y;
  vec3 pos=p+(r*q.x+u*q.y)*w+t*q.z*(.55+w*.5);
  vN=normalize(r*normal.x+u*normal.y+t*normal.z); vW=pos; vS=s; vK=q.z+fin; vA=fin>.5?9.:atan(position.x,position.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
export const headVertex = /* glsl */`varying vec3 vN,vW;varying float vS,vK,vA;void main(){vA=9.;vec4 w=modelMatrix*vec4(position,1.);vN=mat3(modelMatrix)*normal;vW=w.xyz;vS=.04;vK=uv.x>1.5?-.45:1.;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const serpentFragment = common + /* glsl */`
varying vec3 vN,vW; varying float vS,vK,vA;
void main(){
  vec3 N=normalize(vN),V=normalize(vW-cameraPosition); if(dot(N,V)>0.)N=-N;
  float rim=pow(1.-abs(dot(N,V)),2.2), run=pow(.5+.5*sin(vS*42.-uT*2.4),8.);
  vec3 c=vec3(.012,.05,.07)+vec3(.10,.62,.72)*rim*.55+vec3(1.7,.95,.35)*smoothstep(-.55,-.05,-abs(vK+.45))*(vA>4.?.25+run*1.7:run*.25);
  if(vA<4.){ // overlapping scales, gold-edged, over a pale belly
    float row=vS*150.+vK*.38,ri=floor(row); vec2 g=vec2(fract(vA*2.2282+mod(ri,2.)*.5)-.5,fract(row)); float e=length(vec2(g.x*1.5,g.y*.95-.12));
    float edge=smoothstep(.10,.0,abs(e-.62)),back=smoothstep(2.6,1.2,abs(vA));
    c*=mix(1.,.45+.75*smoothstep(.75,.1,e),back); c+=edge*back*mix(vec3(.10,.55,.62),vec3(1.5,.85,.30),run*.8+.2)*(.30+run*1.1); c=mix(c,c*1.2+vec3(.10,.085,.06),1.-back);
  }
  c+=vec3(.9,.5,.2)*max(dot(N,normalize(vec3(0.,.1,-1.))),0.)*.35;
  gl_FragColor=vec4(fog(c,vW,.0062),1.);
}`;

export const lanternVertex = common + /* glsl */`
uniform float uPx; attribute vec4 aR; varying vec3 vC; varying float vA;
void main(){
  float k=fract(aR.w+uT*(.012+aR.x*.012)),e=k*k*(3.-2.*k); float a=aR.x*6.2832+k*5.; float side=aR.y<.5?-1.:1.;
  vec3 s=vec3(side*(18.+aR.z*62.),1.5+aR.x*26.,30.-aR.y*85.),g=uGate+vec3(0.,0.,2.);
  vec3 p=mix(s,g,e)+vec3(cos(a),sin(a*1.3)*.7,sin(a))*(1.-e)*(3.+aR.z*7.)*vec3(1.,.8,1.);
  p.y=max(p.y,.6); vec4 v=viewMatrix*vec4(p,1.); float d=-v.z;
  vA=smoothstep(0.,.08,k)*smoothstep(1.,.93,k)*(.55+.45*sin(uT*1.7+aR.y*60.))*smoothstep(1.,6.,d); vC=mix(vec3(2.2,1.15,.42),vec3(.6,1.9,2.1),smoothstep(.72,1.,e));
  gl_Position=projectionMatrix*v; gl_PointSize=clamp(uPx*(.16+aR.z*.20)/d,1.,34.);
}`;
export const lanternFragment = /* glsl */`varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*(exp(-d*d*7.)*1.2+exp(-d*2.6)*.16*(1.-d))*vA*step(d,1.),1.);}`;

// additive planes: 0 portal, 1 rays, 2 waterfall, 3 mist, 4 beam
export const lightVertex = /* glsl */`varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const lightFragment = common + /* glsl */`
uniform float uMode,uGlow,uSeed; varying vec2 vUv; varying vec3 vW;
void main(){
  vec2 p=vUv*2.-1.; float r=length(p),a=atan(p.y,p.x); vec3 c=vec3(0.);
  if(uMode<.5){
    if(r>1.)discard; float sw=a+3.4/(r+.28)-uT*.28; vec2 q=vec2(cos(sw),sin(sw))*r*2.3;
    float f=fbm(q+uT*.08),f2=fbm(q*2.3-uT*.13+f*2.);
    c=mix(vec3(.02,.16,.24),vec3(.25,1.15,1.35),smoothstep(.35,.85,f2+r*.18))*(.45+f*.9);
    c+=vec3(1.9,1.35,.72)*exp(-r*r*7.)*(.8+.2*sin(uT*.9))+vec3(1.4,.8,.3)*pow(r,14.)*1.6;
    c*=uGlow*.44;
  }else if(uMode<1.5){
    float ray=vn(vec2(a*7.,uT*.10))*.6+vn(vec2(a*19.+4.,-uT*.16))*.4;
    c=mix(vec3(.30,.85,1.),vec3(1.2,.66,.28),smoothstep(.2,.7,r))*pow(ray,2.2)*smoothstep(1.,.25,r)*smoothstep(.20,.34,r)*.15*uGlow;
  }else if(uMode<2.5){
    float s=vn(vec2(vUv.x*22.+uSeed*9.,vUv.y*2.6+uT*1.1))*vn(vec2(vUv.x*60.,vUv.y*7.+uT*2.1));
    c=vec3(.42,.95,1.05)*pow(s,1.3)*smoothstep(0.,.45,vUv.y)*smoothstep(0.,.25,vUv.x)*smoothstep(1.,.75,vUv.x)*.75;
  }else if(uMode<3.5){
    float m=fbm(vec2(vUv.x*7.+uSeed*5.+uT*.018,vUv.y*1.8-uT*.01));
    c=air(normalize(vec3((vW-cameraPosition).x,2.,(vW-cameraPosition).z)))*smoothstep(.36,.85,m)*smoothstep(0.,.25,vUv.y)*pow(max(1.-vUv.y,0.),1.6)*smoothstep(0.,.2,vUv.x)*smoothstep(1.,.8,vUv.x)*.75*smoothstep(4.,22.,length(vW-cameraPosition));
  }else{
    c=vec3(.40,1.05,1.15)*pow(max(0.,1.-abs(p.x)),5.)*pow(max(1.-vUv.y,0.),1.5)*(.75+.25*vn(vec2(p.x*9.,vUv.y*6.-uT*.6)))*.26*uGlow;
  }
  gl_FragColor=vec4(c,1.);
}`;

export const seaShader = {
  name: 'Sea',
  uniforms: { tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null }, uT: { value: 0 }, uPulse: { value: 99 }, uGate: { value: null }, uGlow: { value: 1 } },
  vertexShader: /* glsl */`uniform mat4 textureMatrix;varying vec4 vP;varying vec3 vW;void main(){vP=textureMatrix*vec4(position,1.);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: common + /* glsl */`
uniform sampler2D tDiffuse; uniform float uGlow; varying vec4 vP; varying vec3 vW;
float wave(vec2 p){return vn(p*.55+vec2(uT*.20,uT*.13))*.55+vn(p*1.35-vec2(uT*.26,-uT*.10))*.3+vn(p*3.4+vec2(uT*.4,uT*.5))*.15;}
void main(){
  vec3 v=vW-cameraPosition; float d=length(v); v/=d; vec2 p=vW.xz*vec2(.8,1.); float e=.12;
  float w0=wave(p); vec2 n=vec2(wave(p+vec2(e,0.))-w0,wave(p+vec2(0.,e))-w0)/e;
  float g=length(vW.xz-uGate.xz), ring=exp(-pow((g-uPulse*34.)*.16,2.))*exp(-uPulse*.7); n+=normalize(vW.xz-uGate.xz+1e-3)*ring*.8;
  vec2 uv=vP.xy/vP.w, k=n*vec2(.030,.085)*smoothstep(0.,9.,d);
  vec3 r=vec3(0.); for(int i=0;i<5;i++){float s=float(i)/4.;r+=texture2D(tDiffuse,uv+k*(.55+s*.9)+vec2(0.,-.012*s)).rgb*(1.-s*.55);} r/=3.625;
  float F=.10+.90*pow(1.-max(-v.y,0.),3.2);
  vec3 c=mix(vec3(.004,.022,.034),r,F*.92);
  c+=vec3(.35,1.05,1.15)*ring*.55+vec3(.25,.8,.9)*exp(-max(g-11.,0.)*.16)*.16*uGlow;
  vec3 h=air(normalize(vec3(v.x,.015,v.z))); c=mix(c,h,smoothstep(130.,430.,d));
  gl_FragColor=vec4(c,1.);
}`
};

// final image: filmic grade, and the hole through which the next world is seen
export const gradeFragment = /* glsl */`
precision highp float;
uniform sampler2D tMap; uniform vec3 uHole; uniform float uOpen,uAspect,uShade,uT,uFade; uniform vec2 uRes; varying vec2 vUv;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 p=vUv*2.-1.; vec3 c=texture2D(tMap,vUv).rgb;
  float port=step(uAspect,.8); float dark=mix(1.,mix(.30,.13,port),smoothstep(mix(.05,.22,port),mix(-.62,-.25,port),p.y)*uShade); dark*=1.-.35*smoothstep(.72,1.05,p.y)*uShade; dark*=1.-.22*dot(p*vec2(.8,.6),p*vec2(.8,.6)); c*=dark;
  c=aces(c*1.08); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
  vec2 q=(p-uHole.xy)*vec2(uAspect,1.); float r=length(q),a=atan(q.y,q.x);
  float wob=sin(a*5.+uT*1.3)*.5+sin(a*9.-uT*1.9)*.3+sin(a*17.+uT*2.7)*.2, R=uHole.z*(uOpen*1.06-.06)*(1.+wob*.035*(1.-uOpen));
  float k=smoothstep(R-.012,R+.02,r)*step(.001,uOpen)+step(uOpen,.001);
  float live=smoothstep(0.,.08,uOpen)*(1.-smoothstep(.86,1.,uOpen));
  vec3 rim=(vec3(.55,1.,1.)*exp(-abs(r-R)*26.)*.8+vec3(1.,.78,.42)*exp(-abs(r-R)*70.))*live;
  float gr=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; c+=gr/160.;
  k*=uFade; gl_FragColor=vec4(c*k+rim*uFade,k);
}`;
