import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const root = new URL(".", import.meta.url);
const output = new URL("./dist/", import.meta.url);
const files = [
  "index.html",
  "styles.css",
  "app.js",
  "capitals.js",
  "city-index.js",
  "favicon.svg",
  "manifest.webmanifest",
  "privacy.html",
  "_headers",
];

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of files) await cp(new URL(`./${file}`, root), new URL(`./${file}`, output));
await cp(new URL("./index.html", root), new URL("./404.html", output));
await writeFile(new URL("./standalone.html", output), await readFile(new URL("./standalone.html", root)));
await writeFile(new URL("./.nojekyll", output), "");
console.log(`Built static site in ${output.pathname}`);


