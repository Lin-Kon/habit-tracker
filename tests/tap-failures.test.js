// tests/tap-failures.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { extractFailedTests, isTapOutput } from "../tools/tap-failures.mjs";

const plainPaint = (_format, text) => text;

test("isTapOutput detects TAP headers and ok/not ok lines only", () => {
    assert.equal(isTapOutput("TAP version 13\nok 1 - passes"), true);
    assert.equal(isTapOutput("not ok 2 - fails"), true);
    assert.equal(isTapOutput("js/app.js: 2 errors found"), false);
});

test("extractFailedTests skips passing tests and renders multi-line YAML error with diff", () => {
    const tap = [
        "TAP version 13",
        "ok 1 - passing test",
        "  ---",
        "  duration_ms: 1.2",
        "  ...",
        "not ok 2 - converts minutes to hours (14.6ms)",
        "  ---",
        "  duration_ms: 14.6",
        "  error: |-",
        "    Expected values to be strictly equal:",
        "    2 !== 0",
        "  expected: 2",
        "  actual: 0",
        "  ...",
    ].join("\n");

    const out = extractFailedTests(tap, plainPaint);

    assert.equal(out.includes("passing test"), false);
    assert.match(out, /✖ converts minutes to hours/);
    assert.match(out, /Expected values to be strictly equal:/);
    assert.match(out, /2 !== 0/);
    assert.match(out, /\+ expected: 2/);
    assert.match(out, /- actual:\s+0/);
});

test("extractFailedTests skips node: frames and prints source snippet around assertion line", () => {
    const dir = mkdtempSync(join(tmpdir(), "tap-failures-"));
    try {
        const testFile = join(dir, "sample.test.js");
        writeFileSync(
            testFile,
            [
                "import assert from 'node:assert/strict';",
                "const expected = 2;",
                "const actual = 0;",
                "assert.equal(actual, expected);",
                "export { expected, actual };",
            ].join("\n"),
            "utf8"
        );

        const fileUrl = pathToFileURL(testFile).href;
        const tap = [
            "TAP version 13",
            "not ok 1 - checks snippet",
            "  ---",
            `  location: '${testFile}:1:1'`,
            "  error: 'mismatch'",
            "  stack: |-",
            "    at strictEqual (node:assert/strict:120:10)",
            `    at TestContext.<anonymous> (${fileUrl}:4:8)`,
            "  ...",
        ].join("\n");

        const out = extractFailedTests(tap, plainPaint);

        assert.match(out, /sample\.test\.js:4:8/);
        assert.match(out, />\s+4 \| assert\.equal\(actual, expected\);/);
        assert.match(out, /\s+3 \| const actual = 0;/);
        assert.match(out, /\s+5 \| export \{ expected, actual \};/);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test("extractFailedTests falls back to location when stack has no user frames", () => {
    const tap = [
        "TAP version 13",
        "not ok 1 - fallback location",
        "  ---",
        "  location: 'D:\\\\app\\\\habit-tracker\\\\tests\\\\goals-logic.test.js:40:1'",
        "  error: 'boom'",
        "  stack: |-",
        "    at internal (node:internal/test_runner/test:10:5)",
        "  ...",
    ].join("\n");

    const out = extractFailedTests(tap, plainPaint);

    assert.match(out, /at D:\\app\\habit-tracker\\tests\\goals-logic\.test\.js:40:1/);
});
