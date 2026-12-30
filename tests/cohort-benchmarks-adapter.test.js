import test from "node:test";
import assert from "node:assert/strict";
import { MIN_COHORT_SIZE } from "#domain/benchmarks.js";
import {
    assertNoPiiFields,
    buildCohortContributionPayload,
    createCohortBenchmarksAdapter,
    sanitizeCohortResponse,
} from "#infrastructure/cohort-benchmarks-adapter.js";

test("cohort payload coarsens metrics and rejects any PII or habit-identifying fields", () => {
    const payload = buildCohortContributionPayload({
        metricKey: "habit_consistency",
        windowDays: 30,
        completionRate: 73,
        activeDays: 99,
        locale: "bn_bd",
    });
    assert.deepEqual(payload, {
        schema: "lifeos-cohort-v1",
        metricKey: "habit_consistency",
        windowDays: 30,
        activeDaysBucket: 30,
        completionRateBucket: 75,
        localeBucket: "bn-BD",
    });
    assert.equal(assertNoPiiFields(payload), true);
    assert.throws(() => assertNoPiiFields({ ok: true, nested: { habitName: "Meditate" } }), /Forbidden PII/i);
    assert.throws(() => assertNoPiiFields({ userId: "u123" }), /Forbidden PII/i);
    assert.throws(() => assertNoPiiFields(JSON.parse('{"__proto__":{"polluted":1}}')), /Forbidden PII/i);
});

test("sanitizeCohortResponse enforces MIN_COHORT_SIZE >= 30 and honest local-to-global fallback", () => {
    assert.equal(sanitizeCohortResponse({ global: { percentile: 10, sampleSize: MIN_COHORT_SIZE - 1 } }).status, "below_k_anonymity");

    const localOk = sanitizeCohortResponse({
        local: { percentile: 18, sampleSize: 42 },
        global: { percentile: 22, sampleSize: 300 },
    }, { requestedLocale: "bn-BD" });
    assert.equal(localOk.benchmark.scope, "local");
    assert.equal(localOk.benchmark.label, "Top 18% · Local cohort (bn-BD) (n=42)");
    assert.equal(localOk.fallbackReason, null);

    const fallback = sanitizeCohortResponse({
        local: { percentile: 5, sampleSize: 12 },
        global: { percentile: 25, sampleSize: 120 },
    }, { requestedLocale: "bn-BD" });
    assert.equal(fallback.benchmark.scope, "global");
    assert.equal(fallback.benchmark.label, "Top 25% · Global cohort (n=120)");
    assert.equal(fallback.fallbackReason, "local_cohort_below_threshold");
});

test("cohort adapter enforces opt-in, HTTPS, credentials omit, dedup, offline cache, and circuit breaker", async () => {
    let calls = 0;
    let lastOpts = null;
    let online = true;
    let now = 1_000_000;
    let shouldFail = false;

    // Default stubbed adapter makes zero network calls.
    const stubbed = createCohortBenchmarksAdapter();
    const stubRes = await stubbed.fetchCohortPercentile({ optIn: true });
    assert.equal(stubRes.status, "stubbed_offline");
    assert.equal(stubbed.getHealth().configured, false);

    // Non-HTTPS endpoint is rejected as unconfigured.
    const insecure = createCohortBenchmarksAdapter({ endpoint: "http://example.com" });
    assert.equal(insecure.getHealth().configured, false);

    const adapter = createCohortBenchmarksAdapter({
        endpoint: "https://benchmarks.example.test",
        nowFn: () => now,
        isOnlineFn: () => online,
        ttlMs: 1000,
        staleGraceMs: 5000,
        maxFailures: 2,
        cooldownMs: 5000,
        fetchFn: async (_url, opts) => {
            calls += 1;
            lastOpts = opts;
            await new Promise(r => setTimeout(r, 15));
            if (shouldFail) { return { ok: false, status: 503 }; }
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    local: { percentile: 10, sampleSize: 5 },
                    global: { percentile: 14, sampleSize: 200 },
                }),
            };
        },
    });

    // Opt-out never hits network.
    const optOut = await adapter.fetchCohortPercentile({ optIn: false, locale: "bn-BD" });
    assert.equal(optOut.status, "opted_out");
    assert.equal(calls, 0);

    // Concurrent calls dedupe into a single network fetch with privacy flags.
    const [r1, r2] = await Promise.all([
        adapter.fetchCohortPercentile({ optIn: true, completionRate: 81, locale: "bn-BD" }),
        adapter.fetchCohortPercentile({ optIn: true, completionRate: 81, locale: "bn-BD" }),
    ]);
    assert.equal(calls, 1);
    assert.equal(lastOpts.credentials, "omit");
    assert.equal(lastOpts.referrerPolicy, "no-referrer");
    assert.equal(r1.benchmark.scope, "global");
    assert.equal(r2.benchmark.percentile, 14);
    assert.equal(assertNoPiiFields(JSON.parse(lastOpts.body)), true);

    // Fresh cache hit skips network.
    const fresh = await adapter.fetchCohortPercentile({ optIn: true, completionRate: 81, locale: "bn-BD" });
    assert.equal(fresh.source, "cache");
    assert.equal(calls, 1);

    // Stale cache returned when offline.
    now += 2000;
    online = false;
    const staleOffline = await adapter.fetchCohortPercentile({ optIn: true, completionRate: 81, locale: "bn-BD" });
    assert.equal(staleOffline.source, "stale_cache");
    assert.equal(calls, 1);

    // Circuit breaker opens after maxFailures on an uncached bucket.
    online = true;
    shouldFail = true;
    await adapter.fetchCohortPercentile({ optIn: true, completionRate: 20, locale: "en-US" });
    await adapter.fetchCohortPercentile({ optIn: true, completionRate: 20, locale: "en-US" });
    assert.equal(adapter.getHealth().circuitOpen, true);
    const blocked = await adapter.fetchCohortPercentile({ optIn: true, completionRate: 20, locale: "en-US" });
    assert.equal(blocked.status, "circuit_open");
    assert.equal(calls, 3);
});
