/* Layer check: the rules of the app must not depend on a screen, and a screen may change without touching the rules.
   Layers, inner to outer. A module may import from its own layer and from inner ones, never from an outer one:
     domain          rules and data. No screen, no storage, no browser: every module imports in plain Node.
     application     what happens when something is done (commit). Knows the domain only.
     infrastructure  adapters to the outside world: storage, crypto, QR, WebRTC. May use the domain.
     ui              the vanilla front end: templates, views, handlers, bars, the sheet. A Vue or Svelte front end would replace this layer.
   KNOWN lists the violations that exist today. The check fails on a new violation, and on a listed one that has been fixed (delete it), so the list only shrinks. */
import { readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

// 9 logic, total 17 Domain 
// 11 view, total 23 UI
// grand total 46
const LAYER = {
    domain: ["dates", "holidays", "state", "core", "today-logic", "log-logic", "home-logic", "habits-logic", "reports-logic", "calendar-logic", "goals-logic", "habit-form-logic", "timer-logic", "badges", "coach", "templates", "sample"],
    application: ["commit", "start", "data-commands", "goals-commands", "guide-commands", "habit-commands", "home-commands", "mentor-commands", "settings-commands", "timer-commands", "log-commands"],
    infrastructure: ["store", "sync-core", "vault", "local-ai"],
    ui: ["template", "ui-kit", "ui", "nav", "toast", "app", "main", "actions", "goals", "mentor", "coach-chat", "insights", "timers",
        "view-badges", "view-calendar", "view-day", "view-goals", "view-guide", "view-guide-ob", "view-habits", "view-home", "view-lock", "view-plan", "view-profile", "view-reports", "view-settings", "view-today"],
};
const KNOWN = [];
const KNOWN_VIEW_CORE = [
    "view-calendar", "view-day", "view-guide",
    "view-habits", "view-home", "view-reports",
    "view-today",
];

const RANK = { domain: 0, application: 1, infrastructure: 2, ui: 3 };
const layerOf = {};
for (const [l, mods] of Object.entries(LAYER)) {for (const m of mods) {layerOf[m] = l;}}
const files = readdirSync("js").filter(f => f.endsWith(".js")).map(f => f.slice(0, -3));
const problems = [];
for (const m of files) {if (!layerOf[m]) {problems.push(`js/${m}.js is not in any layer. Add it to LAYER in tools/check-layers.mjs.`);}}
for (const m of Object.keys(layerOf)) {if (!files.includes(m)) {problems.push(`LAYER lists ${m}, which does not exist.`);}}

const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
const violations = [];
for (const m of files.filter(f => layerOf[f])) {
    const src = strip(readFileSync(`js/${m}.js`, "utf8"));
    for (const [, to] of src.matchAll(/from "\.\/([\w-]+)\.js"/g))
        {if (layerOf[to] && RANK[layerOf[to]] > RANK[layerOf[m]]) {violations.push(`${m} -> ${to}`);}}
}
for (const v of violations) {if (!KNOWN.includes(v)) {problems.push(`New layer violation: ${v} (${layerOf[v.split(" -> ")[0]]} must not import from ${layerOf[v.split(" -> ")[1]]}).`);}}
for (const k of KNOWN) {if (!violations.includes(k)) {problems.push(`${k} is fixed. Remove it from KNOWN in tools/check-layers.mjs.`);}}

const viewCore = files.filter(m => m.startsWith("view-") && [...strip(readFileSync(`js/${m}.js`, "utf8")).matchAll(/from "\.\/core\.js"/g)].length > 0);
for (const m of viewCore) {if (!KNOWN_VIEW_CORE.includes(m)) {problems.push(`New view->core import: ${m} must not import core.js directly; use a *-logic.js view-model.`);}}
for (const k of KNOWN_VIEW_CORE) {if (!viewCore.includes(k)) {problems.push(`${k} no longer imports core.js. Remove it from KNOWN_VIEW_CORE in tools/check-layers.mjs.`);}}

/* Inside the inner layers there is no screen and no browser, in the code or at import time. */
const BROWSER = /(?<![\w$.])(document|window|localStorage|sessionStorage|navigator|indexedDB|Notification|RTCPeerConnection|requestAnimationFrame|innerHTML|querySelector\w*|addEventListener)\b/;
for (const m of files.filter(f => ["domain", "application"].includes(layerOf[f]))) {
    const hit = strip(readFileSync(`js/${m}.js`, "utf8")).split("\n").findIndex(l => BROWSER.test(l));
    if (hit >= 0 && !KNOWN.includes(`${m} uses the browser`)) {problems.push(`${m} (${layerOf[m]}) uses the browser at js/${m}.js line ${hit + 1}.`);}
    if (!KNOWN.includes(`${m} uses the browser`) && !KNOWN.includes(`${m} needs a browser to load`)) {
        const r = spawnSync(process.execPath, ["--input-type=module", "-e", `await import("./js/${m}.js")`], { encoding: "utf8" });
        if (r.status !== 0) {problems.push(`${m} (${layerOf[m]}) does not load in plain Node: ${(r.stderr.match(/\w*Error[^\n]*/) || ["error"])[0]}`);}
    }
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`layers hold: ${files.length} modules in 4 layers, ${violations.length} known violation${violations.length === 1 ? "" : "s"}`);
