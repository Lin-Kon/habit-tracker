#!/usr/bin/env node
/* Validates managed documentation and reports product-deliverable status.
   The registry is intentionally a small YAML subset; no dependency is needed. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const docsDir = path.join(root, "docs");
const errors = [];
const warnings = [];
const args = process.argv.slice(2);
const knownFlags = new Set(["--docs-only", "--fix-evidence", "--strict-evidence", "--json", "--markdown", "--write-markdown", "--help", "-h"]);
const docsOnly = args.includes("--docs-only");
const fixEvidenceFlag = args.includes("--fix-evidence");
const strictEvidence = args.includes("--strict-evidence");
const jsonMode = args.includes("--json");
const markdownMode = args.includes("--markdown");
const writeMarkdown = args.includes("--write-markdown");
const catalogDir = path.join(docsDir, "roadmap", "catalog");

const CHAT_LEFTOVER_PATTERNS = [
    /^\s*If you want,\s*I can:/im,
    /^\s*Just say where you want to start\./im
];

const NARRATIVE_ID_PATTERN = /`((?:mentor|journey|dark|vignette|scenario|onboard):[a-z0-9-]+)`/g;
const seenNarrativeIds = new Map();

export function stripCodeBlocks(content) {
    return content
        .replace(/```[\s\S]*?```/g, "")
        .replace(/`[^`\n]+`/g, "");
}

export function checkNarrativeHygiene(filePath, content, errorList, seenIds = seenNarrativeIds) {
    for (const pattern of CHAT_LEFTOVER_PATTERNS) {
        if (pattern.test(content)) {
            errorList.push(`${filePath}: leftover chat prompt text matches ${pattern}`);
        }
    }

    const normalized = filePath.replace(/\\/g, "/");
    if (!normalized.includes("docs/narrative/")) {
        return;
    }

    // Ignore fenced code blocks so documentation examples do not collide with live IDs
    const withoutFences = content.replace(/```[\s\S]*?```/g, "");
    for (const match of withoutFences.matchAll(NARRATIVE_ID_PATTERN)) {
        const id = match[1];
        const prev = seenIds.get(id);
        if (prev) {
            errorList.push(`${filePath}: duplicate narrative ID "${id}" (already defined in ${prev})`);
        } else {
            seenIds.set(id, filePath);
        }
    }
}

function buildNarrativeMarkdown() {
    const prefixes = ["mentor", "journey", "dark", "vignette", "scenario", "onboard"];
    const byFile = new Map();
    for (const [id, filePath] of seenNarrativeIds) {
        const rel = filePath.replaceAll("\\", "/");
        if (!byFile.has(rel)) {byFile.set(rel, []);}
        byFile.get(rel).push(id);
    }
    const lines = [
        "<!-- GENERATED:NARRATIVE-SUMMARY:START -->",
        "<!-- generator: tools/check-docs.mjs — Do not edit manually (DOC-007) -->",
        "",
        `Tracked narrative entries: **${seenNarrativeIds.size}** across **${byFile.size}** files.`,
        "",
        "| File | Total | Breakdown |",
        "|---|---:|---|"
    ];
    for (const [rel, ids] of [...byFile.entries()].sort()) {
        const name = path.basename(rel);
        const parts = prefixes
            .map(p => [p, ids.filter(id => id.startsWith(`${p}:`)).length])
            .filter(([, count]) => count > 0)
            .map(([p, count]) => `${p}: ${count}`);
        lines.push(`| [${name}](${name}) | ${ids.length} | ${parts.join(", ")} |`);
    }
    lines.push("", "<!-- GENERATED:NARRATIVE-SUMMARY:END -->");
    return lines.join("\n");
}

function syncNarrativeSummary() {
    const enginePath = path.join(docsDir, "narrative", "engine.md");
    if (!fs.existsSync(enginePath)) {return;}
    const current = fs.readFileSync(enginePath, "utf8");
    const markerPattern = /<!-- GENERATED:NARRATIVE-SUMMARY:START -->[\s\S]*?<!-- GENERATED:NARRATIVE-SUMMARY:END -->/;
    const match = current.match(markerPattern);
    if (!match) {
        errors.push("docs/narrative/engine.md: missing GENERATED:NARRATIVE-SUMMARY markers");
        return;
    }
    const generated = buildNarrativeMarkdown();
    if (writeMarkdown) {
        fs.writeFileSync(enginePath, current.replace(markerPattern, generated), "utf8");
        if (!jsonMode && !markdownMode) {
            console.log("Updated docs/narrative/engine.md summary table.");
        }
    } else if (!jsonMode && !markdownMode && match[0].replaceAll("\r\n", "\n") !== generated) {
        errors.push("docs/narrative/engine.md: generated summary is stale; run 'node tools/check-docs.mjs --write-markdown'");
    }
}

function markdownFiles(dir) {
    if (!fs.existsSync(dir)) {return [];}
    return fs.readdirSync(dir, { withFileTypes: true })
        .sort((a, b) => a.name.localeCompare(b.name))
        .flatMap(entry => {
            const file = path.join(dir, entry.name);
            return entry.isDirectory() ? markdownFiles(file) : entry.isFile() && entry.name.endsWith(".md") ? [file] : [];
        });
}

function splitInlineArray(inner) {
    const items = [];
    let current = "";
    let quote = null;
    for (let i = 0; i < inner.length; i += 1) {
        const ch = inner[i];
        if (quote) {
            if (ch === quote && inner[i - 1] !== "\\") {quote = null;}
            current += ch;
        } else if (ch === "\"" || ch === "'") {
            quote = ch;
            current += ch;
        } else if (ch === ",") {
            items.push(current);
            current = "";
        } else {
            current += ch;
        }
    }
    if (current.length) {items.push(current);}
    return items;
}

export function scalar(raw) {
    const value = raw.trim();
    if (value.startsWith("[") && value.endsWith("]")) {
        const inner = value.slice(1, -1).trim();
        return inner ? splitInlineArray(inner).map(item => item.trim().replace(/^['"]|['"]$/g, "")) : [];
    }
    if (value === "true") {return true;}
    if (value === "false") {return false;}
    if (/^\d+$/.test(value)) {return Number(value);}
    return value.replace(/^['"]|['"]$/g, "");
}

export function slugifyHeading(text) {
    return text
        .replace(/`([^`]*)`/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
}

export function extractHeadingSlugs(markdown) {
    const slugs = new Set();
    const counts = new Map();
    const withoutFences = markdown.replace(/```[\s\S]*?```/g, "");
    for (const line of withoutFences.split(/\r?\n/)) {
        const match = line.match(/^#{1,6}\s+(.+?)\s*#*$/);
        if (!match) {continue;}
        const base = slugifyHeading(match[1]);
        if (!base) {continue;}
        const count = counts.get(base) || 0;
        counts.set(base, count + 1);
        slugs.add(count === 0 ? base : `${base}-${count}`);
    }
    return slugs;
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
        if (Object.hasOwn(data, match[1])) {
            errors.push(`${path.relative(root, file)}: duplicate frontmatter key '${match[1]}'`);
            continue;
        }
        data[match[1]] = scalar(match[2]);
    }
    return { content: lines.slice(end + 1).join("\n"), data };
}

function indexJsFiles(dir = path.join(root, "js"), map = new Map()) {
    if (!fs.existsSync(dir)) {return map;}
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            indexJsFiles(full, map);
        } else if (entry.isFile() && entry.name.endsWith(".js")) {
            const rel = path.relative(root, full).replaceAll("\\", "/");
            const list = map.get(entry.name) || [];
            list.push(rel);
            map.set(entry.name, list);
        }
    }
    return map;
}

const jsFileIndex = indexJsFiles();
const movedEvidence = new Map();

function checkEvidencePath(label, evidence) {
    if (fs.existsSync(path.resolve(root, evidence))) {return;}

    if (evidence.startsWith("js/") && evidence.endsWith(".js")) {
        const matches = jsFileIndex.get(path.basename(evidence)) || [];
        if (matches.length === 1) {
            movedEvidence.set(evidence, matches[0]);
            if (!fixEvidenceFlag) {
                const msg = `${label}: moved evidence '${evidence}' -> '${matches[0]}' (run with --fix-evidence)`;
                if (strictEvidence) {errors.push(msg);}
                else {warnings.push(msg);}
            }
            return;
        }
        if (matches.length > 1) {
            errors.push(`${label}: ambiguous moved evidence '${evidence}' (matches ${matches.join(", ")})`);
            return;
        }
    }
    errors.push(`${label}: missing evidence path '${evidence}'`);
}

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function fixMovedEvidence(files) {
    if (!movedEvidence.size) {return;}
    for (const filePath of files) {
        const original = fs.readFileSync(filePath, "utf8");
        let updated = original;
        for (const [oldPath, newPath] of movedEvidence) {
            const bounded = new RegExp(`(^|[\\s'"\\[,])(${escapeRegExp(oldPath)})(?=[\\s'"\\],]|$)`, "gm");
            updated = updated.replace(bounded, (_, prefix) => `${prefix}${newPath}`);
        }
        if (updated !== original) {
            fs.writeFileSync(filePath, updated, "utf8");
            console.log(`Updated moved evidence paths in ${path.relative(root, filePath).replaceAll("\\", "/")}`);
        }
    }
}

export function validateWorkingDocExpiry(expires, now = Date.now()) {
    if (typeof expires !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(expires)) {
        return `invalid expires date '${expires}' (expected YYYY-MM-DD)`;
    }
    const endOfDay = Date.parse(`${expires}T23:59:59.999Z`);
    if (Number.isNaN(endOfDay)) {
        return `invalid expires date '${expires}'`;
    }
    const [y, m, d] = expires.split("-").map(Number);
    const check = new Date(Date.UTC(y, m - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== m || check.getUTCDate() !== d) {
        return `invalid expires date '${expires}'`;
    }
    if (endOfDay < now) {
        return `working doc expired on ${expires}`;
    }
    return null;
}

function countTableColumns(line) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) {return null;}
    let inCode = false;
    let count = 0;
    for (let i = 1; i < trimmed.length - 1; i += 1) {
        const ch = trimmed[i];
        if (ch === "`" && trimmed[i - 1] !== "\\") {
            inCode = !inCode;
        } else if (ch === "|" && !inCode && trimmed[i - 1] !== "\\") {
            count += 1;
        }
    }
    if (trimmed.length >= 2) {count += 1;}
    return count;
}

function checkMarkdownTables(rel, content) {
    const lines = content.split(/\r?\n/);
    let inFence = false;
    let tableCols = null;
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        if (/^\s*```/.test(line)) {
            inFence = !inFence;
            tableCols = null;
            continue;
        }
        if (inFence) {continue;}
        const cols = countTableColumns(line);
        if (cols === null) {
            tableCols = null;
            continue;
        }
        if (tableCols === null) {
            const nextCols = i + 1 < lines.length ? countTableColumns(lines[i + 1]) : null;
            if (nextCols !== null && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
                tableCols = cols;
            }
        } else if (cols !== tableCols) {
            errors.push(`${rel}:${i + 1}: markdown table row has ${cols} column(s), expected ${tableCols}`);
        }
    }
}

function checkStaleFlatJsPaths(rel, content) {
    const normalized = rel.replaceAll("\\", "/");
    if (normalized.includes("docs/archive/") || normalized.includes("docs/adr/") || normalized.includes("docs/history/snapshots/")) {return;}
    const withoutFences = content.replace(/```[\s\S]*?```/g, "");
    const seen = new Set();
    for (const match of withoutFences.matchAll(/\bjs\/([a-z0-9-]+\.js)\b/g)) {
        const relPath = `js/${match[1]}`;
        if (seen.has(relPath)) {continue;}
        seen.add(relPath);
        if (fs.existsSync(path.resolve(root, relPath))) {continue;}
        const moved = jsFileIndex.get(match[1]);
        if (moved && moved.length) {
            errors.push(`${rel}: stale flat path '${relPath}' (use ${moved.join(" or ")})`);
        }
    }
}

function validateDocuments() {
    const ids = new Map();
    const authorities = new Map();
    const files = markdownFiles(docsDir);
    const docsReadmePath = path.join(docsDir, "README.md");
    const docsReadmeContent = fs.existsSync(docsReadmePath) ? fs.readFileSync(docsReadmePath, "utf8") : "";
    const required = ["id", "title", "purpose", "type", "status", "owner", "audience", "authoritative_for", "source_of_truth"];
    const types = new Set(["standard", "specification", "tutorial", "how-to", "reference", "explanation", "adr", "working", "review"]);
    const statuses = new Set(["active", "draft", "working", "superseded", "archived", "generated"]);
    const audiences = new Set(["user", "developer", "agent", "maintainer"]);
    seenNarrativeIds.clear();

    for (const file of files) {
        const rel = path.relative(root, file);
        const { content, data } = frontmatter(file);
        if (!data) {
            errors.push(`${rel}: managed Markdown needs YAML frontmatter`);
            continue;
        }
        checkNarrativeHygiene(rel, content, errors);
        checkMarkdownTables(rel, content);
        if (!docsOnly) {checkStaleFlatJsPaths(rel, content);}
        const relFromDocs = path.relative(docsDir, file).replaceAll("\\", "/");
        if (relFromDocs !== "README.md" && !relFromDocs.startsWith("archive/") && ["active", "draft", "working"].includes(data.status)) {
            if (docsReadmeContent && !docsReadmeContent.includes(relFromDocs)) {
                errors.push(`${rel}: active/draft/working doc is not linked in docs/README.md`);
            }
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
            if (data.expires) {
                const expiryError = validateWorkingDocExpiry(data.expires);
                if (expiryError) {errors.push(`${rel}: ${expiryError}`);}
            }
        }
        if (["superseded", "archived"].includes(data.status) && !data.replacement) {errors.push(`${rel}: ${data.status} doc must name replacement or 'none'`);}
        if (data.status === "generated" && !data.generated_from && !data.generator) {errors.push(`${rel}: generated doc needs generated_from or generator`);}

        const linkableContent = stripCodeBlocks(content);
        const headingCache = new Map();
        const getSlugs = (mdPath) => {
            if (!headingCache.has(mdPath)) {
                headingCache.set(mdPath, extractHeadingSlugs(fs.readFileSync(mdPath, "utf8")));
            }
            return headingCache.get(mdPath);
        };
        for (const match of linkableContent.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
            const rawLink = match[1];
            if (/^(?:https?:|mailto:)/i.test(rawLink)) {continue;}
            const [pathPart, fragmentPart] = rawLink.split("#");
            const target = (pathPart || "").split("?")[0];
            const resolved = target
                ? path.resolve(path.dirname(file), decodeURIComponent(target))
                : file;
            if (!fs.existsSync(resolved)) {
                errors.push(`${rel}: broken link '${rawLink}'`);
                continue;
            }
            if (fragmentPart && resolved.endsWith(".md")) {
                const anchor = decodeURIComponent(fragmentPart).toLowerCase();
                if (!getSlugs(resolved).has(anchor)) {
                    warnings.push(`${rel}: broken anchor '#${fragmentPart}' in '${rawLink}'`);
                }
            }
        }
    }
    return files;
}

function catalogFiles() {
    if (!fs.existsSync(catalogDir)) {return [];}
    return fs.readdirSync(catalogDir, { withFileTypes: true })
        .filter(entry => entry.isFile() && entry.name.endsWith(".yml"))
        .map(entry => path.join(catalogDir, entry.name))
        .sort();
}

function parseRegistryFile(filePath, registry) {
    const rel = path.relative(root, filePath).replaceAll("\\", "/");
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    let version = null;
    let inDefaults = false;
    let feature = null;
    let item = null;
    const defaults = {
        audiences: ["all_users"],
        applies_to: ["all-life-areas", "any-life-phase"],
        evidence: [],
        issue: ""
    };

    for (const line of lines) {
        if (!line.trim() || line.trim().startsWith("#")) {continue;}
        if (line === "defaults:") {inDefaults = true; feature = null; item = null; continue;}
        if (line === "features:") {inDefaults = false; feature = null; item = null; continue;}

        const top = line.match(/^([a-z_]+):\s*(.+)$/);
        if (top) {
            if (top[1] === "version") {version = scalar(top[2]);}
            else {registry[top[1]] = scalar(top[2]);}
            continue;
        }
        if (inDefaults) {
            const prop = line.match(/^ {2}([a-z_]+):\s*(.*)$/);
            if (prop && prop[1] !== "group") {defaults[prop[1]] = scalar(prop[2]);}
            else {errors.push(`${rel}: invalid or disallowed defaults line '${line}'`);}
            continue;
        }
        const featStart = line.match(/^ {2}-\s*id:\s*([A-Z0-9-]+)$/);
        if (featStart) {
            item = null;
            feature = {
                ...defaults,
                id: featStart[1],
                deliverables: [],
                evidence: [...(defaults.evidence || [])],
                _file: filePath,
                _rel: rel
            };
            registry.features.push(feature);
            continue;
        }
        if (line === "    items:" && feature) {item = null; continue;}

        const featProp = line.match(/^ {4}([a-z_]+):\s*(.*)$/);
        if (featProp && feature && !item) {
            feature[featProp[1]] = scalar(featProp[2]);
            continue;
        }
        const itemStart = line.match(/^ {6}-\s*id:\s*([A-Z0-9-]+)$/);
        if (itemStart && feature) {
            item = {
                spec: feature.spec,
                system: feature.systems?.[0] || "shared",
                audiences: [...(feature.audiences || ["all_users"])],
                tier: feature.tier || "foundation",
                acceptance: [],
                evidence: [],
                issue: "",
                id: itemStart[1],
                _file: filePath,
                _rel: rel
            };
            feature.deliverables.push(item.id);
            registry.deliverables.push(item);
            continue;
        }
        const itemProp = line.match(/^ {8}([a-z_]+):\s*(.*)$/);
        if (itemProp && item) {
            item[itemProp[1]] = scalar(itemProp[2]);
            continue;
        }
        errors.push(`${rel}: unsupported registry syntax '${line}'`);
    }
    if (version !== 1) {errors.push(`${rel}: version must be 1`);}
}

function parseRegistry() {
    const files = catalogFiles();
    const registry = { files, features: [], deliverables: [] };
    if (!files.length) {
        errors.push("docs/roadmap/catalog: add at least one .yml catalog file");
        return registry;
    }
    for (const filePath of files) {parseRegistryFile(filePath, registry);}
    return registry;
}

export function buildRoadmapMarkdown(registry, { implemented, scoped, pct }) {
    const byStatus = status => registry.deliverables.filter(d => d.status === status).length;
    const baseStatuses = ["implemented", "partial", "planned", "exploratory"];
    const extraStatuses = ["in_progress", "blocked", "deferred"].filter(s => byStatus(s) > 0);
    const shownStatuses = [...baseStatuses, ...extraStatuses];
    const formatHeader = s => s.split("_").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
    const statusBreakdown = shownStatuses.map(s => `${byStatus(s)} ${s}`).join(", ");
    const lines = [
        "<!-- GENERATED:ROADMAP-SUMMARY:START -->",
        "<!-- generator: tools/check-docs.mjs — Do not edit manually (DOC-007) -->",
        "",
        `Progress: **${implemented}/${scoped}** scoped deliverables implemented (**${pct}%**) across **${registry.features.length}** capabilities (${statusBreakdown}).`,
        "",
        `| Domain File | Capabilities | ${shownStatuses.map(formatHeader).join(" | ")} |`,
        `|---|---:|${shownStatuses.map(() => "---:").join("|")}|`
    ];

    for (const file of registry.files) {
        const rel = path.relative(root, file).replaceAll("\\", "/");
        const name = path.basename(file);
        const feats = registry.features.filter(f => f._rel === rel);
        const items = registry.deliverables.filter(d => d._rel === rel);
        const count = s => items.filter(d => d.status === s).length;
        lines.push(`| [${name}](catalog/${name}) | ${feats.length} | ${shownStatuses.map(count).join(" | ")} |`);
    }

    lines.push("", "<!-- GENERATED:ROADMAP-SUMMARY:END -->");
    return lines.join("\n");
}

function validateRegistry() {
    const registry = parseRegistry();
    if (!registry.files.length) {return;}
    if (!registry.features.length) {errors.push("docs/roadmap/catalog: add at least one reusable feature");}
    if (!registry.deliverables.length) {errors.push("docs/roadmap/catalog: add at least one deliverable");}

    const featureIds = new Set();
    const deliverableIds = new Set();
    const deliverableOwners = new Map();
    const deliverableById = new Map();

    const validGroups = new Set(["core", "experience", "execution", "understanding", "intelligence", "domain", "platform"]);
    const validAudiences = new Set(["direction_set", "self_discovery", "all_users"]);
    const validSystems = new Set(["core", "direction", "execution", "understanding", "intelligence", "adaptation", "continuity", "shared"]);
    const validStatuses = new Set(["implemented", "partial", "in_progress", "planned", "exploratory", "blocked", "deferred"]);
    const validTiers = new Set(["foundation", "growth", "horizon"]);
    const acceptedStatuses = new Set(["implemented", "partial", "in_progress", "planned", "blocked"]);

    for (const feature of registry.features) {
        const label = `${feature._rel} ${feature.id || "(missing feature id)"}`;
        if (!feature.id || featureIds.has(feature.id)) {errors.push(`${label}: missing or duplicate feature id`);}
        featureIds.add(feature.id);

        if (!docsOnly && Array.isArray(feature.evidence)) {
            for (const evidence of feature.evidence) {
                checkEvidencePath(label, evidence);
            }
        }

        for (const field of ["title", "group", "purpose"]) {
            if (typeof feature[field] !== "string" || !feature[field]) {errors.push(`${label}: ${field} is required`);}
        }
        if (!validGroups.has(feature.group)) {errors.push(`${label}: invalid group '${feature.group}'`);}
        if (!validStatuses.has(feature.status)) {errors.push(`${label}: invalid status '${feature.status}'`);}
        if (!validTiers.has(feature.tier)) {errors.push(`${label}: invalid tier '${feature.tier}'`);}

        for (const field of ["audiences", "systems", "applies_to", "deliverables", "evidence"]) {
            if (!Array.isArray(feature[field])) {errors.push(`${label}: ${field} must be an inline list`);}
        }
        if (Array.isArray(feature.audiences) && (!feature.audiences.length || feature.audiences.some(a => !validAudiences.has(a)))) {
            errors.push(`${label}: invalid audiences '${feature.audiences}'`);
        }
        if (Array.isArray(feature.systems) && (!feature.systems.length || feature.systems.some(v => !validSystems.has(v)))) {
            errors.push(`${label}: invalid product systems '${feature.systems}'`);
        }
        if (!feature.spec) {errors.push(`${label}: spec link is required`);}
        else if (!fs.existsSync(path.resolve(path.dirname(feature._file), feature.spec.split("#")[0]))) {
            errors.push(`${label}: missing spec '${feature.spec}'`);
        }
    }

    for (const item of registry.deliverables) {
        const label = `${item._rel} ${item.id || "(missing id)"}`;
        if (!item.id || deliverableIds.has(item.id) || featureIds.has(item.id)) {errors.push(`${label}: missing or duplicate id`);}
        deliverableIds.add(item.id);
        deliverableById.set(item.id, item);

        for (const field of ["title", "system"]) {
            if (typeof item[field] !== "string" || !item[field]) {errors.push(`${label}: ${field} is required`);}
        }

        if (!docsOnly && Array.isArray(item.evidence)) {
            for (const evidence of item.evidence) {
                checkEvidencePath(label, evidence);
            }
        }

        if (!validStatuses.has(item.status)) {errors.push(`${label}: invalid status '${item.status}'`);}
        if (!validTiers.has(item.tier)) {errors.push(`${label}: invalid tier '${item.tier}'`);}
        if (!validSystems.has(item.system)) {errors.push(`${label}: invalid system '${item.system}'`);}

        for (const field of ["audiences", "acceptance", "evidence"]) {
            if (!Array.isArray(item[field])) {errors.push(`${label}: ${field} must be an inline list`);}
        }
        if (item.depends_on !== undefined && !Array.isArray(item.depends_on)) {
            errors.push(`${label}: depends_on must be an inline list`);
            item.depends_on = [];
        }
        if (Array.isArray(item.acceptance) && !item.acceptance.length) {errors.push(`${label}: add acceptance criteria`);}
        if (item.status === "implemented" && (!Array.isArray(item.evidence) || !item.evidence.length)) {
            errors.push(`${label}: implemented deliverable needs evidence paths`);
        }
        if (item.status === "in_progress" && !item.issue) {errors.push(`${label}: in_progress deliverable needs a GitHub issue`);}
        if (Array.isArray(item.audiences) && (!item.audiences.length || item.audiences.some(a => !validAudiences.has(a)))) {
            errors.push(`${label}: invalid audiences '${item.audiences}'`);
        }
        if (item.spec) {
            const specPath = path.resolve(path.dirname(item._file), item.spec.split("#")[0]);
            if (!fs.existsSync(specPath)) {errors.push(`${label}: missing spec '${item.spec}'`);}
        }
    }

    for (const feature of registry.features) {
        for (const id of feature.deliverables || []) {
            if (!deliverableIds.has(id)) {errors.push(`${feature._rel} ${feature.id}: unknown deliverable '${id}'`);}
            if (deliverableOwners.has(id)) {errors.push(`${feature._rel} ${id}: owned by both ${deliverableOwners.get(id)} and ${feature.id}`);}
            deliverableOwners.set(id, feature.id);

            const child = deliverableById.get(id);
            if (child && Array.isArray(feature.systems) && !feature.systems.includes(child.system)) {
                errors.push(`${child._rel} ${child.id}: system '${child.system}' must be listed in parent ${feature.id} systems [${feature.systems.join(", ")}]`);
            }
            if (child && feature.status === "implemented" && child.status !== "implemented") {
                warnings.push(`${feature._rel} ${feature.id}: marked 'implemented' while child ${child.id} is '${child.status}'`);
            }
        }
    }
    for (const id of deliverableIds) {if (!deliverableOwners.has(id)) {errors.push(`docs/roadmap/catalog ${id}: deliverable has no owning feature`);}}

    const visiting = new Set();
    const visited = new Set();
    function visit(id) {
        const item = deliverableById.get(id);
        const label = `${item?._rel || "docs/roadmap/catalog"} ${id}`;
        if (visiting.has(id)) {
            errors.push(`${label}: dependency cycle detected`);
            return;
        }
        if (visited.has(id)) {return;}
        visiting.add(id);
        for (const dependency of item?.depends_on || []) {
            if (!deliverableIds.has(dependency)) {errors.push(`${label}: unknown dependency '${dependency}'`);}
            else {visit(dependency);}
        }
        visiting.delete(id);
        visited.add(id);
    }
    for (const id of deliverableIds) {visit(id);}

    if (fixEvidenceFlag) {
        fixMovedEvidence(registry.files);
    }
    const included = registry.deliverables.filter(item => acceptedStatuses.has(item.status));
    const implemented = included.filter(item => item.status === "implemented").length;
    const pct = included.length ? Math.round(implemented * 100 / included.length) : 0;

    if (jsonMode) {
        const deliverables = registry.deliverables.map(({ _file, _rel, ...rest }) => ({ file: _rel, ...rest }));
        const payload = {
            progress: { implemented, scoped: included.length, pct },
            features: registry.features.length,
            narrativeEntries: seenNarrativeIds.size,
            deliverables
        };
        if (warnings.length) {payload.warnings = warnings;}
        if (errors.length) {payload.errors = errors;}
        console.log(JSON.stringify(payload, null, 2));
        return;
    }

    const generatedMd = buildRoadmapMarkdown(registry, { implemented, scoped: included.length, pct });
    const readmePath = path.join(docsDir, "roadmap", "README.md");
    const markerPattern = /<!-- GENERATED:ROADMAP-SUMMARY:START -->[\s\S]*?<!-- GENERATED:ROADMAP-SUMMARY:END -->/;

    if (markdownMode) {
        console.log(generatedMd);
        return;
    }

    if (fs.existsSync(readmePath)) {
        const current = fs.readFileSync(readmePath, "utf8");
        const match = current.match(markerPattern);
        if (!match) {
            errors.push("docs/roadmap/README.md: missing GENERATED:ROADMAP-SUMMARY markers");
        } else if (writeMarkdown) {
            fs.writeFileSync(readmePath, current.replace(markerPattern, generatedMd), "utf8");
            console.log("Updated docs/roadmap/README.md summary table.");
        } else if (match[0].replaceAll("\r\n", "\n") !== generatedMd) {
            errors.push("docs/roadmap/README.md: generated summary is stale; run 'node tools/check-docs.mjs --write-markdown'");
        }
    }

    console.log(`Feature progress: ${implemented}/${included.length} scoped deliverables implemented (${pct}%).`);
    console.log(`Reusable feature catalog: ${registry.features.length} capabilities across ${registry.files.length} files.`);
    for (const tier of validTiers) {
        const count = registry.deliverables.filter(item => item.tier === tier).length;
        if (count) {console.log(`  tier ${tier}: ${count}`);}
    }
    for (const status of validStatuses) {
        const count = registry.deliverables.filter(item => item.status === status).length;
        if (count) {console.log(`  ${status}: ${count}`);}
    }
    console.log(`  total tracked: ${registry.deliverables.length}`);
}

function printHelp() {
    console.log([
        "Usage: node tools/check-docs.mjs [options]",
        "",
        "Options:",
        "  --docs-only        Skip code evidence path checks",
        "  --fix-evidence     Rewrite uniquely moved js/*.js evidence paths in catalog files",
        "  --strict-evidence  Treat moved evidence paths as errors instead of warnings",
        "  --write-markdown   Update generated summary tables in narrative/engine.md and roadmap/README.md",
        "  --markdown         Print the generated roadmap summary table to stdout",
        "  --json             Print roadmap progress, deliverables, and counts as JSON",
        "  --help, -h         Show this help message"
    ].join("\n"));
}

function runCli() {
    if (args.includes("--help") || args.includes("-h")) {
        printHelp();
        return;
    }
    const unknownFlags = args.filter(arg => arg.startsWith("-") && !knownFlags.has(arg));
    if (unknownFlags.length) {
        console.error(`Unknown option(s): ${unknownFlags.join(", ")}`);
        printHelp();
        process.exitCode = 1;
        return;
    }

    const docFiles = validateDocuments();
    syncNarrativeSummary();
    validateRegistry();
    if (warnings.length && !jsonMode && !markdownMode) {
        const movedWarnings = warnings.filter(w => w.includes("moved evidence"));
        const otherWarnings = warnings.filter(w => !w.includes("moved evidence"));
        if (movedWarnings.length) {
            console.warn(`Warning: ${movedEvidence.size} moved evidence path(s) referenced (${movedWarnings.length} occurrence(s)); run 'node tools/check-docs.mjs --fix-evidence' or pass --strict-evidence to fail.`);
        }
        for (const warning of otherWarnings) {
            console.warn(`Warning: ${warning}`);
        }
    }
    if (errors.length) {
        if (!jsonMode) {
            console.error(`Documentation check failed (${errors.length} issue${errors.length === 1 ? "" : "s"}):`);
            for (const error of errors) {console.error(`- ${error}`);}
        }
        process.exitCode = 1;
    } else if (!jsonMode && !markdownMode) {
        console.log(`Documentation check passed: ${docFiles.length} managed Markdown files, metadata and local links valid.`);
    }
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule) {
    runCli();
}
