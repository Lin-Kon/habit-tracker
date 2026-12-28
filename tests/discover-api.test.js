import test from "node:test";
import assert from "node:assert/strict";
import {
    createOpenLibraryWikipediaAdapter,
    extractYouTubeVideoId,
    fetchOpenGraphPreview,
    fetchYouTubeOEmbed,
    getDiscoverAdapter,
    registerDiscoverAdapter,
    resetDiscoverAdapter,
    searchDiscoverRemote,
    syncDiscoverAdapterFromSettings,
} from "../js/infrastructure/discover-api.js";

test.afterEach(() => {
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
