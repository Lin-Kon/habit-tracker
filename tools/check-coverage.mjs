// Risk-tiered coverage gate. Run via `npm run check:coverage`.
// Kept out of the fast `npm run check` loop because Node's full coverage run takes ~30s.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";

const THRESHOLDS = {
    overall: { line: 80, branch: 74, funcs: 75 },
    critical: [
        { file: "js/infrastructure/vault.js", line: 84, branch: 79 },
        { file: "js/infrastructure/cloud-backup-crypto.js", line: 87, branch: 67 },
        { file: "js/infrastructure/sync-validate.js", line: 96, branch: 93 },
        { file: "js/infrastructure/sync-slice-validate.js", line: 98, branch: 90 },
        { file: "js/infrastructure/media-store.js", line: 72, branch: 59 },
    ],
};

function parseCoverageTable(text) {
    const rows = {};
    let overall = null;
    const stack = [];
    for (const raw of text.split(/\r?\n/)) {
        const dirMatch = raw.match(/^#\s(\s*)([^|]+?)\s*\|\s*\|\s*\|\s*\|/);
        if (dirMatch) {
            const indent = dirMatch[1].length;
            const name = dirMatch[2].trim();
            if (name === "file") { continue; }
            while (stack.length > indent) { stack.pop(); }
            stack[indent] = name;
            continue;
        }
        const m = raw.match(/^#\s(\s*)([^|]+?)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|/);
        if (!m) { continue; }
        const indent = m[1].length;
        const name = m[2].trim();
        const line = Number(m[3]);
        const branch = Number(m[4]);
        const funcs = Number(m[5]);
        if (name === "all files") {
            overall = { line, branch, funcs };
            continue;
        }
        while (stack.length > indent) { stack.pop(); }
        stack[indent] = name;
        const rel = stack.slice(0, indent + 1).join("/");
        rows[rel] = { line, branch, funcs };
    }
    return { overall, rows };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
    const testFiles = fs.readdirSync(path.join(ROOT_DIR, "tests"))
        .filter(f => f.endsWith(".test.js"))
        .map(f => `tests/${f}`);
    const res = spawnSync(
        process.execPath,
        ["--test", "--test-concurrency=4", "--experimental-test-coverage", ...testFiles],
        { cwd: ROOT_DIR, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
    );
    const out = `${res.stdout || ""}\n${res.stderr || ""}`;
    if (res.status !== 0) {
        console.error("Tests failed during coverage check:\n" + out.split(/\r?\n/).slice(-40).join("\n"));
        process.exit(1);
    }

    const { overall, rows } = parseCoverageTable(out);
    if (!overall) {
        console.error("Could not parse Node test coverage table.");
        process.exit(1);
    }

    if (process.argv.includes("--json")) {
        const critical = THRESHOLDS.critical.map(c => ({ ...c, actual: rows[c.file] || null }));
        console.log(JSON.stringify({ overall, critical }, null, 2));
        process.exit(0);
    }

    const problems = [];
    for (const key of ["line", "branch", "funcs"]) {
        if (overall[key] < THRESHOLDS.overall[key]) {
            problems.push(`overall ${key} coverage ${overall[key].toFixed(2)}% < ${THRESHOLDS.overall[key]}%`);
        }
    }
    for (const c of THRESHOLDS.critical) {
        const actual = rows[c.file];
        if (!actual) {
            problems.push(`critical file missing from coverage report: ${c.file}`);
            continue;
        }
        if (actual.line < c.line) {
            problems.push(`${c.file} line coverage ${actual.line.toFixed(2)}% < ${c.line}%`);
        }
        if (actual.branch < c.branch) {
            problems.push(`${c.file} branch coverage ${actual.branch.toFixed(2)}% < ${c.branch}%`);
        }
    }

    if (problems.length) {
        console.error("Coverage gate problems:\n  " + problems.join("\n  "));
        process.exit(1);
    }
    console.log(`coverage holds: overall ${overall.line.toFixed(2)}% line / ${overall.branch.toFixed(2)}% branch / ${overall.funcs.toFixed(2)}% func (${THRESHOLDS.critical.length} critical files checked)`);
}
