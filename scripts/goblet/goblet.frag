#version 300 es
precision highp float;
uniform vec2 uOff; uniform float uScale; uniform int uPass;
out vec4 o;
const float PI=3.14159265;
float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float cap(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 q=p-a,d=b-a;float h=clamp(dot(q,d)/dot(d,d),0.,1.);return length(q-d*h)-mix(ra,rb,h);}
// outer profile of the bowl
float bowlR(float y){float t=clamp(-y/138.,0.,1.);float r=mix(76.,17.,pow(t,2.35));r+=4.*smoothstep(-16.,0.,y);return r;}
// pointed arch outline: distance to a lancet of half width w, springing at y=0, legs to -L
float lancet(vec2 p,float w,float L){p.x=abs(p.x);
 if(p.y<0.){float dx=p.x-w;return p.y<-L?length(vec2(dx,p.y+L)):abs(dx);}
 return abs(length(p-vec2(-w,0.))-2.*w);}
float inLancet(vec2 p,float w,float L){p.x=abs(p.x);if(p.y<0.)return max(p.x-w,-p.y-L);return length(p-vec2(-w,0.))-2.*w;}
vec3 sector(vec3 p,float n,float off){float a=atan(p.x,p.z)+off;float s=2.*PI/n;float id=floor(a/s+.5);a-=id*s;float r=length(p.xz);return vec3(sin(a)*r,p.y,cos(a)*r);}
float gMat;
float map(vec3 p){
 float r=length(p.xz),a=atan(p.x,p.z);
 float grain=fbm(vec3(sin(a)*5.,p.y*.035,cos(a)*5.)*1.6);
 float fine=fbm(vec3(p.x*.42,p.y*.07,p.z*.42));
 float knots=fbm(p*.045+3.);
 // ---------- bowl
 float R=bowlR(p.y);
 float lip=2.6*sin(a*3.+1.)+2.*sin(a*7.+.4)+3.*(n3(vec3(sin(a)*9.,2.,cos(a)*9.))-.5);
 float outer=(r-R)*.86-(grain-.5)*5.5-(knots-.5)*5.;
 // carved gothic arcade wrapped on the bowl
 vec3 q=sector(p,8.,PI/8.);float ar=atan(q.x,q.z)*max(R,20.);
 float hw=PI/8.*R*.86;
 vec2 u=vec2(ar,p.y+52.);
 float arch=lancet(u,hw,62.);float inside=inLancet(u,hw,62.);
 float relief=0.;
 relief+=4.6*smoothstep(3.4,1.2,arch);
 float sub=min(lancet(vec2(abs(u.x)-hw*.5,u.y+12.),hw*.42,46.),1e3);
 relief+=2.6*smoothstep(2.1,.7,sub)*step(inside,0.);
 float rd=length(vec2(u.x,u.y-7.));float ang=atan(u.x,u.y-7.);
 float quat=abs(rd-(6.2+1.7*cos(ang*4.)));relief+=2.4*smoothstep(1.9,.6,quat)*step(inside,0.);
 relief-=3.4*smoothstep(0.,-4.,inside)*smoothstep(1.,3.,sub)*smoothstep(1.2,3.,quat)*smoothstep(-6.,-22.,p.y);
 // crockets and finial over each gable
 float bowl=outer-relief*smoothstep(-128.,-104.,p.y);
 vec3 sp=sector(p,8.,0.);
 float mul=cap(sp,vec3(0,-126,24),vec3(0,-54,bowlR(-54.)+1.),3.8,2.6);
 mul=smin(mul,cap(sp,vec3(0,-54,bowlR(-54.)+1.),vec3(0,-24,bowlR(-24.)+3.),2.7,.7),2.);
 mul=smin(mul,length(sp-vec3(0,-54,bowlR(-54.)+3.))-4.3,2.);
 bowl=smin(bowl,mul,4.);
 // twisted band under the lip
 float band=length(vec2(r-R-1.5-1.1*sin(a*26.+p.y*.7),p.y+13.))-2.7;bowl=smin(bowl,band,2.5);
 bowl=smax(bowl,p.y-lip,2.);
 float inner=r-(R-7.5)-(grain-.5)*3.;
 bowl=smax(bowl,-max(inner,-(p.y+108.)),2.5);
 bowl=smax(bowl,-(p.y+140.),3.);
 // ---------- stem: strands of a twisted trunk
 vec3 t=p;t.xz=rot(p.y*.021)*t.xz;
 float w=11.+5.*smoothstep(-152.,-128.,p.y)+7.*smoothstep(-222.,-262.,p.y);
 vec3 ts=sector(t,6.,0.);
 float stem=length(ts.xz-vec2(0.,w*.72))-w*.52;stem=smin(stem,r-w*.8,4.);
 stem-=(fine-.5)*3.+(knots-.5)*4.;
 stem=max(stem,max(p.y+122.,-p.y-288.));
 // ---------- knop: a little gothic lantern caught in the wood
 float ky=p.y+182.;vec3 k=sector(p,8.,PI/8.);
 float kr=24.5-.0065*ky*ky;
 float oct=k.z*.98-kr;float knop=max(oct,abs(ky)-19.);
 float win=inLancet(vec2(k.x,ky-1.),5.1,12.);knop=smax(knop,-max(win,-(k.z-(kr-6.))),1.4);
 knop=min(knop,max(abs(k.x)-.8,max(abs(k.z-kr+3.)-1.4,abs(ky)-13.)));
 float ringA=length(vec2(r-25.5,ky-19.))-3.6,ringB=length(vec2(r-26.5,ky+20.))-4.2;
 knop=smin(knop,min(ringA,ringB),2.);
 vec3 kc=sector(p,8.,0.);
 float pin=cap(kc,vec3(0,-206,28),vec3(0,-166,27.5),2.9,2.3);pin=smin(pin,cap(kc,vec3(0,-166,27.5),vec3(0,-147,26.),2.6,.35),1.);
 pin=min(pin,length(kc-vec3(0,-164,27.8))-3.4);
 knop=smin(knop,pin,1.8);knop-=(fine-.5)*1.8;
 // ---------- branches climbing from the knop to the bowl
 vec3 b=p;b.xz=rot((p.y+150.)*.012)*b.xz;b=sector(b,8.,0.);
 float br=cap(b,vec3(0,-166,20),vec3(0,-144,13.5),3.2,3.6);br=smin(br,cap(b,vec3(0,-144,13.5),vec3(0,-116,31.),3.6,3.),5.);
 br-=(fine-.5)*2.;
 // ---------- roots
 vec3 rt=p;float ra=atan(p.x,p.z);
 rt.xz=rot(.35*sin((p.y+288.)*.05))*rt.xz;float id=floor((atan(rt.x,rt.z)+.2)/(2.*PI/9.)+.5);
 vec3 rs=sector(rt,9.,.2);float v=fract(sin(id*12.9898)*43758.5);float reach=66.+15.*v;
 float ro=cap(rs,vec3(0,-216,12),vec3(0,-250,20),6.2,7.4);
 ro=smin(ro,cap(rs,vec3(0,-250,20),vec3(3.*(v-.5),-273,40),7.4,7.6),7.);
 ro=smin(ro,cap(rs,vec3(3.*(v-.5),-273,40),vec3(9.*(v-.5),-285,reach),7.4,3.4),6.);
 ro=smin(ro,cap(rs,vec3(0,-271,36),vec3(13.,-286,60.),4.8,2.4),5.);
 ro-=(fine-.5)*4.2+(knots-.5)*5.;
 float base=max(r-60.-5.*cos(a*9.),abs(p.y+286.)-3.5)-1.;
 float foot=smin(ro,base-(fine-.5)*2.5,7.);foot=max(foot,-p.y-290.);
 float wood=smin(bowl,stem,8.);wood=smin(wood,br,4.);wood=smin(wood,knop,3.);wood=smin(wood,foot,6.);
 // ---------- plinth
 float pn=fbm(p*.12)-.5;
 float pl=max(r-109.,abs(p.y+296.)-7.)-1.5;pl=min(pl,max(r-101.,abs(p.y+291.)-3.)-1.);
 pl=smax(pl,-(length(vec2(r-111.,p.y+297.5))-2.4),1.5);pl-=pn*2.2;
 gMat=wood<pl?0.:1.;return min(wood,pl);}
vec3 nrm(vec3 p){vec2 e=vec2(.35,0);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
float shadow(vec3 p,vec3 d,float mx){float t=2.,s=1.;for(int i=0;i<36;i++){float h=map(p+d*t);s=min(s,9.*h/t);t+=clamp(h*.7,1.2,12.);if(s<.01||t>mx)break;}return clamp(s,0.,1.);}
float ao(vec3 p,vec3 n){float s=0.,w=1.;for(int i=1;i<=6;i++){float d=float(i)*float(i)*.75;s+=w*(d-map(p+n*d));w*=.62;}return clamp(1.-.16*s,0.,1.);}
void main(){
 vec2 fc=(gl_FragCoord.xy+uOff)/uScale;            // viewBox px, y up from bottom (540)
 vec2 s=vec2(fc.x-140.,(540.-fc.y)-215.);          // relative to rim centre, y down
 float tl=.1935;vec3 fw=vec3(0,-sin(tl),-cos(tl)),up=vec3(0,cos(tl),-sin(tl));
 vec3 ro=vec3(s.x,0,0)-up*s.y-fw*260.;
 float t=0.;bool hit=false;
 for(int i=0;i<620;i++){float d=map(ro+fw*t);if(d<.045){hit=true;break;}t+=d*.3;if(t>560.)break;}
 if(!hit){o=vec4(0);return;}
 vec3 p=ro+fw*t,n=nrm(p);map(p);float m=gMat;
 float r=length(p.xz);bool interior=p.y>-112.&&p.y<8.&&r<bowlR(p.y)-2.2&&dot(n.xz,p.xz)<0.;
 if(uPass==0&&interior||uPass==1&&!interior){o=vec4(0);return;}
 float a=ao(p,n);
 float a1=atan(p.x,p.z);
 float g=fbm(vec3(p.x*.4,p.y*.05,p.z*.4)),g2=fbm(vec3(sin(a1)*14.,p.y*.06,cos(a1)*14.)),kn=fbm(p*.06+9.);
 vec3 col=mix(vec3(.04,.023,.012),vec3(.175,.098,.047),smoothstep(.25,.75,g));
 col=mix(col,vec3(.2,.15,.095),.4*smoothstep(.45,.8,g2));col*=mix(.6,1.15,kn);
 // worn gilding on the raised carving
 float edge=clamp((map(p-n*3.2)+3.2)*.5,0.,1.);float cav=clamp(map(p+n*2.2)/2.2,0.,1.);
 float gild=smoothstep(.75,1.,cav)*smoothstep(.35,.7,kn+.18);
 col=mix(col,vec3(.5,.31,.11),.5*gild);
 if(m>.5){col=mix(vec3(.035,.042,.062),vec3(.1,.115,.15),fbm(p*.2));}
 if(uPass==2){ // firelight: from the flame above, spilling over the lip
  vec3 L=vec3(0,46,0)-p;float d=length(L);L/=d;
  float wrap=clamp((dot(n,L)+.42)/1.42,0.,1.);
  float side=pow(clamp(1.-abs(dot(n,-fw)),0.,1.),2.);
  float top=clamp(n.y,0.,1.);
  float f=(wrap*1.0+.95*side+.5*top)*exp(-d/150.)*1.9*mix(.35,1.,a)*(m>.5?.75:1.);
  if(interior)f=0.;
  o=vec4(1,1,1,clamp(f,0.,.95));return;}
 vec3 K=normalize(vec3(-.62,.55,.72)),F=normalize(vec3(.85,.15,.45));
 float kd=max(dot(n,K),0.)*mix(.25,1.,shadow(p+n*.6,K,190.)),fd=max(dot(n,F),0.);
 vec3 H=normalize(K-fw);float sp=pow(max(dot(n,H),0.),mix(18.,42.,gild))*(.16+.55*gild)*(m>.5?.35:1.);
 float rim=pow(1.-max(dot(n,-fw),0.),3.);
 vec3 c=col*(vec3(1.,.9,.74)*kd*2.5+vec3(.42,.52,.8)*fd*.55+vec3(.3,.31,.38)*(.55+.45*n.y))*mix(.12,1.,a);
 c+=vec3(1.,.85,.58)*sp*kd;c+=vec3(.3,.38,.6)*rim*.16*a;
 if(interior)c*=.4*smoothstep(-90.,0.,p.y)+.04;
 c*=m>.5?.42:.56;c=c/(1.+c*.35);c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.35);
 o=vec4(c,1.);}
