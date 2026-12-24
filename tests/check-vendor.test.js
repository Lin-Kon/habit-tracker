import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkVendor } from "../tools/check-vendor.mjs";

function makeTempProject() {
    return fs.mkdtempSync(path.join(os.tmpdir(), "habit-vendor-"));
}

test("checkVendor reports missing manifest", () => {
    const dir = makeTempProject();
    try {
        const errors = checkVendor({ rootDir: dir });
        assert.equal(errors.length, 1);
        assert.match(errors[0], /Missing vendor\/vendor-manifest\.json/);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("checkVendor passes when manifest files, relative imports, and importmap targets exist", () => {
    const dir = makeTempProject();
    try {
        fs.mkdirSync(path.join(dir, "vendor", "pkg"), { recursive: true });
        fs.writeFileSync(path.join(dir, "vendor", "pkg", "helper.js"), "export const ok = true;\n");
        fs.writeFileSync(path.join(dir, "vendor", "pkg", "index.js"), "import { ok } from './helper.js';\nexport { ok };\n");
        fs.writeFileSync(
            path.join(dir, "vendor", "vendor-manifest.json"),
            JSON.stringify({ packages: { pkg: { files: ["index.js", "helper.js"] } } })
        );
        fs.writeFileSync(
            path.join(dir, "index.html"),
            "<script type=\"importmap\">{\"imports\":{\"pkg\":\"./vendor/pkg/index.js\"}}</script>\n"
        );
        assert.deepEqual(checkVendor({ rootDir: dir }), []);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("checkVendor detects missing files, broken relative imports, and missing importmap targets", () => {
    const dir = makeTempProject();
    try {
        fs.mkdirSync(path.join(dir, "vendor", "pkg"), { recursive: true });
        fs.writeFileSync(path.join(dir, "vendor", "pkg", "index.js"), "import './missing.js';\n");
        fs.writeFileSync(
            path.join(dir, "vendor", "vendor-manifest.json"),
            JSON.stringify({ packages: { pkg: { files: ["index.js", "absent.js"] } } })
        );
        fs.writeFileSync(
            path.join(dir, "index.html"),
            "<script type=\"importmap\">{\"imports\":{\"pkg\":\"./vendor/pkg/gone.js\"}}</script>\n"
        );
        const errors = checkVendor({ rootDir: dir });
        assert.equal(errors.length, 3);
        assert.match(errors[0], /Broken relative import "\.\/missing\.js"/);
        assert.match(errors[1], /Missing vendored file: vendor\/pkg\/absent\.js/);
        assert.match(errors[2], /Missing importmap target "\.\/vendor\/pkg\/gone\.js"/);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
