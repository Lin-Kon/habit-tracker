// Builds the production CSS bundle in the declared cascade-layer order.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT_DIR } from "./shell-list.mjs";

export const CSS_BUILD_ORDER = [
    "tokens.css",
    "base.css",
    "layout.css",
    "components.css",
    "habits.css",
    "management.css",
    "overlays.css",
    "chat.css",
    "coach.css",
    "brain.css",
    "screens.css",
    "accessibility.css",
];

export function buildCssContent() {
    const stylesDir = path.join(ROOT_DIR, "styles");
    return CSS_BUILD_ORDER.map((file) => {
        const source = fs.readFileSync(path.join(stylesDir, file), "utf8");
        return source
            .replace(/\/\*[\s\S]*?\*\//g, "")
            .replace(/\s+/g, " ")
            .replace(/\s*([{}:;,])\s*/g, "$1")
            .replace(/;}/g, "}")
            .trim();
    }).join("\n") + "\n";
}

export function buildCssBundle() {
    const css = buildCssContent();
    fs.writeFileSync(path.join(ROOT_DIR, "styles", "app.css"), css);
    return css;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
    const bundle = buildCssBundle();
    console.log(`styles/app.css written: ${Buffer.byteLength(bundle)} bytes`);
}
