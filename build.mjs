import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";

const output = new URL("./dist/server/", import.meta.url);
mkdirSync(output, {recursive:true});
const assets = {};
for (const [name,type] of [
  ["index.html","text/html; charset=utf-8"],
  ["style.css","text/css; charset=utf-8"],
  ["app.js","text/javascript; charset=utf-8"],
  ["logo.png","image/png"]
]) {
  const payload = readFileSync(new URL("./dist/" + name, import.meta.url)).toString("base64");
  assets[name === "index.html" ? "/" : "/" + name] = [type,payload];
}
copyFileSync(new URL("./worker.mjs", import.meta.url), new URL("index.js",output));
writeFileSync(new URL("assets.js", output), "export const assets = " + JSON.stringify(assets) + ";\n");
