// tools/check.mjs
// Unified project check runner: runs fast static checks sequentially to fail fast,
// then runs ESLint and unit tests in parallel.
//
// TODO:
// - Extract reusable checks (imports, cycles, layers, css, js, docs) into a shared
//   GitHub Package (e.g. @lin-kon/web-checks) for reuse across projects.
// - Resolve remaining ESLint `prefer-const` warnings in js/sync-core.js (`SYNC`, `base`).
import { spawn, spawnSync } from "node:child_process";
import { styleText } from "node:util";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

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

const useColor = process.stdout.isTTY && !("NO_COLOR" in process.env);
const paint = (format, text) => (useColor ? styleText(format, text) : text);

function formatDuration(seconds) {
    const value = Number(seconds);
    if (value >= 60) {
        return `${(value / 60).toFixed(1)}m`;
    }
    return `${value.toFixed(1)}s`;
}

function findAssertionSite(stack, fallbackLocation) {
    const lines = (stack ?? "").split("\n");
    for (const line of lines) {
        const match = line.match(/\((.+):(\d+):(\d+)\)\s*$/)
            ?? line.match(/^\s*at\s+(.+):(\d+):(\d+)\s*$/);
        if (!match) {
            continue;
        }
        const [, rawPath, lineNum, colNum] = match;
        if (rawPath.startsWith("node:") || rawPath.includes("node_modules")) {
            continue;
        }
        const filePath = rawPath.startsWith("file://")
            ? fileURLToPath(rawPath)
            : rawPath.replaceAll("\\\\", "\\");
        return { filePath, line: Number(lineNum), col: Number(colNum) };
    }

    if (!fallbackLocation) {
        return null;
    }
    const clean = fallbackLocation.replaceAll("\\\\", "\\");
    const locMatch = clean.match(/^(.+):(\d+):(\d+)$/);
    if (!locMatch) {
        return null;
    }
    return {
        filePath: locMatch[1],
        line: Number(locMatch[2]),
        col: Number(locMatch[3]),
    };
}

function formatCodeSnippet({ filePath, line }, radius = 2) {
    try {
        const sourceLines = readFileSync(filePath, "utf8").split(/\r?\n/);
        const start = Math.max(1, line - radius);
        const end = Math.min(sourceLines.length, line + radius);
        const width = String(end).length;
        const snippet = [];

        for (let n = start; n <= end; n += 1) {
            const num = String(n).padStart(width, " ");
            const text = sourceLines[n - 1] ?? "";
            if (n === line) {
                snippet.push(`      ${paint("red", `> ${num} |`)} ${text}`);
            } else {
                snippet.push(`      ${paint("dim", `  ${num} | ${text}`)}`);
            }
        }
        return snippet;
    } catch {
        return [];
    }
}

function formatTapFailureBlock(name, meta) {
    const out = [`    ${paint("red", `✖ ${name}`)}`];

    if (meta.duration_ms) {
        const ms = Number(meta.duration_ms);
        out[0] += ` ${paint("dim", `(${ms.toFixed(1)}ms)`)}`;
    }

    const site = findAssertionSite(meta.stack, meta.location);
    if (site) {
        out.push(`      ${paint("dim", `at ${site.filePath}:${site.line}:${site.col}`)}`);
    }

    if (meta.error) {
        for (const errLine of meta.error.split("\n")) {
            out.push(`      ${paint("yellow", errLine)}`);
        }
    }
    if ("expected" in meta) {
        out.push(`      ${paint("green", `+ expected: ${meta.expected}`)}`);
    }
    if ("actual" in meta) {
        out.push(`      ${paint("red", `- actual:   ${meta.actual}`)}`);
    }
    if (site) {
        out.push(...formatCodeSnippet(site));
    }

    return out.join("\n");
}

function extractFailedTests(output) {
    const lines = output.split(/\r?\n/);
    const blocks = [];
    let current = null;
    let inYaml = false;
    let blockKey = null;
    let blockIndent = 0;

    const flush = () => {
        if (current) {
            blocks.push(formatTapFailureBlock(current.name, current.meta));
            current = null;
        }
        inYaml = false;
        blockKey = null;
        blockIndent = 0;
    };

    for (const line of lines) {
        const failMatch = line.match(/^\s*not ok \d+\s*-\s*(.+)$/);
        if (failMatch) {
            flush();
            current = { name: failMatch[1].trim(), meta: {} };
            continue;
        }
        if (/^\s*(ok\b|# )/.test(line)) {
            flush();
            continue;
        }
        if (!current) {
            continue;
        }
        if (/^\s*---\s*$/.test(line)) {
            inYaml = true;
            continue;
        }
        if (/^\s*\.\.\.\s*$/.test(line)) {
            flush();
            continue;
        }
        if (!inYaml) {
            continue;
        }

        if (blockKey) {
            const indent = line.match(/^\s*/)[0].length;
            if (line.trim() === "" || indent > blockIndent) {
                const text = line.slice(Math.min(indent, blockIndent + 2));
                current.meta[blockKey] = current.meta[blockKey]
                    ? `${current.meta[blockKey]}\n${text}`
                    : text;
                continue;
            }
            blockKey = null;
        }

        const field = line.match(/^(\s*)([a-zA-Z0-9_]+):\s*(.*)$/);
        if (field) {
            const [, spaces, key, rawVal] = field;
            if (/^[|>][+-]?$/.test(rawVal)) {
                blockKey = key;
                blockIndent = spaces.length;
                current.meta[key] = "";
            } else {
                current.meta[key] = rawVal.replace(/^['"]|['"]$/g, "");
            }
        }
    }

    flush();
    return blocks.join("\n\n");
}

function printFailureOutput(res) {
    if (res.error) {
        console.error(res.error.message);
    }
    const rawStdout = res.stdout?.trim();
    if (rawStdout) {
        const isTap = /^TAP version \d+/m.test(rawStdout) || /^(ok|not ok) \d+/m.test(rawStdout);
        const filtered = isTap ? extractFailedTests(rawStdout) : rawStdout;
        if (filtered) {
            console.error(filtered);
        }
    }
    if (res.stderr?.trim()) {
        console.error(res.stderr.trim());
    }
}

function reportStepResult({ index, total, label, seconds, res }) {
    const numWidth = String(total).length;
    const num = paint("dim", String(index).padStart(numWidth, " "));
    const time = paint("dim", `(${formatDuration(seconds)})`);
    const passed = res.status === 0;
    const icon = passed ? paint("green", "✓") : paint("red", "✘");

    console.log(`  ${icon}  ${num} ${label} ${time}`);

    if (!passed) {
        printFailureOutput(res);
        return false;
    }

    if (verbose && res.stdout?.trim()) {
        console.log(res.stdout.trim());
    }
    return true;
}

function reportSummary({ passed, failed, started }) {
    const elapsedSeconds = (performance.now() - started) / 1000;
    const duration = paint("dim", `(${formatDuration(elapsedSeconds)})`);

    console.log("");
    if (failed > 0) {
        console.log(`  ${paint("red", `${failed} failed`)}`);
    }
    console.log(`  ${paint("green", `${passed} passed`)} ${duration}`);

    if (failed > 0) {
        process.exitCode = 1;
    }
}


function runAsync(cmd, args) {
    return new Promise((resolve) => {
        const stepStart = performance.now();
        const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        let error = null;

        child.stdout.on("data", (chunk) => {
            stdout += chunk;
        });
        child.stderr.on("data", (chunk) => {
            stderr += chunk;
        });
        child.on("error", (err) => {
            error = err;
        });
        child.on("close", (status) => {
            const seconds = (performance.now() - stepStart) / 1000;
            resolve({ status, stdout, stderr, error, seconds });
        });
    });
}

const total = sequentialSteps.length + parallelSteps.length;
const started = performance.now();

console.log(paint("dim", `Running ${total} checks\n`));

let passed = 0;
let failed = 0;

for (const [i, [label, cmd, args]] of sequentialSteps.entries()) {
    const stepStart = performance.now();
    const res = spawnSync(cmd, args, { encoding: "utf8" });
    const seconds = (performance.now() - stepStart) / 1000;

    if (reportStepResult({ index: i + 1, total, label, seconds, res })) {
        passed += 1;
    } else {
        failed += 1;
    }
}

const parallelResults = await Promise.all(
    parallelSteps.map(([label, cmd, args], idx) =>
        runAsync(cmd, args).then((res) => ({
            index: sequentialSteps.length + idx + 1,
            label,
            res,
        }))
    )
);

for (const { index, label, res } of parallelResults) {
    if (reportStepResult({ index, total, label, seconds: res.seconds, res })) {
        passed += 1;
    } else {
        failed += 1;
    }
}

reportSummary({ passed, failed, started });
