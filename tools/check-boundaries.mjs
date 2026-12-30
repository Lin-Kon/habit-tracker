// Horizontal feature-boundary check. Complements tools/check-layers.mjs (which enforces
// vertical layer direction domain -> application -> infrastructure -> ui).
// Enforces:
//   1. Decision #8 (hard, zero allowlist): js/ui/chat/core/** must never import host-app code.
//   2. Same-layer cross-feature imports are tracked in a shrinking KNOWN_CROSS_FEATURE allowlist
//      so subsystems (discover, palace, garden, intelligence, knowledge, social, chat) do not
//      silently tangle further.
import { readFileSync } from "node:fs";
import path, { dirname, posix } from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";
import { stripComments, walkJsFiles } from "./js-utils.mjs";

const FEATURE_RULES = [
    ["chat", (rel, base) => rel.startsWith("js/ui/chat/") || base === "coach-provider.js" || base.startsWith("chat-")],
    ["palace", (_rel, base) => base.startsWith("palace-") || base.startsWith("memory-palace") || base === "view-memory-palace.js"],
    ["discover", (_rel, base) => base.startsWith("discover-") || base.startsWith("discovery-") || base === "view-discover.js"],
    ["garden", (_rel, base) => base.startsWith("garden-") || base.startsWith("vitality")],
    ["intelligence", (rel, base) => rel.startsWith("js/domain/intelligence/") || base.startsWith("intelligence-") || base.startsWith("moment-coach") || base.startsWith("self-discovery")],
    ["knowledge", (_rel, base) => base.startsWith("knowledge-") || base.startsWith("science-notes") || base.startsWith("story-library")],
    ["social", (_rel, base) => base.startsWith("friend") || base.startsWith("social-") || base.startsWith("circle") || base.startsWith("community")],
];

// Shrinking allowlist of existing same-layer cross-feature imports ("from -> to").
// Format: "js/<layer>/... -> js/<layer>/..."
export const KNOWN_CROSS_FEATURE = [];

export function featureOf(rel) {
    const base = rel.slice(rel.lastIndexOf("/") + 1);
    for (const [name, match] of FEATURE_RULES) {
        if (match(rel, base)) { return name; }
    }
    return null;
}

export function layerOf(rel) {
    const parts = rel.split("/");
    return parts.length > 2 && ["domain", "application", "infrastructure", "ui"].includes(parts[1])
        ? parts[1]
        : null;
}

function resolveImportTarget(fromRel, spec) {
    if (spec.startsWith(".")) {
        return posix.normalize(posix.join(dirname(fromRel), spec));
    }
    const hash = spec.match(/^#(domain|application|infrastructure|ui)\/(.+\.js)$/);
    if (hash) {
        return `js/${hash[1]}/${hash[2]}`;
    }
    return null;
}

export function collectBoundaryData() {
    const files = walkJsFiles(path.join(ROOT_DIR, "js"), { rootDir: ROOT_DIR });
    const fileSet = new Set(files);
    const chatCoreViolations = [];
    const crossFeatureEdges = new Set();

    for (const fromRel of files) {
        const src = stripComments(readFileSync(path.join(ROOT_DIR, fromRel), "utf8"));
        const fromLayer = layerOf(fromRel);
        const fromFeature = featureOf(fromRel);

        for (const [, spec] of src.matchAll(/(?:from|import)\s+["']([^"']+\.js)["']/g)) {
            const toRel = resolveImportTarget(fromRel, spec);
            if (!toRel) {
                if (fromRel.startsWith("js/ui/chat/core/") && spec.startsWith("#")) {
                    chatCoreViolations.push(`${fromRel} -> ${spec}`);
                }
                continue;
            }
            if (fromRel.startsWith("js/ui/chat/core/") && !toRel.startsWith("js/ui/chat/core/")) {
                chatCoreViolations.push(`${fromRel} -> ${toRel}`);
            }
            if (!fileSet.has(toRel)) { continue; }
            const toLayer = layerOf(toRel);
            const toFeature = featureOf(toRel);
            if (fromLayer && fromLayer === toLayer && fromFeature && toFeature && fromFeature !== toFeature) {
                crossFeatureEdges.add(`${fromRel} -> ${toRel}`);
            }
        }
    }

    return {
        files,
        chatCoreViolations: [...new Set(chatCoreViolations)].sort(),
        crossFeatureEdges: [...crossFeatureEdges].sort(),
    };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
    const { chatCoreViolations, crossFeatureEdges, files } = collectBoundaryData();
    if (process.argv.includes("--print")) {
        console.log(JSON.stringify({ chatCoreViolations, crossFeatureEdges }, null, 2));
        process.exit(0);
    }

    const problems = [];
    for (const v of chatCoreViolations) {
        problems.push(`Decision #8 violation (chat/core must stay host-free): ${v}`);
    }
    const knownSet = new Set(KNOWN_CROSS_FEATURE);
    const actualSet = new Set(crossFeatureEdges);
    for (const edge of crossFeatureEdges) {
        if (!knownSet.has(edge)) {
            const [from, to] = edge.split(" -> ");
            problems.push(`New cross-feature coupling (${featureOf(from)} -> ${featureOf(to)}): ${edge}`);
        }
    }
    for (const edge of KNOWN_CROSS_FEATURE) {
        if (!actualSet.has(edge)) {
            problems.push(`Cross-feature coupling resolved: ${edge}. Remove it from KNOWN_CROSS_FEATURE in tools/check-boundaries.mjs.`);
        }
    }

    if (problems.length) {
        console.error("Feature boundary problems:\n  " + problems.join("\n  "));
        process.exit(1);
    }
    console.log(`boundaries hold: ${files.length} modules checked, 0 chat/core leaks, ${crossFeatureEdges.length} known cross-feature edge(s)`);
}
