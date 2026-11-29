// The template tag: values are escaped unless they are marked raw, and empty values draw nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ev } from "./helpers.js";

const render = code => String(ev(code));   // a template result converts to its markup

test("a text value is escaped, so it cannot become markup", () => {
    assert.equal(render(`html\`<p>\${"<b>&\\"'"}</p>\``), "<p>&lt;b&gt;&amp;&quot;&#39;</p>");
});

test("markup marked raw is passed through unchanged", () => {
    assert.equal(render(`html\`<div>\${raw("<i>ok</i>")}</div>\``), "<div><i>ok</i></div>");
});

test("arrays are joined, and null, undefined and false draw nothing", () => {
    assert.equal(render(`html\`<ul>\${["a","<b>"]}\${null}\${undefined}\${false}</ul>\``), "<ul>a&lt;b&gt;</ul>");
});

test("markup takes a string as built markup and leaves template results and arrays to the template", () => {
    assert.equal(render(`html\`<p>\${markup("<b>x</b>")}</p>\``), "<p><b>x</b></p>");
    assert.equal(render(`html\`<p>\${markup([html\`<i>a</i>\`, "<b>"])}</p>\``), "<p><i>a</i>&lt;b&gt;</p>");
});
