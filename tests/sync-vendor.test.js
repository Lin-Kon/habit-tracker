import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { syncVendor } from "../tools/sync-vendor.mjs";
import { checkVendor } from "../tools/check-vendor.mjs";

function makeFixture() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vendor-sync-"));
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({
        dependencies: { "demo-pkg": "1.0.0" }
    }));
    fs.writeFileSync(path.join(dir, "package-lock.json"), JSON.stringify({
        packages: {
            "node_modules/demo-pkg": {
                version: "1.0.0",
                resolved: "git+ssh://git@github.com/example/demo-pkg.git#abcdef123456"
            }
        }
    }));
    const srcDir = path.join(dir, "node_modules", "demo-pkg", "src");
    fs.mkdirSync(srcDir, { recursive: true });
    fs.writeFileSync(path.join(dir, "node_modules", "demo-pkg", "package.json"), JSON.stringify({
        name: "demo-pkg",
        version: "1.0.0"
    }));
    fs.writeFileSync(path.join(srcDir, "index.js"), `import "./helper.js";\nexport const x = 1;\n`);
    fs.writeFileSync(path.join(srcDir, "helper.js"), `export const y = 2;\n`);
    fs.writeFileSync(path.join(dir, "index.html"), `<script type="importmap">{"imports":{"demo-pkg":"./vendor/demo-pkg/index.js"}}</script>`);
    return dir;
}

test("syncVendor copies files, records manifest, and preserves unrelated vendor files", () => {
    const dir = makeFixture();
    try {
        const unrelatedDir = path.join(dir, "vendor", "other-lib");
        fs.mkdirSync(unrelatedDir, { recursive: true });
        fs.writeFileSync(path.join(unrelatedDir, "keep.js"), "// keep me");

        const manifest = syncVendor({ rootDir: dir });
        assert.equal(manifest.packages["demo-pkg"].version, "1.0.0");
        assert.equal(manifest.packages["demo-pkg"].resolved, "git+ssh://git@github.com/example/demo-pkg.git#abcdef123456");
        assert.deepEqual(manifest.packages["demo-pkg"].files, ["helper.js", "index.js"]);
        assert.equal(fs.existsSync(path.join(dir, "vendor", "other-lib", "keep.js")), true);
        assert.deepEqual(checkVendor({ rootDir: dir }), []);

        // Remove helper.js from source and re-sync: stale tracked file should be removed.
        fs.unlinkSync(path.join(dir, "node_modules", "demo-pkg", "src", "helper.js"));
        const nextManifest = syncVendor({ rootDir: dir });
        assert.deepEqual(nextManifest.packages["demo-pkg"].files, ["index.js"]);
        assert.equal(fs.existsSync(path.join(dir, "vendor", "demo-pkg", "helper.js")), false);

        // checkVendor should now report the broken relative import in index.js.
        const errors = checkVendor({ rootDir: dir });
        assert.equal(errors.some(e => e.includes("Broken relative import")), true);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("checkVendor detects missing vendor files and missing importmap targets", () => {
    const dir = makeFixture();
    try {
        syncVendor({ rootDir: dir });
        fs.unlinkSync(path.join(dir, "vendor", "demo-pkg", "index.js"));
        const errors = checkVendor({ rootDir: dir });
        assert.equal(errors.some(e => e.includes("Missing vendored file: vendor/demo-pkg/index.js")), true);
        assert.equal(errors.some(e => e.includes("Missing importmap target")), true);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
