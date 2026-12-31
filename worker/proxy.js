const DEFAULT_MODEL = "gemma-4-31b-it";
const ALLOWED_MODELS = new Set([DEFAULT_MODEL, "gemma-4-27b-it", "gemini-2.5-flash"]);
const MAX_OUTPUT_TOKENS = 2048;
const MAX_BODY_BYTES = 64_000;
const MAX_MESSAGES = 64;
const MAX_CONTENT_CHARS = 32_000;
const RATE_WINDOW_MS = 60_000;
const DEFAULT_RATE_LIMIT_MAX = 20;
const TEXT_ENCODER = new TextEncoder();
const ipHits = new Map();

function checkInMemoryRateLimit(key, limit) {
    const now = Date.now();
    const entry = ipHits.get(key);
    if (!entry || now >= entry.resetAt) {
        ipHits.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
        if (ipHits.size > 500) {
            for (const [k, v] of ipHits) {
                if (now >= v.resetAt) { ipHits.delete(k); }
            }
        }
        return { allowed: true, retryAfter: 0, mode: "memory" };
    }
    if (entry.count >= limit) {
        return { allowed: false, retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)), mode: "memory" };
    }
    entry.count += 1;
    return { allowed: true, retryAfter: 0, mode: "memory" };
}

/**
 * Distributed rate limiter: prefers Cloudflare's native RATE_LIMITER binding,
 * then KV-backed fixed-window counters (RATE_LIMIT_KV).
 * Fails closed when REQUIRE_DISTRIBUTED_LIMIT="true" and no binding is configured.
 * Falls back to per-isolate memory only for local dev when unconfigured.
 */
async function checkRateLimit(env, ip, limit) {
    const key = `rl:${ip || "unknown"}`;

    if (env.RATE_LIMITER && typeof env.RATE_LIMITER.limit === "function") {
        const res = await env.RATE_LIMITER.limit({ key });
        return {
            allowed: Boolean(res && res.success),
            retryAfter: res && res.success ? 0 : Math.ceil(RATE_WINDOW_MS / 1000),
            mode: "binding",
        };
    }

    if (env.RATE_LIMIT_KV && typeof env.RATE_LIMIT_KV.get === "function" && typeof env.RATE_LIMIT_KV.put === "function") {
        const windowBucket = Math.floor(Date.now() / RATE_WINDOW_MS);
        const kvKey = `${key}:${windowBucket}`;
        const raw = await env.RATE_LIMIT_KV.get(kvKey);
        const count = Number.parseInt(raw || "0", 10) || 0;
        if (count >= limit) {
            const elapsed = Date.now() % RATE_WINDOW_MS;
            return {
                allowed: false,
                retryAfter: Math.max(1, Math.ceil((RATE_WINDOW_MS - elapsed) / 1000)),
                mode: "kv",
            };
        }
        await env.RATE_LIMIT_KV.put(kvKey, String(count + 1), {
            expirationTtl: Math.ceil(RATE_WINDOW_MS / 1000) * 2,
        });
        return { allowed: true, retryAfter: 0, mode: "kv" };
    }

    if (String(env.REQUIRE_DISTRIBUTED_LIMIT || "").toLowerCase() === "true") {
        return { allowed: false, retryAfter: 0, misconfigured: true, mode: "none" };
    }

    return checkInMemoryRateLimit(key, limit);
}

async function verifyTurnstile(secret, token, ip) {
    if (!secret) { return true; }
    if (!token) { return false; }
    const form = new URLSearchParams({ secret, response: token });
    if (ip) { form.set("remoteip", ip); }
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form,
    });
    if (!res.ok) { return false; }
    const data = await res.json().catch(() => null);
    return Boolean(data && data.success);
}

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
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Turnstile-Token",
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

const MAX_OG_HTML_BYTES = 128_000;
const OG_FETCH_TIMEOUT_MS = 8_000;

function isBlockedHostname(hostname) {
    const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
    if (!h || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) { return true; }
    if (h === "::1" || h.includes(":")) { return true; }
    const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
        const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
        if (a === 0 || a === 10 || a === 127 || a >= 224) { return true; }
        if (a === 100 && b >= 64 && b <= 127) { return true; }
        if (a === 169 && b === 254) { return true; }
        if (a === 172 && b >= 16 && b <= 31) { return true; }
        if (a === 192 && b === 168) { return true; }
    }
    return false;
}

function decodeHtmlEntities(str) {
    return String(str || "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, "\"")
        .replace(/&#39;/g, "'")
        .replace(/&#x27;/g, "'");
}

function readMetaContent(html, attrName, attrValue) {
    const re = new RegExp(`<meta\\s+[^>]*${attrName}=["']${attrValue}["'][^>]*content=(["'])(.*?)\\1[^>]*>`, "is");
    const m = html.match(re);
    if (m) { return decodeHtmlEntities(m[2]).trim(); }
    const reRev = new RegExp(`<meta\\s+[^>]*content=(["'])(.*?)\\1[^>]*${attrName}=["']${attrValue}["'][^>]*>`, "is");
    const mRev = html.match(reRev);
    return mRev ? decodeHtmlEntities(mRev[2]).trim() : "";
}

function extractOpenGraph(html, fallbackUrl) {
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const title = readMetaContent(html, "property", "og:title")
        || readMetaContent(html, "name", "twitter:title")
        || (titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : "");
    const description = readMetaContent(html, "property", "og:description")
        || readMetaContent(html, "name", "description")
        || readMetaContent(html, "name", "twitter:description");
    const siteName = readMetaContent(html, "property", "og:site_name");
    return {
        ok: true,
        url: fallbackUrl,
        title: title.slice(0, 140),
        description: description.slice(0, 360),
        siteName: siteName.slice(0, 80),
    };
}

async function handleOgPreview(request, env, headers, clientIp) {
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
    if (env.TURNSTILE_SECRET) {
        const turnstileToken = request.headers.get("X-Turnstile-Token") || (payload && payload.turnstileToken) || "";
        const ok = await verifyTurnstile(env.TURNSTILE_SECRET, String(turnstileToken).trim(), clientIp);
        if (!ok) {
            return jsonResponse({ error: "Turnstile verification failed" }, 403, headers);
        }
    }
    let target;
    try {
        target = new URL(String(payload?.url || "").trim());
    } catch {
        return jsonResponse({ error: "Invalid URL" }, 400, headers);
    }
    if (target.protocol !== "https:" && target.protocol !== "http:") {
        return jsonResponse({ error: "Only http/https URLs are supported" }, 400, headers);
    }
    if (isBlockedHostname(target.hostname)) {
        return jsonResponse({ error: "Host is not allowed" }, 403, headers);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), OG_FETCH_TIMEOUT_MS);
    try {
        let upstream;
        try {
            upstream = await fetch(target.href, {
                method: "GET",
                redirect: "error",
                signal: controller.signal,
                headers: { "User-Agent": "LifeOS-OG-Preview/1.0", "Accept": "text/html" },
            });
        } catch (err) {
            if (err?.name === "AbortError") {
                return jsonResponse({ error: "Upstream request timed out" }, 504, headers);
            }
            return jsonResponse({ error: "Unable to fetch target URL" }, 502, headers);
        }
        if (!upstream.ok) {
            return jsonResponse({ error: `Upstream HTTP ${upstream.status}` }, 502, headers);
        }
        const contentType = String(upstream.headers.get("Content-Type") || "").toLowerCase();
        if (!contentType.includes("text/html")) {
            return jsonResponse({ ok: true, url: target.href, title: "", description: "", siteName: target.hostname.replace(/^www\./, "") }, 200, headers);
        }
        const reader = upstream.body?.getReader?.();
        let htmlText = "";
        if (reader) {
            const decoder = new TextDecoder();
            let bytes = 0;
            while (bytes < MAX_OG_HTML_BYTES) {
                const { done, value } = await reader.read();
                if (done) { break; }
                bytes += value.byteLength;
                htmlText += decoder.decode(value, { stream: true });
            }
            try { await reader.cancel(); } catch { /* noop */ }
        } else {
            htmlText = (await upstream.text()).slice(0, MAX_OG_HTML_BYTES);
        }
        return jsonResponse(extractOpenGraph(htmlText, target.href), 200, headers);
    } catch (err) {
        if (err?.name === "AbortError") {
            return jsonResponse({ error: "Upstream request timed out" }, 504, headers);
        }
        return jsonResponse({ error: "Unable to read target URL" }, 502, headers);
    } finally {
        clearTimeout(timer);
    }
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

        // Fail closed when REQUIRE_AUTH="true" and no token is configured.
        const requireAuth = String(env.REQUIRE_AUTH || "").toLowerCase() === "true";
        if (requireAuth && !env.PROXY_AUTH_TOKEN) {
            return jsonResponse({ error: "PROXY_AUTH_TOKEN is required" }, 500, headers);
        }

        // Bearer token gate when PROXY_AUTH_TOKEN is configured.
        if (env.PROXY_AUTH_TOKEN) {
            const auth = request.headers.get("Authorization") || "";
            const expected = `Bearer ${env.PROXY_AUTH_TOKEN}`;
            if (!timingSafeEqual(auth, expected)) {
                return jsonResponse({ error: "Unauthorized" }, 401, headers);
            }
        }

        // Distributed rate limiting (RATE_LIMITER binding -> RATE_LIMIT_KV -> local-dev memory fallback).
        const clientIp = request.headers.get("CF-Connecting-IP") || "";
        const rateLimitMax = Math.max(1, Number(env.RATE_LIMIT_MAX) || DEFAULT_RATE_LIMIT_MAX);
        const rate = await checkRateLimit(env, clientIp, rateLimitMax);
        if (rate.misconfigured) {
            return jsonResponse({ error: "Distributed rate limiter is required" }, 500, headers);
        }
        if (!rate.allowed) {
            return jsonResponse(
                { error: "Too many requests" },
                429,
                { ...headers, "Retry-After": String(rate.retryAfter) }
            );
        }

        const reqUrl = new URL(request.url);
        if (reqUrl.pathname === "/og-preview") {
            return handleOgPreview(request, env, headers, clientIp);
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

        // Optional Cloudflare Turnstile verification when TURNSTILE_SECRET is configured.
        if (env.TURNSTILE_SECRET) {
            const turnstileToken = request.headers.get("X-Turnstile-Token") || (payload && payload.turnstileToken) || "";
            const ok = await verifyTurnstile(env.TURNSTILE_SECRET, String(turnstileToken).trim(), clientIp);
            if (!ok) {
                return jsonResponse({ error: "Turnstile verification failed" }, 403, headers);
            }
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