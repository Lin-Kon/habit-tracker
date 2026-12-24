/* anchor-pacts.js: Rigid anchor pacts and fluid 60-second micro-reps (ENGAGE-004).
   Pure, browser-free domain module. Lets users lock timed commitment pacts on core habits
   and compute 60-second minimum-viable check-ins for busy days without erasing history. */

import { dayDiff } from "./time-math.js";

export const PACT_DURATIONS = [7, 14, 21, 30, 66];
export const DEFAULT_PACT_DAYS = 21;
export const MICRO_REP_SECONDS = 60;

/** Normalize a raw anchor pact object, or return null if absent/disabled. */
export function normalizeAnchorPact(raw) {
    if (!raw || typeof raw !== "object" || !raw.enabled) { return null; }
    const days = Number(raw.days);
    const validDays = Number.isFinite(days) && days > 0 ? Math.round(days) : DEFAULT_PACT_DAYS;
    const startedAt = typeof raw.startedAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.startedAt)
        ? raw.startedAt
        : null;
    const rule = typeof raw.rule === "string" ? raw.rule.trim().slice(0, 140) : "";
    return {
        enabled: true,
        days: validDays,
        startedAt,
        rule,
        locked: raw.locked !== false,
    };
}

/**
 * Compute status of a habit's rigid anchor pact on `day`.
 * Pure and safe when `anchorPact` is missing or disabled.
 */
export function anchorPactStatus(habit, day) {
    const pact = normalizeAnchorPact(habit && habit.anchorPact);
    if (!pact) {
        return { active: false, locked: false, days: 0, startedAt: null, rule: "", elapsedDays: 0, remainingDays: 0, complete: false };
    }
    const elapsed = pact.startedAt && day ? Math.max(0, dayDiff(pact.startedAt, day) + 1) : 1;
    const remaining = Math.max(0, pact.days - elapsed);
    const complete = elapsed >= pact.days;
    return {
        active: !complete,
        locked: pact.locked,
        days: pact.days,
        startedAt: pact.startedAt,
        rule: pact.rule,
        elapsedDays: Math.min(pact.days, elapsed),
        remainingDays: remaining,
        complete,
    };
}

/**
 * Build the minimal 60-second micro-rep payload for a habit on a busy day.
 */
export function microRepPayload(habit) {
    if (!habit || typeof habit !== "object") {
        return { seconds: MICRO_REP_SECONDS, amount: 1, label: "60s micro-rep" };
    }
    if (habit.type === "num") {
        const tiny = Number(habit.tiny);
        const amount = Number.isFinite(tiny) && tiny > 0 ? tiny : 1;
        const unit = habit.unit ? ` ${habit.unit}` : "";
        return {
            seconds: MICRO_REP_SECONDS,
            amount,
            label: `60s micro-rep (${amount}${unit})`,
        };
    }
    return {
        seconds: MICRO_REP_SECONDS,
        amount: 1,
        label: "60s micro-rep",
    };
}
