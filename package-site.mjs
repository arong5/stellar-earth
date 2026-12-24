import { cp, mkdir, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, "dist");
const stageRoot = join(root, ".package");
const stage = join(stageRoot, "stellar-earth");
const zip = join(root, "stellar-earth-website.zip");

const build = spawnSync(process.execPath, [join(root, "build.mjs")], { cwd: root, stdio: "inherit" });
if (build.status !== 0) process.exit(build.status || 1);

await rm(stageRoot, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
await cp(dist, stage, { recursive: true });
const archived = spawnSync("tar", ["-a", "-c", "-f", zip, "-C", stageRoot, "stellar-earth"], { stdio: "inherit" });
await rm(stageRoot, { recursive: true, force: true });
if (archived.status !== 0) process.exit(archived.status || 1);
console.log(`Created ${zip}`);
