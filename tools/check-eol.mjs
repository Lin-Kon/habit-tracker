// Enforces LF line endings across repository text files (matching .gitattributes).
// Used by `npm run check`.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";

const CRLF_ALLOWED_EXT = new Set([".bat", ".cmd", ".ps1"]);

function listRepoFiles() {
    const out = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
        cwd: ROOT_DIR,
        encoding: "utf8",
    });
    return out.split(/\r?\n/).filter(Boolean);
}

const files = listRepoFiles();
const problems = [];
let checked = 0;

for (const rel of files) {
    const ext = path.extname(rel).toLowerCase();
    if (CRLF_ALLOWED_EXT.has(ext)) { continue; }
    const abs = path.join(ROOT_DIR, rel);
    let buf;
    try {
        buf = fs.readFileSync(abs);
    } catch {
        continue;
    }
    if (buf.includes(0)) { continue; } // skip binary files
    checked += 1;
    if (buf.includes(13)) {
        problems.push(rel.replaceAll("\\", "/"));
    }
}

if (problems.length) {
    const preview = problems.slice(0, 20).join("\n  ");
    const more = problems.length > 20 ? `\n  ... and ${problems.length - 20} more` : "";
    console.error(`Line ending problems (expected LF per .gitattributes):\n  ${preview}${more}`);
    process.exit(1);
}

console.log(`All checked files use LF line endings (${checked} files checked)`);
