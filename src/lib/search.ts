import type { Source } from "./types";

const entities: Record<string, string> = { amp:"&", quot:'"', apos:"'", lt:"<", gt:">", nbsp:" ", ndash:"–", mdash:"—", rsquo:"’" };
function clean(value = "") {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g," ")
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (_, k:string) => {
      if (!k.startsWith("#")) return entities[k] ?? " ";
      const n = k[1] === "x" ? parseInt(k.slice(2),16) : Number(k.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }).replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
}

function safeUrl(raw: string) {
  try {
    let url = new URL(clean(raw),"https://html.duckduckgo.com");
    if (url.hostname.endsWith("duckduckgo.com") && url.searchParams.has("uddg")) {
      url = new URL(url.searchParams.get("uddg")!);
    }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.hostname.endsWith("duckduckgo.com")) return "";
    return url.href;
  } catch { return ""; }
}

async function get(url:string, signal:AbortSignal) {
  const res = await fetch(url, {
    signal: AbortSignal.any([signal,AbortSignal.timeout(6500)]), cache:"no-store",
    headers: { "User-Agent":"LuminoAgent/2.0 (desktop research assistant)", "Accept-Language":"en-IN,en;q=0.8" },
  });
  if (!res.ok || !res.body) throw Error("Source unavailable");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, text = "";
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) return text + decoder.decode();
      size += value.length;
      if (size > 1800000) throw Error("Source too large");
      text += decoder.decode(value,{stream:true});
    }
  } finally { await reader.cancel().catch(()=>{}); }
}

export function webResults(html:string) {
  const items:Source[] = [];
  for (const part of html.split(/<a\b(?=[^>]*class=["'][^"']*\bresult__a\b)/i).slice(1,9)) {
    const link = part.match(/^([^>]*)>([\s\S]*?)<\/a>/i);
    if (!link) continue;
    const url = safeUrl(link[1].match(/href=["']([^"']+)/i)?.[1] ?? "");
    const title = clean(link[2]);
    const snippet = clean(part.match(/class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div)>/i)?.[1]);
    if (url && title) items.push({title:title.slice(0,160),url,snippet:snippet.slice(0,350)});
  }
  return items;
}
export function headlines(xml:string) {
  const rows:Source[] = [];
  for (const item of xml.split("<item>").slice(1,8)) {
    const value = (tag:string)=>clean(item.split("<"+tag+">")[1]?.split("</"+tag+">")[0]);
    const title = value("title"), url = safeUrl(value("link")), time = Date.parse(value("pubDate"));
    if (title && url && Number.isFinite(time)) rows.push({title:title.slice(0,230),url,snippet:"", published:new Date(time).toISOString()});
  }
  return rows.sort((a,b)=>b.published!.localeCompare(a.published!));
}

async function wiki(q:string,signal:AbortSignal):Promise<Source[]> {
  const topic = q.replace(/^(?:what is|who is|explain|define|tell me about|how does)\s+/i,"").replace(/\?$/,"");
  const info = JSON.parse(await get("https://en.wikipedia.org/w/api.php?action=query&format=json&list=search&srlimit=3&srsearch="+encodeURIComponent(topic),signal));
  return info.query.search.map((s:{title:string;snippet:string;pageid:number})=>({
    title:clean(s.title), snippet:clean(s.snippet).slice(0,340), url:"https://en.wikipedia.org/?curid="+Number(s.pageid)
  }));
}

export async function weather(city:string,signal:AbortSignal) {
  const places = JSON.parse(await get("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name="+encodeURIComponent(city),signal));
  const place = places.results?.[0];
  if (!place) throw Error("Place not found");
  const {latitude,longitude,name,admin1,country} = place;
  const url = "https://api.open-meteo.com/v1/forecast?latitude="+Number(latitude)+"&longitude="+Number(longitude)+"&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,precipitation&timezone=auto";
  const data = JSON.parse(await get(url,signal));
  const c = data.current;
  if (![c.temperature_2m,c.apparent_temperature,c.relative_humidity_2m,c.wind_speed_10m,c.precipitation].every(Number.isFinite)) throw Error("Weather unavailable");
  const label = [...new Set([name,admin1,country].filter(Boolean))].join(", ");
  return {answer:"**"+clean(label)+"**\n\n## "+c.temperature_2m+" °C\n\nFeels like "+c.apparent_temperature+" °C · Humidity "+c.relative_humidity_2m+"% · Wind "+c.wind_speed_10m+" km/h · Precipitation "+c.precipitation+" mm\n\n"+c.time.replace("T"," ")+" ("+data.timezone+")",sources:[{title:"Open-Meteo · "+label,url,snippet:"Current conditions"}]};
}

export async function lookup(raw:string, signal:AbortSignal):Promise<{answer?:string;sources:Source[];kind:string}> {
  const q=raw.trim().replace(/^(?:search (?:the )?web (?:for )?|search for |search |look up )/i,"").slice(0,300);
  const city = q.match(/(?:weather|temperature)(?: today| now)?\s+(?:(?:in|for|at)\s+)?(.+)/i)?.[1] ??
    q.match(/^(.+?)\s+(?:weather|temperature)\b/i)?.[1];
  if (city && !/tomorrow|forecast|next|yesterday|week/i.test(q)) {
    const place=city.replace(/[?!.]+$/,"").replace(/\s+(?:today|right now|now)$/i,"").trim();
    if(place && !/^(today|now|what is the|current|the)$/i.test(place)) {
      try { return {kind:"Weather",...await weather(place,signal)}; } catch { /* try web search */ }
    }
  }
  const news = /\b(news|headlines|breaking)\b/i.test(q);
  const topic = q.replace(/\b(latest|today'?s?|headlines|news|breaking|about|show me|give me)\b/gi," ").replace(/[?!.]+$/,"").replace(/\s+/g," ").trim().replace(/^(?:in )?india$/i,"");
  const newsUrl = "https://news.google.com/rss"+(topic ? "/search?q="+encodeURIComponent(topic)+"&" : "?")+"hl=en-IN&gl=IN&ceid=IN:en";
  const recent = news || /\b(today|latest|live|now|current|recent|score|price|weather|temperature|yesterday|tomorrow|this week)\b/i.test(q);
  if (news) {
    const stories=await get(newsUrl,signal).then(headlines).catch(()=>[]);
    if (stories.length) return {kind:"Headlines",sources:stories.slice(0,5)};
  }
  const web = get("https://html.duckduckgo.com/html/?q="+encodeURIComponent(q),signal).then(webResults).catch(()=>[]);
  const extra = news ? Promise.resolve([]) : recent ? get(newsUrl,signal).then(headlines).catch(()=>[]) : wiki(q,signal).catch(()=>[]);
  const [links,other] = await Promise.all([web,extra]);
  const list=[...links,...other];
  const sources = [...new Map(list.map(s=>[s.url,s])).values()].slice(0,5);
  return {kind:"Web results",sources};
}

