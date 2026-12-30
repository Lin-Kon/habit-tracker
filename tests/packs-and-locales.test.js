import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
    buildLocaleSystemHint,
    getLocalePack,
    getLocalePackVersion,
    loadLocalePack,
    registerLocalePack,
    resolveLocaleCode,
    rollbackLocalePack,
    validateLocalePack,
} from "../js/ui/chat/core/chat-locale.js";
import {
    loadJsonPackWithRollback,
    loadVerifiedChatLocalePack,
} from "#infrastructure/pack-loader.js";

const origCaches = Object.getOwnPropertyDescriptor(globalThis, "caches");

afterEach(() => {
    if (origCaches) {
        Object.defineProperty(globalThis, "caches", origCaches);
    } else {
        delete globalThis.caches;
    }
});

function makeFakeCaches() {
    const bucket = new Map();
    return {
        async open() {
            return {
                async match(url) {
                    const hit = bucket.get(url);
                    return hit ? hit.clone() : null;
                },
                async put(url, res) { bucket.set(url, res); },
                async keys() { return [...bucket.keys()].map(url => ({ url })); },
                async delete(url) { return bucket.delete(url); },
            };
        },
        async delete() {
            const had = bucket.size > 0;
            bucket.clear();
            return had;
        },
    };
}

test("js/ui/chat/core has zero host-app imports", () => {
    const coreDir = path.resolve("js/ui/chat/core");
    const files = fs.readdirSync(coreDir).filter(f => f.endsWith(".js"));
    assert.ok(files.length > 0);
    for (const file of files) {
        const src = fs.readFileSync(path.join(coreDir, file), "utf8");
        assert.equal(/#(domain|application|infrastructure|ui)\//.test(src), false, `${file} must not import host aliases`);
        assert.equal(/\.\.\/\.\.\//.test(src), false, `${file} must not escape chat/core`);
    }
});

test("chat-locale supports en, bn, and bn-roman offline fallback and validation", () => {
    assert.equal(resolveLocaleCode("bn-roman"), "bn-roman");
    assert.equal(resolveLocaleCode("bn-BD"), "bn");
    assert.equal(resolveLocaleCode("fr-FR"), "en");
    assert.match(buildLocaleSystemHint({ locale: "bn-roman", addressStyle: "tui" }), /Banglish/);
    assert.match(buildLocaleSystemHint({ locale: "bn", addressStyle: "apni" }), /আপনি/);
    assert.match(buildLocaleSystemHint({ locale: "en", addressStyle: "warm" }), /English/);

    assert.equal(validateLocalePack(null).ok, false);
    assert.equal(validateLocalePack({ code: "__proto__", addressOptions: [{ value: "a" }], toneHints: { a: "hi" } }).ok, false);
    assert.equal(validateLocalePack({ code: "hi", addressOptions: [{ value: "a" }], toneHints: {} }).ok, false);
});

test("loadLocalePack verifies SHA-256 and supports atomic upgrade + rollback", async () => {
    const customV1 = {
        code: "hi",
        label: "Hindi",
        version: "1.0.0",
        addressOptions: [{ value: "tum", label: "Tum" }],
        defaultAddress: "tum",
        toneHints: { tum: "Warm Hindi v1" },
    };
    const regV1 = registerLocalePack("hi", customV1);
    assert.equal(regV1.ok, true);
    assert.equal(getLocalePackVersion("hi"), "1.0.0");

    const v2Json = JSON.stringify({ ...customV1, version: "2.0.0", toneHints: { tum: "Warm Hindi v2" } });
    const v2Hash = crypto.createHash("sha256").update(v2Json).digest("hex");

    // Bad SHA-256 leaves v1 active.
    const badHash = await loadLocalePack("./hi.json", async () => new Response(v2Json, { status: 200 }), { expectedSha256: "0".repeat(64) });
    assert.equal(badHash.ok, false);
    assert.equal(getLocalePackVersion("hi"), "1.0.0");

    // Valid SHA-256 upgrades to v2 and rollback restores v1.
    const good = await loadLocalePack("./hi.json", async () => new Response(v2Json, { status: 200 }), { expectedSha256: v2Hash });
    assert.equal(good.ok, true);
    assert.equal(getLocalePackVersion("hi"), "2.0.0");
    assert.equal(getLocalePack("hi").toneHints.tum, "Warm Hindi v2");

    const rolled = rollbackLocalePack("hi");
    assert.equal(rolled.ok, true);
    assert.equal(getLocalePackVersion("hi"), "1.0.0");
    assert.equal(getLocalePack("hi").toneHints.tum, "Warm Hindi v1");
});

test("loadJsonPackWithRollback preserves cached pack when update fails hash or schema check", async () => {
    Object.defineProperty(globalThis, "caches", { configurable: true, value: makeFakeCaches() });

    const v1Body = JSON.stringify({ code: "en", version: "1.0.0", items: [1, 2] });
    const v1Hash = crypto.createHash("sha256").update(v1Body).digest("hex");
    const m1 = { id: "intel-test", category: "intel", locale: "en", version: "1.0.0", url: "./packs/intel/test.json", sha256: v1Hash };

    const initial = await loadJsonPackWithRollback(m1, { fetchImpl: async () => new Response(v1Body, { status: 200 }) });
    assert.equal(initial.ok, true);
    assert.equal(initial.rolledBack, false);
    assert.equal(initial.source, "network");

    const tampered = await loadJsonPackWithRollback(
        { ...m1, version: "2.0.0", sha256: "f".repeat(64) },
        { forceRefresh: true, fetchImpl: async () => new Response("{}", { status: 200 }) },
    );
    assert.equal(tampered.ok, true);
    assert.equal(tampered.rolledBack, true);
    assert.equal(tampered.source, "rollback");
    assert.equal(tampered.data.version, "1.0.0");
});

test("packs/manifest.json entries match on-disk SHA-256 hashes and loadVerifiedChatLocalePack works offline-safe", async () => {
    const manifestPath = path.resolve("packs/manifest.json");
    const catalog = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    assert.ok(Array.isArray(catalog.packs) && catalog.packs.length >= 16);

    for (const entry of catalog.packs) {
        const rel = String(entry.url || "").replace(/^\.\//, "");
        const abs = path.resolve(rel);
        assert.equal(fs.existsSync(abs), true, `Missing pack file: ${rel}`);
        const buf = fs.readFileSync(abs);
        const actualHash = crypto.createHash("sha256").update(buf).digest("hex");
        assert.equal(buf.byteLength, entry.bytes, `Byte size mismatch for ${entry.id}`);
        assert.equal(actualHash, entry.sha256, `SHA-256 mismatch for ${entry.id}`);
    }

    Object.defineProperty(globalThis, "caches", { configurable: true, value: makeFakeCaches() });
    const registered = [];
    const localFetch = async url => {
        const rel = String(url).replace(/^\.\//, "");
        return new Response(fs.readFileSync(path.resolve(rel)), { status: 200 });
    };
    const res = await loadVerifiedChatLocalePack("bn-roman", {
        fetchImpl: localFetch,
        register: (code, pack) => {
            registered.push({ code, version: pack.version });
            return registerLocalePack(code, pack);
        },
    });
    assert.equal(res.ok, true);
    assert.equal(res.manifest.id, "chat-locale-bn-roman");
    assert.equal(registered[0].code, "bn-roman");
});
