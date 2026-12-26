const DEFAULT_MODEL = "gemma-4-31b-it";
const ALLOWED_MODELS = new Set([DEFAULT_MODEL, "gemma-4-27b-it"]);
const MAX_OUTPUT_TOKENS = 2048;
const MAX_BODY_BYTES = 64_000;
const MAX_MESSAGES = 64;
const MAX_CONTENT_CHARS = 32_000;
const TEXT_ENCODER = new TextEncoder();

function timingSafeEqual(a, b) {
    const ba = TEXT_ENCODER.encode(String(a || ""));
    const bb = TEXT_ENCODER.encode(String(b || ""));
    if (ba.byteLength !== bb.byteLength) { return false; }
    let diff = 0;
    for (let i = 0; i < ba.byteLength; i++) {
        diff |= ba[i] ^ bb[i];
    }
    return diff === 0;
}

function corsHeaders(origin, allowedOrigin) {
    const allowed = allowedOrigin && origin === allowedOrigin ? allowedOrigin : "";
    return {
        ...(allowed ? { "Access-Control-Allow-Origin": allowed } : {}),
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Vary": "Origin"
    };
}

function jsonResponse(body, status, headers) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            "Content-Type": "application/json",
            ...headers
        }
    });
}

export default {
    async fetch(request, env) {
        const origin = request.headers.get("Origin") || "";
        const allowedOrigin = env.ALLOWED_ORIGIN || "";
        const headers = corsHeaders(origin, allowedOrigin);

        if (!allowedOrigin || origin !== allowedOrigin) {
            return jsonResponse({ error: "Forbidden origin" }, 403, headers);
        }

        if (request.method === "OPTIONS") {
            return new Response(null, { status: 204, headers });
        }

        if (request.method !== "POST") {
            return jsonResponse({ error: "Method not allowed" }, 405, headers);
        }

        // Optional bearer token gate for deployments that configure PROXY_AUTH_TOKEN.
        if (env.PROXY_AUTH_TOKEN) {
            const auth = request.headers.get("Authorization") || "";
            const expected = `Bearer ${env.PROXY_AUTH_TOKEN}`;
            if (!timingSafeEqual(auth, expected)) {
                return jsonResponse({ error: "Unauthorized" }, 401, headers);
            }
        }

        if (!env.GEMINI_API_KEY) {
            return jsonResponse({ error: "GEMINI_API_KEY is not configured" }, 500, headers);
        }

        const rawBody = await request.text();
        if (TEXT_ENCODER.encode(rawBody).byteLength > MAX_BODY_BYTES) {
            return jsonResponse({ error: "Payload too large" }, 413, headers);
        }

        let payload;
        try {
            payload = JSON.parse(rawBody);
        } catch {
            return jsonResponse({ error: "Invalid JSON body" }, 400, headers);
        }

        const { messages = [], systemPrompt = "", options = {} } = payload || {};
        const safeOptions = options && typeof options === "object" ? options : {};
        const requestedModel = String(safeOptions.model || env.GEMINI_MODEL || DEFAULT_MODEL).trim();
        const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : DEFAULT_MODEL;

        const contents = [];
        const sys = String(systemPrompt || "").trim().slice(0, MAX_CONTENT_CHARS);

        if (Array.isArray(messages)) {
            if (messages.length > MAX_MESSAGES) {
                return jsonResponse({ error: "Too many messages" }, 400, headers);
            }
            for (const m of messages) {
                if (!m || typeof m.content !== "string") {continue;}
                const role = m.role === "assistant" || m.role === "model" ? "model" : "user";
                contents.push({ role, parts: [{ text: m.content.slice(0, MAX_CONTENT_CHARS) }] });
            }
        }

        const generationConfig = {};
        if (typeof safeOptions.temperature === "number" && Number.isFinite(safeOptions.temperature)) {
            generationConfig.temperature = Math.min(Math.max(0, safeOptions.temperature), 2);
        }
        if (typeof safeOptions.maxTokens === "number" && Number.isFinite(safeOptions.maxTokens)) {
            generationConfig.maxOutputTokens = Math.min(Math.max(1, Math.floor(safeOptions.maxTokens)), MAX_OUTPUT_TOKENS);
        }

        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
        const upstream = await fetch(apiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}),
                contents,
                ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {})
            })
        });

        if (!upstream.ok) {
            return jsonResponse(
                { error: `Upstream Gemini API error: ${upstream.status}` },
                upstream.status,
                headers
            );
        }

        let data;
        try {
            data = await upstream.json();
        } catch {
            return jsonResponse({ error: "Invalid JSON from upstream Gemini API" }, 502, headers);
        }
        const parts = data?.candidates?.[0]?.content?.parts;
        const text = Array.isArray(parts)
            ? parts.map(p => (typeof p?.text === "string" ? p.text : "")).join("").trim()
            : "";

        if (!text) {
            return jsonResponse({ error: "Unexpected response format from Gemini API" }, 502, headers);
        }

        return jsonResponse({ text }, 200, headers);
    }
};