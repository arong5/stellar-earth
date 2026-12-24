import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

for (const file of ["app.js", "capitals.js", "serve.mjs", "build.mjs", "package-site.mjs"]) {
  const result = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}

const capitals = JSON.parse(await readFile(new URL("./capitals.json", import.meta.url), "utf8"));
if (!Array.isArray(capitals.capitals) || capitals.capitals.length < 190) {
  throw new Error("Capital dataset is incomplete");
}

const html = await readFile(new URL("./index.html", import.meta.url), "utf8");
const cityIndex = await readFile(new URL("./city-index.js", import.meta.url), "utf8");
for (const required of ["capitals.js", "app.js", "privacy.html", "manifest.webmanifest"]) {
  if (!html.includes(required)) throw new Error(`index.html is missing ${required}`);
}

if (!cityIndex.includes("window.CITY_INDEX")) throw new Error("city-index.js is invalid");
console.log(`Checks passed: ${capitals.capitals.length} capitals + city index`);


