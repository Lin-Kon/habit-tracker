import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
    checkLocalAI,
    describeModel,
    generateSubtasks,
    getAIApiKey,
    getAIBaseUrl,
    getAvailableModels,
    getSelectedModel,
    getShowModelInChat,
    parseHabitPrompt,
    setAIApiKey,
    setAIBaseUrl,
    setAIMode,
    setSelectedModel,
    setShowModelInChat,
    streamCoachChat
} from "#infrastructure/local-ai.js";
import { coachContextSnapshot } from "#domain/coach.js";
import { state } from "#domain/state.js";
import { TODAY, addDays } from "#domain/time-math.js";

const origFetch = globalThis.fetch;

afterEach(() => {
    globalThis.fetch = origFetch;
});

describe("local-ai.js", () => {
    beforeEach(() => {
        setAIMode("local");
    });
    it("checkLocalAI returns true when /health is ok", async () => {
        globalThis.fetch = async (url) => {
            assert.match(String(url), /\/health$/);
            return new Response("ok", { status: 200 });
        };
        assert.equal(await checkLocalAI(), true);
    });

    it("checkLocalAI falls back to /v1/models when /health fails", async () => {
        const calls = [];
        globalThis.fetch = async (url) => {
            calls.push(String(url));
            if (String(url).endsWith("/health")) {return new Response("busy", { status: 503 });}
            return new Response(JSON.stringify({ data: [] }), { status: 200 });
        };
        assert.equal(await checkLocalAI(), true);
        assert.equal(calls.length, 2);
    });

    it("checkLocalAI returns false when both endpoints fail", async () => {
        globalThis.fetch = async () => { throw new Error("ECONNREFUSED"); };
        assert.equal(await checkLocalAI(), false);
    });

    it("generateSubtasks strips numbering/bullets and caps at 3", async () => {
        globalThis.fetch = async () => new Response(JSON.stringify({
            choices: [{ message: { content: "1. Open book\n- Read 5 pages\n* Write 1 note\n4. Extra line" } }]
        }), { status: 200 });

        const steps = await generateSubtasks("Read daily");
        assert.deepEqual(steps, ["Open book", "Read 5 pages", "Write 1 note"]);
    });

    it("generateSubtasks returns [] for empty input without fetching", async () => {
        globalThis.fetch = async () => { throw new Error("should not fetch"); };
        assert.deepEqual(await generateSubtasks("   "), []);
    });

    it("parseHabitPrompt parses fenced JSON and normalizes fields", async () => {
        globalThis.fetch = async () => new Response(JSON.stringify({
            choices: [{
                message: {
                    content: "```json\n{\"name\":\"Read\",\"type\":\"num\",\"target\":20,\"unit\":\"pages\",\"fr\":\"wd\",\"by\":\"morning\"}\n```"
                }
            }]
        }), { status: 200 });

        const parsed = await parseHabitPrompt("Read 20 pages every weekday morning");
        assert.deepEqual(parsed, {
            name: "Read",
            cat: "",
            type: "num",
            target: 20,
            unit: "pages",
            fr: "wd",
            by: "morning",
            timer: false,
            bg: false,
            slots: [],
            tiny: 0
        });
    });

    it("streamCoachChat streams SSE deltas and ignores [DONE]", async () => {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
            start(controller) {
                controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n'));
                controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"world!"}}]}\n\n'));
                controller.enqueue(encoder.encode("data: [DONE]\n\n"));
                controller.close();
            }
        });
        globalThis.fetch = async () => new Response(stream, { status: 200 });

        const seen = [];
        const full = await streamCoachChat([{ role: "user", content: "hi" }], {
            onToken: (d, f) => seen.push([d, f])
        });
        assert.equal(full, "Hello world!");
        assert.deepEqual(seen, [["Hello ", "Hello "], ["world!", "Hello world!"]]);
    });

    it("setAIBaseUrl trims trailing slashes and falls back to default", () => {
        setAIBaseUrl("http://localhost:11434///");
        assert.equal(getAIBaseUrl(), "http://localhost:11434");
        setAIBaseUrl("");
        assert.equal(getAIBaseUrl(), "http://127.0.0.1:8080");
    });

    it("setAIApiKey sends Bearer auth header in getAvailableModels", async () => {
        setAIApiKey("sk-test-123");
        assert.equal(getAIApiKey(), "sk-test-123");
        let authHeader = "";
        globalThis.fetch = async (_url, opts) => {
            authHeader = opts?.headers?.Authorization || "";
            return new Response(JSON.stringify({ data: [{ id: "qwen2.5-3b-instruct.gguf" }] }), { status: 200 });
        };
        const models = await getAvailableModels();
        assert.equal(authHeader, "Bearer sk-test-123");
        assert.deepEqual(models, ["qwen2.5-3b-instruct.gguf"]);
        setAIApiKey("");
    });

    it("setSelectedModel and setShowModelInChat update state", () => {
        setSelectedModel("llama-3.2-3b");
        assert.equal(getSelectedModel(), "llama-3.2-3b");
        setSelectedModel("");
        assert.equal(getSelectedModel(), "");

        setShowModelInChat(false);
        assert.equal(getShowModelInChat(), false);
        setShowModelInChat(true);
        assert.equal(getShowModelInChat(), true);
    });

    it("describeModel classifies role and power tier", () => {
        assert.equal(describeModel("qwen2.5-coder-1.5b-instruct"), "Logical · Fast · Light");
        assert.equal(describeModel("Llama-3.2-3B-Instruct"), "Conversational · Balanced");
        assert.equal(describeModel("deepseek-r1-14b"), "Logical · High Power");
    });
});

describe("coachContextSnapshot", () => {
    it("includes habit goal, today status, 7d/30d history, and streaks", () => {
        const t = TODAY();
        const y = addDays(t, -1);
        const origHabits = state.habits;
        const origRough = state.settings.rough;
        state.habits = [{
            id: "h_test_1",
            name: "Read",
            type: "num",
            target: 20,
            unit: "pages",
            cat: "c1",
            created: addDays(t, -10),
            cycles: 1,
            freq: { t: "daily" },
            done: { [y]: 20, [t]: 20 },
            notes: {}
        }];
        state.settings.rough = { [t]: 0 };

        const snap = coachContextSnapshot();
        assert.match(snap, /Read \(goal 20 pages\)/);
        assert.match(snap, /today=done/);
        assert.match(snap, /7d=\d+\/\d+\(\d+%\)/);
        assert.match(snap, /30d=\d+\/\d+\(\d+%\)/);
        assert.match(snap, /streak=\d+d, best=\d+d/);

        state.habits = origHabits;
        state.settings.rough = origRough;
    });
});
