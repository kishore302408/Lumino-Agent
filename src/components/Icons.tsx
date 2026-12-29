const shapes = {
  sidebar:"M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM9 4v16",
  image:"M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM10 8.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM21 15l-4-4a2 2 0 0 0-3 0L5 20",
  video:"M5 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Zm11 5 6-4v12l-6-4",
  settings:"M10 2h4l.7 2.5 2 .9L19 4.2 21.8 7l-1.2 2.3.9 2L23 12l-1.5.7-.9 2 1.2 2.3-2.8 2.8-2.3-1.2-2 .9L14 22h-4l-.7-2.5-2-.9L5 19.8 2.2 17l1.2-2.3-.9-2L1 12l1.5-.7.9-2L2.2 7 5 4.2l2.3 1.2 2-.9ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
  focus:"M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  wave:"M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4",
  compose:"M12 5H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-6M18 3a2.12 2.12 0 0 1 3 3l-9 9-4 1 1-4z",
  sliders:"M3 6h9m4 0h5M3 18h5m4 0h9M3 12h3m4 0h11M12 4v4M8 10v4M10 16v4",
  core:"M12 2 21 7v10l-9 5-9-5V7z M3 7l9 5 9-5M12 12v10M7.5 4.5l9 5",
  cpu:"M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3",
  history:"M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2",
  pulse:"M2 12h5l3-9 4 18 3-9h5",
  new:"M5 12h14M12 5v14",
  memory:"m2 7 10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5",
  log:"M3 6l6 6-6 6m9 0h9",
  right:"M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM15 4v16",
  expand:"M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5",
  shrink:"M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5",
  arrow:"M12 20V4m-7 7 7-7 7 7",
  stop:"M6 6h12v12H6z",
  web:"M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
  auto:"m10 4 2.5 7 6.5 2-6.5 2-2.5 7-2.5-7L1 13l6.5-2zM19 2v6m-3-3h6",
  chat:"M4 18a8 8 0 0 1-1-9c3-7 16-7 18 1 2 7-5 12-13 9l-5 2z",
  canvas:"M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M6 12h3l2-4 3 8 1-4h3",
  close:"M6 6l12 12m0-12L6 18",
  search:"M16 16l5 5m-3-11a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  arrowOut:"M5 19 19 5M6 5h13v13",
  monitor:"M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v4m-5 0h10",
  check:"m4 13 5 5L20 6",
  pause:"M8 5v14M16 5v14",
  play:"M7 4v16l13-8z",
  error:"M12 4v11m0 4v1",
  cloud:"M7 19a5 5 0 0 1-1-10A6 6 0 0 1 18 11a4 4 0 0 1 0 8zM15 4a4 4 0 0 1 6 5",
  news:"M4 4h13v15a2 2 0 0 0 4 0V8h-4M4 4v15q0 2 2 2h13M8 8h5M8 12h5M8 16h3",
  user:"M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  down:"m6 9 6 6 6-6",
  copy:"M9 9h12v12H9zM15 5V3H3v12h2",
  bin:"M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  volume:"M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14",
  mute:"M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6",
  dice:"M3 3h18v18H3zM8 8h.2M16 8h.2M8 16h.2M16 16h.2M12 12h.2",
  file:"M5 2h9l5 5v15H5zM14 2v6h5",
  folder:"M2 5h8l2 3h10v12H2z",
};
export type Glyph=keyof typeof shapes;
export function Icon({name,size=17}:{name:Glyph;size?:number}){
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill={name==="stop"?"currentColor":"none"} stroke="currentColor" strokeWidth={name==="dice"?2.4:1.65} strokeLinecap="round" strokeLinejoin="round"><path d={shapes[name]}/></svg>;
}
export function Mark() {
  return <svg width="38" height="38" viewBox="0 0 100 100" aria-hidden="true">
    <image href="/lumino.svg" width="100" height="100"/>
  </svg>;
}
