// Writes the offline file list into sw.js from the real files, so the list cannot drift.
// Run after adding, renaming or removing a file in js/, styles/ or the root assets: node tools/build-sw.mjs
import fs from "node:fs";
import path from "node:path";
import { shellList, ROOT_DIR } from "./shell-list.mjs";

const VERSION = "lifeos-v1.0.1"; 
const template = fs.readFileSync(path.join(ROOT_DIR, "tools", "sw.template.js"), "utf8");
const out = template
    .replace("__VERSION__", VERSION)
    .replace("__SHELL__", JSON.stringify(shellList(), null, 2).replace(/\n/g, "\n    "));
fs.writeFileSync(path.join(ROOT_DIR, "sw.js"), out);
console.log(`sw.js written: ${shellList().length} files, cache ${VERSION}`);
