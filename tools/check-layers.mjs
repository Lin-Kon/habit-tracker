/* Layer check: the rules of the app must not depend on a screen, and a screen may change without touching the rules.
   Layers, inner to outer. A module may import from its own layer and from inner ones, never from an outer one:
     domain          rules and data. No screen, no storage, no browser: every module imports in plain Node.
     application     what happens when something is done (commit). Knows the domain only.
     infrastructure  adapters to the outside world: storage, crypto, QR, WebRTC. May use the domain.
     ui              the vanilla front end: templates, views, handlers, bars, the sheet. A Vue or Svelte front end would replace this layer.
   KNOWN lists the violations that exist today. The check fails on a new violation, and on a listed one that has been fixed (delete it), so the list only shrinks. */
import { readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, posix } from "node:path";

// Fallback mapping for modules not inside a top-level layer folder (e.g., js/shared/* or root js/*)
const LAYER = {
    domain: [
        "badges", "coach", "core", "dates", "habits", "holidays", "sample", "schedule-rules", "state", "stats", "templates", "time-math",
        "calendar-logic", "goals-logic", "habits-logic", "home-logic", "log-logic", "reports-logic", "timer-logic", "today-logic",
    ],
    application: [
        "commit", "start",
        "data-commands", "goals-commands", "guide-commands", "habit-commands", "home-commands", "log-commands", "mentor-commands", "settings-commands", "timer-commands",
    ],
    infrastructure: ["local-ai", "store", "sync-core", "vault"],
    ui: [
        "actions", "app", "coach-chat", "goals", "insights", "main", "mentor", "nav", "template", "timers", "toast", "ui-kit", "ui",
        "view-badges", "view-calendar", "view-day", "view-goals", "view-guide", "view-guide-ob", "view-habits",
        "view-home", "view-lock", "view-plan", "view-profile", "view-reports", "view-settings", "view-today",
    ],
};
const KNOWN = [];
// const KNOWN_VIEW_CORE = [];

const RANK = { domain: 0, application: 1, infrastructure: 2, ui: 3 };

const fallbackLayerOf = {};
for (const [l, mods] of Object.entries(LAYER)) {
    for (const m of mods) { fallbackLayerOf[m] = l; }
}

// 1. Recursively find all .js files under js/ at any nesting depth (e.g. "js/domain/dialogue/pet-cat.js")
function walkJs(dir) {
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = `${dir}/${entry.name}`;
        if (entry.isDirectory()) { out.push(...walkJs(full)); }
        else if (entry.isFile() && entry.name.endsWith(".js")) { out.push(full); }
    }
    return out;
}

const files = walkJs("js");
const moduleName = filePath => filePath.slice(filePath.lastIndexOf("/") + 1, -3);
const problems = [];

const seenNames = new Map();
for (const file of files) {
    const name = moduleName(file);
    if (seenNames.has(name)) {
        problems.push(`Duplicate module name '${name}.js': ${seenNames.get(name)} and ${file}`);
    } else {
        seenNames.set(name, file);
    }
}

// 2. Resolve layer from top directory (js/<layer>/... at any depth), falling back to LAYER map
const layerOf = {};
for (const file of files) {
    const parts = file.split("/"); // ["js", "<topDirOrFile>", ...nestedFolders, "<file>.js"]
    const topFolder = parts.length > 2 ? parts[1] : null;
    if (topFolder in RANK) {
        layerOf[file] = topFolder;
    } else {
        layerOf[file] = fallbackLayerOf[moduleName(file)];
    }
}

const foundNames = new Set(files.map(moduleName));
for (const file of files) {
    if (!layerOf[file]) {
        problems.push(`${file} is not in any layer. Move it into a layer folder or add it to LAYER in tools/check-layers.mjs.`);
    }
}
for (const m of Object.keys(fallbackLayerOf)) {
    if (!foundNames.has(m)) {
        problems.push(`LAYER lists ${m}, which does not exist anywhere under js/.`);
    }
}

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
const violations = [];
const viewCore = [];

for (const file of files.filter(f => layerOf[f])) {
    const src = strip(readFileSync(file, "utf8"));
    const fromName = moduleName(file);
    const fromDir = dirname(file);

    // 3a. Match relative JS imports/re-exports (./foo.js, ../dialogue/pet-cat.js, etc.)
    for (const [, relImport] of src.matchAll(/(?:from|import)\s+["'](\.[^"']+\.js)["']/g)) {
        const targetFile = posix.normalize(posix.join(fromDir, relImport));
        const toName = moduleName(targetFile);

        if (layerOf[targetFile] && RANK[layerOf[targetFile]] > RANK[layerOf[file]]) {
            violations.push(`${fromName} -> ${toName}`);
        }
        if (fromName.startsWith("view-") && toName === "core" && !viewCore.includes(fromName)) {
            viewCore.push(fromName);
        }
    }

    // 3b. Match package subpath imports (#domain/..., #application/..., #infrastructure/..., #ui/...)
    for (const [, hashLayer, hashRest] of src.matchAll(/(?:from|import)\s+["']#(domain|application|infrastructure|ui)\/([^"']+\.js)["']/g)) {
        const toName = moduleName(hashRest);
        if (RANK[hashLayer] > RANK[layerOf[file]]) {
            violations.push(`${fromName} -> ${toName}`);
        }
        if (fromName.startsWith("view-") && toName === "core" && !viewCore.includes(fromName)) {
            viewCore.push(fromName);
        }
    }

    // 4. Enforce that UI modules (except main.js composition root) do not import #infrastructure/* directly
    if (layerOf[file] === "ui" && fromName !== "main") {
        for (const [, infraImport] of src.matchAll(/(?:from|import)\s+["'](#infrastructure\/[^"']+)["']/g)) {
            problems.push(`UI module ${fromName} must not import ${infraImport} directly; use #application/ports.js.`);
        }
    }
}

for (const v of violations) {
    if (!KNOWN.includes(v)) {
        const [from, to] = v.split(" -> ");
        const fromFile = files.find(f => moduleName(f) === from);
        const toFile = files.find(f => moduleName(f) === to);
        problems.push(`New layer violation: ${v} (${layerOf[fromFile]} must not import from ${layerOf[toFile]}).`);
    }
}
for (const k of KNOWN) {
    if (!violations.includes(k)) {
        problems.push(`${k} is fixed. Remove it from KNOWN in tools/check-layers.mjs.`);
    }
}

// for (const m of viewCore) {
//     if (!KNOWN_VIEW_CORE.includes(m)) {
//         problems.push(`New view->core import: ${m} must not import core.js directly; use a *-logic.js view-model.`);
//     }
// }
// for (const k of KNOWN_VIEW_CORE) {
//     if (!viewCore.includes(k)) {
//         problems.push(`${k} no longer imports core.js. Remove it from KNOWN_VIEW_CORE in tools/check-layers.mjs.`);
//     }
// }

/* Inside the inner layers there is no screen and no browser, in the code or at import time. */
const BROWSER = /(?<![\w$.])(document|window|localStorage|sessionStorage|navigator|indexedDB|Notification|RTCPeerConnection|requestAnimationFrame|innerHTML|querySelector\w*|addEventListener)\b/;
for (const file of files.filter(f => ["domain", "application"].includes(layerOf[f]))) {
    const m = moduleName(file);
    const hit = strip(readFileSync(file, "utf8")).split("\n").findIndex(l => BROWSER.test(l));
    if (hit >= 0 && !KNOWN.includes(`${m} uses the browser`)) {
        problems.push(`${m} (${layerOf[file]}) uses the browser at ${file} line ${hit + 1}.`);
    }
    if (!KNOWN.includes(`${m} uses the browser`) && !KNOWN.includes(`${m} needs a browser to load`)) {
        const r = spawnSync(process.execPath, ["--input-type=module", "-e", `await import("./${file}")`], { encoding: "utf8" });
        if (r.status !== 0) {
            problems.push(`${m} (${layerOf[file]}) does not load in plain Node: ${(r.stderr.match(/\w*Error[^\n]*/) || ["error"])[0]}`);
        }
    }
}

if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`layers hold: ${files.length} modules in 4 layers, ${violations.length} known violation${violations.length === 1 ? "" : "s"}`);
