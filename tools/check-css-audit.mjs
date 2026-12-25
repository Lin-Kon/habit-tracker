// Read-only CSS inventory. This report is advisory; tools/check-css.mjs remains
// the blocking convention checker. It is intentionally dependency-free.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT_DIR } from "./shell-list.mjs";

export const CSS_AUDIT_LIMITS = {
    totalBytes: 180_000,
    fileBytes: 50_000,
    maxSpecificity: [0, 4, 3],
    maxCombinators: 4,
};

export function specificity(selector) {
    const value = selector.replace(/::?not\(([^)]*)\)/g, "$1");
    const ids = (value.match(/#[A-Za-z][\w-]*/g) || []).length;
    const classes = (value.match(/\.[A-Za-z][\w-]*/g) || []).length;
    const attributes = (value.match(/\[[^\]]+\]/g) || []).length;
    const pseudos = (value.match(/::?[A-Za-z][\w-]*(?!\()/g) || []).length;
    const elements = (value.match(/(^|[\s>+~])([a-z][\w-]*|\*)/gi) || []).length;
    return [ids, classes + attributes + pseudos, elements];
}

export function compareSpecificity(a, b) {
    for (let i = 0; i < 3; i += 1) {
        if (a[i] !== b[i]) {
            return a[i] - b[i];
        }
    }
    return 0;
}

export function hasClassReference(source, name) {
    if (typeof source !== "string" || typeof name !== "string") {
        return false;
    }
    return source.includes(name)
        || source.includes(`.${name}`)
        || source.includes(`"${name}`)
        || source.includes(`${name}"`)
        || source.includes(`'${name}`)
        || source.includes(`${name}'`)
        || source.includes(`\`${name}`)
        || source.includes(`${name}\``);
}

export function getRuleProperties(body) {
    const properties = new Map();
    for (const declaration of body.split(";")) {
        const normalized = declaration.trim();
        if (!normalized) {continue;}
        const colon = normalized.indexOf(":");
        if (colon < 1) {continue;}
        const property = normalized.slice(0, colon).trim();
        const value = normalized.slice(colon + 1).trim();
        const entries = properties.get(property) || [];
        entries.push(value);
        properties.set(property, entries);
    }
    return properties;
}

export function blockSignature(body) {
    const declarations = [];
    for (const declaration of body.split(";")) {
        const normalized = declaration.trim().replace(/\s+/g, " ");
        if (!normalized) {
            continue;
        }
        const colon = normalized.indexOf(":");
        if (colon < 1) {
            continue;
        }
        const property = normalized.slice(0, colon).trim();
        const value = normalized.slice(colon + 1).trim();
        declarations.push(`${property}:${value}`);
    }
    return declarations.sort().join(";");
}

export function auditStylesDirectory(stylesDir, workspaceDir = ROOT_DIR) {
    const files = fs.readdirSync(stylesDir).filter((file) => file.endsWith(".css") && file !== "app.css");
    const sourceFiles = [];

    const SKIP_DIRS = new Set(["node_modules", ".git", "vendor", "_site", "test-results", "playwright-report", ".context-out"]);
    const seenFiles = new Set();

    function walk(directory) {
        if (!fs.existsSync(directory)) {return;}
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            if (entry.isDirectory()) {
                if (!SKIP_DIRS.has(entry.name)) {
                    walk(path.join(directory, entry.name));
                }
            } else if (/\.(js|html)$/i.test(entry.name)) {
                const full = path.join(directory, entry.name);
                if (!seenFiles.has(full)) {
                    seenFiles.add(full);
                    sourceFiles.push(full);
                }
            }
        }
    }

    walk(workspaceDir);

    const source = sourceFiles
        .map((file) => fs.readFileSync(file, "utf8"))
        .join("\n");

    const styles = [];
    const selectorLocations = new Map();
    const duplicateProperties = [];
    const specificityRisks = [];
    const selectorDepthRisks = [];
    const blockSignatures = new Map();
    let totalBytes = 0;

    for (const file of files) {
        const full = path.join(stylesDir, file);
        const css = fs.readFileSync(full, "utf8");
        const bytes = Buffer.byteLength(css);
        const lineCount = css.split(/\r?\n/).length;
        const stripped = css.replace(/\/\*[\s\S]*?\*\//g, (comment) =>
            comment.replace(/[^\r\n]/g, " "));
        totalBytes += bytes;

        const lineStarts = buildLineStarts(stripped);
        let rules = 0;
        let declarations = 0;
        for (const match of stripped.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
            const selectorBlock = match[1].trim().replace(/\s+/g, " ");
            if (!selectorBlock || /^@/.test(selectorBlock) || selectorBlock.includes("@")) {continue;}
            rules += 1;
            const line = lineFromOffset(lineStarts, match.index);

            const properties = getRuleProperties(match[2]);
            declarations += [...properties.values()].reduce((count, values) => count + values.length, 0);
            const signature = blockSignature(match[2]);
            if (properties.size >= 2) {
                const locations = blockSignatures.get(signature) || [];
                locations.push({
                    file,
                    line,
                    selector: selectorBlock,
                });
                blockSignatures.set(signature, locations);
            }

            for (const [property, values] of properties) {
                if (values.length > 1 && new Set(values).size === 1) {
                    duplicateProperties.push({
                        file,
                        line,
                        property,
                        values,
                    });
                }
            }

            for (const rawSelector of selectorBlock.split(/,(?![^()]*\))/)) {
                const selector = rawSelector.trim();
                if (!selector) {continue;}
                const locations = selectorLocations.get(selector) || [];
                locations.push({ file, line });
                selectorLocations.set(selector, locations);

                const score = specificity(selector);
                if (compareSpecificity(score, CSS_AUDIT_LIMITS.maxSpecificity) > 0) {
                    specificityRisks.push({ file, line, selector, score });
                }

                const combinators = (selector.match(/[>+~]/g) || []).length;
                if (combinators > CSS_AUDIT_LIMITS.maxCombinators) {
                    selectorDepthRisks.push({
                        file,
                        line,
                        selector,
                        combinators,
                    });
                }
            }
        }

        styles.push({ file, bytes, lineCount, rules, declarations });
    }

    const exactDuplicateSelectors = [...selectorLocations.entries()]
        .filter(([, locations]) => locations.length > 1)
        .map(([selector, locations]) => ({ selector, locations }))
        .sort((a, b) => b.locations.length - a.locations.length);

    const hasDynamicHvMode = source.includes("hv-${hv.mode}");
    const classRefCache = new Map();
    const likelyOrphans = [];
    for (const [selector, locations] of selectorLocations) {
        const classes = [...selector.matchAll(/\.([A-Za-z][A-Za-z0-9_-]*)/g)]
            .map((match) => match[1]);
        for (const name of new Set(classes)) {
            const dynamicHvClass = (name === "hv-cards" || name === "hv-compact" || name === "hv-list") && hasDynamicHvMode;
            if (dynamicHvClass) {continue;}
            let referenced = classRefCache.get(name);
            if (referenced === undefined) {
                referenced = source.includes(name);
                classRefCache.set(name, referenced);
            }
            if (!referenced) {
                likelyOrphans.push({ name, locations });
            }
        }
    }

    return {
        styles,
        totalBytes,
        exactDuplicateSelectors,
        duplicateProperties,
        specificityRisks,
        selectorDepthRisks,
        likelyOrphans,
        repeatedBlockSignatures: [...blockSignatures.entries()]
            .filter(([, locations]) => locations.length > 1)
            .map(([signature, locations]) => ({ signature, locations }))
            .sort((a, b) => b.locations.length - a.locations.length),
    };
}

function buildLineStarts(text) {
    const starts = [0];
    for (let i = 0; i < text.length; i += 1) {
        if (text.charCodeAt(i) === 10) {starts.push(i + 1);}
    }
    return starts;
}

function lineFromOffset(starts, offset) {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (starts[mid] <= offset) {lo = mid + 1;}
        else {hi = mid - 1;}
    }
    return hi + 1;
}

function printReport(report) {
    console.log("CSS audit baseline");
    for (const style of report.styles.sort((a, b) => b.bytes - a.bytes)) {
        const budget = style.bytes > CSS_AUDIT_LIMITS.fileBytes ? "  OVER FILE BUDGET" : "";
        console.log(`${style.file}: ${style.bytes} bytes, ${style.lineCount} lines, ${style.rules} rules, ${style.declarations} declarations${budget}`);
    }
    console.log(`Total: ${report.totalBytes} bytes${report.totalBytes > CSS_AUDIT_LIMITS.totalBytes ? "  OVER TOTAL BUDGET" : ""}`);

    printSection("Duplicate properties inside one rule", report.duplicateProperties, (item) =>
        `${item.file}:${item.line}: ${item.property}; values=${item.values.join(" | ")}`);
    printSection("Repeated declaration blocks", report.repeatedBlockSignatures, (item) =>
        `${item.locations.map((location) => `${location.file}:${location.line} :: ${location.selector}`).join(", ")} :: ${item.signature}`);
    printSection("Exact repeated selectors", report.exactDuplicateSelectors.map((item) => ({
        ...item,
        text: `${item.locations.map((location) => `${location.file}:${location.line}`).join(", ")} :: ${item.selector}`,
    })), (item) => item.text);
    printSection("Specificity risks", report.specificityRisks, (item) =>
        `${item.file}:${item.line}: ${item.selector} (${item.score.join(",")})`);
    printSection("Deep combinator selectors", report.selectorDepthRisks, (item) =>
        `${item.file}:${item.line}: ${item.combinators} combinators :: ${item.selector}`);
    printSection("Likely orphaned classes", report.likelyOrphans, (item) =>
        `${item.name}: ${item.locations.map((location) => `${location.file}:${location.line}`).join(", ")}`);
}

function printSummary(report) {
    const largest = [...report.styles].sort((a, b) => b.bytes - a.bytes)[0];
    console.log(`CSS audit: ${report.styles.length} files, ${report.totalBytes} bytes; largest ${largest.file} (${largest.bytes} bytes); ${report.duplicateProperties.length} exact duplicate property rules, ${report.repeatedBlockSignatures.length} repeated declaration blocks, ${report.specificityRisks.length} specificity risks, ${report.likelyOrphans.length} likely orphan candidates`);
}

function printJson(report) {
    console.log(JSON.stringify({
        styles: report.styles,
        totalBytes: report.totalBytes,
        repeatedDeclarationBlocks: report.repeatedBlockSignatures,
        specificityRisks: report.specificityRisks,
        deepCombinatorSelectors: report.selectorDepthRisks,
        duplicateProperties: report.duplicateProperties,
        exactRepeatedSelectors: report.exactDuplicateSelectors,
        likelyOrphanedClasses: report.likelyOrphans,
    }, null, 2));
}

function printSection(title, items, format) {
    console.log(`\n${title}: ${items.length}`);
    for (const item of items.slice(0, 100)) {console.log(`- ${format(item)}`);}
    if (items.length > 100) {console.log(`- ... ${items.length - 100} more`);}
}

const isMain = process.argv[1] &&
    path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
    const stylesDir = path.join(ROOT_DIR, "styles");
    const report = auditStylesDirectory(stylesDir, ROOT_DIR);
    if (process.argv.includes("--json")) {
        printJson(report);
    } else if (process.argv.includes("--summary") || !process.argv.includes("--full")) {
        printSummary(report);
    } else {
        printReport(report);
    }
}
