import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function parseSiteString(raw) {
    const clean = raw.replaceAll("\\\\", "\\");
    const match = clean.match(/^(.+):(\d+):(\d+)$/);
    if (!match) {
        return null;
    }
    return {
        filePath: match[1],
        line: Number(match[2]),
        col: Number(match[3]),
    };
}

function findAssertionSite(stack, fallbackLocation) {
    for (const line of (stack ?? "").split("\n")) {
        const match = line.match(/\((.+:\d+:\d+)\)\s*$/)
            ?? line.match(/^\s*at\s+(.+:\d+:\d+)\s*$/);
        if (!match) {
            continue;
        }
        const rawPath = match[1];
        if (rawPath.startsWith("node:") || rawPath.includes("node_modules")) {
            continue;
        }
        const normalized = rawPath.startsWith("file://")
            ? fileURLToPath(rawPath)
            : rawPath;
        const site = parseSiteString(normalized);
        if (site) {
            return site;
        }
    }
    return fallbackLocation ? parseSiteString(fallbackLocation) : null;
}

function formatCodeSnippet({ filePath, line }, paint, radius = 2) {
    try {
        const sourceLines = readFileSync(filePath, "utf8").split(/\r?\n/);
        const start = Math.max(1, line - radius);
        const end = Math.min(sourceLines.length, line + radius);
        const width = String(end).length;
        const snippet = [];

        for (let n = start; n <= end; n += 1) {
            const num = String(n).padStart(width, " ");
            const text = sourceLines[n - 1] ?? "";
            snippet.push(
                n === line
                    ? `      ${paint("red", `> ${num} |`)} ${text}`
                    : `      ${paint("dim", `  ${num} | ${text}`)}`
            );
        }
        return snippet;
    } catch {
        return [];
    }
}

function formatTapFailureBlock(name, meta, paint) {
    const out = [`    ${paint("red", `✖ ${name}`)}`];

    if (meta.duration_ms) {
        out[0] += ` ${paint("dim", `(${Number(meta.duration_ms).toFixed(1)}ms)`)}`;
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
        out.push(...formatCodeSnippet(site, paint));
    }

    return out.join("\n");
}

export function isTapOutput(text) {
    return /^TAP version \d+/m.test(text) || /^(ok|not ok) \d+/m.test(text);
}

export function extractFailedTests(output, paint) {
    const blocks = [];
    let current = null;
    let inYaml = false;
    let blockKey = null;
    let blockIndent = 0;

    const flush = () => {
        if (current) {
            blocks.push(formatTapFailureBlock(current.name, current.meta, paint));
            current = null;
        }
        inYaml = false;
        blockKey = null;
        blockIndent = 0;
    };

    for (const line of output.split(/\r?\n/)) {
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
