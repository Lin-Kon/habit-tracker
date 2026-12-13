// Enforces the JavaScript conventions. Used by `npm run check`.
//  - A change is finished with commit(), never with save() followed by render(). commit.js is the only place that does both.
//  - Clicks, changes and submits are handled by the action table (onAction, onChange, onInput, onSubmit), not by if-chains.
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";

const dir = path.join(ROOT_DIR, "js");
const problems = [];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".js") && f !== "commit.js")) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    const pairs = src.match(/\bsave\(\);\s*render\(\);/g);
    if (pairs) {problems.push(`${f}: ${pairs.length} save() then render() pair(s). Use commit()`);}
    // click branches are retired: they must not come back
    const clicks = src.match(/\bif \(\s*D\.\w+|\bif \(b\.hasAttribute\(/g);
    if (clicks) {problems.push(`${f}: ${clicks.length} click branch(es). Register an action with onAction()`);}
    // changes and submits are handled by the action table too
    const changes = src.match(/\bif \(\s*(i|e\.target)\.(dataset|id)\b/g);
    if (changes) {problems.push(`${f}: ${changes.length} change branch(es). Register with onChange(), onInput() or onSubmit()`);}
}
if (problems.length) {
    console.error("JavaScript convention problems:\n  " + problems.join("\n  "));
    process.exit(1);
}
console.log("JavaScript follows the conventions");
