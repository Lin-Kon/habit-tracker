/* lever-bandit.js: Discounted Contextual Beta-Bernoulli Bandit for behavioral levers.
   Replaces greedy flat conversion with uncertainty-aware UCB-Bayes scoring, exponential
   forgetting (anti-habituation), repeat-cooldown penalty, hard burnout safety masking,
   and full user pin/mute/reset control. Pure, browser-free domain module. */

import { MOTIVATIONAL_LEVERS } from "../motivational-levers.js";

export const LEVER_LABELS = Object.freeze({
    ego: "Direct Challenge",
    loss_aversion: "Vitality Tension",
    curiosity: "Curiosity & Experiment",
    identity: "Identity & Self-Echo",
});

const PRIOR_ALPHA = 1.5;
const PRIOR_BETA = 1.5;
const DEFAULT_GAMMA = 0.96;   // Exponential forgetting factor (anti-habituation)
const EXPLORE_KAPPA = 0.45;   // UCB-Bayes uncertainty bonus

const BURNOUT_MASKED_LEVERS = new Set(["ego", "loss_aversion"]);

export function bucketContext({ intensityTier = "balanced", energyBucket = "unknown", regime = "steady" } = {}) {
    const tier = ["supportive", "balanced", "challenging"].includes(intensityTier) ? intensityTier : "balanced";
    const energy = ["low", "steady", "high", "unknown"].includes(energyBucket) ? energyBucket : "unknown";
    const reg = regime === "burnout_risk" ? "burnout_risk" : (regime === "selective_avoidance" ? "selective_avoidance" : "general");
    return `${tier}|${energy}|${reg}`;
}

export function normalizeBanditState(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const buckets = {};
    if (src.buckets && typeof src.buckets === "object") {
        for (const [bKey, rawLevers] of Object.entries(src.buckets)) {
            if (!rawLevers || typeof rawLevers !== "object") { continue; }
            buckets[bKey] = {};
            for (const lever of MOTIVATIONAL_LEVERS) {
                const cell = rawLevers[lever];
                if (cell && typeof cell === "object") {
                    const alpha = Math.max(1, Number(cell.alpha) || PRIOR_ALPHA);
                    const beta = Math.max(1, Number(cell.beta) || PRIOR_BETA);
                    const trials = Math.max(0, Math.round(Number(cell.trials) || 0));
                    const lastShown = typeof cell.lastShown === "string" ? cell.lastShown : null;
                    buckets[bKey][lever] = { alpha: Number(alpha.toFixed(4)), beta: Number(beta.toFixed(4)), trials, lastShown };
                }
            }
        }
    }
    return {
        buckets,
        mutedLevers: [...new Set((Array.isArray(src.mutedLevers) ? src.mutedLevers : []).filter(l => MOTIVATIONAL_LEVERS.includes(l)))],
        pinnedLever: MOTIVATIONAL_LEVERS.includes(src.pinnedLever) ? src.pinnedLever : null,
        totalObservations: Math.max(0, Math.round(Number(src.totalObservations) || 0)),
    };
}

export function resetBanditState() {
    return normalizeBanditState({});
}

function daysBetween(prevDate, curDate) {
    if (!prevDate || !curDate) { return 999; }
    const a = Date.parse(`${String(prevDate).slice(0, 10)}T00:00:00Z`);
    const b = Date.parse(`${String(curDate).slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(a) || !Number.isFinite(b)) { return 999; }
    return Math.max(0, Math.floor((b - a) / 86400000));
}

function cellStats(cell) {
    const a = Math.max(1, Number(cell?.alpha) || PRIOR_ALPHA);
    const b = Math.max(1, Number(cell?.beta) || PRIOR_BETA);
    const sum = a + b;
    const mean = a / sum;
    const variance = (a * b) / (sum * sum * (sum + 1));
    const std = Math.sqrt(variance);
    return {
        alpha: Number(a.toFixed(4)),
        beta: Number(b.toFixed(4)),
        mean: Number(mean.toFixed(3)),
        std: Number(std.toFixed(3)),
        trials: Math.max(0, Math.round(Number(cell?.trials) || 0)),
        lastShown: cell?.lastShown || null,
    };
}

/**
 * Update the discounted contextual Beta posterior after a lever outcome (converted = 0 | 1).
 * Applies exponential forgetting gamma so levers adapt when user preferences shift.
 * @param {any} rawState
 * @param {{ lever?: string, converted?: boolean | number, context?: any, dateKey?: string, gamma?: number }} [opts]
 */
export function recordBanditOutcome(rawState, {
    lever,
    converted,
    context = {},
    dateKey = new Date().toISOString().slice(0, 10),
    gamma = DEFAULT_GAMMA,
} = {}) {
    const state = normalizeBanditState(rawState);
    if (!MOTIVATIONAL_LEVERS.includes(lever)) { return state; }
    const bKey = bucketContext(context);
    const bucket = state.buckets[bKey] ? { ...state.buckets[bKey] } : {};
    const cur = cellStats(bucket[lever]);
    const g = Math.min(1, Math.max(0.7, Number(gamma) || DEFAULT_GAMMA));
    const y = converted ? 1 : 0;

    // Discount excess pseudo-counts above Beta(1, 1) baseline, then add new evidence
    const nextAlpha = 1 + g * (cur.alpha - 1) + y;
    const nextBeta = 1 + g * (cur.beta - 1) + (1 - y);
    bucket[lever] = {
        alpha: Number(nextAlpha.toFixed(4)),
        beta: Number(nextBeta.toFixed(4)),
        trials: cur.trials + 1,
        lastShown: String(dateKey).slice(0, 10),
    };
    return {
        ...state,
        buckets: { ...state.buckets, [bKey]: bucket },
        totalObservations: state.totalObservations + 1,
    };
}

/**
 * Select the next behavioral lever deterministically via UCB-Bayes with:
 * - Hard safety masking during burnout_risk / rest day / Supportive tier
 * - Repeat-cooldown penalty (anti-habituation)
 * - Full respect for user pinned or muted levers
 * @param {any} rawState
 * @param {{ context?: any, dateKey?: string, isRestDay?: boolean }} [opts]
 */
export function selectContextualLever(rawState, {
    context = {},
    dateKey = new Date().toISOString().slice(0, 10),
    isRestDay = false,
} = {}) {
    const state = normalizeBanditState(rawState);
    const bKey = bucketContext(context);
    const bucket = state.buckets[bKey] || {};
    const safetyMaskActive = isRestDay || context?.regime === "burnout_risk" || context?.intensityTier === "supportive";
    const mutedSet = new Set(state.mutedLevers);

    const ranked = MOTIVATIONAL_LEVERS.map(lever => {
        const stats = cellStats(bucket[lever]);
        const maskedBySafety = safetyMaskActive && BURNOUT_MASKED_LEVERS.has(lever);
        const mutedByUser = mutedSet.has(lever);
        const daysSince = daysBetween(stats.lastShown, dateKey);
        const repeatPenalty = daysSince === 0 ? 0.18 : daysSince === 1 ? 0.1 : 0;
        const ucbScore = Number((stats.mean + EXPLORE_KAPPA * stats.std - repeatPenalty).toFixed(3));
        return {
            lever,
            label: LEVER_LABELS[lever] || lever,
            ...stats,
            daysSince,
            repeatPenalty,
            ucbScore,
            maskedBySafety,
            mutedByUser,
            eligible: !maskedBySafety && !mutedByUser,
            pinned: state.pinnedLever === lever,
        };
    });

    // Respect user pin if not blocked by hard safety mask
    const pinned = ranked.find(r => r.pinned && !r.maskedBySafety);
    if (pinned) {
        return {
            chosen: pinned,
            bucketKey: bKey,
            safetyMaskActive,
            reason: `Pinned by you (${pinned.label}).`,
            ranked,
        };
    }

    const eligible = ranked
        .filter(r => r.eligible)
        .sort((a, b) => b.ucbScore - a.ucbScore || a.trials - b.trials || a.lever.localeCompare(b.lever));
    const fallback = ranked.find(r => !r.maskedBySafety) || ranked[0];
    const chosen = eligible[0] || fallback;

    const reason = safetyMaskActive
        ? `Safety mode active — protecting energy with ${chosen.label} (high-pressure levers paused).`
        : chosen.trials < 3
            ? `Exploring ${chosen.label} (low local samples yet: ${chosen.trials}).`
            : `Selected ${chosen.label} (est. ${Math.round(chosen.mean * 100)}% fit, uncertainty ±${Math.round(chosen.std * 100)}%).`;

    return {
        chosen,
        bucketKey: bKey,
        safetyMaskActive,
        reason,
        ranked,
    };
}
