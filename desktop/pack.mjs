import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import electron from "electron";

if (process.platform !== "win32" || process.arch !== "x64") throw Error("请使用 Windows x64 打包");
const output = resolve("dist", "BridgeDoctor-" + Date.now());
const app = join(output,"resources/app");
mkdirSync(output,{recursive:true});
cpSync(dirname(electron),output,{recursive:true,filter:p=>!p.endsWith("default_app.asar")});
renameSync(join(output,"electron.exe"), join(output,"桥梁医生.exe"));
mkdirSync(app,{recursive:true});
writeFileSync(join(app,"package.json"), JSON.stringify({
  name:"bridge-doctor",productName:"桥梁医生",version:"0.5.0",type:"module",main:"desktop/main.mjs"
}));
for (const p of ["desktop/wave-test.mjs","desktop/records.mjs","backend/dist/shared","desktop/main.mjs","desktop/preload.cjs","frontend/dist/desktop","backend/dist/backend/src"]) {
  cpSync(p,join(app,p),{recursive:true});
}
// Include only serialport's runtime dependency tree, preserving nested versions.
const seen = new Set();
function collect(name, parent) {
  let dir = parent;
  while (!existsSync(join(dir,"node_modules",name,"package.json"))) {
    if (dir === process.cwd()) throw Error("缺少依赖 " + name);
    dir = dirname(dir);
  }
  const src = join(dir,"node_modules",name);
  if (seen.has(src)) return;
  seen.add(src);
  cpSync(src,join(app,relative(process.cwd(),src)),{
    recursive:true, filter:p=>!relative(src,p).split(/[\\/]/).includes("node_modules")
  });
  const pkg = JSON.parse(readFileSync(join(src,"package.json"),"utf8"));
  for (const child of Object.keys(pkg.dependencies ?? {})) collect(child,src);
}
collect("serialport",resolve("backend"));
console.log(join(output,"桥梁医生.exe"));
