import test from "node:test";
import assert from "node:assert/strict";
import {
    checkHtmlSafety,
    checkLongLines,
    checkRendererComplexity
} from "../tools/check-html.mjs";

test("checkLongLines warns only at or above threshold", () => {
    const shortLine = "a".repeat(200);
    const longLine = "b".repeat(310);
    const warnings = checkLongLines("js/sample.js", `${shortLine}\n${longLine}`, 300);
    assert.equal(warnings.length, 1);
    assert.equal(warnings[0].line, 2);
    assert.equal(warnings[0].length, 310);
});

test("checkRendererComplexity flags complex HTML-producing functions", () => {
    const lines = Array.from({ length: 82 }, (_, i) => `  const x${i} = ${i};`).join("\n");
    const src = `export function bigCard() {\n${lines}\n  return \`<div>\${x0}</div>\`;\n}`;
    const warnings = checkRendererComplexity("js/ui/big.js", src);
    assert.equal(warnings.length, 1);
    assert.equal(warnings[0].name, "bigCard");
    assert.match(warnings[0].message, /lines >= 80/);
});

test("checkRendererComplexity detects arrow-function renderers and ignores braces in strings", () => {
    const lines = Array.from({ length: 82 }, (_, i) => `  const label${i} = "a } b ? c";`).join("\n");
    const src = `export const arrowCard = () => {\n${lines}\n  return html\`<div>\${label0}</div>\`;\n};`;
    const warnings = checkRendererComplexity("js/ui/arrow.js", src);
    assert.equal(warnings.length, 1);
    assert.equal(warnings[0].name, "arrowCard");
    assert.match(warnings[0].message, /lines >= 80/);
    assert.doesNotMatch(warnings[0].message, /branches >=/);
});

test("checkRendererComplexity ignores non-HTML functions", () => {
    const lines = Array.from({ length: 90 }, (_, i) => `  const x${i} = ${i};`).join("\n");
    const src = `export function pureMath() {\n${lines}\n  return x0;\n}`;
    assert.deepEqual(checkRendererComplexity("js/domain/math.js", src), []);
});

test("checkHtmlSafety accepts tagged html, static literals, and html-safe waivers", () => {
    const src = [
        "el.innerHTML = html`<span>${userText}</span>`;",
        "el.innerHTML = '<span>ok</span>';",
        "// html-safe: sanitized inside builder",
        "el.innerHTML = trustedHtml();",
        "el.innerHTML = `<span>${userText}</span>`;",
        "el.innerHTML = formatReply(text);"
    ].join("\n");
    const warnings = checkHtmlSafety("js/ui/chat.js", src);
    assert.equal(warnings.length, 2);
    assert.equal(warnings[0].line, 5);
    assert.match(warnings[0].message, /raw template interpolation/);
    assert.equal(warnings[1].line, 6);
    assert.match(warnings[1].message, /dynamic value/);
});
