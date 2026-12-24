import test from "node:test";
import assert from "node:assert/strict";
import {
    buildRoadmapMarkdown,
    checkNarrativeHygiene,
    extractHeadingSlugs,
    scalar,
    slugifyHeading,
    stripCodeBlocks,
    validateWorkingDocExpiry
} from "../tools/check-docs.mjs";

test("scalar preserves commas inside quoted array items", () => {
    assert.deepEqual(
        scalar("[\"Show a, b\", 'c, d', plain]"),
        ["Show a, b", "c, d", "plain"]
    );
    assert.deepEqual(scalar("[]"), []);
    assert.equal(scalar("true"), true);
    assert.equal(scalar("false"), false);
    assert.equal(scalar("42"), 42);
    assert.equal(scalar("'hello'"), "hello");
});

test("stripCodeBlocks removes fenced and inline code spans", () => {
    const input = [
        "Real [link](valid.md) and `[ignored](fake.md)`.",
        "```md",
        "[also-ignored](missing.md)",
        "```",
        "After [second](ok.md)."
    ].join("\n");
    const stripped = stripCodeBlocks(input);
    assert.match(stripped, /\[link\]\(valid\.md\)/);
    assert.match(stripped, /\[second\]\(ok\.md\)/);
    assert.doesNotMatch(stripped, /fake\.md/);
    assert.doesNotMatch(stripped, /missing\.md/);
});

test("slugifyHeading and extractHeadingSlugs generate GitHub-style anchors", () => {
    assert.equal(slugifyHeading("Product Roadmap — Start Here"), "product-roadmap-start-here");
    assert.equal(slugifyHeading("Repository tools (`tools/`)"), "repository-tools-tools");
    const md = [
        "# Main Title",
        "## Sub Section",
        "```md",
        "## Ignored Heading",
        "```",
        "## Sub Section"
    ].join("\n");
    const slugs = extractHeadingSlugs(md);
    assert.equal(slugs.has("main-title"), true);
    assert.equal(slugs.has("sub-section"), true);
    assert.equal(slugs.has("sub-section-1"), true);
    assert.equal(slugs.has("ignored-heading"), false);
});

test("checkNarrativeHygiene detects leftover chat text and duplicate IDs without global state", () => {
    const errors = [];
    const seen = new Map();
    checkNarrativeHygiene("docs/narrative/a.md", "Define `mentor:first`.\n```\n`mentor:example`\n```", errors, seen);
    checkNarrativeHygiene("docs/narrative/b.md", "Duplicate `mentor:first`.\nIf you want, I can: help.", errors, seen);
    assert.equal(errors.length, 2);
    assert.match(errors[0], /leftover chat prompt text/);
    assert.match(errors[1], /duplicate narrative ID "mentor:first"/);
});

test("validateWorkingDocExpiry rejects invalid dates and expires after end of day UTC", () => {
    const dayStart = Date.parse("2026-12-25T00:00:00Z");
    const nextDay = Date.parse("2026-12-26T00:00:00Z");
    assert.equal(validateWorkingDocExpiry("2026-12-25", dayStart), null);
    assert.match(validateWorkingDocExpiry("2026-12-25", nextDay), /expired on 2026-12-25/);
    assert.match(validateWorkingDocExpiry("2026-02-30", dayStart), /invalid expires date/);
    assert.match(validateWorkingDocExpiry("not-a-date", dayStart), /expected YYYY-MM-DD/);
});

test("buildRoadmapMarkdown includes extra status columns only when used", () => {
    const baseRegistry = {
        files: [],
        features: [{ id: "F1" }],
        deliverables: [
            { status: "implemented" },
            { status: "planned" }
        ]
    };
    const baseMd = buildRoadmapMarkdown(baseRegistry, { implemented: 1, scoped: 2, pct: 50 });
    assert.match(baseMd, /\| Domain File \| Capabilities \| Implemented \| Partial \| Planned \| Exploratory \|/);
    assert.doesNotMatch(baseMd, /Blocked/);

    const extendedRegistry = {
        files: [],
        features: [{ id: "F1" }],
        deliverables: [
            { status: "implemented" },
            { status: "blocked" },
            { status: "deferred" }
        ]
    };
    const extendedMd = buildRoadmapMarkdown(extendedRegistry, { implemented: 1, scoped: 2, pct: 50 });
    assert.match(extendedMd, /Blocked/);
    assert.match(extendedMd, /Deferred/);
    assert.match(extendedMd, /1 blocked, 1 deferred/);
});
