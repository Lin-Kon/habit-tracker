#!/usr/bin/env node
/* Checks JavaScript files under js/ for:
   1. Long-line warnings (>= 500 characters temporarily; lower in future as hotspots shrink)
   2. Renderer complexity warnings on HTML-producing functions (lines / interpolations / branches)
   3. HTML safety warnings on direct HTML sinks (innerHTML, outerHTML, insertAdjacentHTML, document.write)

   All three start as warnings (exit 0) so teams can triage existing hotspots.
   Pass --strict to exit non-zero on warnings, or --json for machine-readable output.
   Add `// html-safe: <reason>` on the same or previous line to explicitly waive a reviewed sink. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { walkJsFiles } from "./js-utils.mjs";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const THRESHOLDS = {
    // Temporary threshold (500 chars) while remaining long inline-HTML lines are reduced.
    // Lower progressively (e.g., 500 -> 300 -> 200) once current hotspots are cleaned up.
    longLineWarn: 500,
    rendererLinesWarn: 80,
    rendererInterpWarn: 30,
    rendererBranchesWarn: 20
};

const SAFE_INTERP_RE = /^(?:esc|escapeHtml|safe|safeHtml|attr|icon|svg|petSvgImg|format\w+)\s*\(/;
const HTML_SINK_RE = /\b(?:\w+\.)?(innerHTML|outerHTML)\s*=\s*([^\n;]+)|\b(insertAdjacentHTML)\s*\([^,]+,\s*([^\n)]+)\)|\b(document\.write)\s*\(\s*([^\n)]+)\)/g;
const HTML_SAFE_COMMENT_RE = /\/\/\s*html-safe\s*:/i;

function scanBlockEnd(source, startIdx) {
    let depth = 1;
    let i = startIdx;
    while (i < source.length && depth > 0) {
        const ch = source[i];
        const next = source[i + 1];
        if (ch === "/" && next === "/") {
            while (i < source.length && source[i] !== "\n") {i += 1;}
        } else if (ch === "/" && next === "*") {
            i += 2;
            while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {i += 1;}
            i += 1;
        } else if (ch === "'" || ch === "\"") {
            const q = ch;
            i += 1;
            while (i < source.length && source[i] !== q) {
                if (source[i] === "\\") {i += 1;}
                i += 1;
            }
        } else if (ch === "`") {
            i += 1;
            while (i < source.length && source[i] !== "`") {
                if (source[i] === "\\") {
                    i += 2;
                    continue;
                }
                if (source[i] === "$" && source[i + 1] === "{") {
                    i = scanBlockEnd(source, i + 2);
                    continue;
                }
                i += 1;
            }
        } else if (ch === "{") {
            depth += 1;
        } else if (ch === "}") {
            depth -= 1;
        }
        i += 1;
    }
    return i;
}

function stripNonCodeForBranchCount(body) {
    return body
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|[^:\\])\/\/.*$/gm, "$1")
        .replace(/'(?:\\.|[^'\\])*'/g, "''")
        .replace(/"(?:\\.|[^"\\])*"/g, "\"\"");
}

export function checkLongLines(relPath, source, threshold = THRESHOLDS.longLineWarn) {
    const warnings = [];
    const lines = source.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
        if (lines[i].length >= threshold) {
            warnings.push({
                check: "long-line",
                file: relPath,
                line: i + 1,
                length: lines[i].length,
                message: `${relPath}:${i + 1}: line length ${lines[i].length} >= ${threshold}`
            });
        }
    }
    return warnings;
}

export function checkRendererComplexity(relPath, source, thresholds = THRESHOLDS) {
    const warnings = [];
    const seenStarts = new Set();
    const funcPatterns = [
        /(?:export\s+)?function\s+([A-Za-z0-9_$]+)\s*\([^)]*\)\s*\{/g,
        /(?:export\s+)?(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>\s*\{/g
    ];

    for (const funcRe of funcPatterns) {
        for (const match of source.matchAll(funcRe)) {
            if (seenStarts.has(match.index)) {continue;}
            seenStarts.add(match.index);

            const startIdx = match.index + match[0].length;
            const endIdx = scanBlockEnd(source, startIdx);
            const body = source.slice(startIdx, endIdx);
            if (!/<[a-zA-Z][^>]*>/.test(body)) {continue;}

            const lines = body.split("\n").length;
            const interp = (body.match(/\$\{/g) || []).length;
            const codeOnly = stripNonCodeForBranchCount(body);
            const branches = (codeOnly.match(/\b(?:if|else\s+if|switch|case|for|while)\b|\?/g) || []).length;

            const reasons = [];
            if (lines >= thresholds.rendererLinesWarn) {reasons.push(`${lines} lines >= ${thresholds.rendererLinesWarn}`);}
            if (interp >= thresholds.rendererInterpWarn) {reasons.push(`${interp} interpolations >= ${thresholds.rendererInterpWarn}`);}
            if (branches >= thresholds.rendererBranchesWarn) {reasons.push(`${branches} branches >= ${thresholds.rendererBranchesWarn}`);}

            if (reasons.length) {
                const lineNum = source.slice(0, match.index).split("\n").length;
                warnings.push({
                    check: "renderer-complexity",
                    file: relPath,
                    line: lineNum,
                    name: match[1],
                    lines,
                    interpolations: interp,
                    branches,
                    message: `${relPath}:${lineNum} (${match[1]}): ${reasons.join(", ")}`
                });
            }
        }
    }
    return warnings;
}

function extractInterpolations(templateBody) {
    const exprs = [];
    let i = 0;
    while (i < templateBody.length) {
        if (templateBody[i] === "$" && templateBody[i + 1] === "{") {
            const end = scanBlockEnd(templateBody, i + 2);
            exprs.push(templateBody.slice(i + 2, end - 1).trim());
            i = end;
        } else {
            i += 1;
        }
    }
    return exprs;
}

export function checkHtmlSafety(relPath, source) {
    const warnings = [];
    const rawLines = source.split(/\r?\n/);
    const stripLineComments = source.replace(/(^|[^:\\])\/\/.*$/gm, "$1");

    for (const match of stripLineComments.matchAll(HTML_SINK_RE)) {
        const sink = match[1] || match[3] || match[5];
        const rhs = (match[2] || match[4] || match[6] || "").trim();
        const lineNum = stripLineComments.slice(0, match.index).split("\n").length;

        const currentLine = rawLines[lineNum - 1] || "";
        const prevLine = rawLines[lineNum - 2] || "";
        if (HTML_SAFE_COMMENT_RE.test(currentLine) || HTML_SAFE_COMMENT_RE.test(prevLine)) {continue;}

        // Safe: tagged `html` template literal
        if (/^html`/.test(rhs)) {continue;}

        // Safe: static string or template literal with no interpolation
        if ((/^"[^"]*"$/.test(rhs) || /^'[^']*'$/.test(rhs)) && !rhs.includes("${")) {continue;}
        if (/^`/.test(rhs) && !rhs.includes("${")) {continue;}

        // Raw template literal with interpolation: check each expression
        if (/^`/.test(rhs)) {
            const inner = rhs.slice(1, rhs.lastIndexOf("`") > 0 ? rhs.lastIndexOf("`") : rhs.length);
            const exprs = extractInterpolations(inner);
            const unescaped = exprs.filter(expr => !SAFE_INTERP_RE.test(expr));
            if (unescaped.length) {
                warnings.push({
                    check: "html-safety",
                    file: relPath,
                    line: lineNum,
                    sink,
                    message: `${relPath}:${lineNum}: ${sink} uses raw template interpolation (${unescaped.length} unchecked expression(s)); prefer html\`...\` or esc(...)`
                });
            }
            continue;
        }

        // Dynamic helper/variable assigned directly to innerHTML/outerHTML/etc.
        if (!/^(?:esc|escapeHtml|safe|safeHtml)\s*\(/.test(rhs)) {
            warnings.push({
                check: "html-safety",
                file: relPath,
                line: lineNum,
                sink,
                message: `${relPath}:${lineNum}: ${sink} receives dynamic value "${rhs.slice(0, 60)}"; verify escaping`
            });
        }
    }
    return warnings;
}

export function runHtmlChecks({ rootDir = DEFAULT_ROOT, thresholds = THRESHOLDS } = {}) {
    const jsDir = path.join(rootDir, "js");
    const files = walkJsFiles(jsDir);
    const longLines = [];
    const rendererComplexity = [];
    const htmlSafety = [];

    for (const file of files) {
        const rel = path.relative(rootDir, file).replaceAll("\\", "/");
        const source = fs.readFileSync(file, "utf8");
        longLines.push(...checkLongLines(rel, source, thresholds.longLineWarn));
        rendererComplexity.push(...checkRendererComplexity(rel, source, thresholds));
        htmlSafety.push(...checkHtmlSafety(rel, source));
    }

    return {
        filesScanned: files.length,
        thresholds,
        longLines,
        rendererComplexity,
        htmlSafety
    };
}

function printWarnings(result) {
    const totalWarnings =
        result.longLines.length +
        result.rendererComplexity.length +
        result.htmlSafety.length;

    console.log(
        `Inline HTML & quality checks scanned ${result.filesScanned} JS files: ` +
        `${result.longLines.length} long line(s) (>=${result.thresholds.longLineWarn} chars), ` +
        `${result.rendererComplexity.length} complex renderer(s), ` +
        `${result.htmlSafety.length} HTML safety review(s).`
    );

    if (!totalWarnings) {return;}

    const emit = (title, items, limit = 10) => {
        if (!items.length) {return;}
        console.warn(`\n[${title}] (${items.length} warning${items.length === 1 ? "" : "s"})`);
        for (const item of items.slice(0, limit)) {
            console.warn(`  - ${item.message}`);
        }
        if (items.length > limit) {
            console.warn(`  ... and ${items.length - limit} more (run with --json for full list)`);
        }
    };

    const sortedLongLines = [...result.longLines].sort((a, b) => b.length - a.length);
    const sortedRenderers = [...result.rendererComplexity].sort((a, b) => b.lines - a.lines);

    emit("Long lines", sortedLongLines);
    emit("Renderer complexity", sortedRenderers);
    emit("HTML safety", result.htmlSafety, 20);
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule) {
    const args = process.argv.slice(2);
    const jsonMode = args.includes("--json");
    const strictMode = args.includes("--strict");

    if (args.includes("--help") || args.includes("-h")) {
        console.log([
            "Usage: node tools/check-html.mjs [options]",
            "",
            "Options:",
            "  --json    Print full structured report as JSON",
            "  --strict  Exit with code 1 if any warnings are found",
            "  --help    Show this help message"
        ].join("\n"));
    } else {
        const result = runHtmlChecks();
        const totalWarnings =
            result.longLines.length +
            result.rendererComplexity.length +
            result.htmlSafety.length;

        if (jsonMode) {
            console.log(JSON.stringify(result, null, 2));
        } else {
            printWarnings(result);
        }

        if (strictMode && totalWarnings > 0) {
            process.exitCode = 1;
        }
    }
}
