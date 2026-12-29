import {vertex,fragment} from "./shaders";
import {makeField} from "./field";
import {envelope,type Phase} from "../coreState";

type Input={phase:Phase;level:{current:number};motion:boolean;chunk:number};

function pipeline(gl:WebGLRenderingContext,points:Float32Array){
  const program=gl.createProgram()!;
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
    const shader=gl.createShader(type)!;
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    const log=gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw Error("Nebula shader link failed: "+log);
  }
  gl.useProgram(program);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
  for(const [index,name] of ["seed","style"].entries()){
    const loc=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,4,gl.FLOAT,false,32,index*16);
  }
  const at=(name:string)=>gl.getUniformLocation(program,name);
  const resolution=at("resolution"),motion=at("motion"),state=at("state"),
        cursor=at("cursor"),influence=at("influence");
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE);
  gl.clearColor(0,0,0,1);
  return {
    draw(w:number,h:number,scale:number,t:number,angle:number,x:number,y:number,hover:number,
         listen:number,spin:number,audio:number,age:number){
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(resolution,w,h);
      gl.uniform2f(cursor,x,y);
      gl.uniform1f(influence,hover);
      gl.uniform3f(motion,t,angle,scale);
      gl.uniform4f(state,listen,spin,audio,age);
      gl.drawArrays(gl.POINTS,0,points.length/8);
    },
    dispose(){gl.deleteBuffer(buffer);gl.deleteProgram(program);}
  };
}

export function mountCosmos(canvas:HTMLCanvasElement,read:()=>Input){
  const points=makeField();
  const gl=canvas.getContext("webgl",{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:false});
  if(!gl) return;
  let renderer=pipeline(gl,points);
  let w=0,h=0,scale=1,raf=0,last=0,elapsed=0,orbit=0;
  let x=0,y=0,tx=0,ty=0,hover=0,inside=0,listen=0,spin=0,volume=0;
  let ripple=-5000,lastChunk=0,quality=1,slow=0;
  let lost=false,active=true;
  let sampleStart=0,frames=0;
  function size(){
    w=canvas.clientWidth;h=canvas.clientHeight;
    scale=Math.min(devicePixelRatio||1,1.8,Math.sqrt(2700000/Math.max(1,w*h)))*quality;
    canvas.width=Math.max(1,Math.round(w*scale));
    canvas.height=Math.max(1,Math.round(h*scale));
  }
  function request(){
    if(!raf && active && !document.hidden && !lost) raf=requestAnimationFrame(frame);
  }
  function frame(now:number){
    raf=0;
    const input=read();
    const dt=last?Math.min(.05,(now-last)/1000):.016;
    last=now;
    if(!w||!h||lost)return;
    if(!input.motion){
      frames=sampleStart=0;
      window.dispatchEvent(new CustomEvent("lumino:frame-rate",{detail:0}));
    }
    if(input.motion){
      const ease=1-Math.exp(-dt*6);
      elapsed+=dt;
      listen+=((input.phase==="listening"?1:0)-listen)*ease;
      spin+=((input.phase==="thinking"?1:0)-spin)*ease;
      volume=envelope(volume,input.phase==="listening"||input.phase==="speaking"?input.level.current:0,dt);
      orbit=(orbit+dt*(.054+spin*1.87+listen*.48))%(2*Math.PI);
      if(!sampleStart)sampleStart=now;
      else frames++;
      if(now-sampleStart>1200){
        const fps=Math.round(frames*1000/(now-sampleStart));
        window.dispatchEvent(new CustomEvent("lumino:frame-rate",{detail:fps}));
        frames=0;sampleStart=now;
      }
      x+=(tx-x)*ease*1.8;y+=(ty-y)*ease*1.8;hover+=(inside-hover)*ease;
      if(input.chunk!==lastChunk && now-ripple>260){
        lastChunk=input.chunk;
        ripple=now;
        spin=Math.max(spin,.36);
      }
      // Reduce fill cost on sustained frame misses without reducing star count.
      slow=Math.max(0,slow+(dt>.023?1:-.5));
      if(slow>45 && quality>.62){quality*=.84;slow=0;size();}
    }
    renderer.draw(w,h,scale,elapsed,orbit,x,y,hover,listen,spin,volume,
                  input.motion?Math.min(2,(now-ripple)*.001):2);
    if(input.motion)request();
  }
  function move(e:PointerEvent){
    tx=e.clientX-w/2;ty=h/2-e.clientY;inside=1;
  }
  function exit(){tx=ty=inside=0;}
  function visibility(){last=sampleStart=frames=0;if(!document.hidden)request();}
  function resize(){size();request();}
  function contextLost(e:Event){e.preventDefault();lost=true;canvas.hidden=true;}
  function restore(){
    if(!gl)return;
    renderer=pipeline(gl,points);
    lost=false;canvas.hidden=false;resize();
  }
  window.addEventListener("pointermove",move,{passive:true});
  window.addEventListener("blur",exit);
  document.documentElement.addEventListener("pointerleave",exit);
  document.addEventListener("visibilitychange",visibility);
  canvas.addEventListener("webglcontextlost",contextLost);
  canvas.addEventListener("webglcontextrestored",restore);
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    refresh:request,
    dispose(){
      active=false;cancelAnimationFrame(raf);observer.disconnect();
      window.removeEventListener("pointermove",move);
      window.removeEventListener("blur",exit);
      document.documentElement.removeEventListener("pointerleave",exit);
      document.removeEventListener("visibilitychange",visibility);
      canvas.removeEventListener("webglcontextlost",contextLost);
      canvas.removeEventListener("webglcontextrestored",restore);
      renderer.dispose();
    }
  };
}

