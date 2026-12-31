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
    "components-widgets.css",
    "components-toolbar.css",
    "components-plan.css",
    "components-garden.css",
    "components-garden-scene.css",
    "habits.css",
    "management.css",
    "overlays.css",
    "chat.css",
    "chat-thread.css",
    "chat-composer.css",
    "coach.css",
    "brain.css",
    "timer.css",
    "screens.css",
    "routine.css",
    "accessibility.css",
];

export function minifyCss(source) {
    let out = "";
    let i = 0;
    let quote = null;
    let pendingSpace = false;
    const len = source.length;
    const NO_SPACE_BEFORE = new Set(["{", "}", ";", ","]);
    const NO_SPACE_AFTER = new Set(["{", "}", ";", ",", ":"]);

    while (i < len) {
        const ch = source[i];
        const next = source[i + 1];

        if (quote) {
            out += ch;
            if (ch === "\\" && i + 1 < len) {
                out += source[i + 1];
                i += 2;
                continue;
            }
            if (ch === quote) { quote = null; }
            i += 1;
            continue;
        }

        if (ch === "/" && next === "*") {
            i += 2;
            while (i < len && !(source[i] === "*" && source[i + 1] === "/")) { i += 1; }
            i += 2;
            pendingSpace = out.length > 0;
            continue;
        }

        if (ch === '"' || ch === "'") {
            if (pendingSpace && out.length > 0 && !NO_SPACE_AFTER.has(out[out.length - 1])) {
                out += " ";
            }
            pendingSpace = false;
            quote = ch;
            out += ch;
            i += 1;
            continue;
        }

        if (/\s/.test(ch)) {
            pendingSpace = out.length > 0;
            i += 1;
            continue;
        }

        if (ch === "}" && out.endsWith(";")) {
            out = out.slice(0, -1);
        }

        // Preserve space before ":" so descendant pseudo-selectors like "a :hover" keep their meaning.
        if (pendingSpace && out.length > 0 && !NO_SPACE_BEFORE.has(ch) && !NO_SPACE_AFTER.has(out[out.length - 1])) {
            out += " ";
        }
        pendingSpace = false;
        out += ch;
        i += 1;
    }

    return out.trim();
}

export function buildCssContent() {
    const stylesDir = path.join(ROOT_DIR, "styles");
    return CSS_BUILD_ORDER.map((file) => {
        const source = fs.readFileSync(path.join(stylesDir, file), "utf8");
        return minifyCss(source);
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
