"use client";

import {useEffect,useState} from "react";
import {Icon} from "./Icons";
import {hudSounds} from "./hudSounds";

const key = "lumino.uiSounds";

export default function SoundButton() {
  const [enabled,setEnabled] = useState(true);
  useEffect(()=>{
    let saved = true;
    try { saved = localStorage.getItem(key) !== "off"; } catch { /* session only */ }
    hudSounds.setEnabled(saved);
    queueMicrotask(()=>setEnabled(saved));

    function hover(e:PointerEvent) {
      if (e.pointerType === "touch" || e.buttons || !(e.target instanceof Element)) return;
      const button = e.target.closest("button");
      if (!button || button.matches(":disabled,[aria-disabled=true],.scrim")) return;
      if (e.relatedTarget instanceof Node && button.contains(e.relatedTarget)) return;
      hudSounds.play("hover");
    }
    document.addEventListener("pointerover",hover,true);
    document.addEventListener("pointerdown",hudSounds.unlock,true);
    document.addEventListener("keydown",hudSounds.unlock,true);
    return ()=>{
      document.removeEventListener("pointerover",hover,true);
      document.removeEventListener("pointerdown",hudSounds.unlock,true);
      document.removeEventListener("keydown",hudSounds.unlock,true);
      hudSounds.dispose();
    };
  },[]);

  function toggle() {
    const next = !enabled;
    hudSounds.setEnabled(next);
    if (next) hudSounds.unlock();
    setEnabled(next);
    try { localStorage.setItem(key,next?"on":"off"); } catch { /* session only */ }
  }

  return <button type="button" className="sound-control" aria-label="Interface sounds"
    aria-pressed={enabled} title={enabled?"Mute interface sounds":"Unmute interface sounds"} onClick={toggle}>
    <Icon name={enabled?"volume":"mute"} size={19}/>
  </button>;
}

