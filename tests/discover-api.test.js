import test from "node:test";
import assert from "node:assert/strict";
import {
    clearDiscoverCache,
    createCircuitBreaker,
    createDiscoverCache,
    createDiscoverResilience,
    createOpenLibraryWikipediaAdapter,
    fetchGoodreadsBookPreview,
    fetchImdbShowPreview,
    fetchOpenGraphPreview,
    fetchYouTubeOEmbed,
    getDiscoverAdapter,
    getDiscoverHealth,
    registerDiscoverAdapter,
    resetDiscoverAdapter,
    searchDiscoverRemote,
    syncDiscoverAdapterFromSettings,
} from "../js/infrastructure/discover-api.js";

test.afterEach(() => {
    clearDiscoverCache();
    resetDiscoverAdapter();
});

test("default discover adapter is offline-sample and filters by kind and query", async () => {
    const adapter = getDiscoverAdapter();
    assert.equal(adapter.id, "offline-sample");
    assert.equal(adapter.isConfigured(), false);

    const books = await searchDiscoverRemote("book", "");
    assert.equal(books.ok, true);
    assert.equal(books.offline, true);
    assert.equal(books.source, "sample");
    assert.ok(books.items.length >= 1);
    assert.ok(books.items.every(it => it.type === "book"));
});

test("registerDiscoverAdapter routes remote lookups and normalizes results", async () => {
    registerDiscoverAdapter({
        id: "openlibrary-mock",
        isConfigured: () => true,
        async searchBooks(query) {
            return {
                ok: true,
                source: "openlibrary-mock",
                items: [
                    {
                        id: "ol-1",
                        type: "book",
                        title: `Result for ${query}`,
                        creator: "Test Author",
                        status: "planned",
                        tags: ["reading"],
                    },
                ],
            };
        },
    });

    const res = await searchDiscoverRemote("book", "systems");
    assert.equal(res.ok, true);
    assert.equal(res.offline, false);
    assert.equal(res.source, "openlibrary-mock");
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].title, "Result for systems");
    assert.equal(res.items[0].type, "book");
});

test("searchDiscoverRemote falls back cleanly when a configured adapter throws", async () => {
    registerDiscoverAdapter({
        id: "failing-api",
        isConfigured: () => true,
        async searchWiki() {
            throw new Error("Network down");
        },
    });

    const res = await searchDiscoverRemote("wiki", "");
    assert.equal(res.ok, true);
    assert.equal(res.offline, true);
    assert.equal(res.source, "fallback");
    assert.equal(res.error, "Network down");
    assert.ok(res.items.length >= 1);
    assert.ok(res.items.every(it => it.type === "wiki" || it.type === "technique"));
});

test("createOpenLibraryWikipediaAdapter normalizes Open Library book results", async () => {
    const adapter = createOpenLibraryWikipediaAdapter({
        fetchImpl: async url => {
            assert.match(url, /openlibrary\.org\/search\.json\?q=atomic/);
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    docs: [
                        {
                            key: "/works/OL123W",
                            title: "Atomic Habits",
                            author_name: ["James Clear"],
                            first_publish_year: 2018,
                            subject: ["Habits", "Self-improvement"],
                        },
                    ],
                }),
            };
        },
    });
    registerDiscoverAdapter(adapter);
    const res = await searchDiscoverRemote("book", "atomic");
    assert.equal(res.ok, true);
    assert.equal(res.offline, false);
    assert.equal(res.source, "open-library");
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].type, "book");
    assert.equal(res.items[0].title, "Atomic Habits");
    assert.equal(res.items[0].creator, "James Clear · 2018");
});

test("createOpenLibraryWikipediaAdapter normalizes Wikipedia summary results", async () => {
    const adapter = createOpenLibraryWikipediaAdapter({
        fetchImpl: async url => {
            assert.match(url, /en\.wikipedia\.org\/w\/api\.php/);
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    query: {
                        pages: {
                            "42": {
                                pageid: 42,
                                index: 1,
                                title: "Spaced repetition",
                                extract: "Spaced repetition is an evidence-based learning technique.",
                            },
                        },
                    },
                }),
            };
        },
    });
    registerDiscoverAdapter(adapter);
    const res = await searchDiscoverRemote("wiki", "spaced repetition");
    assert.equal(res.ok, true);
    assert.equal(res.offline, false);
    assert.equal(res.source, "wikipedia");
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].type, "wiki");
    assert.equal(res.items[0].title, "Spaced repetition");
    assert.match(res.items[0].summary, /learning technique/);
});

test("syncDiscoverAdapterFromSettings toggles between offline-sample and live adapter", () => {
    syncDiscoverAdapterFromSettings({ discoverPrefs: { liveLookupEnabled: false } });
    assert.equal(getDiscoverAdapter().id, "offline-sample");

    syncDiscoverAdapterFromSettings(
        { discoverPrefs: { liveLookupEnabled: true } },
        { fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({}) }) },
    );
    assert.equal(getDiscoverAdapter().id, "open-library-wikipedia");

    syncDiscoverAdapterFromSettings({ discoverPrefs: { liveLookupEnabled: false } });
    assert.equal(getDiscoverAdapter().id, "offline-sample");
});

test("createOpenLibraryWikipediaAdapter normalizes TVmaze show and Wikidata entity results", async () => {
    const adapter = createOpenLibraryWikipediaAdapter({
        fetchImpl: async url => {
            if (url.includes("api.tvmaze.com")) {
                return {
                    ok: true,
                    status: 200,
                    json: async () => ([
                        {
                            show: {
                                id: 99,
                                name: "Severance",
                                premiered: "2022-02-18",
                                webChannel: { name: "Apple TV+" },
                                genres: ["Drama", "Sci-Fi"],
                                summary: "<p>A workplace <b>mystery</b>.</p>",
                            },
                        },
                    ]),
                };
            }
            if (url.includes("wikidata.org")) {
                return {
                    ok: true,
                    status: 200,
                    json: async () => ({
                        search: [
                            { id: "Q42", label: "Douglas Adams", description: "English author and humorist" },
                        ],
                    }),
                };
            }
            return { ok: true, status: 200, json: async () => ({}) };
        },
    });
    registerDiscoverAdapter(adapter);

    const media = await searchDiscoverRemote("media", "severance");
    assert.equal(media.ok, true);
    assert.equal(media.offline, false);
    assert.equal(media.source, "tvmaze");
    assert.equal(media.items[0].type, "show");
    assert.equal(media.items[0].title, "Severance");
    assert.equal(media.items[0].creator, "Apple TV+ · 2022");
    assert.equal(media.items[0].summary, "A workplace mystery.");

    const wd = await searchDiscoverRemote("wikidata", "douglas");
    assert.equal(wd.ok, true);
    assert.equal(wd.offline, false);
    assert.equal(wd.source, "wikidata");
    assert.equal(wd.items[0].type, "wiki");
    assert.equal(wd.items[0].title, "Douglas Adams");
    assert.equal(wd.items[0].summary, "English author and humorist");
});

test("createDiscoverCache handles fresh TTL, stale grace, LRU eviction, and corrupt storage", () => {
    let clock = 1_000_000;
    const store = new Map();
    const fakeStorage = {
        getItem: k => store.get(k) ?? null,
        setItem: (k, v) => store.set(k, v),
        removeItem: k => store.delete(k),
    };
    const cache = createDiscoverCache({ storage: fakeStorage, maxEntries: 8, now: () => clock });
    cache.set("k1", { ok: 1 }, { ttlMs: 1000, staleTtlMs: 5000 });
    assert.equal(cache.get("k1")?.fresh, true);
    clock += 1500;
    const stale = cache.get("k1");
    assert.equal(stale?.fresh, false);
    assert.equal(stale?.stale, true);
    clock += 4000;
    assert.equal(cache.get("k1"), null);

    // LRU cap enforcement (maxEntries minimum is 8)
    for (let i = 0; i < 10; i += 1) {
        cache.set(`item_${i}`, i, { ttlMs: 10_000, staleTtlMs: 20_000 });
    }
    assert.equal(cache.size(), 8);
    assert.equal(cache.get("item_0"), null);
    assert.equal(cache.get("item_9")?.value, 9);

    // Corrupt JSON does not throw
    store.set("lifeos_discover_cache_v1", "{bad-json");
    const recovered = createDiscoverCache({ storage: fakeStorage, now: () => clock });
    assert.equal(recovered.size(), 0);
});

test("resilient adapter caches hits, deduplicates in-flight calls, and falls back to stale cache", async () => {
    let clock = 1_000;
    let calls = 0;
    let shouldFail = false;
    const runtime = createDiscoverResilience({ storage: null, now: () => clock });
    const adapter = createOpenLibraryWikipediaAdapter({
        resilience: runtime,
        maxRetries: 0,
        retryDelayMs: 0,
        fetchImpl: async (_url, init) => {
            calls += 1;
            assert.equal(init.credentials, "omit");
            assert.equal(init.referrerPolicy, "no-referrer");
            await new Promise(r => setTimeout(r, 15));
            if (shouldFail) { throw new Error("Upstream 503"); }
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    docs: [{ key: "/works/OL1W", title: "Deep Work", author_name: ["Cal Newport"] }],
                }),
            };
        },
    });

    // Two concurrent identical requests trigger only 1 fetch
    const [a, b] = await Promise.all([adapter.searchBooks("deep work"), adapter.searchBooks("deep work")]);
    assert.equal(calls, 1);
    assert.equal(a.items[0].title, "Deep Work");
    assert.equal(b.items[0].title, "Deep Work");
    assert.equal(runtime.stats.deduped, 1);

    // Fresh cache hit triggers 0 new fetches
    const cached = await adapter.searchBooks("deep work");
    assert.equal(calls, 1);
    assert.equal(cached.cached, true);
    assert.equal(cached.stale, false);

    // Expire TTL -> upstream failure serves stale copy instead of losing results
    clock += 25 * 60 * 60 * 1000;
    shouldFail = true;
    const stale = await adapter.searchBooks("deep work");
    assert.equal(calls, 2);
    assert.equal(stale.ok, true);
    assert.equal(stale.cached, true);
    assert.equal(stale.stale, true);
    assert.equal(stale.items[0].title, "Deep Work");
});

test("circuit breaker opens on repeated transient errors, ignores 404, and recovers on half_open probe", () => {
    let clock = 5000;
    const breaker = createCircuitBreaker({ failureThreshold: 2, cooldownMs: 10_000, now: () => clock });
    breaker.recordFailure("tvmaze", { error: "404", transient: false });
    assert.equal(breaker.canRequest("tvmaze").allowed, true);
    breaker.recordFailure("tvmaze", { error: "503", transient: true });
    assert.equal(breaker.canRequest("tvmaze").state, "closed");
    breaker.recordFailure("tvmaze", { error: "503", transient: true });
    assert.equal(breaker.canRequest("tvmaze").allowed, false);
    assert.equal(breaker.canRequest("tvmaze").state, "open");

    clock += 10_000;
    assert.equal(breaker.canRequest("tvmaze").state, "half_open");
    breaker.recordSuccess("tvmaze");
    assert.equal(breaker.canRequest("tvmaze").state, "closed");
});

test("rate limiter enforces token bucket and 429 Retry-After without hammering upstream", async () => {
    let clock = 10_000;
    let calls = 0;
    const runtime = createDiscoverResilience({
        storage: null,
        now: () => clock,
        limits: { "open-library": { capacity: 1, refillMs: 5000 } },
    });
    const adapter = createOpenLibraryWikipediaAdapter({
        resilience: runtime,
        maxRetries: 0,
        retryDelayMs: 0,
        fetchImpl: async () => {
            calls += 1;
            return {
                ok: false,
                status: 429,
                headers: { get: k => (k.toLowerCase() === "retry-after" ? "10" : null) },
            };
        },
    });

    const first = await adapter.searchBooks("alpha");
    assert.equal(first.ok, false);
    assert.equal(calls, 1);

    const second = await adapter.searchBooks("beta");
    assert.equal(second.ok, false);
    assert.equal(second.rateLimited, true);
    assert.equal(calls, 1); // blocked locally before hitting fetch

    clock += 11_000;
    const third = await adapter.searchBooks("gamma");
    assert.equal(third.ok, false);
    assert.equal(calls, 2);
});

test("searchAll keeps healthy providers working when one upstream fails (partial degradation)", async () => {
    const adapter = createOpenLibraryWikipediaAdapter({
        maxRetries: 0,
        retryDelayMs: 0,
        fetchImpl: async url => {
            if (url.includes("api.tvmaze.com")) {
                return { ok: false, status: 503 };
            }
            if (url.includes("openlibrary.org")) {
                return { ok: true, status: 200, json: async () => ({ docs: [{ key: "/works/OL2W", title: "Dune" }] }) };
            }
            if (url.includes("en.wikipedia.org")) {
                return { ok: true, status: 200, json: async () => ({ query: { pages: { "1": { pageid: 1, title: "Dune" } } } }) };
            }
            return { ok: true, status: 200, json: async () => ({ search: [{ id: "Q1", label: "Dune" }] }) };
        },
    });

    const res = await adapter.searchAll("dune");
    assert.equal(res.ok, true);
    assert.equal(res.partial, true);
    assert.deepEqual(res.degradedProviders, ["tvmaze"]);
    assert.ok(res.items.length >= 3);
});

test("preview helpers make zero network calls when offline and validate unsafe OG URLs", async () => {
    let calls = 0;
    const spyFetch = async () => {
        calls += 1;
        return { ok: true, status: 200, json: async () => ({ title: "Demo" }) };
    };

    const yt = await fetchYouTubeOEmbed("dQw4w9WgXcQ", { fetchImpl: spyFetch, allowNetwork: false });
    assert.equal(yt.ok, false);
    assert.equal(yt.skippedNetwork, true);
    assert.equal(yt.videoId, "dQw4w9WgXcQ");

    const imdb = await fetchImdbShowPreview("tt0903747", { fetchImpl: spyFetch, allowNetwork: false });
    assert.equal(imdb.ok, false);
    assert.equal(imdb.skippedNetwork, true);
    assert.equal(imdb.imdbId, "tt0903747");

    const gr = await fetchGoodreadsBookPreview("https://www.goodreads.com/book/show/40121378-atomic-habits", { fetchImpl: spyFetch, allowNetwork: false });
    assert.equal(gr.ok, false);
    assert.equal(gr.skippedNetwork, true);
    assert.equal(gr.title, "Atomic Habits");

    const badOg = await fetchOpenGraphPreview("https://user:pass@example.com/page", {
        proxyUrl: "https://proxy.example.com",
        fetchImpl: spyFetch,
    });
    assert.equal(badOg.ok, false);
    assert.match(badOg.error, /valid http/i);
    assert.equal(calls, 0);
});

test("syncDiscoverAdapterFromSettings reuses live adapter instance and exposes health", () => {
    syncDiscoverAdapterFromSettings({ discoverPrefs: { liveLookupEnabled: true } });
    const a1 = getDiscoverAdapter();
    assert.equal(a1.id, "open-library-wikipedia");
    syncDiscoverAdapterFromSettings({ discoverPrefs: { liveLookupEnabled: true } });
    const a2 = getDiscoverAdapter();
    assert.equal(a1, a2);
    const health = getDiscoverHealth();
    assert.equal(health.adapterId, "open-library-wikipedia");
    assert.equal(health.networkEnabled, true);
});
