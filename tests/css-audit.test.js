import test from "node:test";
import assert from "node:assert/strict";
import {
    CSS_AUDIT_LIMITS,
    blockSignature,
    compareSpecificity,
    getRuleProperties,
    hasClassReference,
    specificity,
} from "../tools/check-css-audit.mjs";
import { minifyCss } from "../tools/build-css.mjs";

test("specificity computes id, class, attribute, pseudo, and element counts", () => {
    assert.deepEqual(specificity("#app .card[data-ready=true] button:hover"), [1, 3, 1]);
    assert.deepEqual(specificity(".chip"), [0, 1, 0]);
});

test("specificity comparison uses CSS cascade order", () => {
    assert.equal(compareSpecificity([1, 0, 0], [0, 20, 20]), 1);
    assert.equal(compareSpecificity([0, 4, 3], CSS_AUDIT_LIMITS.maxSpecificity), 0);
});

test("duplicate properties are reported independently of whitespace", () => {
    const properties = getRuleProperties("display:flex; display: grid; color: var(--ink)");
    assert.deepEqual(properties.get("display"), ["flex", "grid"]);
    assert.equal(properties.get("color")[0], "var(--ink)");
});

test("class reference detection recognizes template, quoted, and dot forms", () => {
    assert.equal(hasClassReference('<button class="mentor-chat-btn">', "mentor-chat-btn"), true);
    assert.equal(hasClassReference("html`<div class=\"los-card\">`", "los-card"), true);
    assert.equal(hasClassReference("const value = 'ready';", "ready"), true);
    assert.equal(hasClassReference("const value = 'active';", "missing"), false);
    assert.equal(hasClassReference("html`<button class=\"los-mood-btn\">`", "los-mood-btn"), true);
});

test("declaration block signatures ignore declaration order", () => {
    assert.equal(
        blockSignature("display:flex; color:var(--ink);"),
        blockSignature("color: var(--ink); display: flex"),
    );
});

test("minifyCss preserves quoted strings, comment-like literals, and descendant pseudo-selectors", () => {
    assert.equal(
        minifyCss('/* head */\na :hover { content: "x : y /* keep */"; color: var(--ink); }'),
        'a :hover{content:"x : y /* keep */";color:var(--ink)}',
    );
    assert.equal(
        minifyCss(".box { margin: 10px /* gap */ 20px; }"),
        ".box{margin:10px 20px}",
    );
});
