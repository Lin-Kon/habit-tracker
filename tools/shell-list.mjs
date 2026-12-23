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

export function shellList() {
    const rootAssets = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-180.png"];
    const appCss = path.join(ROOT_DIR, "styles", "app.css");
    const styles = fs.existsSync(appCss)
        ? ["./styles/app.css"]
        : walkFiles(path.join(ROOT_DIR, "styles"), ".css");
    const js = walkFiles(path.join(ROOT_DIR, "js"), ".js");
    const vendor = walkFiles(path.join(ROOT_DIR, "vendor"), ".js");
    const pets = walkFiles(path.join(ROOT_DIR, "assets", "pets"), ".svg");
    return [...rootAssets, ...styles, ...js, ...vendor, ...pets];
}
