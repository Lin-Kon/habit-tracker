/* promises.js: Evidence-gated promises & bounded cooldowns (pure domain module).
   Computes maxAllowedPromiseTarget(history) from past logged effort and rejects
   over-promising at creation time. Consequences are firm, explicit, and bounded
   (e.g. 1-week new-habit cooldown or 1-day timer freeze) and never punish
   normal rough, grief, or illness days. */

export const CONSEQUENCE_TYPES = {
    habit_cooldown: {
        id: "habit_cooldown",
        label: "1-week new-habit creation cooldown",
        durationDays: 7,
    },
    timer_freeze: {
        id: "timer_freeze",
        label: "1-day timer freeze",
        durationDays: 1,
    },
};

export const PROTECTED_CONTEXTS = ["rough", "grief", "breakup", "illness"];

const addDaysIso = (isoDate, days) => {
    const d = new Date(isoDate + "T00:00:00Z");
    if (Number.isNaN(d.getTime())) { return isoDate; }
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
};

/**
 * Derive the maximum safe promise target from recent logged completion history.
 * @param {Array<{ completed: boolean | number, effort?: number }>} history
 * @param {{ defaultCap?: number, growthAllowance?: number }} [opts]
 */
export function maxAllowedPromiseTarget(history = [], opts = {}) {
    const defaultCap = opts.defaultCap ?? 3;
    const growthAllowance = opts.growthAllowance ?? 1.2;

    if (!Array.isArray(history) || history.length === 0) {
        return {
            maxTarget: defaultCap,
            baselineEffort: 0,
            sampleSize: 0,
            evidenceLevel: "starter",
        };
    }

    const efforts = history.map(entry => {
        if (typeof entry === "number") { return Math.max(0, entry); }
        if (!entry || typeof entry !== "object") { return 0; }
        if (typeof entry.effort === "number") { return Math.max(0, entry.effort); }
        return entry.completed ? 1 : 0;
    });

    const sum = efforts.reduce((a, b) => a + b, 0);
    const avg = sum / efforts.length;
    const best = Math.max(...efforts);
    const rawCap = Math.max(avg * growthAllowance, Math.min(best, avg + 1));
    const maxTarget = Math.max(1, Math.floor(rawCap * 100) / 100);

    return {
        maxTarget,
        baselineEffort: Number(avg.toFixed(2)),
        sampleSize: efforts.length,
        evidenceLevel: efforts.length >= 14 ? "strong" : efforts.length >= 7 ? "moderate" : "early",
    };
}

/**
 * Validate and create a promise gated by past logged effort.
 * @param {any} [opts]
 */
export function createPromise({
    id,
    title,
    target,
    periodDays = 7,
    consequenceType = "habit_cooldown",
    consentAcknowledged = false,
    history = [],
    startDate,
} = {}) {
    if (!title || typeof title !== "string" || !title.trim()) {
        return { ok: false, error: "Promise title is required." };
    }
    const numericTarget = Number(target);
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
        return { ok: false, error: "Promise target must be a positive number." };
    }
    const consequence = CONSEQUENCE_TYPES[consequenceType];
    if (!consequence) {
        return { ok: false, error: `Unknown consequence type: ${consequenceType}` };
    }
    if (!consentAcknowledged) {
        return {
            ok: false,
            error: `Explicit consent is required for consequence: ${consequence.label}.`,
        };
    }

    const evidence = maxAllowedPromiseTarget(history);
    if (numericTarget > evidence.maxTarget) {
        return {
            ok: false,
            error: `Target (${numericTarget}) exceeds your evidence-gated limit (${evidence.maxTarget}). Build a smaller streak first.`,
            maxAllowed: evidence.maxTarget,
            evidence,
        };
    }

    const now = new Date().toISOString();
    const start = startDate || now.slice(0, 10);
    const promise = {
        id: id || `prm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        target: numericTarget,
        progress: 0,
        periodDays: Math.max(1, Math.round(Number(periodDays) || 7)),
        startDate: start,
        endDate: addDaysIso(start, Math.max(1, Math.round(Number(periodDays) || 7))),
        consequenceType: consequence.id,
        consequenceLabel: consequence.label,
        consequenceDays: consequence.durationDays,
        consentAcknowledged: true,
        status: "active",
        evidenceSnapshot: evidence,
        createdAt: now,
        updatedAt: now,
    };

    return { ok: true, promise };
}

/**
 * Evaluate a promise at period end. Protected rough/grief/illness days never trigger punishment.
 */
export function evaluatePromise(promise, {
    today = new Date().toISOString().slice(0, 10),
    protectedDays = 0,
    context = "normal",
} = {}) {
    if (!promise || promise.status !== "active") {
        return { ok: false, error: "Promise is not active." };
    }

    const isProtected = PROTECTED_CONTEXTS.includes(context) || protectedDays > 0;
    const met = Number(promise.progress) >= Number(promise.target);

    if (met) {
        return {
            ok: true,
            outcome: "kept",
            status: "kept",
            cooldown: null,
            message: "Promise kept. Evidence baseline updated for future commitments.",
        };
    }

    if (today < promise.endDate) {
        return {
            ok: true,
            outcome: "in_progress",
            status: "active",
            cooldown: null,
            message: `Still active until ${promise.endDate}.`,
        };
    }

    if (isProtected) {
        return {
            ok: true,
            outcome: "forgiven_protected_day",
            status: "forgiven",
            cooldown: null,
            message: "Protected rough/recovery days detected — no consequence applied.",
        };
    }

    const consequence = CONSEQUENCE_TYPES[promise.consequenceType] || CONSEQUENCE_TYPES.habit_cooldown;
    return {
        ok: true,
        outcome: "missed",
        status: "missed",
        cooldown: {
            id: `cld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            promiseId: promise.id || null,
            type: consequence.id,
            label: consequence.label,
            startsOn: today,
            endsOn: addDaysIso(today, consequence.durationDays),
            reason: `Missed promise: ${promise.title}`,
            createdAt: new Date().toISOString(),
        },
        message: `Promise missed. Bounded consequence applied: ${consequence.label} until ${addDaysIso(today, consequence.durationDays)}.`,
    };
}

/**
 * Check whether a bounded cooldown of `type` is active on `today`.
 */
export function isCooldownActive(cooldowns = [], type, today = new Date().toISOString().slice(0, 10)) {
    if (!Array.isArray(cooldowns)) { return false; }
    return cooldowns.some(c => c && c.type === type && c.endsOn && today < c.endsOn);
}

export const PROMISE_STATUSES = ["active", "kept", "forgiven", "missed", "cancelled", "archived"];

/**
 * Cancel an active promise without applying a cooldown.
 */
export function cancelPromise(promise, now = new Date().toISOString()) {
    if (!promise || promise.status !== "active") {
        return { ok: false, error: "Only active promises can be cancelled." };
    }
    return { ok: true, promise: { ...promise, status: "cancelled", updatedAt: now } };
}

/**
 * Archive any non-active promise (or move an active one out of the active list).
 */
export function archivePromise(promise, now = new Date().toISOString()) {
    if (!promise) { return { ok: false, error: "Promise not found." }; }
    if (promise.status === "archived") {
        return { ok: false, error: "Promise is already archived." };
    }
    return { ok: true, promise: { ...promise, status: "archived", prevStatus: promise.status, updatedAt: now } };
}
