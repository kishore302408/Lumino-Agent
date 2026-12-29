"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {signalLevel} from "./coreState";

declare global {
 interface Window {
   luminoSpeech?:{synthesize:(text:string,voice:string)=>Promise<Uint8Array|null>};
 }
}

function report(title:string,detail:string){
 window.dispatchEvent(new CustomEvent("lumino:voice",{detail:{title,detail}}));
}
type Waveform={current:AnalyserNode|null};
type Level={current:number};

// Play the synthesized reply through a Web Audio graph so the core samples
// just Lumino's voice. Never open a microphone or capture system output here.
export function usePlayback(){
 const [speaking,setSpeaking]=useState(false);
 const [preparing,setPreparing]=useState(false);
 const [driver,setDriver]=useState("");
 const analyser=useRef<AnalyserNode|null>(null);
 const seq=useRef(0);
 const alive=useRef(true);
 const cleanup=useRef<()=>void>(()=>{});
 const stop=useCallback(()=>{
   ++seq.current;
   cleanup.current();
   cleanup.current=()=>{};
   analyser.current=null;
   if(alive.current){setPreparing(false);setSpeaking(false);setDriver("")}
 },[]);
 useEffect(()=>{
   alive.current=true;
   return ()=>{alive.current=false;stop()};
 },[stop]);
 const speak=useCallback(async (text:string,voice:SpeechSynthesisVoice|undefined,level:Level)=>{
   if(!alive.current)return;
   stop();
   const id=seq.current;
   setPreparing(true);
   report("Preparing voice","Local playback");
   level.current=0;
   const finish=()=>{if(seq.current===id){level.current=0;stop()}};
   if(window.luminoSpeech){
     let ctx:AudioContext|undefined;
     try{
       ctx=new AudioContext();
       const audio=ctx;
       cleanup.current=()=>{level.current=0;void audio.close().catch(()=>{})};
       const resume=audio.resume();
       const [bytes]=await Promise.all([window.luminoSpeech.synthesize(text,voice?.name??""),resume]);
       if(id!==seq.current)return;
       if(!bytes)throw new Error("System voice unavailable");
       const buffer=await audio.decodeAudioData(new Uint8Array(bytes).buffer);
       if(id!==seq.current)return;
       const src=audio.createBufferSource();
       src.buffer=buffer;src.playbackRate.value=1.03;
       const meter=audio.createAnalyser();
       meter.fftSize=1024;
       src.connect(meter);meter.connect(audio.destination);
       analyser.current=meter;
       const samples=new Uint8Array(meter.fftSize);
       let frame=0,hasSignal=false;
       const sample=()=>{
         meter.getByteTimeDomainData(samples);
         level.current=signalLevel(samples);
         if(!hasSignal && level.current>.02){
           hasSignal=true;
           report("Speaking","Core synced to live waveform");
         }
         frame=requestAnimationFrame(sample);
       };
       cleanup.current=()=>{
         cancelAnimationFrame(frame);
         level.current=0;
         src.onended=null;src.disconnect();meter.disconnect();
         void audio.close().catch(()=>{});
       };
       src.onended=()=>{report("Playback finished",buffer.duration.toFixed(1)+" s · Windows voice");finish()};src.start();sample();
       setDriver("Live waveform");setPreparing(false);setSpeaking(true);
       return;
     }catch{
       if(id!==seq.current)return;
       if(ctx&&ctx.state!=="closed")void ctx.close().catch(()=>{});
       analyser.current=null;
     }
   }
   // SpeechSynthesis exposes word events, but no PCM output. In this fallback
   // follow actual utterance boundaries and decay smoothly between words.
   if(!window.speechSynthesis){report("Playback unavailable","No speech engine");finish();return}
   const u=new SpeechSynthesisUtterance(text);
   if(voice)u.voice=voice;
   u.rate=1.03;u.pitch=1.02;
   let frame=0,last=0;
   const follow=()=>{
     level.current=.85*Math.exp(-(performance.now()-last)/160);
     frame=requestAnimationFrame(follow);
   };
   u.onstart=()=>{
     if(seq.current!==id)return;
     report("Speaking","Browser speech timing");
     setPreparing(false);setDriver("Speech timing");setSpeaking(true);
     last=performance.now();follow();
   };
   u.onboundary=()=>{last=performance.now()};
   u.onend=()=>{report("Playback finished","Browser voice");finish()};u.onerror=()=>{report("Playback unavailable","Check the selected voice");finish()};
   cleanup.current=()=>{
     cancelAnimationFrame(frame);level.current=0;
     u.onend=u.onerror=u.onstart=u.onboundary=null;
     window.speechSynthesis.cancel();
   };
   window.speechSynthesis.speak(u);
 },[stop]);
 return {speaking,preparing,driver,stop,speak,analyser:analyser as Waveform};
}


