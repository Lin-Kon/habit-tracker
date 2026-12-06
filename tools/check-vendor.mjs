// Validates that vendored files, their relative imports, and index.html importmap targets exist.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const IMPORT_RE = /(?:import|export)\s+(?:[^"']*?\s+from\s+)?["'](\.[^"']+)["']|import\(\s*["'](\.[^"']+)["']\s*\)/g;

export function checkVendor({ rootDir = DEFAULT_ROOT } = {}) {
    const errors = [];
    const manifestPath = path.join(rootDir, "vendor", "vendor-manifest.json");
    if (!fs.existsSync(manifestPath)) {
        return ["Missing vendor/vendor-manifest.json. Run: npm run sync:vendor"];
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    for (const [dep, info] of Object.entries(manifest.packages || {})) {
        for (const rel of info.files || []) {
            const full = path.join(rootDir, "vendor", dep, rel);
            if (!fs.existsSync(full)) {
                errors.push(`Missing vendored file: vendor/${dep}/${rel}`);
                continue;
            }
            if (rel.endsWith(".js")) {
                const code = fs.readFileSync(full, "utf8");
                for (const match of code.matchAll(IMPORT_RE)) {
                    const spec = match[1] || match[2];
                    const resolved = path.resolve(path.dirname(full), spec);
                    if (!fs.existsSync(resolved)) {
                        errors.push(`Broken relative import "${spec}" in vendor/${dep}/${rel}`);
                    }
                }
            }
        }
    }

    const indexPath = path.join(rootDir, "index.html");
    if (fs.existsSync(indexPath)) {
        const html = fs.readFileSync(indexPath, "utf8");
        const mapMatch = html.match(/<script\s+type=["']importmap["']>\s*([\s\S]*?)\s*<\/script>/);
        if (mapMatch) {
            const importMap = JSON.parse(mapMatch[1]);
            for (const [key, target] of Object.entries(importMap.imports || {})) {
                if (target.startsWith("./") || target.startsWith("../")) {
                    const resolved = path.resolve(rootDir, target);
                    if (!fs.existsSync(resolved)) {
                        errors.push(`Missing importmap target "${target}" for "${key}" in index.html`);
                    }
                }
            }
        }
    }

    return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const errors = checkVendor();
    if (errors.length) {
        console.error("Vendor check failed:\n" + errors.map(e => `  - ${e}`).join("\n"));
        process.exit(1);
    }
    console.log("Vendor check passed.");
}
