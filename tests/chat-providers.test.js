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
