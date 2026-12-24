import fs from "node:fs";
import path from "node:path";

export function stripComments(source) {
    return source
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

export function walkJsFiles(absDir, { rootDir = null } = {}) {
    if (!fs.existsSync(absDir)) {return [];}
    const out = [];
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const full = path.join(absDir, entry.name);
        if (entry.isDirectory()) {
            out.push(...walkJsFiles(full, { rootDir }));
        } else if (entry.isFile() && entry.name.endsWith(".js")) {
            out.push(rootDir ? path.relative(rootDir, full).replaceAll("\\", "/") : full);
        }
    }
    return out;
}
