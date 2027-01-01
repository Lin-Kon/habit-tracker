import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walkFiles(dir, ext) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...walkFiles(full, ext));
        } else if (entry.isFile() && entry.name.endsWith(ext)) {
            out.push("./" + path.relative(ROOT_DIR, full).replaceAll("\\", "/"));
        }
    }
    return out.sort();
}

const RUNTIME_ONLY_JS = new Set([
    "./js/ui/views/view-admin.js", // lazy-loaded developer console; cached on first visit by sw.template.js
    "./js/ui/views/settings-voice.js", // lazy-loaded voice dictation pack manager
    "./js/infrastructure/tinyasr-manifest.js", // lazy-loaded offline dictation manifest
    "./js/infrastructure/tinyasr-store.js", // lazy-loaded offline dictation pack store
    "./js/infrastructure/tinyasr-worker.js", // lazy-loaded offline dictation WASM worker
    "./js/infrastructure/tinyasr-client.js", // lazy-loaded offline dictation client
    "./js/domain/sample/discover-sample-bulk.js", // large curated sample data; cached on first fetch by sw.template.js
]);

export function shellList() {
    const rootAssets = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-180.png"];
    const appCss = path.join(ROOT_DIR, "styles", "app.css");
    const styles = fs.existsSync(appCss)
        ? ["./styles/app.css"]
        : walkFiles(path.join(ROOT_DIR, "styles"), ".css");
    const js = walkFiles(path.join(ROOT_DIR, "js"), ".js").filter(f => !RUNTIME_ONLY_JS.has(f));
    const vendor = walkFiles(path.join(ROOT_DIR, "vendor"), ".js");
    // Pet SVGs are cached on first display by sw.template.js fetch handler to preserve install-time precache budget.
    return [...rootAssets, ...styles, ...js, ...vendor];
}
