// Fails if the offline list in sw.js does not match the files on disk. Used by CI.
import fs from "node:fs";
import path from "node:path";
import { shellList, ROOT_DIR as ROOT } from "./shell-list.mjs";
const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
const shellMatch = sw.match(/const SHELL = (\[[\s\S]*?\]);/);
if (!shellMatch) {
    console.error("sw.js is missing the const SHELL = [...] array. Run: node tools/build-sw.mjs");
    process.exit(1);
}
const listed = JSON.parse(shellMatch[1]);
const expected = shellList();
const missing = expected.filter(f => !listed.includes(f));
const extra = listed.filter(f => !expected.includes(f));
const gone = listed.filter(f => f !== "./" && !fs.existsSync(path.join(ROOT, f)));
if (missing.length || extra.length || gone.length) {
    console.error("sw.js is out of date. Run: node tools/build-sw.mjs", { missing, extra, gone });
    process.exit(1);
}
console.log(`sw.js lists all ${listed.length} files`);
