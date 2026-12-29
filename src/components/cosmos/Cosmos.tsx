"use client";

import {useEffect,useRef} from "react";
import {useCoreSignal} from "../NeuralCore";
import {coreState} from "../coreState";
import {useTrace} from "../ExecutionTrace";
import {mountCosmos} from "./engine";

export function Cosmos({busy,motion,quiet}:{busy:boolean;motion:boolean;quiet:boolean}){
  const trace=useTrace();
  const active=useCoreSignal();
  const phase=coreState(active.phase,busy);
  const node=useRef<HTMLCanvasElement>(null);
  const scene=useRef<ReturnType<typeof mountCosmos>>(undefined);
  const input=useRef({phase,motion,level:active.level,chunk:0});

  useEffect(()=>{
    Object.assign(input.current,{phase,motion,level:active.level});
    scene.current?.refresh();
  },[phase,motion,active.level]);

  useEffect(()=>{
    let last=trace.read();
    return trace.subscribe(()=>{
      const next=trace.read();
      if(next?.chunks && (last?.id!==next.id || last.chunks!==next.chunks))input.current.chunk++;
      last=next;
    });
  },[trace]);

  useEffect(()=>{
    const canvas=node.current!;
    try{scene.current=mountCosmos(canvas,()=>input.current);}
    catch(error){console.warn(error);}
    canvas.hidden=!scene.current;
    return ()=>scene.current?.dispose();
  },[]);

  return <div className="cosmos" data-quiet={quiet} data-phase={phase} aria-hidden="true">
    <canvas ref={node}/>
    <div className="side-type"><span>Lumino</span><span>{phase==="idle"?"Standby":phase}</span></div>
  </div>;
}

