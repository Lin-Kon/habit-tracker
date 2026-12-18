import test from "node:test";
import assert from "node:assert/strict";
import { state } from "#domain/state.js";
import { csvq, exportCsv } from "#application/data-commands.js";

test("csvq neutralizes formula prefixes and preserves RFC-4180 quoting", () => {
    assert.equal(csvq("=1+1"), `"'=1+1"`);
    assert.equal(csvq("+SUM(A1)"), `"'+SUM(A1)"`);
    assert.equal(csvq("-2+3"), `"'-2+3"`);
    assert.equal(csvq(`@HYPERLINK("https://example.com")`), `"'@HYPERLINK(""https://example.com"")"`);
    assert.equal(csvq("\t=1+1"), `"'\t=1+1"`);
    assert.equal(csvq(" =1+1"), `"' =1+1"`);
    assert.equal(csvq('Read "Dune"'), `"Read ""Dune"""`);
});

test("exportCsv neutralizes formula payloads in habit, category, date, value, and note", () => {
    state.cats = [{ id: "c1", name: "+Health" }];
    state.habits = [
        {
            id: "h1",
            name: "=IMPORTXML(A1)",
            type: "@bool",
            cat: "c1",
            done: { "2026-12-15": "-cmd" },
            notes: { "2026-12-15": "enc" },
        },
    ];

    const lines = exportCsv(() => "=HYPERLINK(B1)").split("\n");
    assert.equal(lines.length, 2);
    assert.equal(
        lines[1],
        `"2026-12-15","'=IMPORTXML(A1)","'+Health","'@bool","'-cmd",yes,,"'=HYPERLINK(B1)"`
    );
});
