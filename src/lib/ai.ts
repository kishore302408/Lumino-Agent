import type { WebMode, Evidence } from "./types";
export interface ChatMessage {role:"system"|"user"|"assistant";content:string}
export const PROVIDERS = [
  {id:"web",label:"Web search, news and weather",keyless:true},
  {id:"ai",label:"Pollinations chat",keyless:false},
];
// Kept in renderer memory only. Never put keys into history or exports.
let sessionKey="";
let sessionModel="";
export function getSessionModel(){return sessionModel;}
export function setSessionModel(model:string){sessionModel=model;}
export function setSessionKey(value:string) { sessionKey=value.trim(); }
export function hasSessionKey() { return !!sessionKey; }
type Options={mode?:WebMode;temperature?:number;signal?:AbortSignal;onEvidence?:(data:Evidence)=>void};
export async function* streamChat(messages:ChatMessage[],opts:Options={}):AsyncGenerator<string> {
  const deadline=AbortSignal.timeout(85000);
  const res=await fetch("/api/chat",{
    method:"POST",signal:opts.signal?AbortSignal.any([opts.signal,deadline]):deadline,
    headers:{"Content-Type":"application/json",...(sessionKey&&!sessionModel?{"x-lumino-key":sessionKey}:{})},
    body:JSON.stringify({messages,mode:opts.mode??"auto",localModel:sessionModel||undefined}),
  });
  if(!res.ok || !res.body) throw Error((await res.json().catch(()=>null))?.error||"Request failed. Try again.");
  if(res.headers.get("content-type")?.includes("application/json")) {
    const data=await res.json();
    if(data.evidence) opts.onEvidence?.(data.evidence);
    if(!data.text) throw Error("No text returned. Please retry.");
    yield data.text;
    return;
  }
  const reader=res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer="", any=false, fallback="", sources:Evidence|undefined;
  try {
    for (;;) {
      const {value,done}=await reader.read();
      buffer+=value??"";
      const lines=buffer.split(/\r?\n/);
      buffer=done?"":lines.pop()??"";
      for (const line of lines) {
        if(!line.startsWith("data:")) continue;
        const data=line.slice(5).trim();
        if(!data||data==="[DONE]") continue;
        let frame;
        try {frame=JSON.parse(data);} catch {continue;}
        if(frame.evidence) {sources=frame.evidence;fallback=frame.excerpt;opts.onEvidence?.(frame.evidence);}
        if(frame.error) throw Error("Model stopped unexpectedly.");
        const text=frame.choices?.[0]?.delta?.content??frame.choices?.[0]?.message?.content;
        if(typeof text==="string"&&text){any=true;yield text;}
      }
      if(done) break;
    }
    if(!any) throw Error("No text returned. Please retry.");
  } catch(error) {
    if(!sources || !fallback || opts.signal?.aborted) throw error;
    opts.onEvidence?.({...sources,notice:"Model interrupted. Check the source excerpts."});
    yield (any?"\n\n":"")+fallback;
  } finally {reader.releaseLock();}
}
export async function chatOnce(messages:ChatMessage[],opts:Options={}):Promise<string>{
  let out="";
  for await (const text of streamChat(messages,opts)) out+=text;
  return out.replace(/\[\d+\]|\*\*|#{1,3} /g,"");
}


/** Build a keyless image-generation URL (fetched server-side to avoid CORS). */
export function imageUrl(params: {
  prompt: string;
  width: number;
  height: number;
  seed: number;
  model?: string;
}): string {
  const q = new URLSearchParams({
    prompt: params.prompt,
    width: String(params.width),
    height: String(params.height),
    seed: String(params.seed),
    nologo: "true",
    referrer: "lumina-agent",
    model: params.model ?? "flux",
  });
  return `/api/image?${q.toString()}`;
}

export class ImageBusyError extends Error {
  retryAfterSec: number;
  constructor(message: string, retryAfterSec: number) {
    super(message);
    this.name = "ImageBusyError";
    this.retryAfterSec = retryAfterSec;
  }
}

/** Fetch an image and return a blob (throws ImageBusyError during cooldown). */
export async function fetchImageBlob(url: string): Promise<Blob> {
  const res = await fetch(url);
  if (res.ok) return res.blob();

  let retryAfterSec = 45;
  let detail = `image generation failed (HTTP ${res.status})`;
  try {
    const j = await res.json();
    if (typeof j?.retryAfterSec === "number") retryAfterSec = j.retryAfterSec;
    if (typeof j?.error === "string") detail = j.error;
  } catch {
    /* keep defaults */
  }
  throw new ImageBusyError(detail, retryAfterSec);
}

export const SUGGESTED_IMAGE_STYLES = [
  "cinematic lighting, 35mm, shallow depth of field",
  "isometric 3d render, soft studio light, pastel palette",
  "watercolor illustration, paper texture, gentle colors",
  "cyberpunk neon, rain-slick streets, moody atmosphere",
  "minimal vector art, flat design, bold geometry",
];


