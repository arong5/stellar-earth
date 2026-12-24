import { readFile, writeFile } from "node:fs/promises";

const read = (name) => readFile(new URL(`./${name}`, import.meta.url), "utf8");
const [index, styles, capitals, cityIndex, app] = await Promise.all([
  read("index.html"),
  read("styles.css"),
  read("capitals.js"),
  read("city-index.js"),
  read("app.js"),
]);

let html = index;
html = html.replace(/<link rel="icon"[^>]*>\s*/i, "");
html = html.replace(/<link rel="manifest"[^>]*>\s*/i, "");
html = html.replace(/<link rel="stylesheet" href="\.\/styles\.css[^"]*" \/>/i, `<style>\n${styles}\n</style>`);
html = html.replace(/<script src="\.\/capitals\.js[^"]*"><\/script>/i, `<script>\n${capitals}\n</script>`);
html = html.replace('<script async src="https://cdn.jsdelivr.net/npm/@mediapipe/hands', `<script>\n${cityIndex}\n</script>\n    <script async src="https://cdn.jsdelivr.net/npm/@mediapipe/hands`);
html = html.replace(/<script type="module" src="\.\/app\.js[^"]*"><\/script>/i, `<script type="module">\n${app}\n</script>`);

await writeFile(new URL("./standalone.html", import.meta.url), html);
console.log(`standalone.html ${Buffer.byteLength(html)} bytes`);

