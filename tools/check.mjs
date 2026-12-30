// Unified project check runner: runs static checks, ESLint (cached), and unit tests sequentially
// to avoid CPU/RAM contention on constrained machines.
//
// TODO:
// - Extract reusable checks (imports, cycles, layers, css, js, docs) into a shared
//   GitHub Package (e.g. @lin-kon/web-checks) for reuse across projects.
import { spawnSync } from "node:child_process";
import { paint, reportStepResult, reportSummary } from "./check-reporter.mjs";

const verbose = process.argv.includes("--verbose");
const docsOnly = process.argv.includes("--docs-only");

// Quick Reference Table

// Script	            Purpose	                                                                    When to Run
// npm run docs:sync	Updates the generated progress table in docs/roadmap/README.md (DOC-007)	After editing docs/roadmap/catalog/*.yml
// npm run docs:json	Outputs minimal JSON status + dependency graph for AI agents	            When an AI agent needs roadmap context
// npm run check:docs	Runs only Docs & links validation (~0.1s)	                                Before committing docs-only changes
// npm run check	    Runs all static checks, cached ESLint, and unit tests sequentially	        Before committing code or in CI
// npm run check:all	Runs full check + Playwright e2e suite	                                    Before major releases or UI changes

const steps = docsOnly
    ? [["Docs & links", "node", ["tools/check-docs.mjs", "--docs-only"]]]
    : [
        ["Line endings", "node", ["tools/check-eol.mjs"]],
        ["Vendor files", "node", ["tools/check-vendor.mjs"]],
        ["Service worker list", "node", ["tools/check-sw.mjs"]],
        ["Import cycles", "node", ["tools/check-cycles.mjs"]],
        ["Named imports", "node", ["tools/check-imports.mjs"]],
        ["Architecture layers", "node", ["tools/check-layers.mjs"]],
        ["Feature boundaries", "node", ["tools/check-boundaries.mjs"]],
        ["Size & SW budgets", "node", ["tools/check-size.mjs"]],
        ["Stylesheet rules", "node", ["tools/check-css.mjs"]],
        ["CSS audit", "node", ["tools/check-css-audit.mjs", "--summary"]],
        ["JS conventions", "node", ["tools/check-js.mjs"]],
        ["Inline HTML checks", "node", ["tools/check-html.mjs"]],
        ["Sample coverage", "node", ["tools/check-sample.mjs"]],
        ["Docs & links", "node", ["tools/check-docs.mjs"]],
        ["Domain types", "node", ["node_modules/typescript/bin/tsc", "-p", "tsconfig.domain.json", "--pretty", "false"]],
        ["Runtime type ratchet", "node", ["tools/check-typecheck-ratchet.mjs"]],
        ["ESLint", "node", ["node_modules/eslint/bin/eslint.js", "--cache", "--cache-location", ".eslintcache", "."]],
        ["Unit tests", "node", ["--test", "--test-concurrency=4", "tests/*.test.js"]],
    ];

const total = steps.length;
const started = performance.now();
const counts = { passed: 0, failed: 0 };
const record = (ok) => { counts[ok ? "passed" : "failed"] += 1; };

console.log(paint("dim", `Running ${total} checks\n`));

for (const [i, [label, cmd, args]] of steps.entries()) {
    const stepStart = performance.now();
    const res = spawnSync(cmd, args, { encoding: "utf8" });
    const seconds = (performance.now() - stepStart) / 1000;
    record(reportStepResult({ index: i + 1, total, label, seconds, res, verbose }));
}

reportSummary({ ...counts, started });
