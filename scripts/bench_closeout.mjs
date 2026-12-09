// Run from the repository root. No network, disk storage benchmark or production calls.
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { build } from "esbuild"; // Already installed by Vite.
import process from "node:process";
import { Buffer } from "node:buffer";
const {outputFiles} = await build({stdin:{contents:process.argv[2] ? execFileSync("git",["show",process.argv[2]+":src/core.ts"],{encoding:"utf8"}) : await readFile("src/core.ts","utf8"),loader:"ts",resolveDir:resolve("src")},bundle:true,format:"esm",write:false,platform:"node"});
{
  const {moveForward,loadFeed,shuffled,newHistory} = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
  const manifest = JSON.parse(await readFile("public/data/manifest.json","utf8"));
  const raw = await readFile("public" + manifest.snapshotUrl,"utf8");
  const order = shuffled(JSON.parse(raw).codes,42);
  const history = {...newHistory(),seen:order.slice(0,-1).map(e => e.code)};
  const median = values => values.sort((a,b)=>a-b)[Math.floor(values.length/2)].toFixed(2);
  const lookup=[];
  for(let i=0;i<12;i++){
    const start=performance.now();
    const result=moveForward(history,history.seen.at(-1),order,"next");
    if(result.current !== order.at(-1).code) throw Error("Incorrect next code");
    if(i>=3) lookup.push(performance.now()-start);
  }
  let cache,writes=0,bytes=0,requests=0;
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:()=>cache,setItem:(_k,v)=>{cache=v;writes++;bytes+=Buffer.byteLength(v);}}});
  globalThis.fetch=async url=>{requests++;return new globalThis.Response(url === "/data/manifest.json"?JSON.stringify(manifest):raw);};
  await loadFeed(); writes=bytes=requests=0;
  const loads=[];
  for(let i=0;i<9;i++){const start=performance.now(); await loadFeed(); loads.push(performance.now()-start);}
  process.stdout.write(JSON.stringify({node:process.version,entries:order.length,lookupMedianMs:median(lookup),warmLoadMedianMs:median(loads),requests,writes,bytesHandedToStorage:bytes},null,2)+"\n");
}
