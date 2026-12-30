/* context-contract-v2.js: Tiered, privacy-scoped AI context builder & citation verifier.
   Assembles micro (~180 tok) / standard (~450 tok) / deep (~950 tok) snapshots grounded in
   canonical selectors, ecology snapshots, dual-horizon EMA regimes, and graph-retrieved
   evidence tagged with opaque [ev:...] IDs. Post-verifies AI replies so invented citations
   are stripped cleanly. Pure, browser-free domain module. */

import { gl } from "../goals-logic.js";
import { computeEcologySnapshot } from "../contracts/ecology-kernel.js";
import { buildMindActionOverview } from "../mind-action-alignment.js";
import { selectActiveGoals, selectActiveHabits, selectActivePromises, selectDueOrOverdueTasks, selectLatestMood, selectOpenTasks } from "../selectors.js";
import { isHabitCompletedOn } from "../selectors.js";
import { isDue, isWeekly, vis } from "../habits.js";
import { estimatePersonalState } from "./state-estimator.js";
import { queryEvidenceGraph } from "./evidence-graph.js";
import { wilsonInterval, formatWilsonRange } from "./stat-bounds.js";
import { TODAY } from "../time-math.js";

export const CONTEXT_TIERS = Object.freeze({
    micro: { id: "micro", maxChars: 720, approxTokens: 180, graphLimit: 0, maxHabits: 0 },
    standard: { id: "standard", maxChars: 1800, approxTokens: 450, graphLimit: 4, maxHabits: 6 },
    deep: { id: "deep", maxChars: 3800, approxTokens: 950, graphLimit: 8, maxHabits: 12 },
});

const CITATION_RE = /\[ev:([a-z]{3}-[\w.:-]+)\]/gi;

/** Choose a context tier automatically from prompt intent when caller doesn't force one. */
export function selectContextTier(prompt = "") {
    const q = String(prompt || "").toLowerCase();
    if (/(deep|review|weekly|month|pattern|trend|analyz|analyse|compare|why have i|burnout|stall|audit)/.test(q)) {
        return "deep";
    }
    if (q.trim().length > 0 && q.trim().length <= 18 && /(hi|hey|hello|ok|thanks|yes|no|quick)/.test(q)) {
        return "micro";
    }
    return "standard";
}

/**
 * Build a deterministic, privacy-membrane-safe context snapshot with opaque `[ev:...]` tags.
 * @param {any} srcState
 * @param {{ tier?: "micro"|"standard"|"deep", query?: string, scope?: "local"|"external_ai", vaultLocked?: boolean, today?: string, nowMs?: number }} [opts]
 */
export function coachContextSnapshotV2(srcState = {}, {
    tier = "standard",
    query = "",
    scope = "external_ai",
    vaultLocked = true,
    today = TODAY(),
    nowMs = Date.now(),
} = {}) {
    /** @type {any} */
    const s = srcState && typeof srcState === "object" ? srcState : {};
    const spec = CONTEXT_TIERS[tier] || CONTEXT_TIERS.standard;
    const isExternal = scope === "external_ai";
    const share = s.account?.shareSlices || {};
    const canShare = name => !isExternal || share[name] !== false;

    const est = estimatePersonalState(s, { today });
    const eco = computeEcologySnapshot(s.garden, {
        nowMs,
        country: s.settings?.place?.country || "BD",
        isRestDay: s.rough?.[today] === 2,
        regime: est.regime,
    });
    const latestMood = canShare("mood") ? selectLatestMood(s) : null;
    const activeHabits = canShare("habits") ? selectActiveHabits(s.habits) : [];
    const dueHabits = activeHabits.filter(h => vis(h, today) && (isWeekly(h) || isDue(h, today)));
    const doneToday = dueHabits.filter(h => isHabitCompletedOn(h, today)).length;
    const goals = canShare("goals") ? selectActiveGoals(s.settings?.goals ?? gl()) : [];
    const openTasks = isExternal ? [] : selectOpenTasks(s.tasks);
    const dueTasks = isExternal ? [] : selectDueOrOverdueTasks(s.tasks, today);
    const promises = isExternal ? [] : selectActivePromises(s.promises);

    const allowedCitations = new Set();
    const lines = [];
    const pushTagged = (line, tag) => {
        if (tag) { allowedCitations.add(tag); }
        lines.push(line);
    };

    // Tier: micro (always included)
    lines.push(`[tier:${spec.id} scope:${isExternal ? "external_ai" : "local"} vault:${vaultLocked ? "excluded" : "unlocked"}]`);
    const rough = s.rough?.[today];
    lines.push(`Date: ${today}. Regime: ${est.label} (${est.regime}). Energy: ${est.energyBucket}.${rough === 2 ? " Rest day active." : rough ? " Rough day active." : ""}`);
    if (latestMood) {
        const mTag = `ev:moo-${latestMood.date}`;
        pushTagged(`Mood [${mTag}]: ${latestMood.mood}/5${latestMood.energy ? `, energy ${latestMood.energy}/5` : ""} (${latestMood.date}).`, mTag);
    }
    if (canShare("habits")) {
        lines.push(`Today habits: ${doneToday}/${dueHabits.length} done.`);
    }
    lines.push(`Garden: ${eco.stageLabel} (${eco.season.label}), roots ${Math.round(eco.rootDepth * 100)}%, vigor ${Math.round(eco.vigor * 100)}%, harmony ${Math.round(eco.harmony.index * 100)}% (${eco.harmony.hint}).`);

    // Tier: standard
    if (spec.id === "standard" || spec.id === "deep") {
        if (openTasks.length) {
            lines.push(`Tasks: ${openTasks.length} open (${dueTasks.length} due/overdue).`);
        }
        if (promises.length) {
            lines.push(`Promises: ${promises.length} active.`);
        }
        if (goals.length) {
            for (const g of goals.slice(0, 3)) {
                const gTag = `ev:goa-${g.id || "goal"}`;
                pushTagged(`Goal [${gTag}]: ${g.title || g.name || "Goal"}`, gTag);
            }
        }
        const mindAction = buildMindActionOverview({
            knowledgeBank: isExternal ? [] : s.knowledgeBank,
            memoryPalaces: isExternal ? [] : s.memoryPalaces,
            goals,
            habits: activeHabits,
            tasks: openTasks,
            promises,
            dateKey: today,
        });
        lines.push(`Brain/Limbs: ${mindAction.balance} — ${mindAction.summary}`);

        for (const h of activeHabits.slice(0, spec.maxHabits)) {
            const hTag = `ev:hab-${h.id || h.name}`;
            const status = isHabitCompletedOn(h, today) ? "done" : "open";
            pushTagged(`Habit [${hTag}]: ${h.name} (${status})`, hTag);
        }

        if (spec.graphLimit > 0 && String(query || "").trim()) {
            const graph = queryEvidenceGraph(query, s, { scope: isExternal ? "external_ai" : "local", vaultLocked, limit: spec.graphLimit, nowMs });
            if (graph.items.length) {
                lines.push("Evidence:");
                for (const it of graph.items) {
                    pushTagged(`- [${it.tag}] ${it.slice}: ${it.label} — ${it.excerpt}`, it.tag);
                }
            }
        }
    }

    // Tier: deep
    if (spec.id === "deep") {
        const fPct = est.fastAdherence === null ? "n/a" : `${Math.round(est.fastAdherence * 100)}%`;
        const sPct = est.slowAdherence === null ? "n/a" : `${Math.round(est.slowAdherence * 100)}%`;
        lines.push(`EMA: 7d=${fPct}, 30d=${sPct}, z=${est.divergenceZ}, trend3w=${Math.round(est.slowTrendDelta * 100)}%, activeDays=${est.observedActiveDays}.`);
        if (est.selectiveHabits.length) {
            lines.push(`Selective friction: ${est.selectiveHabits.map(h => `${h.name} (${Math.round(h.recentRate * 100)}% vs ${Math.round(h.baseRate * 100)}% base)`).join(", ")}.`);
        }
        const outcomes = s.settings?.mentorOutcomes?.entries;
        if (Array.isArray(outcomes) && outcomes.length > 0) {
            const votes = outcomes.filter(e => e?.helpful === true || e?.helpful === false);
            const pos = votes.filter(e => e.helpful === true).length;
            const ci = wilsonInterval(pos, votes.length);
            if (votes.length) {
                lines.push(`Feedback honesty: ${pos}/${votes.length} helpful (95% CI ${formatWilsonRange(ci)}).`);
            }
        }
    }

    lines.push("Cite only supplied [ev:...] tags. Never invent record IDs or claim writes occurred without approval.");

    // Enforce hard char budget cleanly on line boundaries
    const out = [];
    let len = 0;
    for (const line of lines) {
        if (len + line.length + 1 > spec.maxChars && out.length > 0) {
            out.push("…(truncated for budget)");
            break;
        }
        out.push(line);
        len += line.length + 1;
    }
    const text = out.join("\n");
    const activeTags = [...allowedCitations].filter(tag => text.includes(`[${tag}]`));

    return {
        tier: spec.id,
        scope: isExternal ? "external_ai" : "local",
        vaultExcluded: Boolean(vaultLocked),
        text,
        charCount: text.length,
        approxTokens: Math.ceil(text.length / 4),
        budgetTokens: spec.approxTokens,
        allowedCitations: activeTags,
    };
}

/**
 * Verify every `[ev:...]` citation tag emitted by an AI reply against the supplied allowlist.
 * Strips invented/hallucinated tags and appends a concise honesty note when stripped.
 */
export function verifyCitations(replyText = "", allowedCitations = []) {
    const allowed = allowedCitations instanceof Set
        ? allowedCitations
        : new Set(Array.isArray(allowedCitations) ? allowedCitations : []);
    const raw = String(replyText || "");
    const valid = [];
    const hallucinated = [];

    const cleanedText = raw.replace(CITATION_RE, (full, inner) => {
        const tag = `ev:${inner}`;
        if (allowed.has(tag)) {
            if (!valid.includes(tag)) { valid.push(tag); }
            return full;
        }
        if (!hallucinated.includes(tag)) { hallucinated.push(tag); }
        return "";
    }).replace(/[ \t]{2,}/g, " ").trim();

    return {
        ok: hallucinated.length === 0,
        valid,
        hallucinated,
        cleanedText: hallucinated.length
            ? `${cleanedText}\n\n_(Removed ${hallucinated.length} unverified citation tag${hallucinated.length === 1 ? "" : "s"}.)_`
            : cleanedText,
    };
}
