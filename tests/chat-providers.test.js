import { test } from "node:test";
import assert from "node:assert/strict";
import {
    esc,
    formatReply,
    getChatProvider,
    listChatTargets,
    registerChatProvider
} from "#ui/chat-providers.js";

function createFakeLocalStorage(initial = {}) {
    const data = new Map(Object.entries(initial));
    return {
        data,
        getItem: k => (data.has(k) ? data.get(k) : null),
        setItem: (k, v) => { data.set(k, String(v)); },
        removeItem: k => { data.delete(k); }
    };
}

async function withLocalStorage(ls, fn) {
    const prev = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", { value: ls, configurable: true, writable: true });
    try {
        return await fn();
    } finally {
        if (prev) {
            Object.defineProperty(globalThis, "localStorage", prev);
        } else {
            delete globalThis.localStorage;
        }
    }
}

test("registerChatProvider validates kind and exposes custom person targets in listChatTargets", () => {
    assert.throws(() => registerChatProvider(null), /kind/i);
    assert.throws(() => registerChatProvider({}), /kind/i);

    const messages = [];
    const personProvider = registerChatProvider({
        kind: "person",
        capabilities: { streaming: false, clear: false, copy: true },
        listTargets: () => [{ kind: "person", id: "p_1", name: "Alex", emoji: "🧑" }],
        resolve: id => (id === "p_1" ? { kind: "person", id: "p_1", name: "Alex", emoji: "🧑" } : null),
        getStatus: () => ({ label: "Online", state: "on" }),
        getStarters: () => ["Catch up?"],
        getEmptyCopy: t => ({ title: `Message ${t.name}`, subtitle: "Direct chat" }),
        getHistory: () => messages,
        getPlaceholder: t => `Message ${t.name}...`,
        getSendLabel: () => "Send",
        send: (_target, text) => { messages.push({ role: "user", content: text }); }
    });

    assert.equal(getChatProvider("person"), personProvider);
    assert.equal(getChatProvider("does-not-exist"), null);

    const listed = listChatTargets().find(t => t.kind === "person" && t.id === "p_1");
    assert.deepEqual(listed, { kind: "person", id: "p_1", name: "Alex", emoji: "🧑" });

    personProvider.send(personProvider.resolve("p_1"), "Hey Alex!");
    assert.deepEqual(personProvider.getHistory(), [{ role: "user", content: "Hey Alex!" }]);
});

test("support provider saves feedback locally and clears history via onClear", async () => {
    const ls = createFakeLocalStorage();
    let renders = 0;
    const ctx = { renderDialog: () => { renders += 1; } };

    await withLocalStorage(ls, async () => {
        const support = getChatProvider("support");
        assert.ok(support, "support provider should be registered by default");

        // Empty prompts should be ignored.
        support.send(support.resolve(), "", ctx);
        assert.equal(support.getHistory().length, 0);
        assert.equal(renders, 0);

        // Saving a note appends user + local confirmation messages.
        support.send(support.resolve(), "Dark mode contrast looks great", ctx);
        const saved = support.getHistory();
        assert.equal(saved.length, 2);
        assert.deepEqual(saved[0], { role: "user", content: "Dark mode contrast looks great" });
        assert.equal(saved[1].role, "assistant");
        assert.match(saved[1].content, /Saved locally/i);
        assert.equal(renders, 1);

        // Clearing resets the localStorage inbox and triggers a re-render.
        support.onClear(support.resolve(), ctx);
        assert.deepEqual(support.getHistory(), []);
        assert.equal(ls.getItem("habit-tracker-v1-support"), "[]");
        assert.equal(renders, 2);
    });
});

test("esc and formatReply sanitize HTML while preserving inline formatting and lists", () => {
    assert.equal(esc(`<script>"x"&'y'</script>`), "&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;");
    assert.equal(
        formatReply("Use **bold** and `code`\n\n- one\n- two"),
        "<p>Use <strong>bold</strong> and <code>code</code></p><ul><li>one</li><li>two</li></ul>"
    );
});

test("formatReply renders rich markdown safely and blocks unsafe URLs", () => {
    const out = formatReply([
        "## Title",
        "1. First\n2. Second",
        "> Quoted note",
        "Use *italic*, ~~old~~, [Docs](https://example.com) and [Bad](javascript:alert(1))",
        "```js\nconst x = 1 < 2;\n```"
    ].join("\n\n"));

    assert.match(out, /<h4 class="cchat-md-h">Title<\/h4>/);
    assert.match(out, /<ol><li>First<\/li><li>Second<\/li><\/ol>/);
    assert.match(out, /<blockquote>Quoted note<\/blockquote>/);
    assert.match(out, /<em>italic<\/em>/);
    assert.match(out, /<del>old<\/del>/);
    assert.match(out, /<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">Docs<\/a>/);
    assert.doesNotMatch(out, /<a[^>]+javascript:/i);
    assert.match(out, /<div class="cchat-code"><div class="cchat-code-hd"><span>js<\/span><\/div><pre><code>const x = 1 &lt; 2;<\/code><\/pre><\/div>/);
});

test("createChatRegistry returns an isolated standalone registry", async () => {
    const { createChatRegistry } = await import("#ui/chat/core/chat-core.js");
    const reg = createChatRegistry();
    assert.equal(reg.list().length, 0);
    assert.throws(() => reg.register({}), /kind/i);

    reg.register({
        kind: "demo",
        listTargets: () => [{ kind: "demo", id: "1", name: "Demo", emoji: "💬" }],
    });
    assert.equal(reg.list().length, 1);
    assert.equal(reg.listTargets().length, 1);
    assert.equal(reg.unregister("demo"), true);
    assert.equal(reg.get("demo"), null);
    assert.equal(reg.listTargets().length, 0);
});

test("createChatSettings persists preferences with autoRead enabled by default", async () => {
    const ls = createFakeLocalStorage();
    const { createChatSettings } = await import("#ui/chat/core/chat-core.js");
    await withLocalStorage(ls, async () => {
        const store = createChatSettings("test-chat-settings");
        const init = store.read();
        assert.equal(init.autoRead, true);
        assert.equal(init.autoReadPrompted, false);
        assert.equal(init.typingEffect, true);

        const updated = store.update({ autoRead: false, autoReadPrompted: true, density: "compact" });
        assert.equal(updated.autoRead, false);
        assert.equal(store.read().density, "compact");

        const reset = store.reset();
        assert.equal(reset.autoRead, true);
        assert.equal(reset.density, "comfortable");
    });
});

test("pickBestVoice favors natural voices, matches gender, and honors explicit voiceURI", async () => {
    const { pickBestVoice, stripForSpeech, formatDuration } = await import("#ui/chat/core/chat-core.js");
    const voices = [
        { name: "Microsoft David Desktop", lang: "en-US", voiceURI: "david", default: true },
        { name: "Microsoft Aria Online (Natural)", lang: "en-US", voiceURI: "aria-nat", default: false },
        { name: "Microsoft Guy Online (Natural)", lang: "en-US", voiceURI: "guy-nat", default: false },
    ];
    assert.equal(pickBestVoice(voices, { gender: "female" }).voiceURI, "aria-nat");
    assert.equal(pickBestVoice(voices, { gender: "male" }).voiceURI, "guy-nat");
    assert.equal(pickBestVoice(voices, { voiceURI: "david", gender: "female" }).voiceURI, "david");
    assert.equal(stripForSpeech("Use **bold** [Docs](https://x.test)\n```js\n1\n```"), "Use bold Docs code snippet");
    assert.equal(formatDuration(65), "1:05");
});

test("createActionBridge, extractActionProposal, and isConfirmPhrase handle confirm-gated actions", async () => {
    const { createActionBridge, extractActionProposal, isConfirmPhrase } = await import("#ui/chat/core/chat-core.js");
    const created = [];
    const bridge = createActionBridge({
        queries: { "tasks.open": () => [{ id: "1", title: "Read" }] },
        actions: {
            "task.create": {
                label: "Create task",
                validate: p => Boolean(p?.title),
                execute: p => { created.push(p.title); return { ok: true }; },
            },
        },
    });

    assert.equal(isConfirmPhrase("confirm"), true);
    assert.equal(isConfirmPhrase("yes!"), true);
    assert.equal(isConfirmPhrase("tell me more"), false);

    const parsed = extractActionProposal("Sure, let's add this.\n\n```action\n{\"type\":\"task.create\",\"title\":\"Create task\",\"payload\":{\"title\":\"Stretch 5m\"}}\n```");
    assert.equal(parsed.cleanText, "Sure, let's add this.");
    assert.equal(parsed.proposal.type, "task.create");

    const q = await bridge.runQuery("tasks.open");
    assert.equal(q.ok, true);
    assert.equal(q.data.length, 1);

    const card = bridge.propose(parsed.proposal.type, parsed.proposal.payload, parsed.proposal);
    assert.equal(card.status, "pending");
    assert.equal(created.length, 0);

    const exec = await bridge.executeProposal(card);
    assert.equal(exec.ok, true);
    assert.deepEqual(created, ["Stretch 5m"]);
});

test("routeLocalIntent returns live data cards and confirm-gated actions, and buildSmartSuggestions adapts", async () => {
    const { buildSmartSuggestions, createActionBridge, routeLocalIntent } = await import("#ui/chat/core/chat-core.js");
    const bridge = createActionBridge({
        queries: {
            "tasks.open": () => [{ id: "t1", title: "Buy milk" }],
            "habits.today": () => [{ id: "h1", name: "Meditate", streak: 5 }],
        },
        actions: {
            "task.create": { label: "Create task", validate: p => Boolean(p?.title), execute: () => ({ ok: true }) },
            "task.complete": { label: "Complete task", validate: p => Boolean(p?.id), execute: () => ({ ok: true }) },
        },
    });

    const tasks = await routeLocalIntent("show my tasks", bridge);
    assert.equal(tasks.card.kind, "data");
    assert.deepEqual(tasks.card.items, ["Buy milk"]);

    const habits = await routeLocalIntent("review my streaks", bridge);
    assert.equal(habits.card.kind, "data");
    assert.deepEqual(habits.card.items, ["Meditate · 5d streak"]);

    const done = await routeLocalIntent("complete task buy milk", bridge);
    assert.equal(done.card.kind, "action");
    assert.equal(done.card.type, "task.complete");
    assert.equal(done.card.status, "pending");

    const pendingSuggestions = buildSmartSuggestions({ lastMessage: done });
    assert.equal(pendingSuggestions[0], "Confirm");

    const planSuggestions = buildSmartSuggestions({ lastMessage: { content: "Here is a morning plan with 3 steps." } });
    assert.ok(planSuggestions.includes("Turn this into tasks"));
});

test("chat-locale supports Bengali tui/tumi/apni, English tone, and custom pack registration", async () => {
    const { buildLocaleSystemHint, getLocalePack, registerLocalePack } = await import("#ui/chat/core/chat-core.js");
    const bnPack = getLocalePack("bn-BD");
    assert.equal(bnPack.code, "bn");
    assert.deepEqual(bnPack.addressOptions.map(o => o.value), ["tui", "tumi", "apni"]);

    const tuiHint = buildLocaleSystemHint({ locale: "bn", addressStyle: "tui" });
    assert.match(tuiHint, /তুই/);

    const enHint = buildLocaleSystemHint({ locale: "en", addressStyle: "warm" });
    assert.match(enHint, /trusted, calm companion at home/i);

    registerLocalePack("es", {
        code: "es",
        label: "Español",
        addressOptions: [{ value: "tu", label: "Tú" }],
        defaultAddress: "tu",
        toneHints: { tu: "Reply warmly in Spanish using tú." },
    });
    assert.match(buildLocaleSystemHint({ locale: "es", addressStyle: "tu" }), /Spanish/);
});

test("createChatMemory stores confirmed plans and summarizes them for prompts", async () => {
    const ls = createFakeLocalStorage();
    const { createChatMemory } = await import("#ui/chat/core/chat-core.js");
    await withLocalStorage(ls, async () => {
        const mem = createChatMemory("test-chat-mem");
        mem.recordConfirmedAction({ type: "plan.create", title: "Morning plan", items: ["Walk", "Stretch"] });
        mem.addNote("Prefers short steps");
        const summary = mem.summarizeForPrompt();
        assert.match(summary, /Morning plan/);
        assert.match(summary, /Prefers short steps/);
        mem.clear();
        assert.equal(mem.summarizeForPrompt(), "");
    });
});

test("extractQueryRequest parses live tool-call queries and routeLocalIntent proposes habit/goal cards", async () => {
    const { createActionBridge, extractQueryRequest, routeLocalIntent } = await import("#ui/chat/core/chat-core.js");
    const qReq = extractQueryRequest("```query\n{\"name\":\"tasks.open\"}\n```");
    assert.equal(qReq.name, "tasks.open");
    assert.equal(extractQueryRequest("Plain reply without query"), null);

    const bridge = createActionBridge({
        actions: {
            "habit.create": { label: "Create habit", validate: p => Boolean(p?.name), execute: () => ({ ok: true }) },
            "goal.create": { label: "Create goal", validate: p => Boolean(p?.name), execute: () => ({ ok: true }) },
        },
    });
    const habitRes = await routeLocalIntent("create habit Read 20 pages", bridge);
    assert.equal(habitRes.card.type, "habit.create");
    assert.equal(habitRes.card.status, "pending");

    const goalRes = await routeLocalIntent("create goal Run a 5K", bridge);
    assert.equal(goalRes.card.type, "goal.create");
    assert.equal(goalRes.card.status, "pending");
});

test("loadLocalePack validates and registers downloadable packs, and routeLocalIntent supports ideas and mood", async () => {
    const { buildLocaleSystemHint, createActionBridge, loadLocalePack, routeLocalIntent } = await import("#ui/chat/core/chat-core.js");
    const fakeFetch = async () => ({
        ok: true,
        json: async () => ({
            code: "hi",
            label: "हिन्दी",
            addressOptions: [{ value: "tum", label: "तुम" }],
            defaultAddress: "tum",
            toneHints: { tum: "Reply warmly in Hindi using तुम." },
        }),
    });
    const loaded = await loadLocalePack("https://example.test/hi.json", fakeFetch);
    assert.equal(loaded.ok, true);
    assert.match(buildLocaleSystemHint({ locale: "hi", addressStyle: "tum" }), /Hindi/);

    const bad = await loadLocalePack("https://example.test/bad.json", async () => ({ ok: true, json: async () => ({}) }));
    assert.equal(bad.ok, false);

    const bridge = createActionBridge({
        actions: {
            "knowledge.create": { label: "Save idea", validate: p => Boolean(p?.title), execute: () => ({ ok: true }) },
            "mood.log": { label: "Log mood", validate: p => Boolean(p?.mood), execute: () => ({ ok: true }) },
        },
    });
    const idea = await routeLocalIntent("save idea Pomodoros work best before noon", bridge);
    assert.equal(idea.card.type, "knowledge.create");
    const mood = await routeLocalIntent("log mood calm", bridge);
    assert.equal(mood.card.type, "mood.log");
});
