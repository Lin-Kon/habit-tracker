// Enforces the stylesheet conventions. Used by `npm run check`.
//  - Colours (hex, rgb, hsl) are defined only in tokens.css and accessibility.css. Everything else uses a variable.
//  - !important is only used in base.css (the hidden attribute) and accessibility.css (reduced motion).
//  - Each file wraps its rules in its own @layer, so the cascade order is explicit.
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";

const dir = path.join(ROOT_DIR, "styles");
const LAYERS = {
    "tokens.css": "tokens",
    "base.css": "base",
    "layout.css": "layout",
    "components.css": "components",
    "habits.css": "components",
    "management.css": "components",
    "overlays.css": "components",
    "coach.css": "components",
    "screens.css": "screens",
    "accessibility.css": "accessibility"
};
const COLOUR_OK = new Set(["tokens.css", "accessibility.css"]);
const IMPORTANT_OK = new Set(["base.css", "accessibility.css"]);
const problems = [];

for (const [file, layer] of Object.entries(LAYERS)) {
    const css = fs.readFileSync(path.join(dir, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    if (!new RegExp(`@layer ${layer}\\s*\\{`).test(css)) {problems.push(`${file}: missing @layer ${layer} { }`);}
    if (!COLOUR_OK.has(file)) {
        const hits = css.match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g);
        if (hits) {problems.push(`${file}: colour literal(s) ${[...new Set(hits)].join(", ")}. Use a token from tokens.css`);}
    }
    if (!IMPORTANT_OK.has(file) && /!important/.test(css)) {problems.push(`${file}: !important is only allowed in base.css and accessibility.css`);}
}

if (problems.length) {
    console.error("Stylesheet convention problems:\n  " + problems.join("\n  "));
    process.exit(1);
}
console.log(`stylesheets follow the conventions (${Object.keys(LAYERS).length} files, one layer each)`);
