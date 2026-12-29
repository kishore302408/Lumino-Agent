"use client";
import {useEffect,useRef} from "react";

type Ctx=CanvasRenderingContext2D;
const TAU=2*Math.PI;
type Vec=[number,number,number];
const {sin,cos,exp}=Math;

function disc(c:Ctx,x:number,y:number,r:number,color:string){
 c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
}
function glow(c:Ctx,x:number,y:number,r:number,color:string){
 const grad=c.createRadialGradient(x,y,0,x,y,r);
 grad.addColorStop(0,color);grad.addColorStop(1,"rgba(0,25,55,0)");
 c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2);
}

// Subdivide a regular icosahedron, reprojecting the midpoint of each edge onto the sphere.
function geodesic(){
 const g=(1+Math.sqrt(5))/2;
 const unit=([x,y,z]:Vec):Vec=>{const m=Math.hypot(x,y,z);return [x/m,y/m,z/m]};
 const seeds:Vec[]=[];
 for(const i of [-1,1])for(const j of [-g,g])seeds.push([0,i,j],[i,j,0],[j,0,i]);
 let faces:Vec[][]=[];
 const near=(a:Vec,b:Vec)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<2.01;
 for(let i=0;i<12;i++)for(let j=0;j<i;j++)for(let k=0;k<j;k++){
   const [a,b,d]=[seeds[i],seeds[j],seeds[k]];
   if(near(a,b)&&near(a,d)&&near(d,b))faces.push([unit(a),unit(b),unit(d)]);
 }
 const mid=(a:Vec,b:Vec)=>unit([a[0]+b[0],a[1]+b[1],a[2]+b[2]]);
 for(let k=0;k<2;k++)faces=faces.flatMap(([a,b,d])=>{
   const x=mid(a,b),y=mid(b,d),z=mid(d,a);
   return [[a,x,z],[x,b,y],[z,y,d],[x,y,z]];
 });
 const points:Vec[]=[], edges:[number,number][]=[];
 const index=new Map<string,number>(),seen=new Set<string>();
 for(const face of faces){
   const ids=face.map(v=>{
     const key=v.join("/");
     if(!index.has(key)){index.set(key,points.length);points.push(v);}
     return index.get(key)!;
   });
   ids.forEach((a,i)=>{
     const b=ids[(i+1)%3],key=[a,b].sort().join("/");
     if(!seen.has(key)){edges.push([a,b]);seen.add(key);}
   });
 }
 return {points,edges};
}
const globe=geodesic();

function renderCore(c:Ctx,w:number,h:number,t:number,tilt:number,pitch:number,busy:boolean){
 const scale=Math.min(w/262,h/202);
 c.save();c.translate(w*.5,h*.5);c.scale(scale,scale);
 glow(c,0,0,115,"#006b9740");
 const ring=(r:number,a:number,length:number,width:number,color:string)=>{
   c.beginPath();c.arc(0,0,r,a,a+length);c.lineWidth=width;c.strokeStyle=color;c.stroke();
 };
 ring(96,0,TAU,.6,"#1a5062");ring(81,0,TAU,.55,"#327089");
 for(let i=0;i<120;i++){
   const a=i*TAU/120;
   ring(i%5===0?90:89,a,.009,i%5===0?7:3,i%5===0?"#71d9ed":"#2b6474");
 }
 for(let i=0;i<4;i++){
   const a=t*.092+i*Math.PI/2;
   ring(96,a,.4,1.6,"#00edff");ring(96,a+.43,.065,1.6,"#00edff");
   ring(84,-a,.69,2.4,"#009abfa3");
   disc(c,96*cos(a),96*sin(a),1.65,"#bdffff");
 }
 for(const sign of [-1,1]){
   for(let i=0;i<3;i++){
     c.strokeStyle=i===0?"#00f0ff":"#398899";c.lineWidth=.85;
     c.beginPath();c.moveTo(103*sign,i*5);c.lineTo((i?109:121)*sign,i*5);c.stroke();
   }
 }
 const a=t*.28+tilt,b=.43+sin(t*.44)*.18+pitch;
 const p=globe.points.map(([x,y,z])=>{
   const x1=x*cos(a)+z*sin(a),z1=z*cos(a)-x*sin(a);
   const y1=y*cos(b)-z1*sin(b),z2=y*sin(b)+z1*cos(b);
   const k=65/(1-z2*.21);
   return {x:x1*k,y:y1*k,z:z2};
 });
 c.globalCompositeOperation="lighter";
 const sphere=c.createRadialGradient(0,0,0,0,0,68);
 sphere.addColorStop(0,"#00c9f74d");sphere.addColorStop(.5,"#00356544");sphere.addColorStop(.89,"#005a8c5e");sphere.addColorStop(1,"#00dcf688");
 c.fillStyle=sphere;c.beginPath();c.arc(0,0,66,0,TAU);c.fill();
 for(const [i,j] of globe.edges){
   const u=p[i],v=p[j],k=(u.z+v.z+2)*.25;
   c.beginPath();c.moveTo(u.x,u.y);c.lineTo(v.x,v.y);
   c.lineWidth=.45+k*.45;c.strokeStyle="rgba(0,213,255,"+(.06+.52*k*k)+")";c.stroke();
 }
 for(const {x,y,z} of p){
   if(z<-.2)continue;
   disc(c,x,y,.75+z*.65,"#95faff");
 }
 for(let j=0;j<2;j++){
   const r=75+j*2,angle=1.02+j*1.4+t*.12;
   c.save();c.rotate(angle);c.scale(1,.31);
   ring(r,0,TAU,1.1,j?"#60aaffac":"#4bfbffba");c.restore();
   const phase=t*(.69+j*.34),x=r*cos(phase),y=r*.31*sin(phase);
   const u=x*cos(angle)-y*sin(angle),v=x*sin(angle)+y*cos(angle);
   glow(c,u,v,11,"#00f0ff");disc(c,u,v,2.3,"#fff");
 }
 const pulse=1+.12*sin(t*(busy?5:1.7));
 glow(c,0,0,(busy?52:34)*pulse,"#00bfff");glow(c,0,0,16*pulse,"#00efff");
 disc(c,0,0,4*pulse,"#e1ffff");
 c.restore();
}

function renderWave(c:Ctx,w:number,h:number,t:number,pointer:number){
 c.save(); c.globalCompositeOperation="lighter";
 const center=h*.5, height=h*.37;
 // The luminous field follows the cursor across the wave.
 const beacon=w*(.5+.27*pointer);
 glow(c,beacon,center,h*.61,"#117ad235");
 c.save();c.translate(beacon,center);
 const radius=Math.min(h*.46,w*.19);
 for(let i=0;i<96;i++){
    const angle=i*TAU/96;
    const major=i%8===0;
    c.beginPath();c.moveTo(radius*cos(angle),radius*sin(angle));
    const edge=radius+(major?6:2.8);
    c.lineTo(edge*cos(angle),edge*sin(angle));
    c.lineWidth=major?1.1:.8;c.strokeStyle=major?"#60e2ff6b":"#66d9ff39";c.stroke();
 }
 for(let i=0;i<4;i++){
   const a=t*.21+i*TAU/4;
   c.lineWidth=1;c.strokeStyle="#5ad9ff49";c.beginPath();c.arc(0,0,radius*.95,a,a+.55);c.stroke();
   disc(c,radius*.95*cos(a),radius*.95*sin(a),1.45,"#9beaff90");
 }
 c.restore();
 const palette=c.createLinearGradient(0,0,w,0);
 for(const [x,color] of [[0,"#00eaff00"],[.12,"#00bdff"],[.35,"#00efff"],[.56,"#2383ff"],[.76,"#955eff"],[1,"#954cff00"]] as const)palette.addColorStop(x,color);
 c.strokeStyle=palette;c.fillStyle=palette;
 const env=(x:number)=>exp(-12*(x-.5)**2);
 const path=(x:number,z:number)=>{
    const f=1.5*t+z*2.4;
    const p=x*13.5+f*.48+pointer*.45;
    return center+height*env(x)*(sin(p)*.54+sin(x*18-f*.45+z*2.8)*.29+cos(6*x+f)*.34+(z-.5)*.36);
 };
 c.save();c.scale(1,.48);glow(c,w*.39,center/.48,h*.96,"#005a812e");glow(c,w*.68,center/.48,h*.85,"#4938aa30");c.restore();
 const steps=Math.ceil(w/3);
 for(let i=0;i<54;i++){
   const z=i/53;
   c.beginPath();
   for(let j=0;j<=steps;j++){
     const x=j/steps;
     c.lineTo(x*w,path(x,z));
   }
   c.lineWidth=i%9===0?1.15:.68;
   c.globalAlpha=i%9===0?.64:.22;
   c.stroke();
 }
 // The second ribbon consists of particles on an undulating surface.
 for(let j=0;j<Math.ceil(w/4);j++){
   const x=j*4/w;
   for(let i=0;i<25;i++){
     const z=i/25;
     const y=center+height*env(x)*(.42*sin(x*15+t*.74+z*5)+.62*cos(x*8.3-t*.51+z*1.6)+(z-.5)*.75);
     c.globalAlpha=(.32+.27*sin(x*17+t+z*3))*Math.min(1,env(x)*1.3);
     c.fillRect(x*w,y,1.35,1.35);
   }
 }
 for(let i=0;i<120;i++){
   const x=(i*.61803+t*.009)%1;
   const y=center+height*sin(i*33.79+t*.25)*(.4+.8*env(x));
   c.globalAlpha=.37+.32*sin(i*15+t);c.fillRect(x*w,y,1.45,1.45);
 }
 c.restore();
}

export default function Signal({variant,motion,busy=false}:{variant:"core"|"wave";motion:boolean;busy?:boolean}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
   const el=ref.current,c=el?.getContext("2d");
   if(!el||!c)return;
   let frame=0,last=-100,mouse=0,tilt=0,phase=0;
   let drag:number|null=null,spin=0,pitch=0,visible=false;
   const draw=(now:number)=>{
     if(motion&&visible)frame=requestAnimationFrame(draw);
     if(!visible||!el.clientWidth||!el.clientHeight||(motion&&now-last<40))return;
     if(motion)phase+=Math.min(70,now-last)*(busy?.0023:.001);
     last=now;
     const w=el.clientWidth,h=el.clientHeight,d=Math.min(devicePixelRatio||1,2);
     if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d);}
     c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
     tilt+=(mouse-tilt)*.12;
     if(variant==="core")renderCore(c,w,h,phase,tilt+spin,pitch,busy);
     else renderWave(c,w,h,phase,tilt);
   };
   const paint=()=>{
     cancelAnimationFrame(frame);
     last=-100;
     if(visible)frame=requestAnimationFrame(draw);
   };
   const watch=new IntersectionObserver(entries=>{
     visible=entries[0].isIntersecting;
     paint();
   });
   const resize=new ResizeObserver(paint);
   const down=(e:PointerEvent)=>{
     if(variant!=="core"||!e.isPrimary||e.button!==0)return;
     drag=e.pointerId;
     el.setPointerCapture(e.pointerId);
   };
   const move=(e:PointerEvent)=>{
     if(!e.isPrimary)return;
     if(e.pointerId===drag){
       spin+=e.movementX*.022;pitch-=e.movementY*.022;
       if(!motion)paint();
     }else if(motion)mouse=(e.offsetX/el.clientWidth*2-1)*.8;
   };
   const leave=()=>{mouse=0};
   const release=()=>{drag=null;mouse=0};
   const reset=()=>{spin=pitch=mouse=tilt=0;paint()};
   watch.observe(el);resize.observe(el);
   el.addEventListener("pointerdown",down);
   el.addEventListener("pointermove",move);
   el.addEventListener("pointerleave",leave);
   el.addEventListener("lostpointercapture",release);
   el.addEventListener("dblclick",reset);
   return ()=>{
     cancelAnimationFrame(frame);watch.disconnect();resize.disconnect();
     el.removeEventListener("pointerdown",down);
     el.removeEventListener("pointermove",move);
     el.removeEventListener("pointerleave",leave);
     el.removeEventListener("lostpointercapture",release);
     el.removeEventListener("dblclick",reset);
   };
 },[variant,motion,busy]);
 return <canvas ref={ref} title={variant==="core"?"Drag to rotate · Double-click to reset":undefined} className={variant+"-art"} aria-hidden="true"/>;
}


