/**
 * Next.js standalone output ships without the browser assets and public files.
 * This copies them in so the bundled server can serve the complete app.
 *
 * Run after `next build`:  node scripts/prepare-standalone.mjs
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const standalone = join(root, ".next", "standalone");

if (!existsSync(join(standalone, "server.js"))) {
  console.error("[prepare] .next/standalone/server.js missing — run `next build` first.");
  process.exit(1);
}

const copies = [
  { from: join(root, ".next", "static"), to: join(standalone, ".next", "static") },
  { from: join(root, "public"), to: join(standalone, "public") },
  // The Electron app launches the bridge from inside the runtime bundle.
  { from: join(root, "agent", "bridge.mjs"), to: join(standalone, "agent", "bridge.mjs") },
];

for (const { from, to } of copies) {
  if (!existsSync(from)) {
    console.error(`[prepare] source missing: ${from}`);
    process.exit(1);
  }
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
  console.log(`[prepare] ${from} -> ${to}`);
}

console.log("[prepare] standalone bundle ready.");


// Desktop builds have no server actions or preview pages. Keep generated
// credentials out of distributable files. Fail closed if actions are added.
const {readFileSync,writeFileSync}=await import("node:fs");
const dir=join(standalone,".next");
const references=JSON.parse(readFileSync(join(dir,"server/server-reference-manifest.json"),"utf8"));
if(Object.keys(references.node).length||Object.keys(references.edge).length) throw Error("Review action deployment before packaging.");
const preview=JSON.parse(readFileSync(join(dir,"prerender-manifest.json"),"utf8")).preview;
for(const file of ["prerender-manifest.json","server/preview-props.json","server/server-reference-manifest.js","server/server-reference-manifest.json"]){
  const name=join(dir,file);
  let text=readFileSync(name,"utf8");
  for(const value of [...Object.values(preview),references.encryptionKey]){
    if(typeof value!=="string"||value.length<12) throw Error("Unexpected framework manifest");
    text=text.replaceAll(value,"");
  }
  writeFileSync(name,text);
}
for(const file of ["server.js",".next/required-server-files.json",".next/required-server-files.js"]){
  const name=join(standalone,file);
  if(existsSync(name)) writeFileSync(name,readFileSync(name,"utf8").replaceAll(JSON.stringify(root),file==="server.js"?"__dirname":'"."'));
}
