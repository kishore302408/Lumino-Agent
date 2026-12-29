"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import {ExecutionTrace} from "./ExecutionTrace";
import { listMemories } from "@/lib/db";
import type { Memory, PanelId } from "@/lib/types";
import { Icon, type Glyph } from "./Icons";

export type Bridge = "checking"|"online"|"offline";
export type HudProps = {
  ambient:boolean; collapsed:boolean; panel:PanelId; status:Bridge; navigate:(p:PanelId)=>void; motion:boolean;focus:boolean;
  toggleFocus:()=>void;toggleRight:()=>void;toggleMotion:()=>void;children:React.ReactNode;
};
type LogEntry={id:number;icon:Glyph;title:string;detail:string;time:number};
export const clock=(time:number)=>new Date(time).toLocaleTimeString("en-GB");

export function useActivity(status:Bridge,panel:PanelId){
 const [events,setEvents]=useState<LogEntry[]>([]);
 const n=useRef(0);
 const record=useCallback((icon:Glyph,title:string,detail="")=>{
   const next={id:++n.current,icon,title,detail,time:Date.now()};
   setEvents(prev=>[...prev.slice(-69),next]);
 },[]);
 useEffect(()=>{
   let active=true;
   queueMicrotask(()=>{if(active)record("canvas","Canvas ready","Interface initialized")});
   return ()=>{active=false};
 },[record]);
 useEffect(()=>{
   if(status==="checking")return;
   queueMicrotask(()=>record("monitor",status==="online"?"Desktop connected":"Desktop offline",
      status==="online"?"Local bridge available":"Waiting for the bridge"));
 },[record,status]);
 useEffect(()=>{
   const onVoice=(event:Event)=>{
     const {title,detail}=(event as CustomEvent<{title:string;detail:string}>).detail;
     record("volume",title,detail);
   };
   window.addEventListener("lumino:voice",onVoice);
   return ()=>window.removeEventListener("lumino:voice",onVoice);
 },[record]);
 const previous=useRef(panel);
 useEffect(()=>{
    if(previous.current===panel)return;
    previous.current=panel;
    const label={chat:"Canvas",voice:"Voice",agent:"Desktop",settings:"Settings",video:"Video studio",image:"Image studio"}[panel];
    queueMicrotask(()=>record("canvas",label+" opened"));
 },[record,panel]);
 return {events,record};
}

type Stats={cpuLoad?:number;memUsedGB?:number;memTotalGB?:number;diskFreeGB?:number;diskTotalGB?:number;uptimeH?:number};
function CpuTrace({samples}:{samples:number[]}){
 if(samples.length<2)return null;
 const points=samples.map((value,i)=>[96*i/(samples.length-1),19-Math.min(100,Math.max(0,value))*.17]);
 const path=points.map(([x,y])=>x+","+y).join(" ");
 return <svg className="cpu-trace" viewBox="0 0 100 22" aria-hidden="true">
   <title>Recent CPU load · {samples.length} samples</title>
   <polygon points={"0,21 "+path+" 96,21"} fill="#00f0ff18"/>
   <polyline points={path} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/>
   <circle cx="96" cy={points[points.length-1][1]} r="2" fill="currentColor"/>
 </svg>
}
function Meter({label,value,detail,trace}:{label:string;value?:number;detail?:string;trace?:number[]}){
 const v=value!=null&&Number.isFinite(value)?Math.min(100,Math.max(0,Math.round(value))):null;
 return <div className="meter" title={detail}>
   <div><span>{label}</span>{trace&&<CpuTrace samples={trace}/>}<b>{v===null?"—":v+"%"}</b></div>
   <div className="scale"><i style={{width:(v??0)+"%"}}/></div>
 </div>;
}
function FrameRate(){
 const [rate,setRate]=useState<number|null>(null);
 useEffect(()=>{
   const read=(e:Event)=>setRate((e as CustomEvent<number>).detail);
   window.addEventListener("lumino:frame-rate",read);
   return ()=>window.removeEventListener("lumino:frame-rate",read);
 },[]);
 return rate?<span title="Nebula frame rate">{rate} FPS · </span>:null;
}
export function Telemetry({status}:{status:Bridge}){
 const [trace,setTrace]=useState<number[]>([]);
 const [stats,setStats]=useState<Stats|null>(null);
 useEffect(()=>{
   if(status!=="online")return;
   let closed=false,timer:number;
   const abort=new AbortController();
   async function poll(){
     if(!document.hidden){
       try{
         const r=await fetch("http://127.0.0.1:7311/system",{cache:"no-store",signal:AbortSignal.any([abort.signal,AbortSignal.timeout(8500)])});
         if(!r.ok)throw Error();
         const result=await r.json();
         if(!closed){
           setStats(result);
           if(Number.isFinite(result.cpuLoad))setTrace(prev=>[...prev.slice(-23),result.cpuLoad]);
         }
       }catch{if(!closed){setStats(null);setTrace([])}}
     }
     if(!closed)timer=window.setTimeout(poll,4500);
   }
   void poll();
   return ()=>{closed=true;window.clearTimeout(timer);abort.abort()};
 },[status]);
 const s=status==="online"?stats:null;
 return <section className="surface telemetry">
   <h2 className="caption"><Icon name="pulse"/>Telemetry
    <span className="end tiny"><FrameRate/>{s?"LIVE":status==="offline"?"OFFLINE":"SYNC"}</span>
   </h2>
   <div className="meters">
    <Meter label="CPU load" value={s?.cpuLoad} trace={s?trace:undefined}/>
    <Meter label="Memory" value={s?.memTotalGB&&s.memUsedGB!=null?s.memUsedGB/s.memTotalGB*100:undefined} detail={s?.memTotalGB?s.memUsedGB+" / "+s.memTotalGB+" GB":undefined}/>
    <Meter label="Storage" value={s?.diskTotalGB&&s.diskFreeGB!=null?(1-s.diskFreeGB/s.diskTotalGB)*100:undefined} detail={s?.diskTotalGB?s.diskFreeGB+" GB free of "+s.diskTotalGB+" GB":undefined}/>
   </div>
   <div className="uptime">System uptime <span>{s?.uptimeH==null?"—":s.uptimeH+" h"}</span></div>
 </section>;
}

export function Inspector({events,record,navigate,close,panel}:{
 events:LogEntry[];record:(icon:Glyph,title:string,detail?:string)=>void;
 navigate:HudProps["navigate"]; close:()=>void;panel:PanelId;
}){
 const log=useRef<HTMLDivElement>(null);
 const [mem,setMem]=useState<Memory[]|null>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
   let active=true;
   const refresh=async()=>{
     try{
       const items=await listMemories();
       if(active){setFailed(false);setMem(items)}
     }catch{if(active)setFailed(true)}
   };
   void refresh();
   const onUpdate=()=>{void refresh();record("memory","Memory updated","Local storage")};
   window.addEventListener("lumino:memory",onUpdate);
   return ()=>{active=false;window.removeEventListener("lumino:memory",onUpdate)};
 },[record]);
 useEffect(()=>{
   if(log.current)log.current.scrollTop=log.current.scrollHeight;
 },[events]);
 function manage(){
   navigate("settings");
   requestAnimationFrame(()=>{
     const field=document.getElementById("memory-value");
     field?.scrollIntoView({block:"center"});field?.focus({preventScroll:true});
   });
 }
 return <aside id="inspector" aria-label="Activity and memory" className="inspector">
  <ExecutionTrace close={close} count={events.length}>
   <div className="events" role="log" ref={log} aria-label="Session events" aria-live="polite">
    {events.map(e=><div className={"event event-"+e.icon} key={e.id}>
      <i><Icon name={e.icon} size={14}/></i>
      <div><time>{clock(e.time)}</time><b>{e.title}</b>{e.detail&&<small>{e.detail}</small>}</div>
    </div>)}
   </div>
  </ExecutionTrace>
  <section className="surface memory">
   <h2 className="caption"><Icon name="memory"/>Active memory <span className="count end">{mem?.length??"—"}</span></h2>
   <div className="memory-list">
   {failed?<p className="help">Local memory unavailable.</p>:mem?.length?mem.map(m=><div className="fact" key={m.id}>
     <div>{m.content}</div><time>{new Date(m.createdAt).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}</time>
   </div>):<div className="no-memory">
     <svg width="78" height="60" viewBox="0 0 80 60" fill="none" aria-hidden="true">
      { [23,13,3].map((v,i)=><g transform={"translate(0 "+v+")"} key={v}>
        <path d="M9 17 40 2 71 17 40 32Z" stroke="currentColor" strokeOpacity={.28+i*.23} fill="#0a2532" fillOpacity=".83"/>
        <path d="m23 17 17-8 17 8-17 8z" stroke="currentColor" strokeOpacity=".4" strokeDasharray="2 3"/>
      </g>)}
      <circle cx="40" cy="20" r="2" fill="currentColor"/>
     </svg>
     <b>{mem?"No saved memories":"Loading memory…"}</b>
     <p>Save preferences for future chats.</p>
   </div>}
   </div>
   <button className="manage" onClick={manage} aria-label={panel==="settings"?"Focus memory editor":undefined}>
     <Icon name={mem?.length?"arrowOut":"new"} size={15}/>{mem?.length?"Manage memory":"Add memory"}
   </button>
  </section>
 </aside>;
}




