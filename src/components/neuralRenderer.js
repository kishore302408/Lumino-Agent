import * as THREE from "three";
import { envelope } from "./coreState";

// The lines and nodes share the same object-space displacement. Duplicated seam
// vertices therefore move together even during a burst of generation activity.
const deformation = `
 uniform float time, energy, voice, listen, pulse;
 vec3 warp(vec3 p) {
   vec3 v=normalize(p);
   float band=dot(v,vec3(5.3,2.2,-1.2));
   float wobble=sin(dot(v,vec3(15.,21.,9.))+time*15.)*
                cos(dot(v,vec3(27.,4.,19.))-time*19.);
   float burst=sin(dot(v,vec3(31.,37.,14.))+time*30.);
   float stretch=1.+energy*(.17*wobble+.085*burst+.025*sin(time*16.));
   stretch-=listen*pulse*(.18+.035*cos(band));
   stretch+=voice*(.21+.044*sin(band+time*6.));
   return p*stretch;
 }
`;
const vertex = deformation+`
 varying float depth;
 uniform float resolutionScale;
 void main(){
   vec4 p=modelViewMatrix*vec4(warp(position),1.);
   depth=smoothstep(-6.55,-4.55,p.z);
   gl_Position=projectionMatrix*p;
   gl_PointSize=resolutionScale*(1.3+1.7*depth);
 }`;
const lineFragment=`
 varying float depth;
 uniform float energy, voice, intensity;
 void main(){
   vec3 cyan=vec3(0.,.941,1.);
   vec3 electric=mix(cyan, vec3(.26,.58,1.),energy*.75);
   float a=(.046+.43*pow(depth,2.6))*intensity;
   gl_FragColor=vec4(electric,a*(1.+.34*voice));
 }`;
const dotFragment=`
 varying float depth;
 void main(){
   float d=length(gl_PointCoord-.5);
   float a=(1.-smoothstep(.06,.5,d))*pow(depth,3.);
   gl_FragColor=vec4(.58,1.,1.,a);
 }`;

// Each point carries an orbital phase, radius, inclination and speed. Motion
// stays on the GPU, with no particle array allocations in the animation loop.
const orbitVertex=`
 attribute vec4 orbit;
 attribute float size;
 uniform float time,travel,energy,voice,listen,resolutionScale;
 varying float lum;
 void main(){
   float cycle=fract(orbit.x/6.283185+time*1.6);
   float a=orbit.x+travel*orbit.w;
   float r=orbit.y;
   r=mix(r,mix(1.78,.32,cycle),listen);
   r+=energy*.105*sin(time*16.+orbit.x*8.);
   r+=.115*voice;
   vec3 p=vec3(r*cos(a),r*sin(a)*sin(orbit.z),r*sin(a)*cos(orbit.z));
   float az=position.x;
   p.xy=mat2(cos(az),sin(az),-sin(az),cos(az))*p.xy;
   vec4 view=modelViewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*view;
   lum=(.44+.56*smoothstep(-7.4,-4.3,view.z))*(.74+.26*sin(orbit.x*30.+time*2.6));
   lum*=1.-listen*smoothstep(.75,1.,cycle);
   gl_PointSize=resolutionScale*size*(5.7/-view.z)*(1.+energy*.25+voice*.24);
 }`;
const orbitFragment=`
 varying float lum;
 void main(){
   float d=length(gl_PointCoord-.5)*2.;
   float halo=exp(-5.*d*d),hot=1.-smoothstep(.04,.29,d);
   gl_FragColor=vec4(mix(vec3(0.,.941,1.),vec3(.72,1.,1.),hot*.8),lum*(hot+.52*halo));
 }`;

export function mountCore(canvas, readState, unavailable, restored){
 const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"low-power"});
 renderer.setClearColor(0x000000,0);
 const scene=new THREE.Scene();
 const camera=new THREE.PerspectiveCamera(36,1,.1,20);
 camera.position.z=5.7;
 const body=new THREE.Group();
 scene.add(body);
 const uniforms=Object.fromEntries(["time","travel","energy","voice","listen","pulse","resolutionScale"].map(k=>[k,{value:0}]));
 const shader=(vert,frag,extra={})=>new THREE.ShaderMaterial({
   vertexShader:vert,fragmentShader:frag,uniforms:{...uniforms,...extra},
   transparent:true,blending:THREE.AdditiveBlending,depthTest:false,depthWrite:false
 });
 const ico=new THREE.IcosahedronGeometry(1.14,7);
 const wire=new THREE.WireframeGeometry(ico);
 const shell=new THREE.LineSegments(wire,shader(vertex,lineFragment,{intensity:{value:.9}}));
 body.add(shell);
 const positions=ico.getAttribute("position"),unique=new Map();
 for(let i=0;i<positions.count;i++){
   const p=new THREE.Vector3().fromBufferAttribute(positions,i);
   unique.set(p.toArray().map(n=>Math.round(n*10000)).join(","),p);
 }
 ico.dispose();
 const nodes=new THREE.Points(new THREE.BufferGeometry().setFromPoints([...unique.values()]),shader(vertex,dotFragment));
 body.add(nodes);
 const skeleton=new THREE.IcosahedronGeometry(1.168,0);
 body.add(new THREE.LineSegments(new THREE.WireframeGeometry(skeleton),shader(vertex,lineFragment,{intensity:{value:1.95}})));
 skeleton.dispose();
 const heart=new THREE.Sprite(new THREE.SpriteMaterial({
   transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   map:makeLight()
 }));
 scene.add(heart);
 const pos=[],orbits=[],sizes=[];
 let seed=8129;
 const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
 for(let i=0;i<450;i++){
   const lane=i%5, bright=i<23;
   pos.push(lane*1.28+random()*.09,0,0);
   orbits.push(random()*Math.PI*2,1.23+random()*.47,
     .22+.11*lane+random()*.15,(lane%2===0?1:-1)*(.38+random()*.8));
   sizes.push(bright?12+random()*12:2.3+random()*5.1);
 }
 const dustGeo=new THREE.BufferGeometry();
 dustGeo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
 dustGeo.setAttribute("orbit",new THREE.Float32BufferAttribute(orbits,4));
 dustGeo.setAttribute("size",new THREE.Float32BufferAttribute(sizes,1));
 const dust=new THREE.Points(dustGeo,shader(orbitVertex,orbitFragment));
 dust.frustumCulled=false;scene.add(dust);
 let width=0,height=0,frame=0,visible=true,lost=false,validated=false;
 let previous=0,time=0,travel=0,rotation=0,yaw=0,pitch=.25,spin=0,drag=null;
 let energy=0,voice=0,listen=0,level=0,phase="",moving=false,dirty=true;
 const syncSize=()=>{
   width=canvas.clientWidth;height=canvas.clientHeight;
   if(!width||!height)return;
   camera.aspect=width/height;
   camera.fov=36;
   camera.position.z=5.7/Math.min(1,camera.aspect);
   camera.updateProjectionMatrix();
   const ratio=Math.min(2.5,Math.max(1.5,window.devicePixelRatio||1));
   renderer.setPixelRatio(ratio);renderer.setSize(width,height,false);
   uniforms.resolutionScale.value=ratio*Math.max(.55,Math.min(width,height)/205);
   dirty=true;
 };
 function update(now){
   const state=readState();
   if(!width||!height)return;
   const change=state.phase!==phase||state.motion!==moving;
   if(!dirty&&!change&&(!state.motion||now-previous<(state.phase==="idle"?32:16)))return;
   const dt=state.motion?Math.min(.06,Math.max(0,(now-previous)/1000)):0;
   previous=now;phase=state.phase;moving=state.motion;dirty=false;
   const ease=moving?1-Math.exp(-dt*13):1;
   level=moving?envelope(level,state.level.current,dt):0;
   energy+=((phase==="thinking"?1:0)-energy)*ease;
   listen+=((phase==="listening"?1:0)-listen)*ease;
   voice+=((phase==="speaking"?level:0)-voice)*ease;
   time+=dt;travel+=dt*(.55+energy*2.8+listen*.9+voice*.4);
   if(drag===null){rotation+=dt*(.16+energy*1.45+spin);spin*=Math.exp(-dt*3.6)}
   const pulse=.5-.5*Math.cos(time*15.7);
   body.rotation.set(pitch+.12*Math.sin(time*.47),rotation+yaw,.16*Math.sin(.39*time));
   dust.rotation.z=time*.095+yaw*.27;dust.rotation.x=.16*Math.cos(time*.32)+pitch*.4;
   uniforms.time.value=time;uniforms.travel.value=travel;uniforms.energy.value=energy;
   uniforms.voice.value=voice;uniforms.listen.value=listen;
   uniforms.pulse.value=Math.min(1,pulse+.44*level);
   heart.scale.setScalar(1.37+.26*Math.sin(time*1.7)+energy*.47+voice*1.3+listen*pulse*.6);
   renderer.render(scene,camera);
   if(!validated){
     const gl=renderer.getContext();
     const pixel=new Uint8Array(4);
     gl.readPixels(Math.floor(gl.drawingBufferWidth/2),Math.floor(gl.drawingBufferHeight/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
     if(!pixel[2])throw Error("Empty WebGL frame");
     validated=true;
     restored();
   }
 }
 function draw(now){
   if(!visible||lost)return;
   try{
     update(now);
     frame=requestAnimationFrame(draw);
   }catch(error){
     console.error("Neural core rendering failed",error);
     lost=true;unavailable(String(error).slice(0,96));
   }
 }
 function start(){cancelAnimationFrame(frame);dirty=true;if(visible&&!lost)frame=requestAnimationFrame(draw)}
 const observer=new ResizeObserver(()=>{
   syncSize();
   visible=width>0&&height>0;
   start();
 });
 observer.observe(canvas);
 const controller=new AbortController();
 const on=(name,fn)=>canvas.addEventListener(name,fn,{signal:controller.signal});
 on("pointerdown",e=>{
   if(e.isPrimary&&e.button===0){drag=e.pointerId;spin=0;canvas.setPointerCapture(drag)}
 });
 on("pointermove",e=>{
   if(e.pointerId!==drag)return;
   yaw+=e.movementX*.024;pitch+=e.movementY*.024;
   spin=THREE.MathUtils.clamp(e.movementX*.3,-4,4);dirty=true;
 });
 on("lostpointercapture",()=>{drag=null});
 on("dblclick",()=>{yaw=spin=rotation=0;pitch=.25;dirty=true});
 on("webglcontextlost",e=>{e.preventDefault();lost=true;start();unavailable()});
 on("webglcontextrestored",()=>{lost=false;validated=false;syncSize();start()});
 syncSize();start();
 return ()=>{
   visible=false;cancelAnimationFrame(frame);controller.abort();observer.disconnect();
   heart.material.map.dispose();
   scene.traverse(obj=>{if(obj.geometry&&!obj.isSprite)obj.geometry.dispose();obj.material?.dispose()});
   renderer.dispose();
 };
}

function makeLight(){
 const image=document.createElement("canvas");image.width=image.height=128;
 const ctx=image.getContext("2d");
 const g=ctx.createRadialGradient(64,64,0,64,64,64);
 g.addColorStop(0,"#ffffff");g.addColorStop(.065,"#99ffff");g.addColorStop(.16,"#00f0ffd0");
 g.addColorStop(.43,"#00aaff47");g.addColorStop(1,"#0088ff00");
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
 return new THREE.CanvasTexture(image);
}


