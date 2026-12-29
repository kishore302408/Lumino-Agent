"use client";

import { useEffect } from "react";
import { Mark } from "./Icons";

export default function Intro({ onDone }: { onDone: (open: false) => void }) {
  useEffect(() => {
    const finish = () => onDone(false);
    const skip = (event: KeyboardEvent) => {
      if (["Escape", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        finish();
      }
    };
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches ||
      localStorage.getItem("lumino.motion") === "off";
    const timer = window.setTimeout(finish, still ? 600 : 2400);
    window.addEventListener("keydown", skip);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", skip);
    };
  }, [onDone]);

  return <button type="button" className="launch" onClick={() => onDone(false)}
    aria-label="Lumino Agent. Skip introduction">
    <span className="launch-symbol" aria-hidden="true">
      <span className="launch-orbit"/><Mark/>
    </span>
    <span className="launch-name">Lumino <span>Agent</span></span>
    <span className="launch-skip">Skip intro <span aria-hidden="true">→</span></span>
  </button>;
}
