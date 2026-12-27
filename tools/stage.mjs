import fs from "node:fs";
import path from "node:path";

const outDir = process.argv[2] || "_site";
const assets = [
    "index.html",
    "sw.js",
    "manifest.webmanifest",
    "icon.svg",
    "icon-180.png",
    "js",
    "styles",
    "vendor",
    "assets",
    "packs"
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
for (const item of assets) {
    if (fs.existsSync(item)) {
        fs.cpSync(item, path.join(outDir, item), { recursive: true });
    }
}
console.log(`Staged ${assets.length} production paths into ${outDir}/`);
