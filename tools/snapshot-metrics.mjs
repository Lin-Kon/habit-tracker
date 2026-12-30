// Deterministic project snapshot metrics collector.
// Emits reproducible stats for docs/history/benchmarks.md and milestone snapshots.
// Usage:
//   node tools/snapshot-metrics.mjs           # compact markdown summary
//   node tools/snapshot-metrics.mjs --json    # machine-readable JSON
//   node tools/snapshot-metrics.mjs --since <ref> --fast
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";
import { stripComments, walkJsFiles } from "./js-utils.mjs";
import { LEGACY_JS_MAX_LINES, LEGACY_CSS_MAX_LINES, SW_PRECACHE_BYTE_BUDGET } from "./check-size.mjs";
import { KNOWN_CROSS_FEATURE, collectBoundaryData } from "./check-boundaries.mjs";
import { KNOWN_TS_ERRORS } from "./check-typecheck-ratchet.mjs";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const fast = args.includes("--fast");
const sinceIdx = args.indexOf("--since");
const sinceRef = sinceIdx >= 0 && args[sinceIdx + 1] ? args[sinceIdx + 1] : "7748ab6";

function walkFiles(absDir, exts) {
    if (!fs.existsSync(absDir)) { return []; }
    const out = [];
    for (const e of fs.readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (e.name === "node_modules" || e.name === ".git") { continue; }
        const full = path.join(absDir, e.name);
        if (e.isDirectory()) { out.push(...walkFiles(full, exts)); }
        else if (e.isFile() && exts.some(x => e.name.endsWith(x))) {
            out.push(path.relative(ROOT_DIR, full).replaceAll("\\", "/"));
        }
    }
    return out;
}

function areaStats(relDir, exts, exclude = () => false) {
    const files = walkFiles(path.join(ROOT_DIR, relDir), exts).filter(f => !exclude(f));
    let lines = 0;
    let bytes = 0;
    const entries = [];
    for (const f of files) {
        const text = fs.readFileSync(path.join(ROOT_DIR, f), "utf8");
        const l = text.split(/\r?\n/).length;
        const b = Buffer.byteLength(text);
        lines += l;
        bytes += b;
        entries.push({ file: f, lines: l, bytes: b });
    }
    entries.sort((a, b) => b.lines - a.lines);
    return { files: files.length, lines, bytes, entries };
}

function gitRun(gitArgs) {
    const r = spawnSync("git", gitArgs, { cwd: ROOT_DIR, encoding: "utf8" });
    return r.status === 0 ? r.stdout.trim() : null;
}

function measureSw() {
    const swPath = path.join(ROOT_DIR, "sw.js");
    if (!fs.existsSync(swPath)) { return { entries: 0, totalBytes: 0, missing: 0 }; }
    const sw = fs.readFileSync(swPath, "utf8");
    const matches = [...sw.matchAll(/"(\.\/[^"]+)"/g)];
    let totalBytes = 0;
    let missing = 0;
    for (const m of matches) {
        const full = path.join(ROOT_DIR, m[1].slice(2));
        if (fs.existsSync(full) && fs.statSync(full).isFile()) { totalBytes += fs.statSync(full).size; }
        else { missing += 1; }
    }
    return { entries: matches.length, totalBytes, missing };
}

function readCssBudgets() {
    const src = fs.readFileSync(path.join(ROOT_DIR, "tools", "check-css.mjs"), "utf8");
    const total = src.match(/CSS_TOTAL_BUDGET\s*=\s*([\d_]+)/);
    const file = src.match(/CSS_FILE_BUDGET\s*=\s*([\d_]+)/);
    return {
        cssTotalBytes: total ? Number(total[1].replaceAll("_", "")) : null,
        cssFileBytes: file ? Number(file[1].replaceAll("_", "")) : null,
        swPrecacheBytes: SW_PRECACHE_BYTE_BUDGET,
    };
}

function measureCoupling() {
    const files = walkJsFiles(path.join(ROOT_DIR, "js"), { rootDir: ROOT_DIR });
    const fileSet = new Set(files);
    const fanIn = Object.fromEntries(files.map(f => [f, 0]));
    const fanOut = {};
    for (const f of files) {
        const src = stripComments(fs.readFileSync(path.join(ROOT_DIR, f), "utf8"));
        const targets = new Set();
        for (const [, spec] of src.matchAll(/(?:from|import)\s+["']([^"']+\.js)["']/g)) {
            let target = null;
            if (spec.startsWith(".")) {
                target = path.posix.normalize(path.posix.join(path.posix.dirname(f), spec));
            } else {
                const hash = spec.match(/^#(domain|application|infrastructure|ui)\/(.+\.js)$/);
                if (hash) { target = `js/${hash[1]}/${hash[2]}`; }
            }
            if (target && fileSet.has(target)) {
                targets.add(target);
                fanIn[target] = (fanIn[target] || 0) + 1;
            }
        }
        fanOut[f] = targets.size;
    }
    const topFanIn = Object.entries(fanIn).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([file, count]) => ({ file, count }));
    const topFanOut = Object.entries(fanOut).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([file, count]) => ({ file, count }));
    return { topFanIn, topFanOut };
}

function countPacks() {
    const p = path.join(ROOT_DIR, "packs", "manifest.json");
    if (!fs.existsSync(p)) { return 0; }
    const data = JSON.parse(fs.readFileSync(p, "utf8"));
    return Array.isArray(data.packs) ? data.packs.length : Object.keys(data.packs || {}).length;
}

function readRoadmap() {
    if (fast) { return null; }
    const r = spawnSync(process.execPath, ["tools/check-docs.mjs", "--json"], { cwd: ROOT_DIR, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    if (r.status !== 0) { return null; }
    try { return JSON.parse(r.stdout).progress || null; } catch { return null; }
}

const layerDefs = [
    ["js/domain", [".js"]],
    ["js/application", [".js"]],
    ["js/infrastructure", [".js"]],
    ["js/ui", [".js"]],
    ["tests", [".js"]],
    ["styles", [".css"], f => f === "styles/app.css"],
    ["tools", [".js", ".mjs", ".cjs", ".py", ".ps1"]],
    ["docs", [".md", ".yml", ".yaml"]],
    ["vendor", [".js", ".css"]],
];

const layers = {};
const allJs = [];
for (const [dir, exts, exclude] of layerDefs) {
    const s = areaStats(dir, exts, exclude);
    layers[dir] = { files: s.files, lines: s.lines, bytes: s.bytes };
    if (dir.startsWith("js/")) { allJs.push(...s.entries); }
}
allJs.sort((a, b) => b.lines - a.lines);

const cssAll = areaStats("styles", [".css"], f => f === "styles/app.css");
const boundary = collectBoundaryData();
const plansDir = path.join(ROOT_DIR, "docs", "plans");
const snapshotsDir = path.join(ROOT_DIR, "docs", "history", "snapshots");

const metrics = {
    generatedAt: new Date().toISOString().slice(0, 10),
    git: {
        head: gitRun(["rev-parse", "--short", "HEAD"]),
        commitsSinceRef: sinceRef ? Number(gitRun(["rev-list", "--count", `${sinceRef}..HEAD`]) || 0) : null,
        sinceRef,
    },
    layers,
    hotspots: {
        jsGe500: allJs.filter(e => e.lines >= 500).length,
        jsGe800: allJs.filter(e => e.lines >= 800).length,
        jsGe1000: allJs.filter(e => e.lines >= 1000).length,
        topJs: allJs.slice(0, 10),
        topCss: cssAll.entries.slice(0, 5),
    },
    sw: measureSw(),
    packs: countPacks(),
    budgets: readCssBudgets(),
    coupling: measureCoupling(),
    ratchets: {
        legacyJsMaxLines: Object.keys(LEGACY_JS_MAX_LINES).length,
        legacyCssMaxLines: Object.keys(LEGACY_CSS_MAX_LINES).length,
        knownCrossFeature: KNOWN_CROSS_FEATURE.length,
        actualCrossFeature: boundary.crossFeatureEdges.length,
        chatCoreViolations: boundary.chatCoreViolations.length,
        knownTsErrorFiles: Object.keys(KNOWN_TS_ERRORS).length,
        knownTsErrorsTotal: Object.values(KNOWN_TS_ERRORS).reduce((a, b) => a + b, 0),
    },
    docs: {
        activePlans: fs.existsSync(plansDir) ? fs.readdirSync(plansDir).filter(f => f.endsWith(".md")).length : 0,
        snapshots: fs.existsSync(snapshotsDir) ? fs.readdirSync(snapshotsDir).filter(f => f.endsWith(".md")).length : 0,
    },
    roadmap: readRoadmap(),
};

if (asJson) {
    console.log(JSON.stringify(metrics, null, 2));
} else {
    const lines = [
        `# Life OS Snapshot Metrics (${metrics.generatedAt}, HEAD \`${metrics.git.head}\`)`,
        `- Commits since \`${metrics.git.sinceRef}\`: **${metrics.git.commitsSinceRef}**`,
        `- Roadmap: ${metrics.roadmap ? `**${metrics.roadmap.implemented}/${metrics.roadmap.scoped} (${metrics.roadmap.pct}%)**` : "skipped (--fast)"}`,
        `- SW precache: **${metrics.sw.entries} files**, **${(metrics.sw.totalBytes / 1024).toFixed(1)} KiB** uncompressed (budget ${(metrics.budgets.swPrecacheBytes / 1024).toFixed(1)} KiB)`,
        `- CSS source total: **${(layers["styles"].bytes / 1024).toFixed(1)} KiB** (budget ${(metrics.budgets.cssTotalBytes / 1024).toFixed(1)} KiB, file cap ${(metrics.budgets.cssFileBytes / 1024).toFixed(1)} KiB)`,
        `- Lazy packs: **${metrics.packs}** | Plans: **${metrics.docs.activePlans}** | Snapshots: **${metrics.docs.snapshots}**`,
        `- JS hotspots: **${metrics.hotspots.jsGe500}** >= 500 lines | **${metrics.hotspots.jsGe800}** >= 800 | **${metrics.hotspots.jsGe1000}** >= 1,000`,
        `- Ratchets: **${metrics.ratchets.legacyJsMaxLines}** legacy JS, **${metrics.ratchets.legacyCssMaxLines}** legacy CSS, **${metrics.ratchets.actualCrossFeature}** cross-feature edges, **${metrics.ratchets.knownTsErrorsTotal}** runtime TS errors (${metrics.ratchets.knownTsErrorFiles} files)`,
        "",
        "| Area | Files | Lines | KiB |",
        "|---|---:|---:|---:|",
        ...Object.entries(layers).map(([k, v]) => `| \`${k}\` | ${v.files} | ${v.lines} | ${(v.bytes / 1024).toFixed(1)} |`),
        "",
        "Top 5 JS files:",
        ...metrics.hotspots.topJs.slice(0, 5).map(e => `- \`${e.file}\`: ${e.lines} lines`),
        "",
        "Top 5 Fan-In modules:",
        ...metrics.coupling.topFanIn.slice(0, 5).map(e => `- \`${e.file}\`: imported by ${e.count} modules`),
    ];
    console.log(lines.join("\n"));
}
