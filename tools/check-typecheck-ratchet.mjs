// Runtime type-check ratchet: runs `tsc -p tsconfig.runtime.json` (domain + application + infrastructure).
// js/domain stays strictly at 0 errors (also gated by tsconfig.domain.json).
// Legacy errors in js/application and js/infrastructure are frozen per file in KNOWN_TS_ERRORS:
//   - Any new file with a TS error fails.
//   - Any allowlisted file whose error count grows fails.
//   - Any allowlisted file that reaches 0 errors fails (remove it from KNOWN_TS_ERRORS).
import { spawnSync } from "node:child_process";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";

export const KNOWN_TS_ERRORS = {};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
    const res = spawnSync(
        process.execPath,
        ["node_modules/typescript/bin/tsc", "-p", "tsconfig.runtime.json", "--pretty", "false"],
        { cwd: ROOT_DIR, encoding: "utf8" }
    );
    const output = `${res.stdout || ""}\n${res.stderr || ""}`;
    const counts = {};
    let vendorSkipped = 0;
    for (const line of output.split(/\r?\n/)) {
        const m = line.match(/^([^(\s]+)\(\d+,\d+\):\s+error\s+TS\d+:/);
        if (m) {
            const rel = m[1].replaceAll("\\", "/");
            if (rel.startsWith("vendor/")) { vendorSkipped += 1; continue; }
            counts[rel] = (counts[rel] || 0) + 1;
        }
    }

    if (process.argv.includes("--print")) {
        const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
        console.log(JSON.stringify(sorted, null, 2));
        process.exit(0);
    }

    if (res.status !== 0 && Object.keys(counts).length === 0 && vendorSkipped === 0) {
        console.error("Runtime tsc failed unexpectedly:\n" + output.trim());
        process.exit(1);
    }

    const problems = [];
    for (const [rel, count] of Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))) {
        if (!Object.hasOwn(KNOWN_TS_ERRORS, rel)) {
            problems.push(`${rel}: ${count} new runtime TS error(s). Fix them (do not add to KNOWN_TS_ERRORS).`);
        } else if (count > KNOWN_TS_ERRORS[rel]) {
            problems.push(`${rel}: runtime TS errors increased from ${KNOWN_TS_ERRORS[rel]} to ${count}.`);
        }
    }
    for (const [rel, known] of Object.entries(KNOWN_TS_ERRORS)) {
        const actual = counts[rel] || 0;
        if (actual === 0) {
            problems.push(`${rel}: now 0 TS errors (was ${known}). Remove it from KNOWN_TS_ERRORS in tools/check-typecheck-ratchet.mjs.`);
        } else if (actual < known) {
            // Lowering is good; mention cleanly only when zeroed or print summary below.
        }
    }

    if (problems.length) {
        console.error("Runtime type-check ratchet problems:\n  " + problems.join("\n  "));
        process.exit(1);
    }
    const totalActual = Object.values(counts).reduce((a, b) => a + b, 0);
    const totalKnown = Object.values(KNOWN_TS_ERRORS).reduce((a, b) => a + b, 0);
    console.log(`runtime types hold: ${totalActual}/${totalKnown} legacy errors across ${Object.keys(counts).length} file(s) (0 regressions)`);
}
