/* local-ai.js: local LLM integration via llama-server (OpenAI-compatible API on 127.0.0.1:8080). */

const AI_BASE_URL = "http://127.0.0.1:8080";
const HEALTH_TIMEOUT_MS = 3500;
const REQUEST_TIMEOUT_MS = 45000;

/**
 * Checks whether the local llama-server instance is reachable and healthy.
 * Tries /health first, then /v1/models as a fallback.
 */
export async function checkLocalAI() {
    for (const path of ["/health", "/v1/models"]) {
        try {
            const res = await fetch(`${AI_BASE_URL}${path}`, {
                signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS)
            });
            if (res.ok) return true;
        } catch {
            // try next endpoint
        }
    }
    return false;
}

/**
 * Sends a chat completion request to the local Qwen 2.5 Coder 1.5B server.
 */
async function chatCompletion(systemPrompt, userPrompt, { temperature = 0.2, maxTokens = 120 } = {}) {
    const res = await fetch(`${AI_BASE_URL}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        body: JSON.stringify({
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ],
            temperature,
            max_tokens: maxTokens
        })
    });

    if (!res.ok) {
        throw new Error(`Local AI server error: ${res.status}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") {
        throw new Error("Unexpected response format from local AI server");
    }
    return content.trim();
}

/**
 * Breaks a habit or task title into up to 3 short, actionable subtasks.
 */
export async function generateSubtasks(taskTitle) {
    const title = String(taskTitle || "").trim();
    if (!title) return [];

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
 * Example: "Read 20 pages every weekday morning" ->
 * { name: "Read", type: "num", target: 20, unit: "pages", fr: "wd", by: "morning" }
 */
export async function parseHabitPrompt(promptText, categories = []) {
    const input = String(promptText || "").trim();
    if (!input) throw new Error("Enter a habit description first.");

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
    const parsed = JSON.parse(cleaned);
    const type = ["yes", "num", "time", "group"].includes(parsed.type) ? parsed.type : "yes";
    const by = ["morning", "afternoon", "evening", "night"].includes(parsed.by) ? parsed.by : "";
    const fr = /^(d|wd|w[1-7])$/.test(String(parsed.fr || "")) ? parsed.fr : "d";
    const slots = Array.isArray(parsed.slots) ? parsed.slots.map(s => String(s).trim()).filter(Boolean).slice(0, 6) : [];

    return {
        name: String(parsed.name || input).trim().slice(0, 60),
        cat: String(parsed.cat || "").trim(),
        type,
        target: type === "num" ? (Number(parsed.target) || 0) : type === "time" ? String(parsed.target || "") : 0,
        unit: type === "num" ? String(parsed.unit || "").trim().slice(0, 14) : "",
        fr,
        by,
        timer: Boolean(parsed.timer),
        bg: Boolean(parsed.bg),
        slots,
        tiny: type === "num" ? (Number(parsed.tiny) || 0) : 0
    };
}

/**
 * Streams a multi-turn coach chat completion from llama-server via SSE.
 * Calls onToken(deltaText) as tokens arrive and returns the full response text.
 */
export async function streamCoachChat(messages, { onToken, signal, temperature = 0.4, maxTokens = 260 } = {}) {
    const res = await fetch(`${AI_BASE_URL}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
            messages,
            temperature,
            max_tokens: maxTokens,
            stream: true
        })
    });

    if (!res.ok) {
        throw new Error(`Local AI server error: ${res.status}`);
    }
    if (!res.body) {
        throw new Error("Streaming not supported by response");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullText = "";

    while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
                const json = JSON.parse(payload);
                const delta = json?.choices?.[0]?.delta?.content;
                if (typeof delta === "string" && delta.length > 0) {
                    fullText += delta;
                    onToken?.(delta, fullText);
                }
            } catch {
                // Ignore incomplete or non-JSON SSE keepalive lines
            }
        }
    }

    return fullText.trim();
}
