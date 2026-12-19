import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
    createAIClient,
    LocalProvider,
    ProxyProvider,
    GoogleBYOKProvider
} from "../vendor/@lin-kon/ai-provider/index.js";

function createMockStorage(initial = {}) {
    const store = new Map(Object.entries(initial));
    return {
        getItem(k) { return store.has(k) ? store.get(k) : null; },
        setItem(k, v) { store.set(k, String(v)); },
        removeItem(k) { store.delete(k); }
    };
}

describe("ai-provider plugin", () => {
    const originalFetch = globalThis.fetch;
    const originalLocalStorage = globalThis.localStorage;

    beforeEach(() => {
        globalThis.localStorage = createMockStorage();
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
        globalThis.localStorage = originalLocalStorage;
    });
    
    // Running guide: node --env-file=.env --test tests/ai-provider.test.js
    it("GoogleBYOKProvider: testConnection verifies live Google AI Studio key when configured", {
        skip: !process.env.GOOGLE_AI_API_KEY
    }, async () => {
        const provider = new GoogleBYOKProvider({
            apiKey: process.env.GOOGLE_AI_API_KEY,
            model: "gemma-4-31b-it"
        });
        assert.equal(await provider.testConnection(), true);
    });

    it("LocalProvider: testConnection falls back from /health to /v1/models", async () => {
        const calls = [];
        globalThis.fetch = async (url) => {
            calls.push(url);
            if (url.endsWith("/health")) { return { ok: false, status: 404 }; }
            if (url.endsWith("/v1/models")) { return { ok: true, status: 200 }; }
            return { ok: false, status: 500 };
        };

        const provider = new LocalProvider({ baseUrl: "http://127.0.0.1:8080/" });
        const ok = await provider.testConnection();
        assert.equal(ok, true);
        assert.deepEqual(calls, [
            "http://127.0.0.1:8080/health",
            "http://127.0.0.1:8080/v1/models"
        ]);
    });

    it("LocalProvider: sendMessage posts OpenAI-compatible payload with auth header", async () => {
        let captured = null;
        globalThis.fetch = async (url, init) => {
            captured = { url, init };
            return {
                ok: true,
                json: async () => ({ choices: [{ message: { content: "  hello local  " } }] })
            };
        };

        const provider = new LocalProvider({
            baseUrl: "http://127.0.0.1:8080",
            apiKey: "secret-local",
            model: "qwen-2.5"
        });
        const reply = await provider.sendMessage(
            [{ role: "user", content: "Hi" }],
            "Be concise.",
            { temperature: 0.2, maxTokens: 100 }
        );

        assert.equal(reply, "hello local");
        assert.equal(captured.url, "http://127.0.0.1:8080/v1/chat/completions");
        assert.equal(captured.init.headers.Authorization, "Bearer secret-local");
        const body = JSON.parse(captured.init.body);
        assert.equal(body.model, "qwen-2.5");
        assert.deepEqual(body.messages, [
            { role: "system", content: "Be concise." },
            { role: "user", content: "Hi" }
        ]);
        assert.equal(body.temperature, 0.2);
        assert.equal(body.max_tokens, 100);
    });

    it("ProxyProvider: sendMessage POSTs { messages, systemPrompt, options } to proxyUrl", async () => {
        let captured = null;
        globalThis.fetch = async (url, init) => {
            captured = { url, init };
            return {
                ok: true,
                json: async () => ({ text: "proxy reply" })
            };
        };

        const provider = new ProxyProvider({ proxyUrl: "https://proxy.example.com/ai" });
        const reply = await provider.sendMessage(
            [{ role: "user", content: "Hello" }],
            "System rule",
            { temperature: 0.5 }
        );

        assert.equal(reply, "proxy reply");
        assert.equal(captured.url, "https://proxy.example.com/ai");
        assert.equal(captured.init.method, "POST");
        assert.deepEqual(JSON.parse(captured.init.body), {
            messages: [{ role: "user", content: "Hello" }],
            systemPrompt: "System rule",
            options: { temperature: 0.5 }
        });
    });

    it("GoogleBYOKProvider: uses gemma-4-31b-it by default and prepends systemPrompt to first user turn", async () => {
        let captured = null;
        globalThis.fetch = async (url, init) => {
            captured = { url, init };
            return {
                ok: true,
                json: async () => ({
                    candidates: [{ content: { parts: [{ text: "byok reply" }] } }]
                })
            };
        };

        const provider = new GoogleBYOKProvider({ apiKey: "AIza-test" });
        const reply = await provider.sendMessage(
            [
                { role: "user", content: "First question" },
                { role: "assistant", content: "First answer" },
                { role: "user", content: "Follow up" }
            ],
            "You are a coach.",
            { temperature: 0.3, maxTokens: 150 }
        );

        assert.equal(reply, "byok reply");
        assert.equal(
            captured.url,
            "https://generativelanguage.googleapis.com/v1beta/models/gemma-4-31b-it:generateContent?key=AIza-test"
        );
        const body = JSON.parse(captured.init.body);
        assert.deepEqual(body.contents, [
            { role: "user", parts: [{ text: "You are a coach.\n\nFirst question" }] },
            { role: "model", parts: [{ text: "First answer" }] },
            { role: "user", parts: [{ text: "Follow up" }] }
        ]);
        assert.deepEqual(body.generationConfig, { temperature: 0.3, maxOutputTokens: 150 });
    });

    it("createAIClient: migrates legacy local AI settings and switches modes", async () => {
        globalThis.localStorage = createMockStorage({
            ai_base_url: "http://127.0.0.1:9999",
            ai_api_key: "legacy-key",
            ai_model: "legacy-model"
        });

        const client = createAIClient({
            defaultProxyUrl: "https://proxy.example.com/ai",
            storagePrefix: "test_ai_"
        });

        assert.equal(client.getMode(), "proxy");
        assert.deepEqual(client.getSettings(), {
            mode: "proxy",
            proxyUrl: "https://proxy.example.com/ai",
            byokApiKey: "",
            byokModel: "gemma-4-31b-it",
            localBaseUrl: "http://127.0.0.1:9999",
            localApiKey: "legacy-key",
            localModel: "legacy-model"
        });

        client.setMode("local");
        assert.equal(client.getMode(), "local");
        assert.ok(client.getProvider() instanceof LocalProvider);

        client.setMode("byok");
        assert.ok(client.getProvider() instanceof GoogleBYOKProvider);

        client.setMode("proxy");
        assert.ok(client.getProvider() instanceof ProxyProvider);
    });
});
