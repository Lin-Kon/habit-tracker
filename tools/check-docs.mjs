#!/usr/bin/env node
/* Validates managed documentation and reports product-deliverable status.
   The registry is intentionally a small YAML subset; no dependency is needed. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const docsDir = path.join(root, "docs");
const registryPath = path.join(docsDir, "roadmap", "features.yml");
const errors = [];
const docsOnly = process.argv.includes("--docs-only");

function markdownFiles(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(dir, entry.name);
        return entry.isDirectory() ? markdownFiles(file) : entry.isFile() && entry.name.endsWith(".md") ? [file] : [];
    });
}

function scalar(raw) {
    const value = raw.trim();
    if (value.startsWith("[") && value.endsWith("]")) {
        const inner = value.slice(1, -1).trim();
        return inner ? inner.split(",").map(item => item.trim().replace(/^['"]|['"]$/g, "")) : [];
    }
    if (value === "true") {return true;}
    if (value === "false") {return false;}
    if (/^\d+$/.test(value)) {return Number(value);}
    return value.replace(/^['"]|['"]$/g, "");
}

function frontmatter(file) {
    const content = fs.readFileSync(file, "utf8");
    const lines = content.split(/\r?\n/);
    if (lines[0] !== "---") {return { content, data: null };}
    const end = lines.indexOf("---", 1);
    if (end < 0) {
        errors.push(`${path.relative(root, file)}: unclosed frontmatter`);
        return { content, data: {} };
    }
    const data = {};
    for (const line of lines.slice(1, end)) {
        const match = line.match(/^([a-z_]+):\s*(.*)$/);
        if (!match) {
            errors.push(`${path.relative(root, file)}: invalid frontmatter line: ${line}`);
            continue;
        }
        data[match[1]] = scalar(match[2]);
    }
    return { content: lines.slice(end + 1).join("\n"), data };
}

function validateDocuments() {
    const ids = new Map();
    const authorities = new Map();
    const files = markdownFiles(docsDir);
    const required = ["id", "title", "purpose", "type", "status", "owner", "audience", "authoritative_for", "source_of_truth"];
    const types = new Set(["standard", "specification", "tutorial", "how-to", "reference", "explanation", "adr", "working", "review"]);
    const statuses = new Set(["active", "draft", "working", "superseded", "archived", "generated"]);
    const audiences = new Set(["user", "developer", "agent", "maintainer"]);

    for (const file of files) {
        const rel = path.relative(root, file);
        const { content, data } = frontmatter(file);
        if (!data) {
            errors.push(`${rel}: managed Markdown needs YAML frontmatter`);
            continue;
        }
        for (const field of required) {if (data[field] === undefined || data[field] === "") {errors.push(`${rel}: missing ${field}`);}}
        if (typeof data.id === "string") {
            if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.id)) {errors.push(`${rel}: invalid id '${data.id}'`);}
            if (ids.has(data.id)) {errors.push(`${rel}: duplicate id '${data.id}' also used by ${ids.get(data.id)}`);}
            ids.set(data.id, rel);
        }
        if (!types.has(data.type)) {errors.push(`${rel}: invalid type '${data.type}'`);}
        if (!statuses.has(data.status)) {errors.push(`${rel}: invalid status '${data.status}'`);}
        if (!Array.isArray(data.audience) || !data.audience.length || data.audience.some(value => !audiences.has(value))) {errors.push(`${rel}: audience must be a non-empty list of approved audiences`);}
        if (!Array.isArray(data.authoritative_for)) {errors.push(`${rel}: authoritative_for must be a list`);}
        if (data.source_of_truth === true && data.status === "active") {
            if (!Array.isArray(data.authoritative_for) || !data.authoritative_for.length) {errors.push(`${rel}: active source of truth needs authoritative_for topics`);}
            for (const topic of data.authoritative_for || []) {
                if (authorities.has(topic)) {errors.push(`${rel}: topic '${topic}' also owned by ${authorities.get(topic)}`);}
                authorities.set(topic, rel);
            }
        }
        if (data.type === "working" || data.status === "working") {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(data.created || "")) {errors.push(`${rel}: working doc needs created: YYYY-MM-DD`);}
            if (!data.expires && !data.completion_condition) {errors.push(`${rel}: working doc needs expires or completion_condition`);}
            if (data.expires && Date.parse(`${data.expires}T00:00:00Z`) < Date.now()) {errors.push(`${rel}: working doc expired on ${data.expires}`);}
        }
        if (["superseded", "archived"].includes(data.status) && !data.replacement) {errors.push(`${rel}: ${data.status} doc must name replacement or 'none'`);}
        if (data.status === "generated" && !data.generated_from && !data.generator) {errors.push(`${rel}: generated doc needs generated_from or generator`);}

        for (const match of content.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
            const target = match[1].split("#")[0].split("?")[0];
            if (!target || /^(?:https?:|mailto:|#)/i.test(match[1])) {continue;}
            const resolved = path.resolve(path.dirname(file), decodeURIComponent(target));
            if (!fs.existsSync(resolved)) {errors.push(`${rel}: broken link '${match[1]}'`);}
        }
    }
}

function parseRegistry() {
    const lines = fs.readFileSync(registryPath, "utf8").split(/\r?\n/);
    const registry = { features: [], deliverables: [] };
    let section = null;
    let current = null;
    for (const line of lines) {
        if (!line.trim() || line.trim().startsWith("#")) {continue;}
        const top = line.match(/^([a-z_]+):\s*(.*)$/);
        if (top) {
            if (["features", "deliverables"].includes(top[1]) && !top[2]) {
                section = top[1];
                current = null;
                continue;
            }
            section = null;
            registry[top[1]] = scalar(top[2]);
            continue;
        }
        const start = line.match(/^ {2}- id:\s*(.+)$/);
        if (start) {
            if (!section) {
                errors.push(`features.yml: entry outside features or deliverables section: '${line}'`);
                current = null;
                continue;
            }
            current = { id: scalar(start[1]) };
            registry[section].push(current);
            continue;
        }
        const property = line.match(/^ {4}([a-z_]+):\s*(.*)$/);
        if (property && current) {current[property[1]] = scalar(property[2]);}
        else {errors.push(`features.yml: unsupported registry syntax '${line}'`);}
    }
    return registry;
}

function validateRegistry() {
    const registry = parseRegistry();
    if (registry.version !== 1) {errors.push("features.yml: version must be 1");}
    if (!registry.features.length) {errors.push("features.yml: add at least one reusable feature");}
    if (!registry.deliverables.length) {errors.push("features.yml: add at least one deliverable");}
    const featureIds = new Set();
    const deliverableIds = new Set();
    const deliverableOwners = new Map();
    const deliverableById = new Map();
    const maturity = new Set(["current", "foundation", "planned", "exploratory"]);
    const audiences = new Set(["direction_set", "self_discovery", "all_users", "direction", "discovery", "shared"]);
    const systems = new Set(["direction", "execution", "understanding", "intelligence", "adaptation", "shared"]);
    for (const feature of registry.features) {
        const label = `features.yml ${feature.id || "(missing feature id)"}`;
        if (!feature.id || featureIds.has(feature.id)) {errors.push(`${label}: missing or duplicate feature id`);}
        featureIds.add(feature.id);
        for (const field of ["title", "group", "purpose"]) {if (typeof feature[field] !== "string" || !feature[field]) {errors.push(`${label}: ${field} is required`);}}
        if (!maturity.has(feature.maturity)) {errors.push(`${label}: invalid maturity '${feature.maturity}'`);}
        for (const field of ["audiences", "systems", "applies_to", "deliverables", "evidence"]) {if (!Array.isArray(feature[field])) {errors.push(`${label}: ${field} must be an inline list`);}}
        if (Array.isArray(feature.audiences) && (!feature.audiences.length || feature.audiences.some(a => !audiences.has(a)))) {errors.push(`${label}: invalid audiences`);}
        if (Array.isArray(feature.systems) && (!feature.systems.length || feature.systems.some(v => !systems.has(v)))) {errors.push(`${label}: invalid product systems`);}
        if (!feature.spec) {errors.push(`${label}: spec link is required`);}
        else if (!fs.existsSync(path.resolve(path.dirname(registryPath), feature.spec.split("#")[0]))) {errors.push(`${label}: missing spec '${feature.spec}'`);}
        if (!docsOnly && Array.isArray(feature.evidence)) {for (const evidence of feature.evidence) {
            if (!fs.existsSync(path.resolve(root, evidence))) {errors.push(`${label}: missing evidence path '${evidence}'`);}
        }}
    }
    const statuses = new Set(["implemented", "foundation", "in_progress", "planned", "exploratory", "blocked", "deferred"]);
    const accepted = new Set(["implemented", "foundation", "in_progress", "planned", "blocked"]);
    for (const item of registry.deliverables) {
        const label = `features.yml ${item.id || "(missing id)"}`;
        if (!item.id || deliverableIds.has(item.id) || featureIds.has(item.id)) {errors.push(`${label}: missing or duplicate id`);}
        deliverableIds.add(item.id);
        deliverableById.set(item.id, item);
        for (const field of ["title", "system"]) {if (typeof item[field] !== "string" || !item[field]) {errors.push(`${label}: ${field} is required`);}}
        if (!statuses.has(item.status)) {errors.push(`${label}: invalid status '${item.status}'`);}
        for (const field of ["audience", "acceptance", "evidence"]) {if (!Array.isArray(item[field])) {errors.push(`${label}: ${field} must be an inline list`);}}
        if (Array.isArray(item.acceptance) && !item.acceptance.length) {errors.push(`${label}: add acceptance criteria`);}
        if (item.status === "implemented" && (!Array.isArray(item.evidence) || !item.evidence.length)) {errors.push(`${label}: implemented deliverable needs evidence paths`);}
        if (item.status === "in_progress" && !item.issue) {errors.push(`${label}: in_progress deliverable needs a GitHub issue`);}
        if (Array.isArray(item.audience) && (!item.audience.length || item.audience.some(a => !audiences.has(a)))) {errors.push(`${label}: invalid audience`);}
        if (item.spec) {
            const specPath = path.resolve(path.dirname(registryPath), item.spec);
            if (!fs.existsSync(specPath)) {errors.push(`${label}: missing spec '${item.spec}'`);}
        }
        if (!docsOnly && Array.isArray(item.evidence)) {for (const evidence of item.evidence) {
            if (!fs.existsSync(path.resolve(root, evidence))) {errors.push(`${label}: missing evidence path '${evidence}'`);}
        }}
    }
    for (const feature of registry.features) {for (const id of feature.deliverables || []) {
        if (!deliverableIds.has(id)) {errors.push(`features.yml ${feature.id}: unknown deliverable '${id}'`);}
        if (deliverableOwners.has(id)) {errors.push(`features.yml ${id}: owned by both ${deliverableOwners.get(id)} and ${feature.id}`);}
        deliverableOwners.set(id, feature.id);
    }}
    for (const id of deliverableIds) {if (!deliverableOwners.has(id)) {errors.push(`features.yml ${id}: deliverable has no owning feature`);}}
    const visiting = new Set();
    const visited = new Set();
    function visit(id) {
        if (visiting.has(id)) {
            errors.push(`features.yml ${id}: dependency cycle detected`);
            return;
        }
        if (visited.has(id)) {return;}
        visiting.add(id);
        const item = deliverableById.get(id);
        for (const dependency of item?.depends_on || []) {
            if (!deliverableIds.has(dependency)) {errors.push(`features.yml ${id}: unknown dependency '${dependency}'`);}
            else {visit(dependency);}
        }
        visiting.delete(id);
        visited.add(id);
    }
    for (const id of deliverableIds) {visit(id);}
    const included = registry.deliverables.filter(item => accepted.has(item.status));
    const implemented = included.filter(item => item.status === "implemented").length;
    const pct = included.length ? Math.round(implemented * 100 / included.length) : 0;
    console.log(`Feature progress: ${implemented}/${included.length} scoped deliverables implemented (${pct}%).`);
    const maturities = ["current", "foundation", "planned", "exploratory"];
    console.log(`Reusable feature catalog: ${registry.features.length} capabilities.`);
    for (const value of maturities) {
        const count = registry.features.filter(feature => feature.maturity === value).length;
        if (count) {console.log(`  maturity ${value}: ${count}`);}
    }
    for (const status of statuses) {
        const count = registry.deliverables.filter(item => item.status === status).length;
        if (count) {console.log(`  ${status}: ${count}`);}
    }
    console.log(`  total tracked: ${registry.deliverables.length}`);
}

validateDocuments();
validateRegistry();
if (errors.length) {
    console.error(`Documentation check failed (${errors.length} issue${errors.length === 1 ? "" : "s"}):`);
    for (const error of errors) {console.error(`- ${error}`);}
    process.exitCode = 1;
} else {
    console.log(`Documentation check passed: ${markdownFiles(docsDir).length} managed Markdown files, metadata and local links valid.`);
}
