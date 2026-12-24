import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";
import { stripComments, walkJsFiles } from "./js-utils.mjs";

const SUBPATH_ROOTS = {
    "#domain/": path.join(ROOT_DIR, "js", "domain"),
    "#application/": path.join(ROOT_DIR, "js", "application"),
    "#infrastructure/": path.join(ROOT_DIR, "js", "infrastructure"),
    "#ui/": path.join(ROOT_DIR, "js", "ui"),
    "#vendor/": path.join(ROOT_DIR, "vendor"),
};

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
        return { named: new Set(), hasDefault: false };
    }
    visiting.add(filePath);

    const src = stripComments(readFileSync(filePath, "utf8"));
    const named = new Set();
    let hasDefault = /\bexport\s+default\b/.test(src);

    // export function/async function/class NAME
    for (const m of src.matchAll(/\bexport\s+(?:async\s+)?(?:function|class)\s+([A-Za-z_$][\w$]*)/g)) {
        named.add(m[1]);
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
                if (nameMatch) { named.add(nameMatch[1]); }
                current = "";
            } else {
                current += ch;
            }
        }
        const nameMatch = current.trim().match(/^([A-Za-z_$][\w$]*)/);
        if (nameMatch) { named.add(nameMatch[1]); }
    }

    // export { a, b as c } [from "..."]
    for (const m of src.matchAll(/\bexport\s*\{([^}]+)\}/g)) {
        for (const part of m[1].split(",")) {
            const trimmed = part.trim();
            if (!trimmed) { continue; }
            const asMatch = trimmed.match(/^[A-Za-z_$][\w$]*\s+as\s+([A-Za-z_$][\w$]*)$/);
            const exportedName = asMatch ? asMatch[1] : trimmed;
            if (exportedName === "default") { hasDefault = true; }
            else { named.add(exportedName); }
        }
    }

    // export * from "..."
    for (const m of src.matchAll(/\bexport\s*\*\s*from\s*["']([^"']+)["']/g)) {
        const starTarget = resolveImportPath(filePath, m[1]);
        if (starTarget) {
            try {
                for (const name of getExports(starTarget, cache, visiting).named) {
                    named.add(name);
                }
            } catch {
                // Missing star target will be caught when imported or loaded
            }
        }
    }

    visiting.delete(filePath);
    const result = { named, hasDefault };
    cache.set(filePath, result);
    return result;
}

const jsFiles = walkJsFiles(path.join(ROOT_DIR, "js"));
const exportCache = new Map();
const errors = [];

for (const file of jsFiles) {
    const src = stripComments(readFileSync(file, "utf8"));

    // Named imports: import { a, b as c } from "..."
    for (const m of src.matchAll(/\bimport\s*\{([^}]+)\}\s*from\s*["']([^"']+)["']/g)) {
        const specifiers = m[1].split(",").map(s => s.trim()).filter(Boolean);
        const rawTarget = m[2];
        const targetPath = resolveImportPath(file, rawTarget);
        if (!targetPath) { continue; }

        let exported;
        try {
            exported = getExports(targetPath, exportCache);
        } catch {
            errors.push(`${path.relative(ROOT_DIR, file)}: cannot resolve "${rawTarget}"`);
            continue;
        }

        for (const spec of specifiers) {
            const name = spec.split(/\s+as\s+/)[0].trim();
            if (!exported.named.has(name)) {
                errors.push(`${path.relative(ROOT_DIR, file)}: "${name}" is not exported by "${rawTarget}"`);
            }
        }
    }

    // Default imports: import Foo from "..." (or import Foo, { bar } from "...")
    for (const m of src.matchAll(/\bimport\s+([A-Za-z_$][\w$]*)\s*(?:,\s*\{[^}]*\})?\s*from\s*["']([^"']+)["']/g)) {
        const defaultName = m[1];
        const rawTarget = m[2];
        const targetPath = resolveImportPath(file, rawTarget);
        if (!targetPath) { continue; }

        let exported;
        try {
            exported = getExports(targetPath, exportCache);
        } catch {
            errors.push(`${path.relative(ROOT_DIR, file)}: cannot resolve "${rawTarget}"`);
            continue;
        }

        if (!exported.hasDefault) {
            errors.push(`${path.relative(ROOT_DIR, file)}: default import "${defaultName}" has no default export in "${rawTarget}"`);
        }
    }
}

if (errors.length > 0) {
    console.error(errors.join("\n"));
    process.exit(1);
}

console.log(`Verified named and default imports across ${jsFiles.length} files.`);
