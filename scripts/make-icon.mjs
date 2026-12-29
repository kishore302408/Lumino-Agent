// Render the same vector used by chat at each Windows and browser icon size.
// Sharp is already included with Next.js in this project.
import sharp from "sharp";
import { readFileSync, writeFileSync } from "node:fs";

const logo = readFileSync(new URL("../public/lumino.svg", import.meta.url)).toString("base64");
const tile = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="512" height="512">
  <defs><linearGradient id="sky" x2=".6" y2="1">
    <stop stop-color="#5523a4"/><stop offset="1" stop-color="#0b041b"/>
  </linearGradient></defs>
  <rect x="8" y="8" width="496" height="496" rx="120" fill="url(#sky)" stroke="#9864ed" stroke-width="8"/>
  <image x="36" y="44" width="440" height="440" xlink:href="data:image/svg+xml;base64,${logo}"/>
</svg>`);
const sizes = [16, 24, 32, 48, 64, 128, 256];
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
const images = [];
let offset = header.length;
for (const size of sizes) {
  const png = await sharp(tile).resize(size).png().toBuffer();
  const pos = 6 + images.length * 16;
  header[pos] = header[pos + 1] = size % 256;
  header.writeUInt16LE(1, pos + 4);
  header.writeUInt16LE(32, pos + 6);
  header.writeUInt32LE(png.length, pos + 8);
  header.writeUInt32LE(offset, pos + 12);
  offset += png.length;
  images.push(png);
}
for (const path of ["../electron/icon.ico", "../src/app/favicon.ico"]) {
  writeFileSync(new URL(path, import.meta.url), Buffer.concat([header, ...images]));
}
