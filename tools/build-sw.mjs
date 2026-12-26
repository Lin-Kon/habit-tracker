// Writes the offline file list into sw.js from the real files, so the list cannot drift.
// Run after adding, renaming or removing a file in js/, styles/ or the root assets: node tools/build-sw.mjs
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { shellList, ROOT_DIR } from "./shell-list.mjs";

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
const files = shellList();
const hasher = crypto.createHash("sha256");
hasher.update(pkg.version);
for (const entry of files) {
    hasher.update(entry);
    if (entry === "./") { continue; }
    const fullPath = path.join(ROOT_DIR, entry.replace(/^\.\//, ""));
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        hasher.update(fs.readFileSync(fullPath));
    }
}
const hash = hasher.digest("hex").slice(0, 8);
const VERSION = `lifeos-v${pkg.version}-${hash}`;
const template = fs.readFileSync(path.join(ROOT_DIR, "tools", "sw.template.js"), "utf8");
const out = template
    .replace("__VERSION__", VERSION)
    .replace("__SHELL__", JSON.stringify(files, null, 2).replace(/\n/g, "\n    "));
fs.writeFileSync(path.join(ROOT_DIR, "sw.js"), out);
console.log(`sw.js written: ${files.length} files, cache ${VERSION}`);
