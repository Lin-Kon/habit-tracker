/* mentor-outcomes.js: Local user-centered mentor usefulness metrics (COACH-004).
   Tracks optional helpfulness feedback, chosen-action outcomes, and meaningful returns to
   user goals per mentor. Never measures app opens or time-in-app, always surfaces sample
   uncertainty, and never claims causation from weak samples. Pure, browser-free module. */

import { compareProportions, formatWilsonRange, wilsonInterval } from "./intelligence/stat-bounds.js";

export const MIN_EVIDENCE_SAMPLES = 5;
export const MODERATE_EVIDENCE_SAMPLES = 15;
const MAX_OUTCOME_ENTRIES = 200;

const VALID_MENTORS = new Set(["companion", "kael", "aris", "lila", "silas"]);

const MENTOR_LABELS = {
    companion: "Cooperative Companion",
    kael: "Kael",
    aris: "Dr. Aris Vane",
    lila: "Lila",
    silas: "Silas",
};

export function normalizeOutcomeLedger(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const list = Array.isArray(src.entries) ? src.entries : [];
    const entries = list
        .filter(e => e && typeof e === "object" && VALID_MENTORS.has(e.mentorId))
        .slice(-MAX_OUTCOME_ENTRIES)
        .map(e => ({
            id: String(e.id || `mo-${Date.now().toString(36)}`),
            mentorId: e.mentorId,
            suggestionTitle: String(e.suggestionTitle || "").trim().slice(0, 100),
            helpful: e.helpful === true ? true : e.helpful === false ? false : null,
            acted: Boolean(e.acted),
            goalReturn: Boolean(e.goalReturn),
            at: String(e.at || new Date().toISOString()),
        }));
    return { entries };
}

export function recordMentorOutcomeEvent(rawLedger, event = {}) {
    const ledger = normalizeOutcomeLedger(rawLedger);
    const mentorId = VALID_MENTORS.has(event.mentorId) ? event.mentorId : "companion";
    const entry = {
        id: `mo-${Date.now().toString(36)}-${ledger.entries.length}`,
        mentorId,
        suggestionTitle: String(event.suggestionTitle || "").trim().slice(0, 100),
        helpful: event.helpful === true ? true : event.helpful === false ? false : null,
        acted: Boolean(event.acted),
        goalReturn: Boolean(event.goalReturn),
        at: event.at || new Date().toISOString(),
    };
    const next = [...ledger.entries, entry].slice(-MAX_OUTCOME_ENTRIES);
    return { entries: next };
}

export function resetMentorOutcomes() {
    return { entries: [] };
}

function classifyUncertainty(sampleSize) {
    if (sampleSize < MIN_EVIDENCE_SAMPLES) {
        return {
            uncertainty: "high",
            label: "High uncertainty",
            note: `Only ${sampleSize} sample${sampleSize === 1 ? "" : "s"} — too weak to draw conclusions or claim causation.`,
        };
    }
    if (sampleSize < MODERATE_EVIDENCE_SAMPLES) {
        return {
            uncertainty: "moderate",
            label: "Moderate uncertainty",
            note: `Early signal from ${sampleSize} samples — treat as tentative, not causal proof.`,
        };
    }
    return {
        uncertainty: "low",
        label: "Observed trend",
        note: `Based on ${sampleSize} local samples — reflects correlation, not guaranteed causation.`,
    };
}

export function summarizeMentorOutcomes(rawLedger) {
    const ledger = normalizeOutcomeLedger(rawLedger);
    const grouped = {};

    for (const e of ledger.entries) {
        if (!grouped[e.mentorId]) {
            grouped[e.mentorId] = {
                mentorId: e.mentorId,
                mentorName: MENTOR_LABELS[e.mentorId] || e.mentorId,
                sampleSize: 0,
                helpfulVotes: 0,
                notHelpfulVotes: 0,
                actedCount: 0,
                goalReturnCount: 0,
            };
        }
        const g = grouped[e.mentorId];
        g.sampleSize += 1;
        if (e.helpful === true) { g.helpfulVotes += 1; }
        else if (e.helpful === false) { g.notHelpfulVotes += 1; }
        if (e.acted) { g.actedCount += 1; }
        if (e.goalReturn) { g.goalReturnCount += 1; }
    }

    const byMentor = Object.values(grouped)
        .map(g => {
            const totalVotes = g.helpfulVotes + g.notHelpfulVotes;
            const helpfulnessPct = totalVotes > 0 ? Math.round((g.helpfulVotes / totalVotes) * 100) : null;
            const ci = wilsonInterval(g.helpfulVotes, totalVotes);
            const ciLabel = formatWilsonRange(ci);
            const unc = classifyUncertainty(g.sampleSize);
            const detailNote = totalVotes > 0
                ? `${unc.note} 95% interval: ${ciLabel}.`
                : unc.note;
            return { ...g, totalVotes, helpfulnessPct, ci, ciLabel, ...unc, note: detailNote };
        })
        .sort((a, b) => b.sampleSize - a.sampleSize);

    let comparison = null;
    if (byMentor.length >= 2 && byMentor[0].totalVotes > 0 && byMentor[1].totalVotes > 0) {
        comparison = compareProportions(
            { id: byMentor[0].mentorId, k: byMentor[0].helpfulVotes, n: byMentor[0].totalVotes },
            { id: byMentor[1].mentorId, k: byMentor[1].helpfulVotes, n: byMentor[1].totalVotes },
        );
    }

    const overallUnc = classifyUncertainty(ledger.entries.length);
    return {
        totalSamples: ledger.entries.length,
        byMentor,
        comparison,
        ...overallUnc,
        privacyNote: "Tracks optional helpfulness, chosen actions, and goal returns only — never app opens or time-in-app.",
    };
}
