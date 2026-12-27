import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
    loadJsonPack,
    loadPackCatalog,
    loadPackById,
    loadBestPack,
    listCachedPackUrls,
    deletePack,
    clearAllPacks
} from "../js/infrastructure/pack-loader.js";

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
                async delete(url) { return bucket.delete(url); }
            };
        },
        async delete() {
            const had = bucket.size > 0;
            bucket.clear();
            return had;
        }
    };
}

const VALID_MANIFEST = {
    id: "sample-pack",
    category: "samples",
    locale: "en",
    version: "1.0.0",
    url: "./packs/sample.json"
};

test("pack-loader handles unavailable CacheStorage gracefully", async () => {
    delete globalThis.caches;
    assert.deepEqual(await listCachedPackUrls(), []);
    assert.equal(await deletePack("./packs/sample.json"), false);
    assert.equal(await clearAllPacks(), false);
});

test("loadJsonPack validates manifest and handles fetch/network/HTTP/JSON/integrity errors", async () => {
    Object.defineProperty(globalThis, "caches", { configurable: true, value: makeFakeCaches() });

    const invalid = await loadJsonPack({ id: "" });
    assert.equal(invalid.ok, false);

    const offline = await loadJsonPack(VALID_MANIFEST, {
        fetchImpl: async () => { throw new Error("network down"); }
    });
    assert.equal(offline.ok, false);
    assert.equal(offline.offline, true);
    assert.match(offline.error, /network down/);

    const httpErr = await loadJsonPack(VALID_MANIFEST, {
        fetchImpl: async () => ({ ok: false, status: 503 })
    });
    assert.equal(httpErr.ok, false);
    assert.match(httpErr.error, /503/);

    const badJson = await loadJsonPack(VALID_MANIFEST, {
        fetchImpl: async () => new Response("{bad-json", { status: 200 })
    });
    assert.equal(badJson.ok, false);
    assert.match(badJson.error, /not valid JSON/);

    const badHash = await loadJsonPack(
        { ...VALID_MANIFEST, sha256: "0".repeat(64) },
        { fetchImpl: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }) }
    );
    assert.equal(badHash.ok, false);
    assert.match(badHash.error, /SHA-256 mismatch/);
});

test("loadJsonPack caches network response, serves cache, supports forceRefresh, and manages cached packs", async () => {
    Object.defineProperty(globalThis, "caches", { configurable: true, value: makeFakeCaches() });

    let calls = 0;
    const fetchImpl = async () => {
        calls += 1;
        return new Response(JSON.stringify({ version: calls }), { status: 200 });
    };

    const first = await loadJsonPack(VALID_MANIFEST, { fetchImpl });
    assert.equal(first.ok, true);
    assert.equal(first.source, "network");
    assert.deepEqual(first.data, { version: 1 });

    const cached = await loadJsonPack(VALID_MANIFEST, { fetchImpl });
    assert.equal(cached.ok, true);
    assert.equal(cached.source, "cache");
    assert.deepEqual(cached.data, { version: 1 });
    assert.equal(calls, 1);

    const refreshed = await loadJsonPack(VALID_MANIFEST, { fetchImpl, forceRefresh: true });
    assert.equal(refreshed.ok, true);
    assert.equal(refreshed.source, "network");
    assert.deepEqual(refreshed.data, { version: 2 });

    assert.deepEqual(await listCachedPackUrls(), [VALID_MANIFEST.url]);
    assert.equal(await deletePack(VALID_MANIFEST.url), true);
    assert.deepEqual(await listCachedPackUrls(), []);

    await loadJsonPack(VALID_MANIFEST, { fetchImpl });
    assert.equal(await clearAllPacks(), true);
    assert.deepEqual(await listCachedPackUrls(), []);
});

test("loadPackCatalog, loadPackById, and loadBestPack resolve, cache, and report missing packs", async () => {
    Object.defineProperty(globalThis, "caches", { configurable: true, value: makeFakeCaches() });

    const catalog = {
        version: "1.0.0",
        packs: [
            { id: "locale-en", category: "locales", locale: "en", version: "1.0.0", url: "./packs/locales/en.json" },
            { id: "sample-social", category: "samples", locale: "en", version: "1.0.0", url: "./packs/samples/social-sample.json" },
        ],
    };
    const payloads = {
        "./packs/manifest.json": catalog,
        "./packs/locales/en.json": { locale: "en", strings: { hello: "hi" } },
        "./packs/samples/social-sample.json": { friends: [{ id: "mira" }] },
    };
    const fetchCalls = [];
    const fetchImpl = async url => {
        fetchCalls.push(url);
        if (!(url in payloads)) { return { ok: false, status: 404 }; }
        return new Response(JSON.stringify(payloads[url]), { status: 200 });
    };

    const cat1 = await loadPackCatalog(undefined, { fetchImpl });
    assert.equal(cat1.ok, true);
    assert.equal(cat1.source, "network");
    assert.equal(cat1.packs.length, 2);

    const cat2 = await loadPackCatalog(undefined, { fetchImpl });
    assert.equal(cat2.ok, true);
    assert.equal(cat2.source, "cache");
    assert.deepEqual(fetchCalls, ["./packs/manifest.json"]);

    const byId = await loadPackById("sample-social", { fetchImpl, verifyHash: false });
    assert.equal(byId.ok, true);
    assert.deepEqual(byId.data, { friends: [{ id: "mira" }] });

    const missing = await loadPackById("does-not-exist", { fetchImpl });
    assert.equal(missing.ok, false);
    assert.match(missing.error, /not found/i);

    const best = await loadBestPack("locales", "bn-BD", { fetchImpl, verifyHash: false });
    assert.equal(best.ok, true);
    assert.equal(best.manifest.id, "locale-en");
    assert.deepEqual(best.data, { locale: "en", strings: { hello: "hi" } });

    const noCat = await loadBestPack("media", "en", { fetchImpl });
    assert.equal(noCat.ok, false);
    assert.match(noCat.error, /No pack available/i);
});
