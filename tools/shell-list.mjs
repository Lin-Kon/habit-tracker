// The list of files the app needs offline. Shared by build-sw.mjs and check-sw.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const listFiles = dir => {
    const full = path.join(ROOT, dir);
    return fs.existsSync(full) ? fs.readdirSync(full).filter(f => /\.(js|css)$/.test(f)).map(f => `./${dir}/${f}`) : [];
};
const ROOT_ASSETS = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-180.png"];

const pluginDirs = () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    return Object.keys(pkg.dependencies || {}).flatMap(dep => listFiles(`node_modules/${dep}/src`));
};

export const shellList = () => [...ROOT_ASSETS, ...listFiles("styles"), ...listFiles("js"), ...pluginDirs()];
export const ROOT_DIR = ROOT;
