"use client";

import { useEffect, useState } from "react";


import Intro from "@/components/Intro";
import ChatPanel from "@/components/ChatPanel";
import VoicePanel from "@/components/VoicePanel";
import ImagePanel from "@/components/ImagePanel";
import VideoPanel from "@/components/VideoPanel";
import AgentPanel from "@/components/AgentPanel";
import SettingsPanel from "@/components/SettingsPanel";
import { Icon } from "@/components/Icons";
import type { PanelId } from "@/lib/types";

export default function Home() {

  const [panel, setPanel] = useState<PanelId>("chat");
  const [collapsed,setCollapsed]=useState(true);
  const [opening, setOpening] = useState(true);
  const [ambient,setAmbient]=useState(false);
  const [focus,setFocus]=useState(false);
  const [motion,setMotion]=useState(true);
  const [bridgeStatus, setBridgeStatus] = useState<
    "checking" | "online" | "offline"
  >("checking");

  useEffect(()=>{
    const cancel=(e:KeyboardEvent)=>{if(e.key==="Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")){setFocus(false);setAmbient(false)}};
    window.addEventListener("keydown",cancel);
    queueMicrotask(()=>{
      const saved=localStorage.getItem("lumino.motion");
      setMotion(saved===null?!matchMedia("(prefers-reduced-motion: reduce)").matches:saved==="on");
      setCollapsed(innerWidth<720||localStorage.getItem("lumino.cosmos.collapsed")!=="false");
    });
    return ()=>window.removeEventListener("keydown",cancel);
  },[]);

  /* Poll the optional local desktop bridge. */
  useEffect(() => {
    let stop = false;
    let startupAttempts=0;
    let timer:number;
    const ping = async () => {
      try {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 2500);
        const r = await fetch("http://127.0.0.1:7311/health", {
          signal: ctl.signal,
          cache: "no-store",
        });
        clearTimeout(t);
        const data = await r.json();
        if (!r.ok || data.app!=="lumino-bridge") throw new Error("Bridge unavailable");
        startupAttempts=4;
        if (!stop) setBridgeStatus("online");
      } catch {
        if (!stop && ++startupAttempts>=4) setBridgeStatus("offline");
      }
      if(!stop)timer=window.setTimeout(ping,startupAttempts<4?850:8000);
    };
    void ping();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, []);


  const toggle=()=>{
    if(focus){setFocus(false);setCollapsed(false);localStorage.setItem("lumino.cosmos.collapsed","false");return;}
    localStorage.setItem("lumino.cosmos.collapsed",String(!collapsed));
    setCollapsed(!collapsed);
  };
  return <main data-ambient={ambient || opening} className={"hud celestial"+(collapsed?" collapsed":"")+(focus?" focused":"")+(motion?"":" still")}>
    {opening && <Intro onDone={setOpening}/>}
    <button hidden={opening} className="ambient-toggle" title={ambient?"Workspace Mode · Esc":"Ambient Cosmos Mode"}
      aria-label={ambient?"Workspace Mode":"Ambient Cosmos Mode"} aria-pressed={ambient}
      onClick={()=>setAmbient(!ambient)}><Icon name={ambient?"shrink":"expand"} size={18}/></button>
    <ChatPanel ambient={ambient || opening} collapsed={collapsed} panel={panel} status={bridgeStatus} navigate={setPanel} motion={motion} focus={focus}
      toggleFocus={()=>setFocus(!focus)} toggleRight={toggle}
      toggleMotion={()=>{localStorage.setItem("lumino.motion",motion?"off":"on");setMotion(!motion)}}>
      {panel==="voice" && <VoicePanel />}
      {panel==="image" && <ImagePanel />}
      {panel==="video" && <VideoPanel />}
      {panel==="agent" && <AgentPanel status={bridgeStatus} />}
      {panel==="settings" && <SettingsPanel />}
    </ChatPanel>
  </main>
}

