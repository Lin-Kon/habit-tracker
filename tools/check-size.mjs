// Size & budget ratchet check. Used by `npm run check`.
// Prevents files and the service-worker precache from silently growing out of proportion.
// LEGACY_JS_MAX_LINES and LEGACY_CSS_MAX_LINES freeze existing oversized files at their
// current line counts:
//   - Any NEW file exceeding the default cap fails.
//   - Any legacy file growing above its recorded cap fails.
//   - Any legacy file shrunk to or below the default cap fails (remove it from the map).
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";
import { walkJsFiles } from "./js-utils.mjs";

export const JS_DEFAULT_MAX_LINES = 500;
export const CSS_DEFAULT_MAX_LINES = 1000;
export const SW_PRECACHE_BYTE_BUDGET = 3_850_000; // ~3.67 MiB uncompressed (adds small headroom for platform port adapter)

// Shrinking allowlist: do NOT add new files here; split oversized modules instead.
export const LEGACY_JS_MAX_LINES = {
    "js/application/knowledge-commands.js": 575,
    "js/application/settings-discover-commands.js": 569,
    "js/domain/global-search.js": 673,
    "js/domain/intelligence/taste-analysis.js": 802,
    "js/domain/mentor-recommendations.js": 637,
    "js/domain/sample/lifeos-sample.js": 611,
    "js/infrastructure/discover-resilience.js": 559,
    "js/infrastructure/media-store.js": 558,
    "js/infrastructure/store.js": 581,
    "js/infrastructure/vault.js": 525,
    "js/ui/chat/core/chat-shell.js": 762,
    "js/ui/views/discover-clip-lookup.js": 549,
    "js/ui/views/discover-detail.js": 547,
    "js/ui/views/knowledge-cards.js": 566,
    "js/ui/views/palace-gallery.js": 572,
    "js/ui/views/palace-recall.js": 678,
    "js/ui/views/palace-scene-art.js": 677,
    "js/ui/views/palace-scene-interactions.js": 848,
    "js/ui/views/palace-scene.js": 759,
    "js/ui/views/palace-shelves.js": 691,
    "js/ui/views/plan-detail.js": 729,
    "js/ui/views/social-cards.js": 583,
    "js/ui/views/view-admin.js": 598,
    "js/ui/views/view-guide.js": 743,
    "js/ui/views/view-habits.js": 528,
    "js/ui/views/view-memory-palace.js": 892,
    "js/ui/views/view-plan.js": 823,
    "js/ui/views/view-settings.js": 527,
};

export const LEGACY_CSS_MAX_LINES = {
    "styles/components.css": 1094,
};

function countLines(absPath) {
    return fs.readFileSync(absPath, "utf8").split(/\r?\n/).length;
}

function measureSwPrecache() {
    const swPath = path.join(ROOT_DIR, "sw.js");
    if (!fs.existsSync(swPath)) { return { entries: 0, totalBytes: 0, missing: 0 }; }
    const sw = fs.readFileSync(swPath, "utf8");
    const shellMatch = sw.match(/const SHELL = (\[[\s\S]*?\]);/);
    const entries = shellMatch ? JSON.parse(shellMatch[1]) : [...sw.matchAll(/"(\.\/[^"]+)"/g)].map(m => m[1]);
    let totalBytes = 0;
    let missing = 0;
    for (const entry of entries) {
        if (entry === "./") { continue; }
        const rel = entry.slice(2);
        const full = path.join(ROOT_DIR, rel);
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
            totalBytes += fs.statSync(full).size;
        } else {
            missing += 1;
        }
    }
    return { entries: entries.length, totalBytes, missing };
}

function checkBucket({ files, defaultMax, legacyMap, label, problems }) {
    const seen = new Set(files);
    for (const rel of files) {
        const lines = countLines(path.join(ROOT_DIR, rel));
        const hasLegacy = Object.hasOwn(legacyMap, rel);
        const cap = hasLegacy ? legacyMap[rel] : defaultMax;
        if (lines > cap) {
            if (hasLegacy) {
                problems.push(`${rel}: grew from legacy cap ${cap} to ${lines} lines. Extract helpers instead of growing this file.`);
            } else {
                problems.push(`${rel}: ${lines} lines exceeds ${label} limit (${defaultMax}). Split into focused modules.`);
            }
        } else if (hasLegacy && lines <= defaultMax) {
            problems.push(`${rel}: now ${lines} lines (<= ${defaultMax}). Remove it from ${label} legacy allowlist in tools/check-size.mjs.`);
        }
    }
    for (const rel of Object.keys(legacyMap)) {
        if (!seen.has(rel)) {
            problems.push(`${rel}: listed in ${label} legacy allowlist but no longer exists. Remove it from tools/check-size.mjs.`);
        }
    }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
    const problems = [];
    const jsFiles = walkJsFiles(path.join(ROOT_DIR, "js"), { rootDir: ROOT_DIR });
    const stylesDir = path.join(ROOT_DIR, "styles");
    const cssFiles = fs.existsSync(stylesDir)
        ? fs.readdirSync(stylesDir)
            .filter(f => f.endsWith(".css") && f !== "app.css")
            .sort()
            .map(f => `styles/${f}`)
        : [];

    checkBucket({ files: jsFiles, defaultMax: JS_DEFAULT_MAX_LINES, legacyMap: LEGACY_JS_MAX_LINES, label: "JS", problems });
    checkBucket({ files: cssFiles, defaultMax: CSS_DEFAULT_MAX_LINES, legacyMap: LEGACY_CSS_MAX_LINES, label: "CSS", problems });

    const sw = measureSwPrecache();
    if (sw.totalBytes > SW_PRECACHE_BYTE_BUDGET) {
        problems.push(`sw.js: precache is ${(sw.totalBytes / 1024).toFixed(1)} KiB uncompressed (${sw.entries} files), exceeding budget ${(SW_PRECACHE_BYTE_BUDGET / 1024).toFixed(1)} KiB. Lazy-load packs or split assets.`);
    }

    if (problems.length) {
        console.error("Size & budget ratchet problems:\n  " + problems.join("\n  "));
        process.exit(1);
    }
    const legacyCount = Object.keys(LEGACY_JS_MAX_LINES).length + Object.keys(LEGACY_CSS_MAX_LINES).length;
    console.log(`sizes hold: ${jsFiles.length} JS + ${cssFiles.length} CSS checked, ${legacyCount} legacy allowlisted, sw.js ${(sw.totalBytes / 1024).toFixed(1)} KiB / ${(SW_PRECACHE_BYTE_BUDGET / 1024).toFixed(1)} KiB`);
}
