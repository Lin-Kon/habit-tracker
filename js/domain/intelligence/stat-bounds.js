/* stat-bounds.js: Statistical honesty primitives for Life OS intelligence.
   Wilson Score confidence intervals, base-rate binomial z-scores, Benjamini-Hochberg
   FDR control, and non-overlapping proportion comparisons. Pure, browser-free module. */

/**
 * Compute Wilson Score confidence interval for a binomial proportion k / n.
 * Accurate even for small samples and boundary values (0% or 100%).
 * @returns {{ p: number, lower: number, upper: number, width: number, n: number, k: number }}
 */
export function wilsonInterval(successes, total, z = 1.96) {
    const n = Math.max(0, Math.floor(Number(total) || 0));
    const k = Math.max(0, Math.min(n, Math.floor(Number(successes) || 0)));
    if (n === 0) {
        return { p: 0, lower: 0, upper: 1, width: 1, n: 0, k: 0 };
    }
    const p = k / n;
    const z2 = z * z;
    const denom = 1 + z2 / n;
    const center = (p + z2 / (2 * n)) / denom;
    const margin = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denom;
    const lower = Math.max(0, Number((center - margin).toFixed(4)));
    const upper = Math.min(1, Number((center + margin).toFixed(4)));
    return {
        p: Number(p.toFixed(4)),
        lower,
        upper,
        width: Number((upper - lower).toFixed(4)),
        n,
        k,
    };
}

/** Format a Wilson interval as a calm human-readable percent range. */
export function formatWilsonRange(ci) {
    if (!ci || ci.n === 0) { return "no samples yet"; }
    return `${Math.round(ci.lower * 100)}%–${Math.round(ci.upper * 100)}%`;
}

/**
 * Standard error function approximation (Abramowitz & Stegun 7.1.26) for two-sided p-values.
 */
function normalCdf(x) {
    const sign = x < 0 ? -1 : 1;
    const absX = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * absX);
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
    return 0.5 * (1 + sign * y);
}

/**
 * Compute binomial z-score comparing observed rate k/n against base rate p0.
 * Returns z, two-sided pValue, and lift ratio.
 */
export function binomialZScore(k, n, p0) {
    const total = Math.max(0, Math.floor(Number(n) || 0));
    const succ = Math.max(0, Math.min(total, Math.floor(Number(k) || 0)));
    const base = Math.max(0.001, Math.min(0.999, Number(p0) || 0.5));
    if (total === 0) { return { z: 0, pValue: 1, rate: 0, lift: 1 }; }
    const rate = succ / total;
    const se = Math.sqrt((base * (1 - base)) / total);
    const z = se > 0 ? (rate - base) / se : 0;
    const pValue = Math.max(0, Math.min(1, 2 * (1 - normalCdf(Math.abs(z)))));
    return {
        z: Number(z.toFixed(3)),
        pValue: Number(pValue.toFixed(4)),
        rate: Number(rate.toFixed(4)),
        lift: Number((rate / base).toFixed(3)),
    };
}

/**
 * Apply Benjamini-Hochberg False Discovery Rate (FDR) control across M hypothesis tests.
 * @param {Array<{ id: string, pValue: number }>} tests
 * @param {number} [q=0.15]
 * @returns {Array<{ id: string, pValue: number, rank: number, threshold: number, accepted: boolean, qValue: number }>}
 */
export function benjaminiHochberg(tests = [], q = 0.15) {
    const clean = (Array.isArray(tests) ? tests : [])
        .filter(t => t && typeof t === "object" && Number.isFinite(Number(t.pValue)))
        .map(t => ({ ...t, pValue: Math.max(0, Math.min(1, Number(t.pValue))) }));
    const m = clean.length;
    if (!m) { return []; }

    const sorted = clean.slice().sort((a, b) => a.pValue - b.pValue);
    let maxAcceptedRank = 0;
    for (let i = 0; i < m; i += 1) {
        const rank = i + 1;
        const threshold = (rank / m) * q;
        if (sorted[i].pValue <= threshold) {
            maxAcceptedRank = rank;
        }
    }

    // Step-up monotonicity for adjusted q-values
    const qValues = new Array(m).fill(1);
    let runningMin = 1;
    for (let i = m - 1; i >= 0; i -= 1) {
        const rank = i + 1;
        runningMin = Math.min(runningMin, (sorted[i].pValue * m) / rank);
        qValues[i] = Number(Math.min(1, runningMin).toFixed(4));
    }

    return sorted.map((t, i) => ({
        ...t,
        rank: i + 1,
        threshold: Number((((i + 1) / m) * q).toFixed(4)),
        accepted: (i + 1) <= maxAcceptedRank,
        qValue: qValues[i],
    }));
}

/**
 * Compare two proportions using conservative non-overlapping Wilson 95% intervals.
 * Never claims a winner on weak/overlapping samples.
 */
export function compareProportions(a, b, z = 1.96) {
    const ciA = wilsonInterval(a?.k ?? 0, a?.n ?? 0, z);
    const ciB = wilsonInterval(b?.k ?? 0, b?.n ?? 0, z);
    if (ciA.n === 0 || ciB.n === 0) {
        return { verdict: "insufficient_data", winner: null, ciA, ciB, note: "Need samples for both options before comparing." };
    }
    if (ciA.lower > ciB.upper) {
        return { verdict: "clear_leader", winner: a.id || "a", ciA, ciB, note: "Intervals do not overlap at 95% confidence." };
    }
    if (ciB.lower > ciA.upper) {
        return { verdict: "clear_leader", winner: b.id || "b", ciA, ciB, note: "Intervals do not overlap at 95% confidence." };
    }
    return {
        verdict: "overlapping",
        winner: null,
        ciA,
        ciB,
        note: "Confidence intervals overlap — too uncertain to rank one above the other.",
    };
}
