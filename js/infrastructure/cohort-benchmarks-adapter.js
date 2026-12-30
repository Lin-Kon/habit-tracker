/* cohort-benchmarks-adapter.js: Opt-in, offline-first, k-anonymized cohort benchmark adapter
   (evidence-living-ux-plan.md Phase 3, ADR 0005 & ADR 0009).
   Matches discover-api.js resilience patterns: bounded cache, stale grace, singleflight dedup,
   circuit breaker, credentials: "omit", referrerPolicy: "no-referrer", and strict HTTPS check.
   Enforces MIN_COHORT_SIZE >= 30 client-side and validates zero PII / habit names leave device.
   Default endpoint is empty (stubbed offline zero-server root until a backend ships). */

import { MIN_COHORT_SIZE, formatCohortPercentile } from "#domain/benchmarks.js";

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_STALE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 6000;
const DEFAULT_MAX_CACHE = 24;
const DEFAULT_CIRCUIT_FAILURES = 3;
const DEFAULT_CIRCUIT_COOLDOWN_MS = 60 * 1000;

const ALLOWED_METRICS = new Set(["habit_consistency", "recall_pace", "focus_minutes"]);
const ALLOWED_WINDOWS = new Set([7, 30, 90]);
const FORBIDDEN_PII_KEYS = new Set([
    "name", "title", "email", "userId", "userid", "handle", "phone",
    "note", "notes", "text", "reflection", "reflections", "habitId",
    "habitName", "habitNames", "habits", "tags", "url", "ip", "deviceId",
    "__proto__", "constructor", "prototype",
]);
const LOCALE_RE = /^[a-z]{2}(?:-[A-Z]{2})?$/;

function safeNow(nowFn) {
    const v = typeof nowFn === "function" ? nowFn() : Date.now();
    return Number.isFinite(v) ? v : Date.now();
}

function defaultOnline() {
    try {
        return typeof globalThis.navigator?.onLine === "boolean" ? globalThis.navigator.onLine : true;
    } catch {
        return true;
    }
}

function coarsenLocale(raw) {
    const clean = String(raw || "").trim();
    if (!clean) { return "global"; }
    const m = clean.match(/^([a-z]{2})(?:[-_]([a-z]{2}))?$/i);
    if (!m) { return "global"; }
    const normalized = m[2] ? `${m[1].toLowerCase()}-${m[2].toUpperCase()}` : m[1].toLowerCase();
    return LOCALE_RE.test(normalized) ? normalized : "global";
}

function bucketPercent(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n)) { return 0; }
    const clamped = Math.max(0, Math.min(100, n));
    return Math.round(clamped / 5) * 5;
}

/**
 * Recursively reject any forbidden PII, habit-identifying, or prototype-pollution key.
 * @param {any} value
 * @param {string} [path=""]
 */
export function assertNoPiiFields(value, path = "") {
    if (!value || typeof value !== "object") { return true; }
    if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i += 1) {
            assertNoPiiFields(value[i], `${path}[${i}]`);
        }
        return true;
    }
    for (const key of Object.keys(value)) {
        if (FORBIDDEN_PII_KEYS.has(key)) {
            throw new Error(`Forbidden PII or unsafe field in cohort payload: ${path ? `${path}.` : ""}${key}`);
        }
        assertNoPiiFields(value[key], path ? `${path}.${key}` : key);
    }
    return true;
}

/**
 * Build a strictly coarsened, PII-free aggregate payload for optional cohort benchmarking.
 * @param {{ metricKey?: string, windowDays?: number, completionRate?: number, activeDays?: number, locale?: string | null }} [input={}]
 */
export function buildCohortContributionPayload(input = {}) {
    const metricKey = ALLOWED_METRICS.has(input.metricKey) ? input.metricKey : "habit_consistency";
    const windowDays = ALLOWED_WINDOWS.has(Number(input.windowDays)) ? Number(input.windowDays) : 30;
    const rawDays = Math.floor(Number(input.activeDays) || 0);
    const activeDaysBucket = Math.max(0, Math.min(windowDays, rawDays));
    const completionRateBucket = bucketPercent(input.completionRate);
    const localeBucket = coarsenLocale(input.locale);

    const payload = {
        schema: "lifeos-cohort-v1",
        metricKey,
        windowDays,
        activeDaysBucket,
        completionRateBucket,
        localeBucket,
    };
    assertNoPiiFields(payload);
    return payload;
}

/**
 * Enforce MIN_COHORT_SIZE >= 30 client-side and transparently fall back from local -> global cohort.
 * Never fabricates percentiles when cohorts are missing or below the k-anonymity threshold.
 */
export function sanitizeCohortResponse(raw, { requestedLocale = null, minCohortSize = MIN_COHORT_SIZE } = {}) {
    if (!raw || typeof raw !== "object") {
        return { ok: false, status: "unavailable", benchmark: null, fallbackReason: null };
    }
    const threshold = Math.max(MIN_COHORT_SIZE, Math.floor(Number(minCohortSize) || MIN_COHORT_SIZE));
    const locale = requestedLocale && coarsenLocale(requestedLocale) !== "global" ? coarsenLocale(requestedLocale) : null;

    const tryFormat = (bucket, scope) => {
        if (!bucket || typeof bucket !== "object") { return null; }
        const sampleSize = Math.floor(Number(bucket.sampleSize) || 0);
        const percentile = Number(bucket.percentile);
        if (sampleSize < threshold || !Number.isFinite(percentile)) { return null; }
        return formatCohortPercentile({
            percentile,
            sampleSize,
            scope,
            locale: scope === "local" ? locale : null,
        });
    };

    if (locale && raw.local) {
        const localFmt = tryFormat(raw.local, "local");
        if (localFmt) {
            return { ok: true, status: "ok", benchmark: localFmt, fallbackReason: null };
        }
    }

    const globalBucket = raw.global || (!raw.local && raw.sampleSize !== undefined ? raw : null);
    const globalFmt = tryFormat(globalBucket, "global");
    if (globalFmt) {
        const fallbackReason = locale ? "local_cohort_below_threshold" : null;
        return { ok: true, status: "ok", benchmark: globalFmt, fallbackReason };
    }

    return {
        ok: true,
        status: "below_k_anonymity",
        benchmark: null,
        fallbackReason: `Cohort size below k-anonymity floor (minimum ${threshold}).`,
    };
}

function isValidHttpsEndpoint(raw) {
    const clean = String(raw || "").trim();
    if (!clean) { return ""; }
    try {
        const parsed = new URL(clean);
        if (parsed.protocol !== "https:") { return ""; }
        if (parsed.username || parsed.password) { return ""; }
        return parsed.href.replace(/\/+$/, "");
    } catch {
        return "";
    }
}

/**
 * Create a resilient, opt-in cohort benchmarks adapter matching discover-api.js patterns.
 */
export function createCohortBenchmarksAdapter({
    endpoint = "",
    fetchFn = null,
    nowFn = () => Date.now(),
    isOnlineFn = defaultOnline,
    ttlMs = DEFAULT_TTL_MS,
    staleGraceMs = DEFAULT_STALE_GRACE_MS,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxCacheEntries = DEFAULT_MAX_CACHE,
    maxFailures = DEFAULT_CIRCUIT_FAILURES,
    cooldownMs = DEFAULT_CIRCUIT_COOLDOWN_MS,
} = {}) {
    const cache = new Map();
    const inflight = new Map();
    const breaker = { failures: 0, openUntil: 0 };

    const getCacheEntry = (key, nowMs) => {
        const entry = cache.get(key);
        if (!entry) { return null; }
        cache.delete(key);
        cache.set(key, entry);
        if (entry.expiresAt >= nowMs) { return { kind: "fresh", data: entry.data }; }
        if (entry.staleUntil >= nowMs) { return { kind: "stale", data: entry.data }; }
        cache.delete(key);
        return null;
    };

    const setCacheEntry = (key, data, nowMs) => {
        cache.delete(key);
        cache.set(key, {
            data,
            expiresAt: nowMs + ttlMs,
            staleUntil: nowMs + ttlMs + staleGraceMs,
        });
        while (cache.size > maxCacheEntries) {
            const oldest = cache.keys().next().value;
            cache.delete(oldest);
        }
    };

    const getHealth = () => ({
        configured: Boolean(isValidHttpsEndpoint(endpoint)),
        cacheSize: cache.size,
        circuitOpen: breaker.openUntil > safeNow(nowFn),
        failures: breaker.failures,
        minCohortSize: MIN_COHORT_SIZE,
    });

    const clearCache = () => {
        cache.clear();
        inflight.clear();
        breaker.failures = 0;
        breaker.openUntil = 0;
    };

    async function fetchCohortPercentile({
        optIn = false,
        metricKey = "habit_consistency",
        windowDays = 30,
        completionRate = 0,
        activeDays = 0,
        locale = null,
    } = {}) {
        if (!optIn) {
            return { ok: false, status: "opted_out", benchmark: null, source: "none", fallbackReason: null };
        }

        const safeEndpoint = isValidHttpsEndpoint(endpoint);
        if (!safeEndpoint) {
            return { ok: true, status: "stubbed_offline", benchmark: null, source: "none", fallbackReason: "Cohort benchmark endpoint is not configured in offline mode." };
        }

        const payload = buildCohortContributionPayload({ metricKey, windowDays, completionRate, activeDays, locale });
        const cacheKey = `${payload.metricKey}|${payload.windowDays}|${payload.localeBucket}|${payload.completionRateBucket}`;
        const nowMs = safeNow(nowFn);
        const cached = getCacheEntry(cacheKey, nowMs);
        if (cached?.kind === "fresh") {
            return { ...cached.data, source: "cache" };
        }

        if (!isOnlineFn()) {
            return cached?.kind === "stale"
                ? { ...cached.data, source: "stale_cache" }
                : { ok: true, status: "offline_fallback", benchmark: null, source: "none", fallbackReason: "Offline — showing personal pace only." };
        }

        if (breaker.openUntil > nowMs) {
            return cached?.kind === "stale"
                ? { ...cached.data, source: "stale_cache" }
                : { ok: false, status: "circuit_open", benchmark: null, source: "none", fallbackReason: "Benchmark service temporarily paused." };
        }

        if (inflight.has(cacheKey)) {
            return inflight.get(cacheKey);
        }

        const fetcher = fetchFn || globalThis.fetch;
        if (typeof fetcher !== "function") {
            return { ok: false, status: "unavailable", benchmark: null, source: "none", fallbackReason: null };
        }

        const task = (async () => {
            const ctrl = typeof AbortController === "function" ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
            try {
                const res = await fetcher(`${safeEndpoint}/cohort/percentile`, {
                    method: "POST",
                    headers: { "content-type": "application/json", accept: "application/json" },
                    credentials: "omit",
                    referrerPolicy: "no-referrer",
                    body: JSON.stringify(payload),
                    ...(ctrl ? { signal: ctrl.signal } : {}),
                });
                if (!res || !res.ok) {
                    throw new Error(`HTTP ${res?.status || 0}`);
                }
                const json = await res.json();
                const sanitized = sanitizeCohortResponse(json, { requestedLocale: locale });
                breaker.failures = 0;
                breaker.openUntil = 0;
                setCacheEntry(cacheKey, sanitized, safeNow(nowFn));
                return { ...sanitized, source: "network" };
            } catch {
                breaker.failures += 1;
                if (breaker.failures >= maxFailures) {
                    breaker.openUntil = safeNow(nowFn) + cooldownMs;
                }
                if (cached?.kind === "stale") {
                    return { ...cached.data, source: "stale_cache" };
                }
                return { ok: false, status: "network_error", benchmark: null, source: "none", fallbackReason: "Could not reach cohort benchmark service." };
            } finally {
                if (timer) { clearTimeout(timer); }
                inflight.delete(cacheKey);
            }
        })();

        inflight.set(cacheKey, task);
        return task;
    }

    return {
        fetchCohortPercentile,
        getHealth,
        clearCache,
    };
}

export const cohortBenchmarksAdapter = createCohortBenchmarksAdapter();
