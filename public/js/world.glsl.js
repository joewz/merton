// One light function serves everything: the backdrop, the haze on every object, and reflections in metal and floor.
export const common = /* glsl */`
precision highp float;
uniform float uT,uPulse; uniform vec3 uGate;
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
vec3 air(vec3 d){
  float h=max(d.y,0.),az=pow(max(dot(normalize(d.xz+1e-5),vec2(0.,-1.)),0.),10.);
  vec3 c=mix(vec3(.007,.015,.026),vec3(.0015,.004,.009),smoothstep(0.,.5,h));
  c+=vec3(.026,.052,.078)*exp(-h*8.)*(.22+.78*az);
  c+=vec3(.60,.70,.78)*exp(-h*55.)*az*.22;
  return c;
}
vec3 fog(vec3 c,vec3 w,float k){
  vec3 v=w-cameraPosition; float d=length(v); v/=d; v.y=max(v.y,0.);
  return mix(c,air(v),clamp(1.-exp(-pow(d*k,1.6)),0.,1.));
}
// a wave of light that starts at the aperture when the visitor clicks
float wavefront(float g){return exp(-pow((g-uPulse*46.)*.12,2.))*exp(-uPulse*.75);}`;

export const skyVertex = /* glsl */`varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`;
export const skyFragment = common + /* glsl */`varying vec3 vD;void main(){gl_FragColor=vec4(air(normalize(vD)),1.);}`;

// kind 0 machined metal, 1 column, 2 ceiling block
export const solidVertex = common + /* glsl */`
attribute float aSeed; uniform float uKind; varying vec3 vW,vL,vN,vS3; varying vec2 vUv; varying float vS,vH;
void main(){
  mat4 m=modelMatrix; vS=0.; vH=0.;
  #ifdef USE_INSTANCING
  m=modelMatrix*instanceMatrix; vS=aSeed;
  #endif
  vec3 sc=vec3(length(m[0].xyz),length(m[1].xyz),length(m[2].xyz));
  vec4 w=m*vec4(position,1.); vL=position*sc; vS3=sc; vUv=uv;
  if(uKind>1.5){ // each block holds its own height; together they carry a slow wave
    vec3 o=m[3].xyz; vH=sin(o.x*.052+uT*.30)*cos(o.z*.043-uT*.22)*.6+sin((o.x+o.z)*.031-uT*.17)*.4; w.y+=vH*3.6;
  }
  vN=mat3(m)*(normal/(sc*sc)); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
}`;
export const solidFragment = common + /* glsl */`
uniform float uKind,uGlow; varying vec3 vW,vL,vN,vS3; varying vec2 vUv; varying float vS,vH;
void main(){
  vec3 N=normalize(vN),V=normalize(vW-cameraPosition); if(dot(N,V)>0.)N=-N;
  float dist=length(vW-cameraPosition),fr=pow(max(1.-abs(dot(N,V)),0.),4.);
  vec3 L=uGate-vW; float d2=dot(L,L); L=normalize(L); vec3 R=reflect(V,N);
  // dark anodised metal: mostly what it reflects, plus light from the aperture
  vec3 c=vec3(.010,.014,.019)*(1.+vS*.5);
  c+=air(vec3(R.x,abs(R.y),R.z))*(.16+.84*fr)*.8;
  c+=vec3(.55,.74,.88)*(max(dot(N,L),0.)*.040+pow(max(dot(R,L),0.),18.)*.16)*uGlow*420./(260.+d2);
  // bevels catch the light
  vec2 e=min(vUv,1.-vUv)/max(fwidth(vUv),1e-5); float edge=smoothstep(1.6,.4,min(e.x,e.y))*smoothstep(150.,20.,dist);
  c+=vec3(.34,.46,.55)*edge*(uKind<.5?.17:.09);
  if(uKind>.5&&uKind<1.5){ // column: one recessed line of light, signalled down the hall towards the aperture
    float inner=step(.5,-sign(vW.x)*N.x), w=max(.055,dist*.0011);
    float line=smoothstep(w*1.5,w*.6,abs(vL.z))*inner*step(vW.y,40.);
    float run=pow(max(.5+.5*sin(vW.z*.085+uT*1.15),0.),10.), hit=wavefront(length(vW.xz-uGate.xz));
    c+=line*(vec3(.30,.46,.58)*.55+vec3(1.5,1.75,1.9)*run+vec3(2.2,1.5,.6)*hit*2.);
    c+=vec3(.20,.30,.38)*inner*exp(-abs(vL.z)*2.4)*(.10+run*.42);
  }else if(uKind>1.5){ // ceiling: light held in the joints, stronger where a block rises
    float under=step(.5,-N.y), side=1.-abs(N.y);
    c+=vec3(.26,.40,.50)*under*edge*.30;
    c+=vec3(.30,.48,.60)*side*smoothstep(.1,1.,vH)*.30;
  }else{
    float hit=wavefront(length(vW.xy-uGate.xy)); c+=vec3(1.5,1.05,.45)*hit*edge*2.;
  }
  gl_FragColor=vec4(fog(c,vW,uKind<.5?.0030:.0068),1.);
}`;

// hairline light: rings and graduations around the aperture. vUv.x runs along the arc.
export const lineVertex = /* glsl */`varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;
  #ifdef USE_INSTANCING
  vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
  #else
  vec4 w=modelMatrix*vec4(position,1.);
  #endif
  vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const lineFragment = common + /* glsl */`
uniform vec3 uTint; uniform float uRun; varying vec2 vUv; varying vec3 vW;
void main(){
  float a=atan(vW.y-uGate.y,vW.x)/6.2831853, run=pow(max(.5+.5*cos((a-uT*uRun)*6.2831853),0.),40.)*step(.0001,abs(uRun));
  float near=smoothstep(2.,14.,length(vW-cameraPosition));
  gl_FragColor=vec4(fog(uTint*(1.+run*3.5+wavefront(length(vW.xy-uGate.xy))*3.),vW,.003),1.)*near;
}`;

// work in transit: straight legs and right angles, every route ending inside the aperture
export const routeVertex = common + /* glsl */`
attribute vec4 aR; varying vec3 vC; varying float vK;
void main(){
  float side=aR.x<.5?-1.:1., gold=step(.84,fract(aR.w*17.));
  vec2 end=vec2(cos(aR.y*6.2832),sin(aR.y*6.2832))*(1.5+7.*sqrt(aR.z)); end=floor(end/1.2+.5)*1.2; end.y+=uGate.y; end.y=max(end.y,2.4);
  float X=side*(28.+7.*(floor(aR.y*7.)+.5)), Y=2.4+3.*floor(aR.z*8.), Zs=-90.+floor(fract(aR.w*7.)*24.)*4., Zg=4.+floor(fract(aR.w*31.)*7.)*2.5;
  vec3 p0=vec3(X,Y,Zs),p1=vec3(X,Y,Zg),p2=vec3(end.x,Y,Zg),p3=vec3(end,Zg),p4=vec3(end,-.5);
  float l0=abs(Zg-Zs),l1=abs(X-end.x),l2=abs(Y-end.y),l3=Zg+.5,LL=l0+l1+l2+l3;
  float s=fract(aR.w+uT*(5.+aR.z*6.)/LL)*LL, len=2.5+aR.x*5.; vec3 a,b; float l,u=s;
  if(u<l0){a=p0;b=p1;l=l0;}else if((u-=l0)<l1){a=p1;b=p2;l=l1;}else if((u-=l1)<l2){a=p2;b=p3;l=l2;}else{u-=l2;a=p3;b=p4;l=l3;}
  vec3 t=(b-a)/max(l,1e-3), up=abs(t.y)>.5?vec3(1,0,0):vec3(0,1,0), r=cross(t,up);
  float head=min(u,l),tail=max(u-len,0.); // the trail folds into each corner
  vec3 c=a+t*mix(tail,head,position.z+.5); float d=length(c-cameraPosition), w=max(.022,d*.00050);
  vec3 pos=c+(r*position.x+up*position.y)*w*2.; vK=position.z+.5;
  float fade=smoothstep(0.,6.,s)*smoothstep(3.,14.,d);
  vC=mix(vec3(.55,.85,1.05),vec3(1.9,1.2,.42),gold)*fade; gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
export const routeFragment = /* glsl */`varying vec3 vC;varying float vK;void main(){gl_FragColor=vec4(vC*(.06+1.1*vK*vK),1.);}`;

// the aperture: a calm field of light behind twelve iris blades
export const irisVertex = /* glsl */`varying vec2 vP;varying vec3 vW;void main(){vP=uv*2.-1.;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const irisFragment = common + /* glsl */`
uniform float uIris,uGlow; varying vec2 vP;
void main(){
  float r=length(vP),a=atan(vP.y,vP.x),st=6.2831853/12.,rot=uIris*1.7; if(r>1.)discard;
  float fold=mod(a-rot+st*.5,st)-st*.5, poly=r*cos(fold), px=fwidth(r);
  // light: a lens of fine concentric steps, drawn slowly inward
  float k=r*15.+uT*.16, f=fract(k), stepped=(floor(k)-uT*.16)/15.;
  vec3 c=mix(vec3(.78,.88,.95),vec3(.050,.115,.175),smoothstep(0.,.80,stepped))*(.80+.20*f);
  c+=vec3(1.1,1.05,.95)*exp(-r*r*30.)*.35;
  c*=1.-.35*smoothstep(px*15.*1.5,0.,min(f,1.-f));
  // blades: each bounded by the tangent of its neighbour
  if(poly>uIris){
    float q=(a-rot-acos(clamp(uIris/r,0.,1.)))/st, id=mod(floor(q),12.), g=fract(q), tilt=(id+.5)*st+rot;
    vec3 m=vec3(.007,.010,.014)+vec3(.045,.066,.085)*pow(max(.5+.5*cos(tilt*2.-1.2+g*.9),0.),3.);
    m+=vec3(.35,.50,.60)*exp(-(poly-uIris)*22.)*.26;
    m+=vec3(.45,.60,.70)*smoothstep(px*2.6,0.,min(g,1.-g)*st*r*.8)*.20;
    c=mix(c,m,smoothstep(0.,px*1.5,poly-uIris));
  }
  c+=vec3(1.5,1.55,1.6)*smoothstep(px*2.2,0.,abs(poly-uIris))*.55;
  gl_FragColor=vec4(c*uGlow,1.);
}`;

export const floorShader = {
  name: 'Floor',
  uniforms: { tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null }, uT: { value: 0 }, uPulse: { value: 99 }, uGate: { value: null }, uGlow: { value: 1 } },
  vertexShader: /* glsl */`uniform mat4 textureMatrix;varying vec4 vP;varying vec3 vW;void main(){vP=textureMatrix*vec4(position,1.);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: common + /* glsl */`
uniform sampler2D tDiffuse; uniform float uGlow; varying vec4 vP; varying vec3 vW;
float lines(vec2 p,float w){ // antialiased grid that fades out instead of shimmering
  vec2 f=fwidth(p),g=abs(fract(p-.5)-.5),q=max(vec2(w),f*.8); vec2 l=smoothstep(q+f,q,g)*clamp(w/f*1.6,0.,1.)*smoothstep(.5,.15,f); return max(l.x,l.y);
}
void main(){
  vec3 v=vW-cameraPosition; float d=length(v); v/=d; vec2 uv=vP.xy/vP.w, p=vW.xz/4.;
  // polished stone: reflections soften with distance from the object
  vec3 r=vec3(0.); float sum=0.; for(int i=0;i<9;i++){float s=float(i)-4.,w=exp(-s*s*.12);r+=texture2D(tDiffuse,uv+vec2(s*.0005,s*.0014)).rgb*w;sum+=w;} r/=sum;
  vec2 id=floor(p); float tone=h21(id);
  float F=.16+.84*pow(1.-max(-v.y,0.),4.);
  vec3 c=vec3(.004,.007,.011)*(1.+tone)+r*F*(.70+.10*tone);
  float g=length(vW.xz-uGate.xz);
  c+=vec3(.10,.16,.20)*lines(p,.005)*.22+vec3(.16,.24,.30)*lines(p/7.+.5,.0012)*.38;
  // signals running along the joints towards the aperture
  float lane=floor(p.x+.5), fx=fwidth(p.x), on=smoothstep(max(.012,fx)+fx,max(.012,fx),abs(p.x-lane))*clamp(.012/fx*2.,0.,1.);
  float run=fract(vW.z*.011+uT*(.05+.05*h11(lane))+h11(lane+3.)), tail=pow(max(1.-run,0.),60.)*step(.62,h11(lane+9.))*step(0.,vW.z);
  c+=on*tail*mix(vec3(1.0,1.6,2.0),vec3(2.4,1.45,.45),step(.80,h11(lane+5.)))*.75;
  // a click lights the tiles outward
  float hit=wavefront(length((id+.5)*4.-uGate.xz)); c+=vec3(.55,.80,.95)*hit*(.10+.35*tone);
  c+=vec3(.30,.46,.58)*exp(-max(g-10.,0.)*.14)*.05*uGlow;
  c=mix(c,air(normalize(vec3(v.x,.012,v.z))),smoothstep(90.,360.,d));
  gl_FragColor=vec4(c,1.);
}`
};

// final image: filmic grade, and the opening through which the next scene is seen
export const gradeFragment = /* glsl */`
precision highp float;
uniform sampler2D tMap; uniform vec3 uHole; uniform float uOpen,uAspect,uShade,uT,uFade; varying vec2 vUv;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 p=vUv*2.-1.; vec3 c=max(texture2D(tMap,vUv).rgb,0.);
  float port=step(uAspect,.8); float dark=mix(1.,mix(.30,.13,port),smoothstep(mix(.05,.22,port),mix(-.62,-.25,port),p.y)*uShade); dark*=1.-.35*smoothstep(.72,1.05,p.y)*uShade; dark*=1.-.22*dot(p*vec2(.8,.6),p*vec2(.8,.6)); c*=dark;
  c=aces(c*1.12); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
  // twelve-sided while it opens, a true circle once it meets the rim
  vec2 q=(p-uHole.xy)*vec2(uAspect,1.); float r=length(q),st=6.2831853/12.,a=mod(atan(q.y,q.x)-uOpen*1.7+st*.5,st)-st*.5;
  float R=uHole.z*(uOpen*1.04-.04), e=mix(r*cos(a)/cos(st*.5),r,smoothstep(.75,1.,uOpen));
  float k=smoothstep(R-.002,R+.004,e)*step(.001,uOpen)+step(uOpen,.001);
  float live=smoothstep(0.,.08,uOpen)*(1.-smoothstep(.86,1.,uOpen));
  vec3 rim=(vec3(.55,.74,.86)*exp(-abs(e-R)*60.)*.30+vec3(.95,1.,1.)*exp(-abs(e-R)*420.)*.9)*live;
  float gr=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; c+=gr/160.;
  k*=uFade; gl_FragColor=vec4(c*k+rim*uFade,k);
}`;
