// All particle positions are evaluated on the GPU from immutable seeds.
// Pixel units here are CSS pixels. Screen y points upward.
export const vertex = `
precision highp float;
attribute vec4 seed;
attribute vec4 style;
uniform vec2 resolution, cursor;
uniform vec3 motion; // elapsed, orbit, device scale
uniform vec4 state; // listening, thinking, audio envelope, seconds after a chunk
uniform float influence;
varying mediump vec3 tint;
varying mediump vec4 sprite; // intensity, bokeh, streak, star
varying mediump vec2 tangent;


vec2 turn(vec2 v,float a){
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c)*v;
}
// Curl of a smooth multi-octave stream function.
vec2 flow(vec2 p,float t){
  vec2 a=p*3.4+vec2(t,-t*.77), b=p*8.9+vec2(-t,t*.6);
  return vec2(-sin(a.x)*sin(a.y),-cos(a.x)*cos(a.y))+
    .3*vec2(-sin(b.x)*sin(b.y),-cos(b.x)*cos(b.y));
}
void main(){
  float t=motion.x, orbit=motion.y, listen=state.x, spin=state.y;
  float r=seed.x, drift=seed.z, z=seed.w, size=style.x;
  float bright=style.y, type=style.z, hue=style.w;
  vec2 pos;
  vec2 center=resolution*vec2(.5,.55);
  float base=min(resolution.x*.47,resolution.y*.81);
  float phone=smoothstep(.55,1.45,resolution.x/resolution.y);
  float tilt=.32+(1.-phone)*.5+.038*sin(t*.11);
  float shimmer=.82+.18*sin(t*(.64+abs(z))+drift*47.);
  float stretch=0.;
  tangent=vec2(1.,0.);
  if(type<0.){
    pos=seed.xy*resolution;
    center=resolution*.5;
    bright*=.72+.28*sin(t*1.5+drift*50.);
  }else{
    // The filaments revolve at slightly different speeds at different depths.
    float phase=seed.y+orbit+.44*(.76-r)*sin(t*.21)+.06*sin(t*.18+drift)+listen*1.65;
    float wave=exp(-pow(abs(r-1.65*state.w)*10.,2.));
    float radius=r*(1.+.023*sin(t*.42+3.*r)-listen*(.29+.14*state.z+.042*sin(t*5.))
                    +.05*state.z + .082*wave);
    vec2 radial=vec2(cos(phase),sin(phase));
    vec2 p=radial*radius;
    p+=flow(p,t*.135)*(.018+.032*r)*smoothstep(0.,.22,r);
    p.y*=.69-.12*phone;
    p.y+=z*(.029+.065*r)+.055*r*sin(phase*2.+t*.16);
    p=turn(p,tilt);
    pos=p*base;
    tangent=turn(vec2(-radial.y,radial.x*(.69-.12*phone)),tilt);
    tangent=normalize(tangent);
    stretch=spin*(.35+.65*smoothstep(.0,.62,r))*step(type,1.);
    if(type==1.) stretch=0.;
    bright*=(1.18+.53*spin+.9*wave+state.z*.6)*shimmer;
    size*=clamp(base/520.,.74,1.55);
    if (type>3.) {pos=vec2(0.);size=base*style.x;bright=style.y*(1.+state.z*.5+spin*.22);}
  }
  pos+=cursor*(.006+.016*z);
  vec2 delta=center+pos-resolution*.5-cursor;
  float d=length(delta);
  float force=influence*(1.-smoothstep(0.,132.,d));
  if(type<4.)pos+=force*turn(delta,.41)*.48;
  gl_Position=vec4((center+pos)/resolution*2.-1.,0.,1.);
  gl_PointSize=max(1.,size*motion.z*(1.+1.9*stretch));
  tint=hue<.25 ? vec3(.63,.28,1.) : hue<.5 ? vec3(.88,.55,1.) :
       hue<.75 ? vec3(.46,.56,1.) : vec3(1.);
  sprite=vec4(bright,step(.5,type)*step(type,2.5),stretch,step(2.5,type)*step(type,3.5));
}
`;

export const fragment = `
precision mediump float;
varying mediump vec3 tint;
varying mediump vec4 sprite;
varying mediump vec2 tangent;
void main(){
  vec2 uv=gl_PointCoord*2.-1.;
  uv.y=-uv.y;
  vec2 p=vec2(dot(uv,tangent),dot(uv,vec2(-tangent.y,tangent.x)));
  p.y*=1.+1.9*sprite.z;
  float r2=dot(p,p);
  if(r2>1.) discard;
  float d=sqrt(r2);
  float lum=exp(-r2*78.)+.21*exp(-r2*13.)+.055*exp(-r2*3.8);
  if(sprite.y>.5)lum=.68*(1.-smoothstep(.29,.56,d))+.3*exp(-r2*5.);
  if(sprite.w>.5){
    vec2 axes=abs(uv);
    lum+=.39*exp(-min(axes.x,axes.y)*85.)*pow(1.-d,3.);
  }
  gl_FragColor=vec4(tint*lum*sprite.x,1.);
}
`;


