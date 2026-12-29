import type { TraceStore } from "./traceModel";

type Cue = "hover" | "submit" | "complete";

// All three effects share a single low-latency context, independent of TTS.
export class HudSounds {
  private context?: AudioContext;
  private enabled = true;
  private lastTick = -Infinity;

  constructor(private create = () => new AudioContext({latencyHint:"interactive"})) {}

  setEnabled(enabled:boolean) {
    this.enabled = enabled;
    if (!enabled) this.dispose();
  }

  dispose() {
    const ctx = this.context;
    this.context = undefined;
    this.lastTick = -Infinity;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(()=>{});
  }

  private open() {
    if (!this.enabled) return;
    try {
      if (!this.context || this.context.state === "closed") this.context = this.create();
      return this.context;
    } catch {
      // A device without Web Audio must still be able to chat.
      return;
    }
  }

  unlock = () => {
    const ctx = this.open();
    if (ctx?.state === "suspended") void ctx.resume().catch(()=>{});
  };

  play(cue:Cue) {
    const ctx = this.open();
    if (!ctx) return;
    // Never queue hover ticks while a browser is waiting for a user gesture.
    if (ctx.state !== "running") {
      if (cue === "hover") return;
      const requested = performance.now();
      void ctx.resume().then(()=>{
        if (ctx === this.context && ctx.state === "running" && performance.now()-requested < 200)
          this.render(ctx,cue);
      }).catch(()=>{});
      return;
    }
    this.render(ctx,cue);
  }

  private render(ctx:AudioContext,cue:Cue) {
    const now = ctx.currentTime;
    if (cue === "hover") {
      if (now-this.lastTick < .055) return;
      this.lastTick = now;
    }
    // Short attack and release ramps prevent digital clicks at the endpoints.
    function pulse(hz:number,endHz:number,peak:number,attack:number,duration:number) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      const end = now + duration;
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz,now);
      if (hz !== endHz) osc.frequency.exponentialRampToValueAtTime(endHz,end);
      amp.gain.setValueAtTime(0,now);
      amp.gain.linearRampToValueAtTime(peak,now+attack);
      amp.gain.exponentialRampToValueAtTime(.00005,end-.001);
      amp.gain.linearRampToValueAtTime(0,end);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.onended = () => { osc.disconnect(); amp.disconnect(); };
      osc.start(now);
      osc.stop(end);
    }
    try {
      if (cue === "hover") pulse(3200,1900,.023,.001,.015);
      else if (cue === "submit") pulse(165,95,.068,.026,.24);
      else {
        // Simultaneous ringing partials, with a softer, shorter upper tone.
        pulse(880,880,.034,.009,.38);
        pulse(1320,1320,.018,.012,.29);
      }
    } catch {
      // Audio device changes must not interrupt the request.
    }
  }

  follow(trace:TraceStore) {
    let previous = trace.read();
    return trace.subscribe(()=>{
      const next = trace.read();
      const before = previous;
      previous = next;
      if (next?.result === "running" && next.id !== before?.id) this.play("submit");
      if (next?.result === "complete" && before?.result === "running" &&
          next.id === before.id && next.characters > 0) this.play("complete");
    });
  }
}

export const hudSounds = new HudSounds();

