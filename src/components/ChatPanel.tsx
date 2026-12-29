"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  deleteConversation,
  listConversations,
  listMemories,
  messagesFor,
  migrateMessages,
  putConversation,
  putMessage,
  uid,
} from "@/lib/db";
import { streamChat, hasSessionKey, type ChatMessage } from "@/lib/ai";
import { DEFAULT_PERSONAS, type Conversation, type Message, type WebMode, type Evidence } from "@/lib/types";

import {Icon, Mark} from "./Icons";
import WorkspaceSidebar, { panelNames } from "./WorkspaceSidebar";
import {Cosmos} from "./cosmos/Cosmos";
import {CodeCard} from "./CodeCard";
import {hudSounds} from "./hudSounds";
import {TraceStore} from "./traceModel";
import {TraceContext} from "./ExecutionTrace";
import {CoreScope} from "./NeuralCore";
import {Inspector,useActivity,clock,type HudProps} from "./Inspector";

/* ---------- tiny markdown renderer (no deps) ---------- */

function renderInline(text: string, keyBase: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // code, bold, italic, links
  const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(\[[^\]\n]+\]\([^)\s]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${keyBase}-${i++}`;
    if (tok.startsWith("`")) {
      nodes.push(<code key={k}>{tok.slice(1, -1)}</code>);
    } else if (tok.startsWith("**")) {
      nodes.push(<strong key={k}>{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith("[")) {
      const mm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok);
      nodes.push(
        <a key={k} href={mm && /^https?:\/\//i.test(mm[2]) ? mm[2] : undefined} target="_blank" rel="noreferrer noopener">
          {mm?.[1]}
        </a>,
      );
    } else {
      nodes.push(<em key={k}>{tok.slice(1, -1)}</em>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => splitBlocks(text), [text]);
  return (
    <div className="md">
      {blocks.map((b, i) => {
        if (b.type === "code") {
          return <CodeCard key={i} code={b.text} language={b.lang}/>;
        }
        if (b.type === "heading") {
          const Tag = (["h1", "h2", "h3"] as const)[b.level - 1] ?? "h3";
          return <Tag key={i}>{renderInline(b.text, `h${i}`)}</Tag>;
        }
        if (b.type === "ul" || b.type === "ol") {
          const List = b.type === "ul" ? "ul" : "ol";
          return (
            <List key={i}>
              {b.items.map((it, j) => (
                <li key={j}>{renderInline(it, `l${i}-${j}`)}</li>
              ))}
            </List>
          );
        }
        if (b.type === "quote") {
          return <blockquote key={i}>{renderInline(b.text, `q${i}`)}</blockquote>;
        }
        if (b.type === "hr") return <div key={i} className="divider my-2" />;
        if (b.type === "table") {
          return (
            <div key={i} className="my-2 overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    {b.head.map((h, j) => (
                      <th key={j}>{renderInline(h, `th${i}-${j}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci}>{renderInline(cell, `td${i}-${ri}-${ci}`)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={i}>{renderInline(b.text, `p${i}`)}</p>;
      })}
    </div>
  );
}

type Block =
  | { type: "code"; lang?:string; text: string }
  | { type: "heading"; level: number; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "quote"; text: string }
  | { type: "table"; head: string[]; rows: string[][] }
  | { type: "hr" }
  | { type: "p"; text: string };

const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const isTableSep = (l: string) => /^\s*\|?[\s:|-]+\|?\s*$/.test(l) && l.includes("-");

function splitTableRow(l: string): string[] {
  return l
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function splitBlocks(src: string): Block[] {
  const out: Block[] = [];
  const lines = src.split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (line.trimStart().startsWith("```")) {
      const lang = line.trim().slice(3);
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith("```")) {
        buf.push(lines[i]);
        i++;
      }
      i++; // closing fence
      out.push({ type: "code", lang, text: buf.join("\n") + (lang ? "" : "") });
      continue;
    }

    if (/^\s*#{1,3}\s+/.test(line)) {
      const level = (/^\s*(#{1,3})/.exec(line)?.[1] ?? "#").length;
      out.push({
        type: "heading",
        level,
        text: line.replace(/^\s*#{1,3}\s+/, ""),
      });
      i++;
      continue;
    }

    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      out.push({ type: "hr" });
      i++;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        buf.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      out.push({ type: "quote", text: buf.join(" ") });
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ""));
        i++;
      }
      out.push({ type: "ul", items });
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ""));
        i++;
      }
      out.push({ type: "ol", items });
      continue;
    }

    if (line.trim() === "") {
      i++;
      continue;
    }

    // markdown table: header row, separator row, then body rows
    if (isTableRow(line) && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      out.push({ type: "table", head, rows });
      continue;
    }

    const buf: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^\s*(```|#{1,3}\s|[-*+]\s|\d+[.)]\s|>|\|)/.test(lines[i])
    ) {
      buf.push(lines[i]);
      i++;
    }
    // An incomplete streaming table row must still advance the parser.
    if (!buf.length) buf.push(lines[i++]);
    out.push({ type: "p", text: buf.join(" ") });
  }
  return out;
}

const starters=[
  ["Top headlines","Latest news in India","news"],
  ["London weather","Weather in London","cloud"],
  ["Explore a topic","How do solar cells work?","web"]
] as const;

function CopyReply({text}:{text:string}){
  const [status,setStatus]=useState("Copy response");
  return <button className="icon-button end" aria-label={status} title={status} onClick={async()=>{
    try{await navigator.clipboard.writeText(text);setStatus("Copied");}
    catch{setStatus("Could not copy");}
    setTimeout(()=>setStatus("Copy response"),1600);
  }}><Icon name={status==="Copied"?"check":status==="Copy response"?"copy":"error"} size={15}/></button>;
}

function Sources({data}:{data:Evidence}){
  return <details open className="sources">
    <summary><Icon name="web" size={15}/>{data.sources.length} {data.sources.length===1?"source":"sources"}<Icon name="down" size={14}/></summary>
    {data.notice && <p>{data.notice}</p>}
    <div className="eyebrow">{data.kind} · Retrieved {new Date(data.fetchedAt).toLocaleString()}</div>
    {data.sources.map((s,i)=><a key={i} href={s.url} target="_blank" rel="noreferrer noopener">
      <span className="index">{i+1}</span>
      <div><b>{s.title}</b><small>{new URL(s.url).hostname}{s.published && " · "+new Date(s.published).toLocaleString()}</small>
      {s.snippet && i>0 && <p>{s.snippet}</p>}</div><span>↗</span>
    </a>)}
  </details>
}

// A native modal keeps keyboard focus inside the expanded response and restores it on close.
function ReadReply({message}:{message:Message}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [reading,setReading]=useState(false);
  return <>
    <button type="button" className="icon-button" title="Reading view" aria-label="Open reading view" onClick={()=>{
      setReading(true);dialog.current?.showModal();
    }}><Icon name="expand" size={15}/></button>
    <dialog className="reading" aria-label="Reading view" ref={dialog} onClose={()=>setReading(false)}>
      {reading&&<>
        <header className="canvas-head">
          <h2 className="caption"><Icon name="core"/>Lumino <time>{clock(message.createdAt)}</time></h2>
          <CopyReply text={message.content}/>
          <button type="button" className="icon-button" title="Close reading view" aria-label="Close reading view" onClick={()=>dialog.current?.close()}><Icon name="close"/></button>
        </header>
        <div className="reading-body scroll-area" tabIndex={0}>
          <Markdown text={message.content}/>
          {message.evidence&&<Sources data={message.evidence}/>}
        </div>
      </>}
    </dialog>
  </>
}

const eventTime=()=>Date.now();

function subscribeWidth(update: () => void) {
  const query = matchMedia("(max-width: 800px)");
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}
const narrowWindow = () => matchMedia("(max-width: 800px)").matches;
const modes = {
  auto: ["Auto", "Search the web for current or factual questions."],
  web: ["Web search", "Send this question to search services. Keep private details out."],
  chat: ["Chat only", "Skip web search. Connect a model in Settings for AI replies."],
};
export default function ChatPanel({ambient,collapsed,panel,status,motion,toggleMotion,focus,toggleFocus,toggleRight,navigate,children}:HudProps){
  const {events,record}=useActivity(status,panel);
  const [trace]=useState(()=>new TraceStore());
  useEffect(()=>hudSounds.follow(trace),[trace]);
  const [intro,setIntro]=useState(false);
  const reveal=useRef<number|null>(null);
  function endIntro(){
    if(reveal.current!==null)window.clearTimeout(reveal.current);
    setIntro(false);
  }
  useEffect(()=>()=>{if(reveal.current!==null)window.clearTimeout(reveal.current)},[]);
  const narrow = useSyncExternalStore(subscribeWidth, narrowWindow, () => false);
  const [sidebar,setSidebar]=useState(true);
  const [drawer,setDrawer]=useState(false);
  const [options,setOptions]=useState(false);
  const menu=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!options)return;
    const hide=(e:Event)=>{if(!menu.current?.contains(e.target as Node))setOptions(false)};
    document.addEventListener("pointerdown",hide);
    document.addEventListener("focusin",hide);
    return ()=>{
      document.removeEventListener("pointerdown",hide);
      document.removeEventListener("focusin",hide);
    };
  },[options]);
  const [convs,setConvs]=useState<Conversation[]>([]);
  const [active,setActive]=useState<string|null>(null);
  const [messages,setMessages]=useState<Message[]>([]);
  const [input,setInput]=useState("");
  const [busy,setBusy]=useState(false);
  const [stream,setStream]=useState("");
  const [persona,setPersona]=useState("lumino");
  const [error,setError]=useState("");
  const [mode,setMode]=useState<WebMode>("auto");
  const [showJump,setShowJump]=useState(false);
  const follow=useRef(true);
  const [storage,setStorage]=useState(true);
  const ctl=useRef<AbortController|null>(null);
  const scroll=useRef<HTMLDivElement>(null);
  const field=useRef<HTMLTextAreaElement>(null);
  const seq=useRef(0);
  useEffect(()=>{
    let alive=true;
    migrateMessages().then(listConversations).then(c=>{
      if(alive){setConvs(c);record("history","History loaded",c.length+" local "+(c.length===1?"chat":"chats"))}
    }).catch(()=>{if(alive){setStorage(false);record("error","Storage unavailable")}});
    return ()=>{alive=false;ctl.current?.abort()};
  },[record]);
  const empty = !messages.length;
  const sidebarOpen = !focus && (narrow ? drawer : sidebar);
  const inspectorOpen = !collapsed && !focus;
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key !== "Escape" || ambient || document.querySelector("dialog[open]")) return;
      if (options) setOptions(false);
      else if (narrow && drawer) setDrawer(false);
      else if (inspectorOpen) toggleRight();
      else return;
      e.preventDefault();
    }
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [ambient, options, drawer, narrow, inspectorOpen, toggleRight]);

  function go(to: HudProps["panel"]) {
    setDrawer(false);
    setOptions(false);
    navigate(to);
  }

  function jumpToLatest() {
    follow.current = true;
    setShowJump(false);
    const pane = scroll.current;
    if (pane) pane.scrollTop = pane.scrollHeight;
  }

  // Keep following a stream unless the reader has scrolled back.
  useEffect(() => {
    const pane = scroll.current;
    if (!pane || panel !== "chat") return;
    const followLatest = () => {
      if (follow.current) pane.scrollTop = pane.scrollHeight;
    };
    followLatest();
    const resize = new ResizeObserver(followLatest);
    resize.observe(pane);
    return () => resize.disconnect();
  }, [empty, panel]);
  useEffect(() => {
    const pane = scroll.current;
    if (pane && follow.current) pane.scrollTop = pane.scrollHeight;
  }, [messages, stream, intro, busy]);
  function reset(){
    endIntro();trace.reset();go("chat");record("new","New chat");
    ++seq.current;setActive(null);setMessages([]);setError("");setInput("");jumpToLatest();
    requestAnimationFrame(() => field.current?.focus());
  }
  async function open(id:string){
    if (id === active) {
      go("chat");
      return;
    }
    const ticket=++seq.current;
    try{
      const rows=await messagesFor(id);
      if(seq.current!==ticket)return;
      endIntro();trace.reset();go("chat");record("history","Chat opened",rows.length+" messages");
      jumpToLatest();setActive(id);setMessages(rows);setInput("");setError("");
    }catch{setError("Could not open this conversation.")}
  }
  async function remove(id:string){
    if(!confirm("Delete this conversation from this device?"))return;
    try{await deleteConversation(id);record("bin","Chat deleted");setConvs(prev=>prev.filter(c=>c.id!==id));if(active===id)reset();}
    catch{setError("Could not delete that conversation.")}
  }
  async function send(value=input,choice=mode,retry=false){
    const q=value.trim();
    if(!q||ctl.current)return;
    if(choice==="web"&&q.length>300){setError("Shorten the search to 300 characters.");return;}
    setOptions(false);
    jumpToLatest();
    const run=trace.begin(choice);
    endIntro();
    // Give the four terminal rows one brief entrance even on instant replies.
    // The request and stream run immediately, independently of this visual effect.
    if(motion && document.getElementById("trace-console")?.getClientRects().length){
      setIntro(true);
      reveal.current=window.setTimeout(()=>setIntro(false),320);
    }
    field.current?.focus();
    const control=new AbortController();
    ctl.current=control;
    record(choice==="web"?"web":"chat",retry?"Request retried":"Request sent",choice==="web"?"Web search":choice==="auto"?"Auto mode":"Chat mode");
    ++seq.current;setBusy(true);setInput("");setError("");setStream("");
    const now=eventTime(), id=active??uid();
    const conv=convs.find(c=>c.id===id)??{title:q.slice(0,48),id,createdAt:now,updatedAt:now};
    const updated={...conv,updatedAt:now};
    const user:Message={id:uid(),conversationId:id,createdAt:now,role:"user",content:q};
    const thread=retry?messages:[...messages,user];
    setActive(id);setMessages([...thread]);
    setConvs(prev=>[updated,...prev.filter(c=>c.id!==id)]);
    try{
      await putConversation(updated).catch(()=>setStorage(false));
      if(!retry)await putMessage(user).catch(()=>setStorage(false));
      run.memory();
      let memoryOK=true;
      const facts=await listMemories().catch(()=>{memoryOK=false;return []});
      if(facts.length)record("memory","Saved context included",facts.length+" saved");
      const system=(DEFAULT_PERSONAS.find(p=>p.id===persona)??DEFAULT_PERSONAS[0]).system;
      const wire:ChatMessage[]=[{role:"system",content:system+"\n"+facts.map(f=>f.content).join("\n").slice(0,4000)},...thread.slice(-16).map(m=>({role:m.role,content:m.content.slice(0,12000)}))];
      let content="",evidence:Evidence|undefined;
      run.dispatch(memoryOK?facts.length:null);
      for await(const part of streamChat(wire,{mode:choice,signal:control.signal,onEvidence:e=>{
        run.evidence(e.sources.length);
        if(!evidence)record("web",e.kind,e.sources.length+(e.sources.length===1?" source":" sources"));
        evidence=e;
      }})){
        run.output(part.length);
        content+=part;setStream(content);
      }
      const answer:Message={id:uid(),conversationId:id,createdAt:eventTime(),role:"assistant",content,evidence};
      run.finish("complete");
      record("check","Response ready",((answer.createdAt-now)/1000).toFixed(2)+" s elapsed");
      setBusy(false);setStream("");setMessages([...thread,answer]);
      await putMessage(answer).catch(()=>setStorage(false));
    }catch(e){
      endIntro();run.finish(control.signal.aborted?"stopped":"failed");
      record("error",control.signal.aborted?"Request stopped":"Request failed");
      setError(control.signal.aborted?"Request stopped.":e instanceof Error?e.message:"Could not send. Try again.");
    }finally{ctl.current=null;setBusy(false);setStream("");}
  }
  const modelSetup=/AI chat needs a model|Model access denied/i.test(error);
  const keyAdded=error.startsWith("AI chat needs a model") && hasSessionKey();
  const last=messages.at(-1);

  const welcome = empty && panel === "chat";
  const toggleSidebar = () => narrow ? setDrawer(!drawer) : setSidebar(!sidebar);
  const shortcuts = <div className="quick-asks" aria-label="Suggested searches">
    {starters.map(([label,q,icon]) => <button key={q} title={"Search the web for “" + q + "”"} disabled={busy}
      onClick={() => { setMode("web"); void send(q,"web") }}>
      <Icon name={icon} size={16}/>{label}
    </button>)}
  </div>;

  return <TraceContext.Provider value={trace}><CoreScope>
    <Cosmos busy={busy} motion={motion} quiet={!ambient && !welcome}/>
    <div inert={ambient} className="workspace" data-panel={panel}>
      {narrow && drawer && <button className="nav-shade" aria-label="Dismiss sidebar" onClick={toggleSidebar}/>}
      <div hidden={!sidebarOpen} className="sidebar-slot">
        <WorkspaceSidebar panel={panel} status={status} motion={motion && !ambient && !focus}
          toggleMotion={toggleMotion} busy={busy} navigate={go} close={toggleSidebar}
          conversations={convs} active={active} newChat={reset} open={open} remove={remove}/>
      </div>
      <div className="workspace-main" inert={narrow && drawer}>
        <header className="chat-header">
          {!sidebarOpen && !focus && <>
            <button className="icon-button" title="Open sidebar" aria-label="Open sidebar"
              aria-controls="workspace-sidebar" onClick={toggleSidebar}><Icon name="sidebar" size={20}/></button>
            <button className="icon-button" title="New chat" aria-label="New chat" onClick={reset}
              disabled={busy}><Icon name="compose" size={18}/></button>
          </>}
          {panel === "chat" ? <label className="assistant-picker" title="Choose assistant persona">
            <select aria-label="Assistant persona" value={persona} onChange={e => setPersona(e.target.value)}>
              {DEFAULT_PERSONAS.map(p => <option key={p.id} value={p.id}>{p.id === "lumino" ? "Lumino Agent" : p.name}</option>)}
            </select>
            <Icon name="down" size={15}/>
          </label> : <>
            <button className="return-chat" title="Return to chat" aria-label="Return to chat" onClick={() => go("chat")}>
              <Icon name="arrow" size={17}/>Chat
            </button>
            <h1>{panelNames[panel]}</h1>
          </>}
          <div className="header-tools end">
            <button className="icon-button" title={focus ? "Exit focus mode" : "Focus mode"} aria-label="Focus mode"
              aria-pressed={focus} onClick={toggleFocus}><Icon name="focus" size={19}/></button>
            {!focus && <button className="icon-button" title={collapsed ? "Show activity and memory" : "Hide activity and memory"}
              aria-label="Activity and memory" aria-expanded={inspectorOpen} aria-controls="inspector" onClick={toggleRight}>
              <Icon name="right" size={19}/>
            </button>}
          </div>
        </header>

        <section className={"conversation" + (welcome ? " welcome" : "")} hidden={panel !== "chat"} aria-label="Chat">
          {empty ? <h1>How can I help today?</h1> : <div className="thread">
            <div className="transcript" ref={scroll} tabIndex={0} aria-label="Messages"
              onScroll={e => {
                const pane = e.currentTarget;
                follow.current = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 50;
                setShowJump(!follow.current);
              }}>
              <div className="measure">
                {messages.map(m => {
                  if (intro && m === last && m.role === "assistant") return null;
                  if (m.role === "user") return <article className="mine" key={m.id} aria-label="You">
                    <div className="user-text" title={clock(m.createdAt)}>{m.content}</div>
                  </article>;
                  return <article className="reply" key={m.id} aria-label="Lumino">
                    <div className="reply-author"><Mark/>Lumino</div>
                    <Markdown text={m.content}/>
                    {m.evidence && <Sources data={m.evidence}/>}
                    <div className="reply-tools">
                      <CopyReply text={m.content}/><ReadReply message={m}/>
                      <time>{clock(m.createdAt)}</time>
                    </div>
                  </article>;
                })}
                {(busy || intro) && <div role="status" className="responding">
                  <div className="reply-author"><Mark/>Lumino</div>
                  {stream && !intro ? <Markdown text={stream}/> : <div className="help flex items-center gap-2">
                    <span className="spinner"/>{mode === "web" ? "Searching the web…" : "Thinking…"}
                  </div>}
                </div>}
              </div>
            </div>
            {showJump && <button className="jump-latest" onClick={jumpToLatest} title="Jump to latest"
              aria-label="Jump to latest"><Icon name="arrow" size={18}/></button>}
          </div>}

          <div className="composer-zone">
            {!storage && <div role="alert" className="help">Local storage unavailable. History may not be saved.</div>}
            {error && <div role="alert" className="warning">
              {keyAdded ? "Session key added. Retry your last message when ready." : error}
              <div className="recovery">
                {modelSetup && !keyAdded && <button onClick={() => go("settings")}>Model settings</button>}
                {last?.role === "user" && <>
                  <button onClick={() => send(last.content, mode, true)}>Retry</button>
                  {mode !== "web" && last.content.length <= 300 && <button onClick={() => {
                    setMode("web"); void send(last.content,"web",true);
                  }}>Search the web</button>}
                </>}
              </div>
            </div>}
            <div className="composer">
              <textarea ref={field} aria-label="Message Lumino" placeholder={mode === "web" ? "Search the web…" : "Ask Lumino anything…"}
                maxLength={mode === "web" ? 300 : 12000} rows={1} value={input} onChange={e => setInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send();
                  }
                }}/>
              <div className="composer-tools">
                <div className="options" ref={menu}>
                  <button className="mode-picker" title="Chat options" aria-expanded={options} aria-controls="chat-options"
                    onClick={() => setOptions(!options)}>
                    <Icon name={mode} size={18}/>{modes[mode][0]}<Icon name="down" size={14}/>
                  </button>
                  <div className="options-pop" id="chat-options" hidden={!options}>
                    <div role="group" aria-label="Search mode">
                      {(["auto","web","chat"] as const).map(m => <button key={m} disabled={busy} aria-pressed={m === mode}
                        onClick={() => { setMode(m); setOptions(false); field.current?.focus() }}>
                        <Icon name={m} size={18}/>
                        <span>{modes[m][0]}<small>{m === "chat" && hasSessionKey()
                          ? "Use your session key and skip web search." : modes[m][1]}</small></span>
                        {mode === m && <Icon name="check" size={16}/>}
                      </button>)}
                    </div>
                    {!empty && shortcuts}
                  </div>
                </div>
                <button className="voice-button end" aria-label="Open voice conversation" title="Open voice conversation"
                  onClick={() => go("voice")}><Icon name="wave" size={21}/></button>
                <button className="send-button" aria-label={busy ? "Stop response" : "Send message"}
                  title={busy ? "Stop response" : "Send message · Enter"} disabled={!busy && !input.trim()}
                  onClick={() => busy ? ctl.current?.abort() : void send()}>
                  <Icon name={busy ? "stop" : "arrow"} size={20}/>
                </button>
              </div>
            </div>
            {empty && shortcuts}
          </div>
        </section>

        {panel !== "chat" && <section className="surface tool-panel">
          <div className={"tool-content tool-" + panel}>{children}</div>
        </section>}
      </div>
      {inspectorOpen && <button className="inspector-shade" aria-label="Close activity and memory" onClick={toggleRight}/>}
      <Inspector events={events} record={record} navigate={to => { if (!collapsed) toggleRight(); go(to) }}
        panel={panel} close={toggleRight}/>
    </div>
  </CoreScope></TraceContext.Provider>;
}
