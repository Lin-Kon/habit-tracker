// Fails if any two modules in js/ import each other, directly or through others. Cycles make start-up order fragile.
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";

const JS_ROOT = path.join(ROOT_DIR, "js");
const SUBPATH_ROOTS = {
    "#domain/": path.join(JS_ROOT, "domain"),
    "#application/": path.join(JS_ROOT, "application"),
    "#infrastructure/": path.join(JS_ROOT, "infrastructure"),
    "#ui/": path.join(JS_ROOT, "ui"),
    "#shared/": path.join(JS_ROOT, "shared"),
};

function walkJs(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...walkJs(full));
        } else if (entry.isFile() && entry.name.endsWith(".js")) {
            out.push(path.relative(JS_ROOT, full).replaceAll("\\", "/"));
        }
    }
    return out.sort();
}

function resolveDep(fromRel, spec) {
    let abs = null;
    if (spec.startsWith(".")) {
        abs = path.resolve(JS_ROOT, path.dirname(fromRel), spec);
    } else {
        for (const [prefix, targetDir] of Object.entries(SUBPATH_ROOTS)) {
            if (spec.startsWith(prefix)) {
                abs = path.join(targetDir, spec.slice(prefix.length));
                break;
            }
        }
    }
    if (!abs || !abs.startsWith(JS_ROOT + path.sep)) {
        return null;
    }
    return path.relative(JS_ROOT, abs).replaceAll("\\", "/");
}

const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
const files = walkJs(JS_ROOT);
const fileSet = new Set(files);

const deps = Object.fromEntries(files.map(f => {
    const src = stripComments(fs.readFileSync(path.join(JS_ROOT, f), "utf8"));
    const found = [...src.matchAll(/(?:from|import)\s+["']([^"']+\.js)["']/g)]
        .map(m => resolveDep(f, m[1]))
        .filter(dep => dep && fileSet.has(dep));
    return [f, [...new Set(found)]];
}));

/* Tarjan's algorithm: strongly connected groups of size > 1 (or self-loops) are cycles. */
let index = 0;
const idx = {}, low = {}, onStack = new Set(), stack = [], cycles = [];
const visit = v => {
    idx[v] = low[v] = index++;
    stack.push(v);
    onStack.add(v);
    for (const w of deps[v] || []) {
        if (w === v) {
            cycles.push([v, v]);
        } else if (idx[w] === undefined) {
            visit(w);
            low[v] = Math.min(low[v], low[w]);
        } else if (onStack.has(w)) {
            low[v] = Math.min(low[v], idx[w]);
        }
    }
    if (low[v] === idx[v]) {
        const group = [];
        let w;
        do {
            w = stack.pop();
            onStack.delete(w);
            group.push(w);
        } while (w !== v);
        if (group.length > 1) {
            cycles.push(group.sort());
        }
    }
};

files.forEach(f => { if (idx[f] === undefined) { visit(f); } });

if (cycles.length) {
    console.error("Import cycles found:", cycles.map(c => c.join(" <-> ")));
    process.exit(1);
}
console.log(`no import cycles across ${files.length} modules`);
