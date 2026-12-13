const DEFAULT_MODEL = "gemma-4-31b-it";

function corsHeaders(origin, allowedOrigin) {
    const allowed = allowedOrigin && origin === allowedOrigin ? allowedOrigin : "";
    return {
        ...(allowed ? { "Access-Control-Allow-Origin": allowed } : {}),
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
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

        if (allowedOrigin && origin !== allowedOrigin) {
            return jsonResponse({ error: "Forbidden origin" }, 403, headers);
        }

        if (request.method === "OPTIONS") {
            return new Response(null, { status: 204, headers });
        }

        if (request.method !== "POST") {
            return jsonResponse({ error: "Method not allowed" }, 405, headers);
        }

        if (!env.GEMINI_API_KEY) {
            return jsonResponse({ error: "GEMINI_API_KEY is not configured" }, 500, headers);
        }

        let payload;
        try {
            payload = await request.json();
        } catch {
            return jsonResponse({ error: "Invalid JSON body" }, 400, headers);
        }

        const { messages = [], systemPrompt = "", options = {} } = payload || {};
        const model = String(options.model || env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;

        const contents = [];
        const sys = String(systemPrompt || "").trim();
        let sysPrepended = false;

        if (Array.isArray(messages)) {
            for (const m of messages) {
                if (!m || typeof m.content !== "string") {continue;}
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
        if (typeof options.temperature === "number") {generationConfig.temperature = options.temperature;}
        if (typeof options.maxTokens === "number") {generationConfig.maxOutputTokens = options.maxTokens;}

        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
        const upstream = await fetch(apiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                contents,
                ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {})
            })
        });

        if (!upstream.ok) {
            const errText = await upstream.text().catch(() => "");
            return jsonResponse(
                { error: `Upstream Gemini API error: ${upstream.status}`, details: errText },
                upstream.status,
                headers
            );
        }

        const data = await upstream.json();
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
