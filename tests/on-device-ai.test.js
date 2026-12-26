import test from "node:test";
import assert from "node:assert/strict";
import {
    checkOnDeviceAvailability,
    detectOnDeviceCapabilities,
    promptOnDevice,
    registerOnDeviceLoader,
    summarizeOnDevice,
} from "#infrastructure/on-device-ai.js";

test("detectOnDeviceCapabilities reports none when host lacks built-in AI", () => {
    const caps = detectOnDeviceCapabilities({});
    assert.equal(caps.summarizer, false);
    assert.equal(caps.languageModel, false);
    assert.equal(caps.any, false);
    assert.equal(caps.provider, "none");
});

test("summarizeOnDevice uses built-in Summarizer API and destroys session", async () => {
    let destroyed = false;
    const host = {
        Summarizer: {
            async availability() { return "available"; },
            async create() {
                return {
                    async summarize(text) { return `Summary: ${text.slice(0, 12)}`; },
                    destroy() { destroyed = true; },
                };
            },
        },
    };
    assert.equal(await checkOnDeviceAvailability("summarizer", host), "available");
    const res = await summarizeOnDevice("Long daily reflection text here", { host });
    assert.equal(res.ok, true);
    assert.equal(res.source, "built-in-summarizer");
    assert.equal(res.text, "Summary: Long daily r");
    assert.equal(destroyed, true);
});

test("promptOnDevice supports legacy self.ai.languageModel surface", async () => {
    const host = {
        ai: {
            languageModel: {
                async capabilities() { return { available: "readily" }; },
                async create() {
                    return {
                        async prompt(p) { return `Echo: ${p}`; },
                        destroy() {},
                    };
                },
            },
        },
    };
    const caps = detectOnDeviceCapabilities(host);
    assert.equal(caps.languageModel, true);
    assert.equal(caps.provider, "built-in");
    const res = await promptOnDevice("Keep going", { host });
    assert.equal(res.ok, true);
    assert.equal(res.source, "built-in-language-model");
    assert.equal(res.text, "Echo: Keep going");
});

test("registerOnDeviceLoader provides lazy fallback and cleans up cleanly", async () => {
    const unreg = registerOnDeviceLoader(async ({ kind, input }) => `${kind}:${input}`);
    try {
        const caps = detectOnDeviceCapabilities({});
        assert.equal(caps.provider, "custom");
        assert.equal(caps.any, true);
        const res = await summarizeOnDevice("Short note", { host: {} });
        assert.equal(res.ok, true);
        assert.equal(res.source, "custom");
        assert.equal(res.text, "summarize:Short note");
    } finally {
        unreg();
    }
    const unavailable = await promptOnDevice("Hello", { host: {} });
    assert.equal(unavailable.ok, false);
    assert.equal(unavailable.source, "none");
});
