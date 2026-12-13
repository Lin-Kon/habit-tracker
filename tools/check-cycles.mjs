// Fails if any two modules in js/ import each other, directly or through others. Cycles make start-up order fragile.
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";

const dir = path.join(ROOT_DIR, "js");
const files = fs.readdirSync(dir).filter(f => f.endsWith(".js"));
const deps = Object.fromEntries(files.map(f => {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    const found = [...src.matchAll(/^\s*import[\s\S]*?from\s+"\.\/([^"]+)"|^\s*import\s+"\.\/([^"]+)"/gm)].map(m => m[1] || m[2]);
    return [f, [...new Set(found)]];
}));

/* Tarjan's algorithm: strongly connected groups of size > 1 are cycles. */
let index = 0; const idx = {}, low = {}, onStack = new Set(), stack = [], cycles = [];
const visit = v => {
    idx[v] = low[v] = index++; stack.push(v); onStack.add(v);
    for (const w of deps[v] || []) {
        if (idx[w] === undefined) { visit(w); low[v] = Math.min(low[v], low[w]); }
        else if (onStack.has(w)) {low[v] = Math.min(low[v], idx[w]);}
    }
    if (low[v] === idx[v]) {
        const group = []; let w;
        do { w = stack.pop(); onStack.delete(w); group.push(w); } while (w !== v);
        if (group.length > 1) {cycles.push(group.sort());}
    }
};
files.forEach(f => { if (idx[f] === undefined) {visit(f);} });

if (cycles.length) {
    console.error("Import cycles found:", cycles.map(c => c.join(" <-> ")));
    process.exit(1);
}
console.log(`no import cycles across ${files.length} modules`);
