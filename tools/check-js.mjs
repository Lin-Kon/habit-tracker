// Enforces the JavaScript conventions. Used by `npm run check`.
//  - A change is finished with commit(), never with save() followed by render(). commit.js is the only place that does both.
//  - Clicks, changes and submits are handled by the action table (onAction, onChange, onInput, onSubmit), not by if-chains.
//  - Canonical goal and task due reads route through js/domain/selectors.js (no raw state.goals or t.due outside allowlist).
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";
import { walkJsFiles } from "./js-utils.mjs";

const SELECTOR_ALLOWLIST = new Set([
    "js/domain/selectors.js",
    // Restores cloud backup snapshots whose top-level payload key is `goals`.
    "js/application/account-auth-commands.js",
    // Imported by state.js (cannot import selectors.js without a cycle); reads settings.goals first.
    "js/domain/account-rules.js",
]);

const stripComments = src => src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");

const dir = path.join(ROOT_DIR, "js");
const files = walkJsFiles(dir).filter(f => path.basename(f) !== "commit.js");
const problems = [];
for (const file of files) {
    const rel = path.relative(ROOT_DIR, file).replaceAll("\\", "/");
    const src = fs.readFileSync(file, "utf8");
    const pairs = src.match(/\bsave\(\);\s*render\(\);/g);
    if (pairs) {problems.push(`${rel}: ${pairs.length} save() then render() pair(s). Use commit()`);}
    // click branches are retired: they must not come back
    const clicks = src.match(/\bif \(\s*D\.\w+|\bif \(b\.hasAttribute\(/g);
    if (clicks) {problems.push(`${rel}: ${clicks.length} click branch(es). Register an action with onAction()`);}
    // changes and submits are handled by the action table too
    const changes = src.match(/\bif \(\s*(i|e\.target)\.(dataset|id)\b/g);
    if (changes) {problems.push(`${rel}: ${changes.length} change branch(es). Register with onChange(), onInput() or onSubmit()`);}
    if (!SELECTOR_ALLOWLIST.has(rel)) {
        const code = stripComments(src);
        const rawGoals = code.match(/(?<!settings\??\.)\b(?:state|safeState|appState|srcState|s)\??\.goals\b/g);
        if (rawGoals) {problems.push(`${rel}: ${rawGoals.length} raw *.goals read(s). Use selectGoals() / selectActiveGoals() from #domain/selectors.js`);}
        const rawTaskDue = code.match(/\b(?:t|task)\??\.due\b/g);
        if (rawTaskDue) {problems.push(`${rel}: ${rawTaskDue.length} raw task .due read(s). Use taskDueDate() from #domain/selectors.js`);}
    }
}
if (problems.length) {
    console.error("JavaScript convention problems:\n  " + problems.join("\n  "));
    process.exit(1);
}
console.log(`JavaScript follows the conventions (${files.length} files checked)`);
