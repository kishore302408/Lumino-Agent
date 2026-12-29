"use client";
import {createContext,useContext,useEffect,useState,useSyncExternalStore,type ReactNode} from "react";
import {TraceStore,metrics,ms,stages,type Snapshot} from "./traceModel";
import {Icon} from "./Icons";

export const TraceContext=createContext<TraceStore|null>(null);
export function useTrace(){
  const store=useContext(TraceContext);
  if(!store)throw Error("Trace provider missing");
  return store;
}

function description(trace:Snapshot|null,i:number){
  if(!trace)return ["Input & mode","Local memory","API request","Response text"][i];
  const active=trace.starts.length-1;
  if(i>active)return trace.result==="running"?"Queued":"Skipped";
  if(i===active && trace.result==="failed")return "Request failed";
  if(i===active && trace.result==="stopped")return "Stopped";
  switch(i){
    case 0:return trace.lane.toUpperCase()+" input";
    case 1:return trace.lane==="voice"?"Voice history":trace.memories===null?
      (i<active?"Local store unavailable":"Local memory"):"Local · "+trace.memories+" saved";
    case 2:return trace.sources!==null?trace.sources+(trace.sources===1?" source":" sources"):
      i===active?"Waiting for API":"API response";
    default:return trace.chunks>1?trace.chunks+" chunks":trace.result==="running"?"Receiving text":"Single response";
  }
}
function Terminal({trace,now}:{trace:Snapshot|null;now:number}){
  const stat=trace?metrics(trace,now):null;
  const current=trace?trace.starts.length-1:-1;
  const result=trace?.result??"standby";
  const live=result==="running";
  return <div id="trace-console" className="terminal" data-result={result}>
    <div className="trace-line">
      <span role="status" className="trace-result"><i className="led"/>{live?"LIVE":result}</span>
      <span className="trace-note" title="Stage names simulate a pipeline. Latencies measure input preparation, local context, API wait and text delivery.">SIMULATED STAGES</span>
    </div>
    <ol key={trace?.id??0} className="trace-stages" aria-label="Pipeline stages">
      {stages.map((name,i)=>{
        const stage=i>current?"waiting":i<current||result==="complete"?"done":result;
        const duration=stat?.durations[i];
        return <li key={name} data-step={stage}>
          <div className="trace-code"><span>[0{i+1}]</span> {name}
            {stage==="running"?<i className="trace-cursor"/>:stage==="done"?<Icon name="check" size={13}/>:
             stage==="failed"||stage==="stopped"?<Icon name="error" size={13}/>:null}
          </div>
          <div className="trace-sub"><span>{description(trace,i)}</span><b>{duration==null?"—":ms(duration)}</b></div>
        </li>;
      })}
    </ol>
    <div className="trace-readout">
      <div><small>ELAPSED</small><strong>{stat?ms(stat.elapsed):"0 ms"}</strong></div>
      <div title="Estimated output tokens per second, using four characters per token over the full request, including API wait.">
        <small>EST. TOK/S</small><strong>{stat?stat.rate.toFixed(1):"0.0"}</strong>
      </div>
    </div>
  </div>;
}

export function ExecutionTrace({close,count,children}:{close:()=>void;count:number;children:ReactNode}){
  const store=useTrace();
  const trace=useSyncExternalStore(store.subscribe,store.read,()=>null);
  const [folded,setFolded]=useState(false);
  const [now,setNow]=useState(0);
  const toggle=()=>{
    if(!folded)requestAnimationFrame(()=>{
      const log=document.querySelector("#session-log .events");
      if(log)log.scrollTop=log.scrollHeight;
    });
    setFolded(!folded);
  };
  const running=trace?.result==="running";
  useEffect(()=>{
    if(!running||folded)return;
    const tick=()=>setNow(performance.now());
    const timer=window.setInterval(tick,60);
    return ()=>window.clearInterval(timer);
  },[running,folded]);
  return <section className="surface activity trace-panel" data-folded={folded}>
    <div className="trace-head">
      <h2 className="caption">
        <button type="button" onClick={toggle} aria-controls="trace-console" aria-expanded={!folded}
          title={folded?"Expand execution trace":"Collapse execution trace"}>
          <Icon name="log" size={17}/>Execution trace
          {folded&&running?<i className="led work"/>:<Icon name="down" size={14}/>}
        </button>
      </h2>
      <button className="icon-button end" title="Collapse activity and memory" aria-label="Collapse activity and memory" onClick={close}><Icon name="right" size={16}/></button>
    </div>
    <div className="terminal-slot" hidden={folded}>
      <Terminal trace={trace} now={now}/>
    </div>
    <button type="button" className="show-events" aria-expanded={folded} aria-controls="session-log" onClick={toggle}>
      <Icon name="history" size={14}/>Activity log<span>{count}</span><Icon name="down" size={13}/>
    </button>
    <div id="session-log" hidden={!folded}>{children}</div>
  </section>;
}

