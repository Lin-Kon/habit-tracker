// Enforces the stylesheet & UI template conventions. Used by `npm run check`.
//  - Every stylesheet in styles/ must be registered in LAYERS (prevents stray ad-hoc CSS files).
//  - Each file wraps ALL rules inside its own @layer, so cascade order is explicit.
//  - Colours (hex, rgb, hsl) are defined only in tokens.css and accessibility.css. Everything else uses a variable.
//  - !important is only used in base.css (the hidden attribute) and accessibility.css (reduced motion).
//  - box-shadow must never use currentColor (prevents unintended glow fallbacks).
//  - Every var(--token) referenced in styles/*.css or js/ui/**/*.js style="..." must be defined.
//  - Inline style="..." in js/ui/**/*.js must not contain gradients, colour literals, box-shadow, or backdrop-filter.
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";
import { buildCssContent } from "./build-css.mjs";

const dir = path.join(ROOT_DIR, "styles");
const uiDir = path.join(ROOT_DIR, "js", "ui");
const LAYERS = {
    "tokens.css": "tokens",
    "base.css": "base",
    "layout.css": "layout",
    "components.css": "components",
    "components-widgets.css": "components",
    "components-toolbar.css": "components",
    "components-plan.css": "components",
    "components-garden.css": "components",
    "components-garden-scene.css": "components",
    "habits.css": "components",
    "management.css": "components",
    "overlays.css": "components",
    "chat.css": "components",
    "chat-thread.css": "components",
    "chat-composer.css": "components",
    "coach.css": "components",
    "brain.css": "components",
    "timer.css": "components",
    "routine.css": "screens",
    "screens.css": "screens",
    "accessibility.css": "accessibility"
};
const COLOUR_OK = new Set(["tokens.css", "accessibility.css"]);
const IMPORTANT_OK = new Set(["base.css", "accessibility.css"]);
// Dynamic CSS custom properties set inline at runtime by UI templates.
const RUNTIME_VARS = new Set(["--c", "--p", "--s", "--m", "--b", "--d", "--x", "--y", "--h", "--w", "--i"]);
const FORBIDDEN_INLINE_STYLE = /linear-gradient|radial-gradient|conic-gradient|\brgba?\(|\bhsla?\(|\bbox-shadow\s*:|\bbackdrop-filter\s*:|#[0-9a-fA-F]{3,8}\b/i;
const CSS_TOTAL_BUDGET = 340_000;
const CSS_FILE_BUDGET = 60_000;
const CANONICAL_COMPONENTS = [".add", ".btn", ".nb", ".chip", ".qchip", ".card", ".los-card", ".los-badge"];
const problems = [];

function walkJs(folder) {
    if (!fs.existsSync(folder)) { return []; }
    const out = [];
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
        const full = path.join(folder, entry.name);
        if (entry.isDirectory()) { out.push(...walkJs(full)); }
        else if (entry.name.endsWith(".js")) { out.push(full); }
    }
    return out;
}

// 1. Reject unregistered CSS files so ad-hoc stylesheets cannot bypass the template.
const actualCssFiles = fs.readdirSync(dir).filter(f => f.endsWith(".css") && f !== "app.css");
let cssTotalBytes = 0;
for (const file of actualCssFiles) {
    if (!Object.hasOwn(LAYERS, file)) {
        problems.push(`${file}: unregistered stylesheet in styles/. Reuse tokens.css/components.css/screens.css or register its @layer in tools/check-css.mjs.`);
    }
    const cssBytes = Buffer.byteLength(fs.readFileSync(path.join(dir, file), "utf8"));
    cssTotalBytes += cssBytes;
    if (cssBytes > CSS_FILE_BUDGET) {
        problems.push(`${file}: stylesheet exceeds ${CSS_FILE_BUDGET} byte budget (${cssBytes} bytes). Split or consolidate it after a usage and visual audit.`);
    }
}
if (cssTotalBytes > CSS_TOTAL_BUDGET) {
    problems.push(`styles/: total CSS exceeds ${CSS_TOTAL_BUDGET} byte budget (${cssTotalBytes} bytes). Consolidate or defer feature styles rather than growing the bundle.`);
}

// 2. Collect all defined custom properties across registered stylesheets.
const strippedCss = new Map();
const definedVars = new Set(RUNTIME_VARS);
for (const file of Object.keys(LAYERS)) {
    const css = fs.readFileSync(path.join(dir, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    strippedCss.set(file, css);
    for (const m of css.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)) {
        definedVars.add(m[1]);
    }
}

// 3. Validate each registered stylesheet.
for (const [file, layer] of Object.entries(LAYERS)) {
    const css = strippedCss.get(file);
    if (file !== "components.css") {
        for (const primitive of CANONICAL_COMPONENTS) {
            const escaped = primitive.replace(".", "\\.");
            const baseRule = new RegExp(`(^|[\\r\\n])\\s*${escaped}\\s*\\{`);
            if (baseRule.test(css)) {
                problems.push(`${file}: base rule ${primitive} must live in components.css. Keep this file limited to variants, context overrides, or state-specific styling.`);
            }
        }
    }
    const layerRe = new RegExp(`@layer ${layer}\\s*\\{`);
    const match = layerRe.exec(css);
    if (!match) {
        problems.push(`${file}: missing @layer ${layer} { }`);
    } else {
        // Ensure no rules sit outside the @layer block (prevents unlayered cascade overrides).
        const start = match.index + match[0].length;
        let depth = 1, i = start;
        while (i < css.length && depth > 0) {
            if (css[i] === "{") { depth++; }
            else if (css[i] === "}") { depth--; }
            i++;
        }
        const trailing = css.slice(i).trim();
        if (trailing.length > 0) {
            problems.push(`${file}: found CSS rules outside @layer ${layer} { }. Keep every rule inside its layer block.`);
        }
    }
    if (!COLOUR_OK.has(file)) {
        const hits = css.match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g);
        if (hits) {problems.push(`${file}: colour literal(s) ${[...new Set(hits)].join(", ")}. Use a token from tokens.css`);}
    }
    if (/box-shadow\s*:[^;]*\bcurrentColor\b/i.test(css)) {
        problems.push(`${file}: box-shadow must not use currentColor (creates unintended glow). Use --shadow-soft or --shadow-lift from tokens.css.`);
    }
    const undef = new Set();
    for (const m of css.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)) {
        if (!definedVars.has(m[1])) { undef.add(m[1]); }
    }
    if (undef.size > 0) {
        problems.push(`${file}: undefined CSS variable(s) ${[...undef].join(", ")}. Use a token from tokens.css.`);
    }
    if (!IMPORTANT_OK.has(file) && /!important/.test(css)) {problems.push(`${file}: !important is only allowed in base.css and accessibility.css`);}
}

// 4. Validate inline style="..." attributes in UI JS files.
const uiFiles = walkJs(uiDir);
for (const full of uiFiles) {
    const rel = path.relative(ROOT_DIR, full).replace(/\\/g, "/");
    const src = fs.readFileSync(full, "utf8");
    for (const m of src.matchAll(/style="([^"]*)"/g)) {
        const styleVal = m[1];
        const line = src.slice(0, m.index).split(/\r?\n/).length;
        if (FORBIDDEN_INLINE_STYLE.test(styleVal)) {
            problems.push(`${rel}:${line}: forbidden inline style (gradient, colour literal, box-shadow, or backdrop-filter). Use a class from components.css or screens.css.`);
        }
        for (const v of styleVal.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)) {
            if (!definedVars.has(v[1])) {
                problems.push(`${rel}:${line}: undefined CSS variable ${v[1]} in inline style. Use a token from tokens.css.`);
            }
        }
    }
}

const bundlePath = path.join(dir, "app.css");
if (!fs.existsSync(bundlePath)) {
    problems.push("styles/app.css: missing production bundle. Run npm run css:build.");
} else if (fs.readFileSync(bundlePath, "utf8") !== buildCssContent()) {
    problems.push("styles/app.css: stale production bundle. Run npm run css:build.");
}

// 5. Verify index.html local dev stylesheet list matches CSS_BUILD_ORDER.
const indexPath = path.join(ROOT_DIR, "index.html");
if (fs.existsSync(indexPath)) {
    const indexSrc = fs.readFileSync(indexPath, "utf8");
    const match = indexSrc.match(/isLocal\s*\?\s*\[([^\]]+)\]/);
    if (match) {
        const localNames = match[1].split(",").map(s => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
        const expectedNames = Object.keys(LAYERS).map(f => f.replace(/\.css$/, ""));
        const missing = expectedNames.filter(n => !localNames.includes(n));
        const extra = localNames.filter(n => !expectedNames.includes(n));
        if (missing.length || extra.length) {
            problems.push(`index.html: local stylesheet list is out of sync with LAYERS (missing: ${missing.join(", ") || "none"}; extra: ${extra.join(", ") || "none"}).`);
        }
    }
}

if (problems.length) {
    console.error("Stylesheet & UI template problems:\n  " + problems.join("\n  "));
    process.exit(1);
}
console.log(`stylesheets & UI templates follow the conventions (${Object.keys(LAYERS).length} CSS files, ${uiFiles.length} UI modules)`);
