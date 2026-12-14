import fs from "node:fs";
import path from "node:path";

const roots = ["js", "tests"];
const extraFiles = ["manifest.webmanifest", "index.html"];
const customTerms = process.argv.slice(2).filter(arg => !arg.startsWith("--"));
const jsonMode = process.argv.includes("--json");

const defaultTerms = [
    "grace", "mentor", "vault", "weekLetter",
    "vitality", "shield", "anchor", "shortcuts"
];
const terms = customTerms.length ? customTerms : defaultTerms;

function collectFiles() {
    const files = extraFiles.filter(f => fs.existsSync(f));
    for (const dir of roots) {
        if (!fs.existsSync(dir)) {continue;}
        for (const entry of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
            if (entry.isFile() && /\.(js|html|json|webmanifest)$/.test(entry.name)) {
                files.push(path.join(entry.parentPath || entry.path, entry.name).replaceAll("\\", "/"));
            }
        }
    }
    return files;
}

const files = collectFiles();
const results = {};

for (const term of terms) {
    const regex = new RegExp(`\\b${term}\\b`, "gi");
    const matches = [];
    for (const file of files) {
        const content = fs.readFileSync(file, "utf8");
        const count = (content.match(regex) || []).length;
        if (count > 0) {matches.push({ file, count });}
    }
    matches.sort((a, b) => b.count - a.count);
    results[term] = matches;
}

if (jsonMode) {
    console.log(JSON.stringify(results, null, 2));
} else {
    for (const [term, matches] of Object.entries(results)) {
        if (!matches.length) {
            console.log(`${term.padEnd(12)} | planned (0 matches)`);
            continue;
        }
        const src = matches.filter(m => !m.file.startsWith("tests/")).slice(0, 3);
        const tst = matches.filter(m => m.file.startsWith("tests/")).slice(0, 2);
        const fmt = list => list.map(m => `${m.file}(${m.count})`).join(", ");
        const parts = [src.length ? `src: ${fmt(src)}` : "", tst.length ? `tests: ${fmt(tst)}` : ""].filter(Boolean);
        console.log(`${term.padEnd(12)} | ${parts.join(" | ")}`);
    }
}
