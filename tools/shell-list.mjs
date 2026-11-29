// The list of files the app needs offline. Shared by build-sw.mjs and check-sw.mjs.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const listFiles = dir => fs.readdirSync(path.join(ROOT, dir)).filter(f => /\.(js|css)$/.test(f)).map(f => `./${dir}/${f}`);
const ROOT_ASSETS = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-180.png"];

export const shellList = () => [...ROOT_ASSETS, ...listFiles("styles"), ...listFiles("js")];
export const ROOT_DIR = ROOT;
