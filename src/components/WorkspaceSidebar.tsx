import { useState, useRef, useEffect } from "react";
import type { Conversation, PanelId } from "@/lib/types";
import { Icon, Mark } from "./Icons";
import { Telemetry, type HudProps } from "./Inspector";
import NeuralCore from "./NeuralCore";
import SoundButton from "./SoundButton";

export const panelNames = {
  chat: "Chat",
  voice: "Voice chat",
  image: "Image studio",
  video: "Video studio",
  agent: "Desktop agent",
  settings: "Settings",
};

const workspaces = [
  ["voice", "wave"], ["image", "image"], ["video", "video"], ["agent", "monitor"],
] as const;

type SidebarProps = Pick<HudProps, "panel" | "status" | "motion" | "toggleMotion" | "navigate"> & {
  conversations: Conversation[];
  active: string | null;
  busy: boolean;
  close: () => void;
  newChat: () => void;
  open: (id: string) => void;
  remove: (id: string) => void;
};

export default function WorkspaceSidebar({
  panel, status, motion, toggleMotion, navigate, conversations, active, busy, close, newChat, open, remove,
}: SidebarProps) {
  const [search, setSearch] = useState(false);
  const [filter, setFilter] = useState("");
  const [system, setSystem] = useState(false);
  const searchBox = useRef<HTMLInputElement>(null);
  useEffect(() => { if (search) searchBox.current?.focus() }, [search]);

  function clearSearch() {
    setFilter("");
    setSearch(false);
  }
  function go(to: PanelId) {
    setSystem(false);
    clearSearch();
    navigate(to);
  }
  const matches = conversations.filter(c => c.title.toLowerCase().includes(filter.trim().toLowerCase()));

  return <aside className="workspace-sidebar" id="workspace-sidebar" aria-label="Sidebar"
    onKeyDown={e => {
      if (e.key === "Escape" && (system || search)) {
        e.stopPropagation();
        if (system) setSystem(false);
        else clearSearch();
      }
    }}>
    <header className="workspace-brand">
      <Mark/>Lumino
      <button className="icon-button end" aria-label="Close sidebar" title="Close sidebar" onClick={close}>
        <Icon name="sidebar" size={19}/>
      </button>
    </header>
    <div className="sidebar-scroll" hidden={system}>
      <button className="nav-item create-chat" onClick={() => { clearSearch(); newChat() }} disabled={busy}>
        <Icon name="compose" size={18}/>New chat
      </button>
      {search ? <div className="chat-filter">
        <Icon name="search" size={18}/>
        <input ref={searchBox} value={filter} placeholder="Search chats" aria-label="Search chats"
          onChange={e => setFilter(e.target.value)}/>
        <button className="icon-button" aria-label="Close search" onClick={clearSearch}><Icon name="close"/></button>
      </div> : <button className="nav-item" onClick={() => setSearch(true)}>
        <Icon name="search" size={18}/>Search chats
      </button>}
      {!search && <nav aria-label="Workspace">
        <h2>Workspace</h2>
        {workspaces.map(([id, icon]) => <button className="nav-item" key={id}
          aria-current={panel === id ? "page" : undefined} onClick={() => go(id)}>
          <Icon name={icon} size={18}/>{panelNames[id]}
        </button>)}
      </nav>}
      <section aria-label="Chat history" className="chat-history">
        <h2>{search ? "Search results" : "Recent chats"}</h2>
        {!matches.length && <p>{filter ? "No matching chats." : "Your chats will appear here."}</p>}
        {matches.map(c => <div key={c.id} className="history-row">
          <button className="nav-item" title={c.title} disabled={busy}
            aria-current={active === c.id && panel === "chat" ? "page" : undefined}
            onClick={() => { clearSearch(); open(c.id) }}>
            <span className="truncate">{c.title}</span>
          </button>
          <button className="icon-button delete-chat" title="Delete chat" aria-label={"Delete chat " + c.title}
            disabled={busy} onClick={() => remove(c.id)}><Icon name="bin" size={15}/></button>
        </div>)}
      </section>
    </div>
    <div hidden={!system} className="sidebar-scroll system-detail" id="system-detail">
      <section className="surface core">
        <h2 className="caption">Status core
          <button className="icon-button end" title={motion ? "Pause animations" : "Play animations"}
            aria-label={motion ? "Pause animations" : "Play animations"} onClick={toggleMotion}>
            <Icon name={motion ? "pause" : "play"}/>
          </button>
        </h2>
        {system && <NeuralCore busy={busy} motion={motion} status={status} open={() => go("agent")}/>}
      </section>
      <Telemetry status={status}/>
    </div>
    <footer className="sidebar-footer">
      <button className="nav-item" aria-expanded={system} aria-controls="system-detail" onClick={() => setSystem(!system)}>
        <Icon name="pulse" size={18}/>{system ? "Back to chats" : "System status"}
        {!system && <span className={"bridge-state end " + status} title={"Desktop bridge " + status}>{status}</span>}
      </button>
      <div className="settings-row">
        <button className="nav-item" aria-current={panel === "settings" ? "page" : undefined}
          onClick={() => go(panel === "settings" ? "chat" : "settings")}>
          <Icon name="settings" size={18}/>Settings
        </button>
        <SoundButton/>
      </div>
    </footer>
  </aside>;
}
