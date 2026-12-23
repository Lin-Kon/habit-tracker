import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const SUBPATH_ROOTS = {
    "#domain/": path.resolve("js/domain"),
    "#application/": path.resolve("js/application"),
    "#infrastructure/": path.resolve("js/infrastructure"),
    "#ui/": path.resolve("js/ui"),
    "#vendor/": path.resolve("vendor"),
};

function walk(dir) {
    const files = [];
    for (const entry of readdirSync(dir)) {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) {
            files.push(...walk(full));
        } else if (full.endsWith(".js")) {
            files.push(full);
        }
    }
    return files;
}

function resolveImportPath(fromFile, specifier) {
    if (specifier.startsWith(".")) {
        return path.resolve(path.dirname(fromFile), specifier);
    }
    for (const [prefix, rootDir] of Object.entries(SUBPATH_ROOTS)) {
        if (specifier.startsWith(prefix)) {
            return path.resolve(rootDir, specifier.slice(prefix.length));
        }
    }
    return null;
}

function getExports(filePath, cache, visiting = new Set()) {
    if (cache.has(filePath)) {
        return cache.get(filePath);
    }
    if (visiting.has(filePath)) {
        return new Set();
    }
    visiting.add(filePath);

    const src = readFileSync(filePath, "utf8");
    const exports = new Set();

    // export function/async function/class NAME
    for (const m of src.matchAll(/\bexport\s+(?:async\s+)?(?:function|class)\s+([A-Za-z_$][\w$]*)/g)) {
        exports.add(m[1]);
    }

    // export const/let/var a = ..., b = ...;
    for (const m of src.matchAll(/\bexport\s+(?:const|let|var)\s+([^;]+);/g)) {
        let depth = 0;
        let current = "";
        for (const ch of m[1]) {
            if (ch === "(" || ch === "[" || ch === "{") { depth++; }
            else if (ch === ")" || ch === "]" || ch === "}") { depth--; }
            if (ch === "," && depth === 0) {
                const nameMatch = current.trim().match(/^([A-Za-z_$][\w$]*)/);
                if (nameMatch) { exports.add(nameMatch[1]); }
                current = "";
            } else {
                current += ch;
            }
        }
        const nameMatch = current.trim().match(/^([A-Za-z_$][\w$]*)/);
        if (nameMatch) { exports.add(nameMatch[1]); }
    }

    // export { a, b as c } [from "..."]
    for (const m of src.matchAll(/\bexport\s*\{([^}]+)\}/g)) {
        for (const part of m[1].split(",")) {
            const trimmed = part.trim();
            if (!trimmed) { continue; }
            const asMatch = trimmed.match(/^[A-Za-z_$][\w$]*\s+as\s+([A-Za-z_$][\w$]*)$/);
            exports.add(asMatch ? asMatch[1] : trimmed);
        }
    }

    // export * from "..."
    for (const m of src.matchAll(/\bexport\s*\*\s*from\s*["']([^"']+)["']/g)) {
        const starTarget = resolveImportPath(filePath, m[1]);
        if (starTarget) {
            try {
                for (const name of getExports(starTarget, cache, visiting)) {
                    exports.add(name);
                }
            } catch {
                // Missing star target will be caught when imported or loaded
            }
        }
    }

    visiting.delete(filePath);
    cache.set(filePath, exports);
    return exports;
}

const jsFiles = walk(path.resolve("js"));
const exportCache = new Map();
const errors = [];

for (const file of jsFiles) {
    const src = readFileSync(file, "utf8");
    const importRe = /\bimport\s*\{([^}]+)\}\s*from\s*["']([^"']+)["']/g;

    for (const m of src.matchAll(importRe)) {
        const specifiers = m[1]
            .split(",")
            .map(s => s.trim())
            .filter(Boolean);
        const rawTarget = m[2];
        const targetPath = resolveImportPath(file, rawTarget);
        if (!targetPath) { continue; }

        let exported;
        try {
            exported = getExports(targetPath, exportCache);
        } catch {
            errors.push(`${path.relative(process.cwd(), file)}: cannot resolve "${rawTarget}"`);
            continue;
        }

        for (const spec of specifiers) {
            const name = spec.split(/\s+as\s+/)[0].trim();
            if (!exported.has(name)) {
                errors.push(
                    `${path.relative(process.cwd(), file)}: "${name}" is not exported by "${rawTarget}"`
                );
            }
        }
    }
}

if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
}

console.log(`Verified named imports across ${jsFiles.length} files.`);
