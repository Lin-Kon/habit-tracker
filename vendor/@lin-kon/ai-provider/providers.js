/**
 * AI Provider implementations for the decoupled ai-provider plugin.
 * Zero-dependency ES module.
 */

const DEFAULT_LOCAL_BASE_URL = "http://127.0.0.1:8080";
const DEFAULT_BYOK_MODEL = "gemma-4-31b-it";
const HEALTH_TIMEOUT_MS = 3500;
const REQUEST_TIMEOUT_MS = 45000;

/**
 * Normalizes a base URL by trimming whitespace and trailing slashes.
 */
function normalizeBaseUrl(url, fallback = DEFAULT_LOCAL_BASE_URL) {
    return String(url || fallback).trim().replace(/\/+$/, "") || fallback;
}

/**
 * Builds an AbortSignal combining an optional caller signal with a timeout.
 */
function buildSignal(callerSignal, timeoutMs = REQUEST_TIMEOUT_MS) {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    if (!callerSignal) return timeoutSignal;
    if (typeof AbortSignal.any === "function") {
        return AbortSignal.any([callerSignal, timeoutSignal]);
    }
    return callerSignal;
}

/**
 * LocalProvider: Connects to a local OpenAI-compatible server (e.g. llama-server on 127.0.0.1:8080).
 * Preserves existing URL, payload format, and connection test behavior.
 */
export class LocalProvider {
    constructor({ baseUrl = DEFAULT_LOCAL_BASE_URL, apiKey = "", model = "" } = {}) {
        this.baseUrl = normalizeBaseUrl(baseUrl, DEFAULT_LOCAL_BASE_URL);
        this.apiKey = String(apiKey || "").trim();
        this.model = String(model || "").trim();
    }

    _authHeaders(extra = {}) {
        return this.apiKey ? { ...extra, Authorization: `Bearer ${this.apiKey}` } : extra;
    }

    /**
     * Checks whether the configured local AI server is reachable and healthy.
     * Tries /health first, then /v1/models as a fallback.
     */
    async testConnection() {
        for (const path of ["/health", "/v1/models"]) {
            try {
                const res = await fetch(`${this.baseUrl}${path}`, {
                    headers: this._authHeaders(),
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
     * Fetches available models from /v1/models.
     */
    async getAvailableModels() {
        try {
            const res = await fetch(`${this.baseUrl}/v1/models`, {
                headers: this._authHeaders(),
                signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS)
            });
            if (!res.ok) return [];
            const data = await res.json();
            return Array.isArray(data?.data) ? data.data.map(m => m.id).filter(Boolean) : [];
        } catch {
            return [];
        }
    }

    /**
     * Sends a chat completion request to /v1/chat/completions.
     * Supports both standard and streaming (options.onToken) responses.
     */
    async sendMessage(messages, systemPrompt = "", options = {}) {
        const {
            temperature = 0.4,
            maxTokens = 260,
            onToken,
            signal
        } = options;

        const payloadMessages = [];
        if (systemPrompt) {
            payloadMessages.push({ role: "system", content: systemPrompt });
        }
        if (Array.isArray(messages)) {
            for (const m of messages) {
                if (m && m.role && typeof m.content === "string") {
                    payloadMessages.push({ role: m.role, content: m.content });
                }
            }
        }

        const stream = typeof onToken === "function";
        const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
            method: "POST",
            headers: this._authHeaders({ "Content-Type": "application/json" }),
            signal: buildSignal(signal, REQUEST_TIMEOUT_MS),
            body: JSON.stringify({
                ...(this.model ? { model: this.model } : {}),
                messages: payloadMessages,
                temperature,
                max_tokens: maxTokens,
                ...(stream ? { stream: true } : {})
            })
        });

        if (!res.ok) {
            throw new Error(`Local AI server error: ${res.status}`);
        }

        if (stream) {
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
                    const dataStr = line.slice(5).trim();
                    if (!dataStr || dataStr === "[DONE]") continue;
                    try {
                        const json = JSON.parse(dataStr);
                        const delta = json?.choices?.[0]?.delta?.content;
                        if (typeof delta === "string" && delta.length > 0) {
                            fullText += delta;
                            onToken(delta, fullText);
                        }
                    } catch {
                        // Ignore incomplete or non-JSON SSE keepalive lines
                    }
                }
            }
            return fullText.trim();
        }

        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        if (typeof content !== "string") {
            throw new Error("Unexpected response format from local AI server");
        }
        return content.trim();
    }
}

/**
 * ProxyProvider (Default): POSTs { messages, systemPrompt, options } to defaultProxyUrl.
 */
export class ProxyProvider {
    constructor({ proxyUrl } = {}) {
        this.proxyUrl = String(proxyUrl || "").trim();
    }

    async testConnection() {
        if (!this.proxyUrl) return false;
        try {
            const res = await fetch(this.proxyUrl, {
                method: "OPTIONS",
                signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS)
            });
            return res.ok || res.status === 204 || res.status === 405;
        } catch {
            return false;
        }
    }

    async sendMessage(messages, systemPrompt = "", options = {}) {
        if (!this.proxyUrl) {
            throw new Error("Proxy URL is not configured");
        }

        const { signal, onToken, ...restOptions } = options;
        const res = await fetch(this.proxyUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: buildSignal(signal, REQUEST_TIMEOUT_MS),
            body: JSON.stringify({
                messages: Array.isArray(messages) ? messages : [],
                systemPrompt: String(systemPrompt || ""),
                options: restOptions
            })
        });

        if (!res.ok) {
            throw new Error(`Proxy AI error: ${res.status}`);
        }

        const data = await res.json();
        const text =
            typeof data === "string" ? data
            : typeof data?.text === "string" ? data.text
            : typeof data?.content === "string" ? data.content
            : typeof data?.reply === "string" ? data.reply
            : data?.choices?.[0]?.message?.content;

        if (typeof text !== "string") {
            throw new Error("Unexpected response format from proxy AI server");
        }

        const trimmed = text.trim();
        if (typeof onToken === "function" && trimmed) {
            onToken(trimmed, trimmed);
        }
        return trimmed;
    }
}

/**
 * GoogleBYOKProvider: Calls Google Generative Language API directly with a user-supplied API key.
 * Prepends systemPrompt into the first user turn.
 */
export class GoogleBYOKProvider {
    constructor({ apiKey = "", model = DEFAULT_BYOK_MODEL } = {}) {
        this.apiKey = String(apiKey || "").trim();
        this.model = String(model || DEFAULT_BYOK_MODEL).trim() || DEFAULT_BYOK_MODEL;
    }

    async testConnection() {
        if (!this.apiKey) return false;
        try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}?key=${encodeURIComponent(this.apiKey)}`;
            const res = await fetch(url, {
                signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS)
            });
            return res.ok;
        } catch {
            return false;
        }
    }

    async sendMessage(messages, systemPrompt = "", options = {}) {
        if (!this.apiKey) {
            throw new Error("Google API key is not configured");
        }

        const { temperature, maxTokens, signal, onToken } = options;
        const contents = [];
        const sys = String(systemPrompt || "").trim();
        let sysPrepended = false;

        if (Array.isArray(messages)) {
            for (const m of messages) {
                if (!m || typeof m.content !== "string") continue;
                const role = m.role === "assistant" || m.role === "model" ? "model" : "user";
                let text = m.content;
                if (role === "user" && sys && !sysPrepended) {
                    text = `${sys}\n\n${text}`;
                    sysPrepended = true;
                }
                contents.push({ role, parts: [{ text }] });
            }
        }

        if (sys && !sysPrepended) {
            contents.unshift({ role: "user", parts: [{ text: sys }] });
        }

        const generationConfig = {};
        if (typeof temperature === "number") generationConfig.temperature = temperature;
        if (typeof maxTokens === "number") generationConfig.maxOutputTokens = maxTokens;

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
        const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: buildSignal(signal, REQUEST_TIMEOUT_MS),
            body: JSON.stringify({
                contents,
                ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {})
            })
        });

        if (!res.ok) {
            throw new Error(`Google AI API error: ${res.status}`);
        }

        const data = await res.json();
        const parts = data?.candidates?.[0]?.content?.parts;
        const text = Array.isArray(parts)
            ? parts.map(p => (typeof p?.text === "string" ? p.text : "")).join("")
            : "";

        if (!text) {
            throw new Error("Unexpected response format from Google AI API");
        }

        const trimmed = text.trim();
        if (typeof onToken === "function" && trimmed) {
            onToken(trimmed, trimmed);
        }
        return trimmed;
    }
}
