"use client";
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import Signal from "./Signal";
import type {Bridge} from "./Inspector";
import {coreState, labels, type Phase} from "./coreState";

type Level={current:number};
type SignalState={phase:Phase;level:Level};
const silent:SignalState={phase:"idle",level:{current:0}};
const Publish=createContext<(value:SignalState)=>void>(()=>{});
const Current=createContext<SignalState>(silent);

export function useCoreSignal(){return useContext(Current)}

export function CoreScope({children}:{children:ReactNode}){
 const [activity,setActivity]=useState(silent);
 return <Publish.Provider value={setActivity}><Current.Provider value={activity}>
   {children}
 </Current.Provider></Publish.Provider>;
}

// Only the active workspace publishes. Audio samples stay out of React's render cycle.
export function useCoreActivity(phase:Phase){
 const publish=useContext(Publish);
 const level=useRef(0);
 useEffect(()=>{
   publish({phase,level});
   return ()=>publish(silent);
 },[phase,publish]);
 return level;
}

export default function NeuralCore({busy,motion,status,open}:{busy:boolean;motion:boolean;status:Bridge;open:()=>void}){
 const active=useContext(Current);
 const phase=coreState(active.phase,busy);
 const state=useRef({phase,motion,level:active.level});
 const canvas=useRef<HTMLCanvasElement>(null);
 const [backend,setBackend]=useState("loading");
 useEffect(()=>{state.current={phase,motion,level:active.level}},[phase,motion,active.level]);
 useEffect(()=>{
   const el=canvas.current;
   if(!el)return;
   let disposed=false,cleanup:(()=>void)|undefined;
   import("./neuralRenderer").then(({mountCore})=>{
     if(disposed)return;
     cleanup=mountCore(el,()=>state.current,(reason?:string)=>setBackend("Canvas "+(reason||"context lost")),()=>setBackend("WebGL"));
   }).catch(()=>{if(!disposed)setBackend("Canvas")});
   return ()=>{disposed=true;cleanup?.()};
 },[]);
 const info=status==="online"?"Desktop linked":status==="offline"?"Desktop offline":"Connecting";
 return <>
   <div className="sphere neural" data-phase={phase}>
     <canvas className="core-art" ref={canvas} hidden={backend.startsWith("Canvas")} aria-hidden="true"
       title={backend+" · Drag to rotate · Double-click to reset"}/>
     {backend.startsWith("Canvas")&&<Signal variant="core" motion={motion} busy={phase!=="idle"}/>}
   </div>
   <button className="link-status neural-label" onClick={open} data-phase={phase}
     title={info+" · "+backend+" · Open desktop tools"} aria-label={labels[phase]+". "+info+". Open desktop tools"}>
     <i className={"led "+status}/><span aria-live="polite" aria-atomic="true"><span>SYS.STATE // </span>{labels[phase]}</span>
   </button>
 </>;
}




