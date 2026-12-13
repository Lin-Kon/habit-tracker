// tools/check.mjs
// Unified project check runner: runs fast static checks sequentially to fail fast,
// then runs ESLint and unit tests in parallel.
//
// TODO:
// - Extract reusable checks (imports, cycles, layers, css, js, docs) into a shared
//   GitHub Package (e.g. @lin-kon/web-checks) for reuse across projects.
// - Resolve remaining ESLint `prefer-const` warnings in js/sync-core.js (`SYNC`, `base`).
import { spawn, spawnSync } from "node:child_process";

const verbose = process.argv.includes("--verbose");

const sequentialSteps = [
    ["Vendor files", "node", ["tools/check-vendor.mjs"]],
    ["Service worker list", "node", ["tools/check-sw.mjs"]],
    ["Import cycles", "node", ["tools/check-cycles.mjs"]],
    ["Named imports", "node", ["tools/check-imports.mjs"]],
    ["Architecture layers", "node", ["tools/check-layers.mjs"]],
    ["Stylesheet rules", "node", ["tools/check-css.mjs"]],
    ["JS conventions", "node", ["tools/check-js.mjs"]],
    ["Docs & links", "node", ["tools/check-docs.mjs"]],
];

const parallelSteps = [
    ["ESLint", "node", ["node_modules/eslint/bin/eslint.js", "."]],
    ["Unit tests", "node", ["--test", "tests/*.test.js"]],
];

const total = sequentialSteps.length + parallelSteps.length;
const started = performance.now();

function reportFailure(tag, label, seconds, res) {
    console.error(`FAIL ${tag} ${label} (${seconds}s)`);
    if (res.error) {
        console.error(res.error.message);
    }
    if (res.stdout?.trim()) {
        console.error(res.stdout.trim());
    }
    if (res.stderr?.trim()) {
        console.error(res.stderr.trim());
    }
    process.exit(res.status ?? 1);
}

for (const [i, [label, cmd, args]] of sequentialSteps.entries()) {
    const stepStart = performance.now();
    const res = spawnSync(cmd, args, { encoding: "utf8" });
    const stepSeconds = ((performance.now() - stepStart) / 1000).toFixed(2);
    const tag = `[${i + 1}/${total}]`;

    if (res.status !== 0) {
        reportFailure(tag, label, stepSeconds, res);
    }

    console.log(`PASS ${tag} ${label} (${stepSeconds}s)`);
    if (verbose && res.stdout?.trim()) {
        console.log(res.stdout.trim());
    }
}

function runAsync(cmd, args) {
    return new Promise(resolve => {
        const stepStart = performance.now();
        const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        let error = null;

        child.stdout.on("data", chunk => { stdout += chunk; });
        child.stderr.on("data", chunk => { stderr += chunk; });
        child.on("error", err => { error = err; });
        child.on("close", status => {
            const seconds = ((performance.now() - stepStart) / 1000).toFixed(2);
            resolve({ status, stdout, stderr, error, seconds });
        });
    });
}

const parallelResults = await Promise.all(
    parallelSteps.map(([label, cmd, args], idx) =>
        runAsync(cmd, args).then(res => ({
            tag: `[${sequentialSteps.length + idx + 1}/${total}]`,
            label,
            res,
        }))
    )
);

for (const { tag, label, res } of parallelResults) {
    if (res.status !== 0) {
        reportFailure(tag, label, res.seconds, res);
    }
    console.log(`PASS ${tag} ${label} (${res.seconds}s)`);
    if (verbose && res.stdout?.trim()) {
        console.log(res.stdout.trim());
    }
}

const seconds = ((performance.now() - started) / 1000).toFixed(2);
console.log(`\nAll ${total} checks passed in ${seconds}s.`);
