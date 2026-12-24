import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PACT_DAYS, MICRO_REP_SECONDS, anchorPactStatus, microRepPayload, normalizeAnchorPact } from "#domain/anchor-pacts.js";

test("normalizeAnchorPact validates pact shape and defaults duration", () => {
    assert.equal(normalizeAnchorPact(null), null);
    assert.equal(normalizeAnchorPact({ enabled: false, days: 21 }), null);

    const p = normalizeAnchorPact({ enabled: true, startedAt: "2026-12-01", rule: "No skipped mornings" });
    assert.equal(p.enabled, true);
    assert.equal(p.days, DEFAULT_PACT_DAYS);
    assert.equal(p.startedAt, "2026-12-01");
    assert.equal(p.rule, "No skipped mornings");
    assert.equal(p.locked, true);
});

test("anchorPactStatus tracks elapsed days, remaining days, and completion", () => {
    assert.equal(anchorPactStatus({}, "2026-12-25").active, false);

    const h = { anchorPact: { enabled: true, days: 21, startedAt: "2026-12-10", locked: true, rule: "Daily rep" } };
    const mid = anchorPactStatus(h, "2026-12-15");
    assert.equal(mid.active, true);
    assert.equal(mid.elapsedDays, 6);
    assert.equal(mid.remainingDays, 15);
    assert.equal(mid.complete, false);

    const done = anchorPactStatus(h, "2026-12-30");
    assert.equal(done.active, false);
    assert.equal(done.complete, true);
    assert.equal(done.remainingDays, 0);
});

test("microRepPayload returns minimal 60-second check-in descriptor", () => {
    const yes = microRepPayload({ type: "yes", name: "Meditate" });
    assert.equal(yes.seconds, MICRO_REP_SECONDS);
    assert.equal(yes.amount, 1);

    const num = microRepPayload({ type: "num", name: "Read", tiny: 2, unit: "min" });
    assert.equal(num.seconds, 60);
    assert.equal(num.amount, 2);
    assert.match(num.label, /2 min/);
});
