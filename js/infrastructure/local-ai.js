/* local-ai.js: Model-agnostic AI integration powered by vendor/ai-provider (Proxy default, BYOK, or Local OpenAI-compatible server). */

import { createAIClient, LocalProvider } from "#vendor/@lin-kon/ai-provider/index.js";

export const DEFAULT_PROXY_URL = "";
export const DEFAULT_LOCAL_BASE_URL = "http://127.0.0.1:8080";

/* Optional testing/development presets — not hardcoded as the main product model. */
export const OPTIONAL_CLOUD_TEST_MODELS = ["gemma-4-31b-it", "gemini-2.5-flash"];
export const OPTIONAL_LOCAL_TEST_MODELS = ["qwen2.5-7b-instruct"];

const LS = typeof localStorage !== "undefined" ? localStorage : null;

const aiClient = createAIClient({
    defaultProxyUrl: DEFAULT_PROXY_URL,
    storagePrefix: "ai_plugin_"
});

export function getProxyUrl() {
    const s = aiClient.getSettings();
    return String(s.proxyUrl || DEFAULT_PROXY_URL || "").trim();
}

export function hasProxyUrl() {
    return Boolean(getProxyUrl());
}

let showModelInChat = LS?.getItem("ai_show_model") !== "0";

export function getAIMode() { return aiClient.getMode(); }
export function setAIMode(mode) { aiClient.setMode(mode); }
export function getAISettings() {
    const s = aiClient.getSettings();
    return {
        ...s,
        proxyUrl: String(s.proxyUrl || DEFAULT_PROXY_URL || "").trim(),
        byokModel: String(s.byokModel || "").trim(),
        localBaseUrl: String(s.localBaseUrl || DEFAULT_LOCAL_BASE_URL).trim() || DEFAULT_LOCAL_BASE_URL,
        localModel: String(s.localModel || "").trim(),
        defaultLocalBaseUrl: DEFAULT_LOCAL_BASE_URL,
        optionalCloudTestModels: [...OPTIONAL_CLOUD_TEST_MODELS],
        optionalLocalTestModels: [...OPTIONAL_LOCAL_TEST_MODELS],
    };
}
export function updateAISettings(patch) { aiClient.updateSettings(patch); }

export function getAIBaseUrl() { return getAISettings().localBaseUrl; }
export function setAIBaseUrl(url) {
    const normalized = String(url || DEFAULT_LOCAL_BASE_URL).trim().replace(/\/+$/, "") || DEFAULT_LOCAL_BASE_URL;
    aiClient.updateSettings({ localBaseUrl: normalized });
}

export function getAIApiKey() { return aiClient.getSettings().localApiKey; }
export function setAIApiKey(key) {
    aiClient.updateSettings({ localApiKey: String(key || "").trim() });
}

export function getSelectedModel() { return getAISettings().localModel; }
export function setSelectedModel(modelId) {
    aiClient.updateSettings({ localModel: String(modelId || "").trim() });
}

export function getShowModelInChat() { return showModelInChat; }
export function setShowModelInChat(show) {
    showModelInChat = Boolean(show);
    LS?.setItem("ai_show_model", showModelInChat ? "1" : "0");
}

/**
 * Returns a short capability tag for a model ID (e.g. "Logical · Fast", "Conversational · Balanced").
 */
export function describeModel(modelId) {
    const s = String(modelId || "").toLowerCase();
    const role = s.includes("coder") || s.includes("deepseek") || s.includes("r1") ? "Logical" : "Conversational";
    const tier = /(?:7b|8b|14b|32b|70b|gpt-4|claude|pro)/.test(s) ? "High Power"
        : /(?:3b|4b)/.test(s) ? "Balanced"
            : /(?:0\.5b|1b|1\.5b|2b|mini|flash|lite)/.test(s) ? "Fast · Light"
                : "";
    return tier ? `${role} · ${tier}` : role;
}

/**
 * Fetches available models from the configured local OpenAI-compatible server (/v1/models).
 */
export async function getAvailableModels() {
    const settings = getAISettings();
    const local = new LocalProvider({
        baseUrl: settings.localBaseUrl,
        apiKey: settings.localApiKey,
        model: settings.localModel
    });
    return local.getAvailableModels();
}

/**
 * Checks whether the configured AI provider is reachable.
 */
export async function checkLocalAI() {
    return aiClient.testConnection();
}

/**
 * Sends a chat completion request through the active AI provider.
 */
async function chatCompletion(systemPrompt, userPrompt, { temperature = 0.2, maxTokens = 120 } = {}) {
    return aiClient.sendMessage(
        [{ role: "user", content: userPrompt }],
        systemPrompt,
        { temperature, maxTokens }
    );
}

/**
 * Breaks a habit or task title into up to 3 short, actionable subtasks.
 */
export async function generateSubtasks(taskTitle) {
    const title = String(taskTitle || "").trim();
    if (!title) { return []; }

    const raw = await chatCompletion(
        "Break the user's habit or task into exactly 3 short, actionable subtasks. Output only 3 lines, one subtask per line, with no numbering, bullets, or extra text.",
        title,
        { temperature: 0.2, maxTokens: 80 }
    );

    return raw
        .split("\n")
        .map((line) => line.replace(/^[-*•\d.)\s]+/, "").trim())
        .filter(Boolean)
        .slice(0, 3);
}

/**
 * Parses a natural-language habit description into structured habit fields.
 */
export async function parseHabitPrompt(promptText, categories = []) {
    const input = String(promptText || "").trim();
    if (!input) { throw new Error("Enter a habit description first."); }

    const catHint = categories.length ? `Available categories: ${categories.join(", ")}.` : "";
    const raw = await chatCompletion(
        `Parse the user's habit description into a single JSON object with keys:
- name: short clean habit title (string)
- cat: best matching category from [${categories.join(", ")}] or ""
- type: "yes" | "num" | "time" | "group"
- target: number for "num" (e.g. 20), "HH:MM" string for "time" (e.g. "07:30"), or 0
- unit: short unit string for "num" (e.g. "pages", "minutes", "glasses"), or ""
- fr: "d" (daily), "wd" (weekdays), or "w1".."w7" (N days/week)
- by: "morning" | "afternoon" | "evening" | "night" | ""
- timer: boolean (true if it makes sense to track with a timer, e.g. reading, study, exercise, meditation)
- bg: boolean (true if it can run in the background, e.g. listening, passive timer)
- slots: array of session names if multiple times a day (e.g. ["Morning", "Night"]), else []
- tiny: number (small-step minimum for hard days, or 0)
${catHint}
Output ONLY valid JSON, no markdown or explanation.`,
        input,
        { temperature: 0.1, maxTokens: 200 }
    );

    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    let parsed;
    try {
        parsed = JSON.parse(cleaned);
    } catch {
        // Local 7B models occasionally wrap JSON in a brief sentence; extract the outer object.
        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");
        if (start < 0 || end <= start) { throw new Error("AI returned invalid JSON for habit prompt."); }
        parsed = JSON.parse(cleaned.slice(start, end + 1));
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("AI returned an unexpected habit format.");
    }
    const type = ["yes", "num", "time", "group"].includes(parsed.type) ? parsed.type : "yes";
    const by = ["morning", "afternoon", "evening", "night"].includes(parsed.by) ? parsed.by : "";
    const fr = /^(d|wd|w[1-7])$/.test(String(parsed.fr || "")) ? parsed.fr : "d";
    const slots = Array.isArray(parsed.slots) ? parsed.slots.map(s => String(s).trim()).filter(Boolean).slice(0, 6) : [];
    const numTarget = Number.isFinite(Number(parsed.target)) ? Math.max(0, Number(parsed.target)) : 0;
    const rawTime = String(parsed.target || "").trim();
    const timeTarget = /^\d{2}:\d{2}$/.test(rawTime) ? rawTime : "";
    const numTiny = Number.isFinite(Number(parsed.tiny)) ? Math.max(0, Number(parsed.tiny)) : 0;

    return {
        name: String(parsed.name || input).trim().slice(0, 60),
        cat: String(parsed.cat || "").trim(),
        type,
        target: type === "num" ? numTarget : type === "time" ? timeTarget : 0,
        unit: type === "num" ? String(parsed.unit || "").trim().slice(0, 14) : "",
        fr,
        by,
        timer: Boolean(parsed.timer),
        bg: Boolean(parsed.bg),
        slots,
        tiny: type === "num" ? numTiny : 0
    };
}

/**
 * Streams a multi-turn coach chat completion through the active AI provider.
 * Calls onToken(deltaText, fullText) as tokens arrive and returns the full response text.
 * @param {any[]} messages
 * @param {{ onToken?: Function, signal?: AbortSignal, temperature?: number, maxTokens?: number }} [opts]
 */
export async function streamCoachChat(messages, { onToken, signal, temperature = 0.4, maxTokens = 260 } = {}) {
    const sysMsg = Array.isArray(messages) ? messages.find(m => m?.role === "system") : null;
    const chatMessages = Array.isArray(messages) ? messages.filter(m => m?.role !== "system") : [];
    return aiClient.sendMessage(chatMessages, sysMsg?.content || "", {
        onToken,
        signal,
        temperature,
        maxTokens
    });
}
