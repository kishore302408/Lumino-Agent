const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const {test} = require("node:test");
function compile(path,modules={},override) {
  const source = override||fs.readFileSync(path,"utf8");
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  new Function("exports","require",code)(exports,name=>modules[name]||require(name));
  return exports;
}
const search=compile("src/lib/search.ts");
const {GET,POST}=compile("src/app/api/chat/route.ts",{"@/lib/search":search});
const {streamChat}=compile("src/lib/ai.ts");
const panel=fs.readFileSync("src/components/ChatPanel.tsx","utf8");
const {splitBlocks}=compile("",{},panel.slice(panel.indexOf("type Block ="),panel.indexOf("const starters="))+"\nexport {splitBlocks};");
delete process.env.POLLINATIONS_API_KEY;
delete process.env.LUMINO_OLLAMA_MODEL;
const html='<a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2Fscience">Solar &amp; <b>wind</b></a><a class="result__snippet">Sunlight powers cells.</a><a class="result__a" href="javascript:alert(1)">Bad</a>';
const xml='<rss><item><title>Science story</title><link>https://example.org/story</link><pubDate>Mon, 21 Dec 2026 05:10:00 GMT</pubDate></item></rss>';
const ask=(content,mode="auto",key="")=>POST(new Request("http://localhost/api/chat",{method:"POST",headers:{"content-type":"application/json","x-lumino-key":key},body:JSON.stringify({messages:[{role:"user",content}],mode})}));
const mock=async url=>{
 if(url.includes("geocoding-api"))return Response.json({results:[{name:"London",latitude:51.51,longitude:-0.13,country:"United Kingdom"}]});
 if(url.includes("forecast"))return Response.json({current:{temperature_2m:26,apparent_temperature:28,wind_speed_10m:7,relative_humidity_2m:76,precipitation:0,time:"2026-12-21T10:00"},timezone:"Europe/London"});
 if(url.includes("duckduckgo"))return new Response(html);
 if(url.includes("google.com"))return new Response(xml);
 if(url.includes("wikipedia"))return Response.json({query:{search:[]}});
 return new Response(null,{status:401});
};
test("incomplete and complete markdown tables",()=>{
 assert.equal(splitBlocks("| A | B")[0].text,"| A | B");
 assert.equal(splitBlocks("| A | B |\n| --- | --- |\n| one | two |")[0].type,"table");
});
test("decode links and reject unsafe schemes",()=>assert.deepEqual(search.webResults(html),[{title:"Solar & wind",url:"https://example.org/science",snippet:"Sunlight powers cells."}]));
test("reject bad input",async()=>{assert.equal((await ask("")).status,400);assert.equal((await ask("abc","bad")).status,400)});
test("web with no model",async()=>{global.fetch=mock;const r=await (await ask("how do solar cells work?")).json();assert.equal(r.evidence.sources[0].url,"https://example.org/science")});
test("news with publication date",async()=>{global.fetch=mock;const r=await (await ask("latest science news")).json();assert.match(r.text,/Science story/);assert.match(r.evidence.sources[0].published,/2026-12-21/)});
test("weather data and units",async()=>{global.fetch=mock;const r=await (await ask("Weather in London")).json();assert.match(r.text,/26 °C/);assert.match(r.text,/76%/);assert.equal(r.evidence.kind,"Weather")});
test("rejected model retains sources",async()=>{global.fetch=mock;const r=await(await ask("solar","web","test")).json();assert.match(r.evidence.notice,/denied/);assert.equal(r.evidence.sources.length,1)});
test("chat mode never searches",async()=>{let hits=0;global.fetch=()=>{hits++};assert.equal((await ask("news","chat")).status,503);assert.equal(hits,0)});
test("offline honest failure",async()=>{global.fetch=async()=>{throw Error()};assert.equal((await ask("latest news")).status,503);assert.equal((await ask("hello")).status,200)});
test("stream boundaries and final unterminated line",async()=>{
 global.fetch=async()=>new Response(new ReadableStream({start(c){for(const chunk of ['data: {"choices":[{"delta":{"content":"Hel','lo"}}]}\r','\n\r\ndata: {"choices":[{"delta":{"content":"!"}}]}'])c.enqueue(new TextEncoder().encode(chunk));c.close();}}));
 let text="";for await(const chunk of streamChat([]))text+=chunk;assert.equal(text,"Hello!");
});
test("empty model stream yields error",async()=>{global.fetch=async()=>new Response("data: [DONE]\n\n");await assert.rejects(()=>streamChat([]).next(),/No text/)});


test("bridge reports disk capacity and free space under the existing API field names", async()=>{
  const source=fs.readFileSync("agent/bridge.mjs","utf8");
  const start=source.indexOf("async function systemInfo()");
  const end=source.indexOf("const server = http.createServer",start);
  assert.ok(start>=0 && end>start);
  const os={...require("node:os"),cpus:()=>[]};
  const disk={promises:{statfs:async()=>({bsize:4096,blocks:262144*100,bavail:262144*40})}};
  const sample=new Function("os","fs",source.slice(start,end)+"\nreturn systemInfo;")(os,disk);
  const data=await sample();
  assert.equal(data.diskTotalGB,100);
  assert.equal(data.diskFreeGB,40);
});

const core=compile("src/components/coreState.ts");
test("voice activity drives four states with ongoing microphone monitoring",()=>{
  assert.equal(core.voiceState(false,false,false),"idle");
  assert.equal(core.voiceState(true,false,false),"listening");
  assert.equal(core.voiceState(true,true,false),"thinking");
  assert.equal(core.voiceState(true,false,true),"speaking");
  assert.equal(core.coreState("listening",true),"thinking");
  assert.equal(core.coreState("speaking",true),"speaking");
  assert.equal(core.coreState("idle",false),"idle");
});
test("waveform envelope responds to PCM and fades during silence",()=>{
  const wave=(scale)=>Uint8Array.from({length:1024},(_,i)=>128+Math.round(scale*Math.sin(i*Math.PI/32)));
  assert.equal(core.signalLevel(wave(0)),0);
  assert.ok(core.signalLevel(wave(12))>core.signalLevel(wave(4)));
  assert.equal(core.signalLevel(wave(110)),1);
  const a=core.envelope(0,1,.03),b=core.envelope(a,0,.03);
  assert.ok(a>0&&a<1&&b>0&&b<a);
  assert.ok(core.envelope(b,0,1)<.002);
});
test("Three.js initializes a dense indexed set of icosahedral edges",()=>{
  const THREE=require("three");
  const geo=new THREE.IcosahedronGeometry(1.14,7);
  const wire=new THREE.WireframeGeometry(geo);
  assert.ok(wire.getAttribute("position").count>=3800);
  wire.dispose();geo.dispose();
});

test("all Electron entry points and speech helpers parse",()=>{
  const {Script}=require("node:vm");
  for(const path of fs.readdirSync("electron").filter(name=>name.endsWith(".cjs"))){
    new Script(fs.readFileSync("electron/"+path,"utf8"),{filename:path});
  }
});

const {TraceStore,metrics,stages}=compile("src/components/traceModel.ts");
test("trace measures all four pipeline phases and live estimated throughput",()=>{
  let t=10;
  const tracker=new TraceStore(()=>t);
  const run=tracker.begin("web");
  assert.deepEqual(stages,["PARSING_INTENT","QUERYING_VECTOR_MEMORY","EXECUTING_TOOL_CALLS","SYNTHESIZING_OUTPUT"]);
  t=15;run.memory();
  t=25;run.dispatch(2);
  t=200;run.evidence(3);
  assert.deepEqual(metrics(tracker.read(),t).durations,[5,10,175]);
  t=260;run.output(20);
  assert.equal(metrics(tracker.read(),t).rate,20);
  t=510;run.output(40);run.finish("complete");
  assert.equal(tracker.read().sources,3);
  assert.equal(tracker.read().memories,2);
  assert.equal(metrics(tracker.read(),9999).rate,30);
  assert.deepEqual(metrics(tracker.read(),9999).durations,[5,10,235,250]);
  assert.equal(tracker.read().result,"complete");
});
test("failed and cancelled traces freeze and retries ignore stale callbacks",()=>{
  let t=0;
  const trace=new TraceStore(()=>t);
  const old=trace.begin("auto");old.memory();old.dispatch(0);
  t=70;old.finish("failed");old.output(10);
  assert.equal(trace.read().characters,0);
  assert.equal(metrics(trace.read(),90).elapsed,70);
  const next=trace.begin("chat");next.memory();old.evidence(1);
  assert.equal(trace.read().sources,null);
  t=141;next.finish("stopped");
  assert.equal(trace.read().result,"stopped");
  assert.deepEqual(metrics(trace.read(),200).durations,[0,71]);
  assert.equal(metrics(trace.read(),200).rate,0);
  trace.reset();assert.equal(trace.read(),null);
});
test("buffered responses and overlapping voice requests keep valid timing",()=>{
  let now=10;
  const trace=new TraceStore(()=>now);
  const a=trace.begin("voice"), b=trace.begin("chat");
  a.finish("failed");b.memory();b.dispatch(0);b.output(250);b.finish("complete");
  assert.equal(trace.read().lane,"chat");
  assert.ok(Number.isFinite(metrics(trace.read(),now).rate));
  assert.equal(trace.read().chunks,1);
});

const {HudSounds}=compile("src/components/hudSounds.ts");
function audioFixture() {
  const notes=[],levels=[];
  const ctx={
    currentTime:1,state:"running",destination:{},
    close(){this.state="closed";return Promise.resolve()},
    createOscillator(){
      const note={};
      notes.push(note);
      return {
        frequency:{setValueAtTime(hz){note.hz=hz},exponentialRampToValueAtTime(hz){note.endHz=hz}},
        connect(){},start(t){note.start=t},stop(t){note.end=t}
      };
    },
    createGain(){
      const points=[];
      levels.push(points);
      const add=(v,t)=>points.push([v,t]);
      return {connect(){},gain:{setValueAtTime:add,linearRampToValueAtTime:add,exponentialRampToValueAtTime:add}};
    }
  };
  return {ctx,notes,levels};
}
test("15 ms hover tick is throttled, with a quiet zero-ended gain envelope",()=>{
  const {ctx,notes,levels}=audioFixture();
  const sound=new HudSounds(()=>ctx);
  sound.play("hover");sound.play("hover");
  assert.equal(notes.length,1);
  assert.equal(notes[0].end,1.015);
  ctx.currentTime+=.06;sound.play("hover");
  assert.equal(notes.length,2);
  assert.equal(levels[0][0][0],0);
  assert.ok(levels[0][1][0]<.04);
  assert.deepEqual(levels[0].at(-1),[0,1.015]);
});
test("one prompt pulse and one harmonic completion per successful request",()=>{
  const {ctx,notes}=audioFixture();
  const sound=new HudSounds(()=>ctx);
  const trace=new TraceStore();
  const off=sound.follow(trace);
  const run=trace.begin("web");
  run.memory();run.dispatch(1);run.output(5);run.output(7);
  assert.equal(notes.length,1);
  assert.ok(notes[0].hz<200 && notes[0].endHz<notes[0].hz);
  run.finish("complete");run.finish("complete");
  assert.equal(notes.length,3);
  assert.equal(notes[1].start,notes[2].start);
  assert.equal(notes[2].hz/notes[1].hz,1.5);
  for(const status of ["failed","stopped"]){
    const retry=trace.begin("chat");retry.output(2);retry.finish(status);
  }
  assert.equal(notes.length,5);
  off();trace.begin("voice");assert.equal(notes.length,5);
});
test("muting cuts current output, silences every cue and recovers on unmute",()=>{
  const a=audioFixture(),b=audioFixture();
  let opens=0;
  const sound=new HudSounds(()=>++opens===1?a.ctx:b.ctx);
  sound.play("submit");sound.setEnabled(false);
  assert.equal(a.ctx.state,"closed");
  sound.unlock();
  for(const cue of ["hover","submit","complete"]) sound.play(cue);
  assert.equal(opens,1);
  sound.setEnabled(true);sound.play("complete");
  assert.equal(b.notes.length,2);
  const offline=new HudSounds(()=>{throw Error("audio unavailable")});
  assert.doesNotThrow(()=>offline.play("submit"));
});


test("local discovery hides cloud entries and requires a local caller",async()=>{
  const request=new Request("http://localhost/api/chat",{headers:{host:"localhost","x-lumino-discover":"local"}});
  global.fetch=async()=>Response.json({models:[{name:"demo:4b",size:123},{name:"demo:cloud",size:42},{name:"remote",remote_host:"example",size:123}]});
  assert.deepEqual((await (await GET(request)).json()).models,["demo:4b"]);
  assert.equal((await GET(new Request(request.url))).status,403);
});
test("Ollama uses only the local model and never sends provider credentials",async()=>{
  const choose=localModel=>POST(new Request("http://localhost/api/chat",{method:"POST",
    headers:{host:"localhost","content-type":"application/json","x-lumino-key":"test"},
    body:JSON.stringify({messages:[{role:"user",content:"write a poem"}],mode:"chat",localModel})}));
  const calls=[];
  global.fetch=async(url,opts)=>{
    if(url==="http://127.0.0.1:11434/api/tags")return Response.json({models:[{name:"demo",size:120}]});
    calls.push([url,JSON.parse(opts.body).model,!!opts.headers.Authorization]);
    return Response.json({choices:[{message:{content:"local reply"}}]});
  };
  assert.equal((await choose("missing")).status,409);
  assert.equal((await (await choose("demo")).json()).text,"local reply");
  assert.deepEqual(calls,[["http://127.0.0.1:11434/v1/chat/completions","demo",false]]);
  global.fetch=async()=>{throw Error()};
  assert.equal((await choose("demo")).status,503);
});
