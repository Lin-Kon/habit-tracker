/* discover-resilience.js: Bounded LRU fresh/stale cache, per-provider token-bucket rate limiter,
   circuit breaker, singleflight dedup, and resilient JSON fetch runner for Discover adapters. */

export const DEFAULT_TIMEOUT_MS = 8000;
export const MAX_QUERY_LEN = 120;
export const MAX_ITEMS_PER_PROVIDER = 12;
const DEFAULT_CACHE_STORAGE_KEY = "lifeos_discover_cache_v1";
const DEFAULT_MAX_CACHE_ENTRIES = 120;
export const NEGATIVE_CACHE_TTL_MS = 2 * 60 * 1000; // 2m for empty results
export const STALE_GRACE_MS = 7 * 24 * 60 * 60 * 1000; // 7d offline/outage grace
const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const PROVIDER_ORIGINS = Object.freeze({
    "open-library": "https://openlibrary.org",
    wikipedia: "https://en.wikipedia.org",
    wikidata: "https://www.wikidata.org",
    tvmaze: "https://api.tvmaze.com",
    youtube: "https://www.youtube.com",
});

export const PROVIDER_TTLS_MS = Object.freeze({
    "open-library": 24 * 60 * 60 * 1000,
    wikidata: 24 * 60 * 60 * 1000,
    wikipedia: 6 * 60 * 60 * 1000,
    tvmaze: 6 * 60 * 60 * 1000,
    youtube: 24 * 60 * 60 * 1000,
    "og-preview": 60 * 60 * 1000,
});

export const DEFAULT_RATE_LIMITS = Object.freeze({
    "open-library": { capacity: 4, refillMs: 1500 },
    tvmaze: { capacity: 5, refillMs: 1000 },
    wikipedia: { capacity: 5, refillMs: 1000 },
    wikidata: { capacity: 5, refillMs: 1000 },
    youtube: { capacity: 4, refillMs: 1000 },
    "og-preview": { capacity: 3, refillMs: 2000 },
});

const TRANSIENT_HTTP_STATUSES = new Set([429, 502, 503, 504]);

export function safeNow(nowFn) {
    const v = typeof nowFn === "function" ? nowFn() : Date.now();
    return Number.isFinite(v) ? v : Date.now();
}

function defaultStorage() {
    try {
        return typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null;
    } catch {
        return null;
    }
}

export function clampQuery(raw) {
    return String(raw || "").replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LEN);
}

export function forceHttps(raw) {
    const s = String(raw || "").trim();
    if (!s) { return ""; }
    return s.replace(/^http:\/\//i, "https://");
}

export function hasAllowedOrigin(provider, url) {
    const expected = PROVIDER_ORIGINS[provider];
    if (!expected) { return true; }
    try {
        return new URL(url).origin === expected;
    } catch {
        return false;
    }
}

export function isSafeHttpUrlNoCreds(rawUrl) {
    try {
        const parsed = new URL(String(rawUrl || "").trim());
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") { return false; }
        if (parsed.username || parsed.password) { return false; }
        return true;
    } catch {
        return false;
    }
}

function parseRetryAfterMs(headers, nowMs) {
    const raw = headers && typeof headers.get === "function" ? headers.get("retry-after") : null;
    if (!raw) { return 0; }
    const s = String(raw).trim();
    if (/^\d+$/.test(s)) {
        return Math.min(300_000, Math.max(1000, Number(s) * 1000));
    }
    const ts = Date.parse(s);
    if (Number.isFinite(ts) && ts > nowMs) {
        return Math.min(300_000, Math.max(1000, ts - nowMs));
    }
    return 0;
}

function sleep(ms) {
    if (!ms || ms <= 0) { return Promise.resolve(); }
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Bounded LRU response cache with fresh TTL and stale-on-error grace window.
 * Persists safely outside app `state` so backups and peer sync never bloat.
 */
export function createDiscoverCache({
    storageKey = DEFAULT_CACHE_STORAGE_KEY,
    storage = defaultStorage(),
    maxEntries = DEFAULT_MAX_CACHE_ENTRIES,
    now = () => Date.now(),
} = {}) {
    const cap = Math.max(8, Math.floor(Number(maxEntries) || DEFAULT_MAX_CACHE_ENTRIES));
    const entries = new Map();

    const hydrate = () => {
        if (!storage || typeof storage.getItem !== "function") { return; }
        try {
            const raw = storage.getItem(storageKey);
            if (!raw) { return; }
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) { return; }
            const nowMs = safeNow(now);
            for (const row of parsed) {
                if (!row || typeof row !== "object" || typeof row.k !== "string") { continue; }
                if (DANGEROUS_KEYS.has(row.k) || !Number.isFinite(row.s) || row.s <= nowMs) { continue; }
                entries.set(row.k, {
                    value: row.v,
                    expiresAt: Number.isFinite(row.e) ? row.e : nowMs,
                    staleUntil: row.s,
                    savedAt: Number.isFinite(row.t) ? row.t : nowMs,
                });
            }
            while (entries.size > cap) {
                const oldestKey = entries.keys().next().value;
                entries.delete(oldestKey);
            }
        } catch {
            // Corrupt or inaccessible storage degrades gracefully to memory-only cache.
        }
    };

    const persist = () => {
        if (!storage || typeof storage.setItem !== "function") { return; }
        try {
            const serialized = [];
            for (const [k, rec] of entries.entries()) {
                serialized.push({ k, v: rec.value, e: rec.expiresAt, s: rec.staleUntil, t: rec.savedAt });
            }
            storage.setItem(storageKey, JSON.stringify(serialized));
        } catch {
            // QuotaExceeded or blocked storage never breaks lookup flows.
        }
    };

    hydrate();

    return {
        get(key) {
            if (!key || DANGEROUS_KEYS.has(key)) { return null; }
            const rec = entries.get(key);
            if (!rec) { return null; }
            const nowMs = safeNow(now);
            if (nowMs >= rec.staleUntil) {
                entries.delete(key);
                persist();
                return null;
            }
            entries.delete(key);
            entries.set(key, rec);
            return {
                value: rec.value,
                fresh: nowMs < rec.expiresAt,
                stale: nowMs >= rec.expiresAt,
                savedAt: rec.savedAt,
            };
        },
        set(key, value, { ttlMs = 6 * 60 * 60 * 1000, staleTtlMs = STALE_GRACE_MS } = {}) {
            if (!key || DANGEROUS_KEYS.has(key)) { return; }
            const nowMs = safeNow(now);
            const safeTtl = Math.max(1000, Number(ttlMs) || 60_000);
            const safeStale = Math.max(safeTtl, Number(staleTtlMs) || STALE_GRACE_MS);
            if (entries.has(key)) { entries.delete(key); }
            entries.set(key, {
                value,
                expiresAt: nowMs + safeTtl,
                staleUntil: nowMs + safeStale,
                savedAt: nowMs,
            });
            while (entries.size > cap) {
                const oldestKey = entries.keys().next().value;
                entries.delete(oldestKey);
            }
            persist();
        },
        delete(key) {
            if (entries.delete(key)) { persist(); }
        },
        clear() {
            entries.clear();
            if (storage && typeof storage.removeItem === "function") {
                try { storage.removeItem(storageKey); } catch { /* noop */ }
            } else {
                persist();
            }
        },
        size() {
            return entries.size;
        },
    };
}

/**
 * Per-provider token-bucket rate limiter with Retry-After cooldown penalty support.
 */
export function createProviderRateLimiter({ limits = DEFAULT_RATE_LIMITS, now = () => Date.now() } = {}) {
    const buckets = new Map();
    const getPolicy = provider => limits[provider] || { capacity: 4, refillMs: 1500 };

    const getBucket = provider => {
        let b = buckets.get(provider);
        const policy = getPolicy(provider);
        const nowMs = safeNow(now);
        if (!b) {
            b = { tokens: policy.capacity, updatedAt: nowMs, blockedUntil: 0 };
            buckets.set(provider, b);
            return b;
        }
        if (nowMs > b.updatedAt) {
            const earned = (nowMs - b.updatedAt) / policy.refillMs;
            b.tokens = Math.min(policy.capacity, b.tokens + earned);
            b.updatedAt = nowMs;
        }
        return b;
    };

    return {
        tryConsume(provider) {
            const nowMs = safeNow(now);
            const b = getBucket(provider);
            const policy = getPolicy(provider);
            if (nowMs < b.blockedUntil) {
                return { allowed: false, retryAfterMs: b.blockedUntil - nowMs, remaining: Math.floor(b.tokens) };
            }
            if (b.tokens < 1) {
                const waitMs = Math.ceil((1 - b.tokens) * policy.refillMs);
                return { allowed: false, retryAfterMs: Math.max(250, waitMs), remaining: 0 };
            }
            b.tokens -= 1;
            return { allowed: true, retryAfterMs: 0, remaining: Math.floor(b.tokens) };
        },
        penalize(provider, cooldownMs = 0) {
            if (!cooldownMs || cooldownMs <= 0) { return; }
            const nowMs = safeNow(now);
            const b = getBucket(provider);
            b.blockedUntil = Math.max(b.blockedUntil, nowMs + Math.min(300_000, cooldownMs));
            b.tokens = 0;
        },
        reset() {
            buckets.clear();
        },
        snapshot() {
            const nowMs = safeNow(now);
            const out = {};
            for (const [provider] of buckets.entries()) {
                const b = getBucket(provider);
                out[provider] = {
                    tokensRemaining: Math.floor(b.tokens),
                    retryAfterMs: Math.max(0, b.blockedUntil - nowMs),
                };
            }
            return out;
        },
    };
}

/**
 * Per-provider circuit breaker preventing repeated timeouts against an unhealthy upstream.
 */
export function createCircuitBreaker({ failureThreshold = 3, cooldownMs = 60_000, now = () => Date.now() } = {}) {
    const states = new Map();

    const getRecord = provider => {
        let rec = states.get(provider);
        if (!rec) {
            rec = { state: "closed", failures: 0, openedAt: 0, openUntil: 0, lastError: "" };
            states.set(provider, rec);
        }
        return rec;
    };

    return {
        canRequest(provider) {
            const nowMs = safeNow(now);
            const rec = getRecord(provider);
            if (rec.state === "open") {
                if (nowMs >= rec.openUntil) {
                    rec.state = "half_open";
                    return { allowed: true, state: "half_open", retryAfterMs: 0 };
                }
                return { allowed: false, state: "open", retryAfterMs: Math.max(0, rec.openUntil - nowMs) };
            }
            return { allowed: true, state: rec.state, retryAfterMs: 0 };
        },
        recordSuccess(provider) {
            const rec = getRecord(provider);
            rec.state = "closed";
            rec.failures = 0;
            rec.openedAt = 0;
            rec.openUntil = 0;
            rec.lastError = "";
        },
        recordFailure(provider, { error = "", tripCooldownMs = 0, transient = true } = {}) {
            const rec = getRecord(provider);
            rec.lastError = String(error || "");
            if (!transient) { return; }
            const nowMs = safeNow(now);
            rec.failures += 1;
            if (rec.state === "half_open" || rec.failures >= failureThreshold) {
                rec.state = "open";
                rec.openedAt = nowMs;
                rec.openUntil = nowMs + Math.max(cooldownMs, tripCooldownMs || 0);
            }
        },
        reset() {
            states.clear();
        },
        snapshot() {
            const nowMs = safeNow(now);
            const out = {};
            for (const [provider, rec] of states.entries()) {
                out[provider] = {
                    state: rec.state === "open" && nowMs >= rec.openUntil ? "half_open" : rec.state,
                    failures: rec.failures,
                    retryAfterMs: rec.state === "open" ? Math.max(0, rec.openUntil - nowMs) : 0,
                    lastError: rec.lastError,
                };
            }
            return out;
        },
    };
}

/**
 * Bundle cache, rate limiter, circuit breaker, singleflight inflight map, and counters.
 */
export function createDiscoverResilience({
    storageKey = DEFAULT_CACHE_STORAGE_KEY,
    storage = defaultStorage(),
    maxEntries = DEFAULT_MAX_CACHE_ENTRIES,
    limits = DEFAULT_RATE_LIMITS,
    failureThreshold = 3,
    cooldownMs = 60_000,
    now = () => Date.now(),
} = {}) {
    const cache = createDiscoverCache({ storageKey, storage, maxEntries, now });
    const limiter = createProviderRateLimiter({ limits, now });
    const breaker = createCircuitBreaker({ failureThreshold, cooldownMs, now });
    const inflight = new Map();
    const stats = { hits: 0, staleHits: 0, misses: 0, deduped: 0, blockedOffline: 0, rateLimited: 0, circuitOpened: 0, errors: 0 };

    return {
        cache,
        limiter,
        breaker,
        inflight,
        stats,
        now,
        clearCache() {
            cache.clear();
            limiter.reset();
            breaker.reset();
            inflight.clear();
            stats.hits = 0;
            stats.staleHits = 0;
            stats.misses = 0;
            stats.deduped = 0;
            stats.blockedOffline = 0;
            stats.rateLimited = 0;
            stats.circuitOpened = 0;
            stats.errors = 0;
        },
        getHealth(extra = {}) {
            return {
                cacheEntries: cache.size(),
                stats: { ...stats },
                providers: Object.fromEntries(
                    Object.keys(DEFAULT_RATE_LIMITS).map(p => [p, {
                        ...(breaker.snapshot()[p] || { state: "closed", failures: 0, retryAfterMs: 0, lastError: "" }),
                        ...(limiter.snapshot()[p] || { tokensRemaining: DEFAULT_RATE_LIMITS[p].capacity }),
                    }]),
                ),
                ...extra,
            };
        },
    };
}

async function fetchOnceWithTimeout(fetchImpl, url, init, timeoutMs) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
        return await fetchImpl(url, {
            ...init,
            credentials: "omit",
            referrerPolicy: "no-referrer",
            ...(controller ? { signal: controller.signal } : {}),
        });
    } finally {
        if (timer) { clearTimeout(timer); }
    }
}

export async function fetchJsonResilient({
    provider,
    url,
    cacheKey,
    ttlMs = PROVIDER_TTLS_MS[provider] || 6 * 60 * 60 * 1000,
    staleTtlMs = STALE_GRACE_MS,
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRetries = 1,
    retryDelayMs = 450,
    runtime,
    allowNetwork = false,
    isEmptyPayload = /** @type {(d: any) => boolean} */ (() => false),
    method = "GET",
    headers = undefined,
    body = undefined,
}) {
    if (!hasAllowedOrigin(provider, url)) {
        return { ok: false, offline: true, error: `Blocked disallowed origin for ${provider}.` };
    }

    const cached = cacheKey ? runtime.cache.get(cacheKey) : null;
    if (cached && cached.fresh) {
        runtime.stats.hits += 1;
        return { ok: true, offline: false, cached: true, stale: false, data: cached.value };
    }

    if (cacheKey && runtime.inflight.has(cacheKey)) {
        runtime.stats.deduped += 1;
        return runtime.inflight.get(cacheKey);
    }

    const staleFallback = (extra = {}) => {
        if (!cached) { return null; }
        runtime.stats.staleHits += 1;
        return { ok: true, offline: true, cached: true, stale: true, data: cached.value, ...extra };
    };

    if (!allowNetwork) {
        const stale = staleFallback({ skippedNetwork: true });
        if (stale) { return stale; }
        runtime.stats.blockedOffline += 1;
        return { ok: false, offline: true, skippedNetwork: true, error: "Live lookups are off (offline mode)." };
    }

    if (typeof fetchImpl !== "function") {
        const stale = staleFallback();
        if (stale) { return stale; }
        return { ok: false, offline: true, error: "Fetch is unavailable in this environment." };
    }

    const circuit = runtime.breaker.canRequest(provider);
    if (!circuit.allowed) {
        runtime.stats.circuitOpened += 1;
        const stale = staleFallback({ circuitOpen: true, retryAfterMs: circuit.retryAfterMs });
        if (stale) { return stale; }
        return {
            ok: false,
            offline: true,
            circuitOpen: true,
            retryAfterMs: circuit.retryAfterMs,
            error: `${provider} temporarily paused after repeated errors.`,
        };
    }

    const ticket = runtime.limiter.tryConsume(provider);
    if (!ticket.allowed) {
        runtime.stats.rateLimited += 1;
        const stale = staleFallback({ rateLimited: true, retryAfterMs: ticket.retryAfterMs });
        if (stale) { return stale; }
        return {
            ok: false,
            offline: true,
            rateLimited: true,
            retryAfterMs: ticket.retryAfterMs,
            error: `Rate limit reached for ${provider}. Try again in ${Math.max(1, Math.ceil(ticket.retryAfterMs / 1000))}s.`,
        };
    }

    runtime.stats.misses += 1;
    const promise = (async () => {
        let lastErr = null;
        let lastTransient = true;
        let retryAfterMs = 0;

        for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
            try {
                const res = await fetchOnceWithTimeout(fetchImpl, url, { method, headers, body }, timeoutMs);
                if (!res || !res.ok) {
                    const status = Number(res?.status) || 0;
                    const transient = TRANSIENT_HTTP_STATUSES.has(status) || status === 0 || status >= 500;
                    if (status === 429) {
                        retryAfterMs = parseRetryAfterMs(res?.headers, safeNow(runtime.now));
                        if (retryAfterMs > 0) {
                            runtime.limiter.penalize(provider, retryAfterMs);
                        }
                    }
                    lastErr = new Error(`HTTP ${status || "error"}`);
                    lastTransient = transient;
                    if (!transient || attempt >= maxRetries) { break; }
                    await sleep(Math.min(1500, retryDelayMs * (attempt + 1)));
                    continue;
                }
                const data = await res.json();
                if (data === null || typeof data !== "object") {
                    throw new Error("Invalid JSON response");
                }
                runtime.breaker.recordSuccess(provider);
                if (cacheKey) {
                    const ttl = /** @type {(d: any) => boolean} */ (isEmptyPayload)(data) ? Math.min(ttlMs, NEGATIVE_CACHE_TTL_MS) : ttlMs;
                    runtime.cache.set(cacheKey, data, { ttlMs: ttl, staleTtlMs });
                }
                return { ok: true, offline: false, cached: false, stale: false, data };
            } catch (err) {
                lastErr = err;
                lastTransient = true;
                if (attempt >= maxRetries) { break; }
                await sleep(Math.min(1500, retryDelayMs * (attempt + 1)));
            }
        }

        runtime.stats.errors += 1;
        const msg = lastErr instanceof Error ? lastErr.message : "Network request failed.";
        runtime.breaker.recordFailure(provider, {
            error: msg,
            tripCooldownMs: retryAfterMs,
            transient: lastTransient,
        });
        const stale = staleFallback({ error: msg });
        if (stale) { return stale; }
        return { ok: false, offline: true, error: msg };
    })();

    if (cacheKey) {
        runtime.inflight.set(cacheKey, promise);
    }
    try {
        return await promise;
    } finally {
        if (cacheKey) {
            runtime.inflight.delete(cacheKey);
        }
    }
}
