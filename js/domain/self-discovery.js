/* self-discovery.js: Low-pressure self-discovery experiments (DISC-001) and
   evidence-backed personal pattern observations (DISC-002).
   Lets users explore questions without requiring a fixed life goal, records observations
   and learnings, phrases uncertain patterns as hypotheses with supporting records, and
   supports user correction or dismissal. Pure, browser-free domain module. */

import { selectActiveHabits, selectHabitCompletedDates, selectMoodEntries } from "./selectors.js";
import { benjaminiHochberg, binomialZScore, formatWilsonRange, wilsonInterval } from "./intelligence/stat-bounds.js";

const VALID_STATUSES = new Set(["active", "paused", "completed"]);
const VALID_ENERGY = new Set(["", "low", "steady", "high"]);

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function normalizeExperiments(raw) {
    if (!Array.isArray(raw)) { return []; }
    return raw
        .filter(e => e && typeof e === "object" && String(e.question || "").trim())
        .map(e => ({
            id: String(e.id || `exp-${Date.now().toString(36)}`),
            question: String(e.question).trim().slice(0, 140),
            idea: String(e.idea || "").trim().slice(0, 200),
            status: VALID_STATUSES.has(e.status) ? e.status : "active",
            observations: Array.isArray(e.observations)
                ? e.observations
                    .filter(o => o && typeof o === "object" && String(o.text || "").trim())
                    .map(o => ({
                        id: String(o.id || `obs-${Date.now().toString(36)}`),
                        text: String(o.text).trim().slice(0, 240),
                        energy: VALID_ENERGY.has(o.energy) ? o.energy : "",
                        date: String(o.date || "").slice(0, 10),
                        at: String(o.at || new Date().toISOString()),
                    }))
                : [],
            learning: String(e.learning || "").trim().slice(0, 300),
            createdAt: String(e.createdAt || new Date().toISOString()),
            updatedAt: String(e.updatedAt || e.createdAt || new Date().toISOString()),
        }));
}

/** @param {any} rawList @param {{ question?: string, idea?: string }} [opts] */
export function createExperiment(rawList, { question, idea = "" } = {}) {
    const q = String(question || "").trim();
    if (!q) { return { ok: false, error: "Enter a question or curiosity to explore.", list: normalizeExperiments(rawList) }; }
    const list = normalizeExperiments(rawList);
    const now = new Date().toISOString();
    const exp = {
        id: `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        question: q.slice(0, 140),
        idea: String(idea || "").trim().slice(0, 200),
        status: "active",
        observations: [],
        learning: "",
        createdAt: now,
        updatedAt: now,
    };
    return { ok: true, experiment: exp, list: [exp, ...list] };
}

/** @param {any} rawList @param {string} experimentId @param {{ text?: string, energy?: string, date?: string }} [opts] */
export function addExperimentObservation(rawList, experimentId, { text, energy = "", date = "" } = {}) {
    const clean = String(text || "").trim();
    if (!clean) { return { ok: false, error: "Write a brief observation first.", list: normalizeExperiments(rawList) }; }
    const list = normalizeExperiments(rawList);
    let found = false;
    const next = list.map(e => {
        if (e.id !== experimentId) { return e; }
        found = true;
        const obs = {
            id: `obs-${Date.now().toString(36)}-${e.observations.length}`,
            text: clean.slice(0, 240),
            energy: VALID_ENERGY.has(energy) ? energy : "",
            date: String(date || new Date().toISOString().slice(0, 10)).slice(0, 10),
            at: new Date().toISOString(),
        };
        return { ...e, observations: [...e.observations, obs] };
    });
    if (!found) { return { ok: false, error: "Experiment not found.", list }; }
    return { ok: true, list: next };
}

/** @param {any} rawList @param {string} experimentId @param {{ learning?: string, status?: string }} [opts] */
export function setExperimentLearning(rawList, experimentId, { learning, status } = {}) {
    const list = normalizeExperiments(rawList);
    let found = false;
    const next = list.map(e => {
        if (e.id !== experimentId) { return e; }
        found = true;
        return {
            ...e,
            learning: learning !== undefined ? String(learning).trim().slice(0, 300) : e.learning,
            status: VALID_STATUSES.has(status) ? status : e.status,
        };
    });
    if (!found) { return { ok: false, error: "Experiment not found.", list }; }
    return { ok: true, list: next };
}

export function deleteExperiment(rawList, experimentId) {
    const list = normalizeExperiments(rawList);
    return list.filter(e => e.id !== experimentId);
}

export function normalizeObservationPrefs(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const dismissedIds = [...new Set((Array.isArray(src.dismissedIds) ? src.dismissedIds : []).map(String).filter(Boolean))];
    const corrections = {};
    if (src.corrections && typeof src.corrections === "object") {
        for (const [id, note] of Object.entries(src.corrections)) {
            const clean = String(note || "").trim().slice(0, 200);
            if (id && clean) { corrections[id] = clean; }
        }
    }
    return { dismissedIds, corrections };
}

/** @param {any} [appState] @param {any} [rawPrefs] */
export function derivePatternObservations(appState = {}, rawPrefs = {}) {
    const st = appState && typeof appState === "object" ? appState : {};
    const prefs = normalizeObservationPrefs(rawPrefs);
    const dismissedSet = new Set(prefs.dismissedIds);
    const rawObservations = [];

    // 1. Weekday clustering hypothesis from canonical habit logs (base-rate + Wilson CI + BH FDR)
    const habits = selectActiveHabits(st.habits);
    const weekdayCounts = new Array(7).fill(0);
    const weekdayDue = new Array(7).fill(0);
    const weekdayDates = Array.from({ length: 7 }, () => []);
    const allSeenDates = new Set();
    let totalCompletions = 0;
    for (const h of habits) {
        const doneDates = selectHabitCompletedDates(h);
        for (const dKey of doneDates) {
            const dayIdx = new Date(`${dKey}T00:00:00Z`).getUTCDay();
            weekdayCounts[dayIdx] += 1;
            totalCompletions += 1;
            allSeenDates.add(dKey);
            weekdayDates[dayIdx].push(`${dKey}: ${h.name}`);
        }
    }
    if (allSeenDates.size > 0) {
        const sortedDates = [...allSeenDates].sort();
        const spanStart = Date.parse(`${sortedDates[0]}T00:00:00Z`);
        const spanEnd = Date.parse(`${sortedDates[sortedDates.length - 1]}T00:00:00Z`);
        if (Number.isFinite(spanStart) && Number.isFinite(spanEnd) && spanEnd >= spanStart) {
            const daySpan = Math.min(90, Math.floor((spanEnd - spanStart) / 86400000) + 1);
            for (let i = 0; i < daySpan; i += 1) {
                const wd = new Date(spanStart + i * 86400000).getUTCDay();
                weekdayDue[wd] += Math.max(1, habits.length);
            }
        }
    }
    const maxWeekdayCount = Math.max(...weekdayCounts);
    if (maxWeekdayCount >= 3) {
        const bestIdx = weekdayCounts.indexOf(maxWeekdayCount);
        const totalDue = weekdayDue.reduce((s, v) => s + v, 0);
        const baseRate = totalDue > 0 ? Math.min(0.99, Math.max(0.01, totalCompletions / totalDue)) : 1 / 7;
        const nTrials = Math.max(maxWeekdayCount, weekdayDue[bestIdx]);
        const ci = wilsonInterval(maxWeekdayCount, nTrials);
        const zTests = weekdayCounts
            .map((k, idx) => ({ id: `wd-${idx}`, idx, ...binomialZScore(k, Math.max(k, weekdayDue[idx]), baseRate) }))
            .filter(t => t.idx === bestIdx || weekdayCounts[t.idx] >= 2);
        const bh = benjaminiHochberg(zTests, 0.15);
        const bestBh = bh.find(t => t.id === `wd-${bestIdx}`);
        const confidence = bestBh?.accepted && maxWeekdayCount >= 6
            ? "moderate"
            : bestBh?.accepted
                ? "tentative"
                : "low";
        const rateText = totalDue > 0 && nTrials > maxWeekdayCount
            ? ` (rate ${Math.round(ci.p * 100)}%, 95% CI ${formatWilsonRange(ci)})`
            : ` (${maxWeekdayCount} recorded check-ins)`;
        const fdrNote = bestBh?.accepted
            ? " Passes FDR check, though schedule differences could still explain it."
            : " Weak/unconfirmed after multiple-test adjustment — schedule differences may explain it.";
        rawObservations.push({
            id: "pat-weekday-peak",
            title: `More check-ins on ${WEEKDAY_NAMES[bestIdx]}`,
            hypothesis: `Hypothesis: your momentum may lean toward ${WEEKDAY_NAMES[bestIdx]}${rateText}.${fdrNote}`,
            confidence,
            ci,
            qValue: bestBh?.qValue ?? 1,
            fdrAccepted: Boolean(bestBh?.accepted),
            evidenceRecords: weekdayDates[bestIdx].slice(-6),
        });
    }

    // 2. Energy-linked mood note hypothesis (reads canonical moodLogs[] and legacy moods map)
    const moodEntries = selectMoodEntries(st);
    if (moodEntries.length >= 3) {
        const avg = moodEntries.reduce((sum, m) => sum + m.mood, 0) / moodEntries.length;
        const energyItems = moodEntries.filter(m => m.energy !== null);
        const avgEnergy = energyItems.length ? energyItems.reduce((s, m) => s + m.energy, 0) / energyItems.length : null;
        const energyNote = avgEnergy !== null ? ` and energy around ${avgEnergy.toFixed(1)}/5` : "";
        rawObservations.push({
            id: "pat-mood-baseline",
            title: "Recent mood baseline",
            hypothesis: `Hypothesis: across ${moodEntries.length} logged days, your mood has hovered around ${avg.toFixed(1)}/5${energyNote}. Treat this as a rough snapshot rather than a fixed trend.`,
            confidence: moodEntries.length >= 10 ? "moderate" : "low",
            evidenceRecords: moodEntries.slice(-6).map(m => `${m.date}: mood ${m.mood}/5${m.energy !== null ? `, energy ${m.energy}/5` : ""}`),
        });
    }

    // 3. Experiment observation summary hypothesis
    const experiments = normalizeExperiments(st.experiments);
    const obsRecords = [];
    for (const exp of experiments) {
        for (const o of exp.observations) {
            obsRecords.push(`${o.date || "undated"} (${exp.question}): ${o.text}${o.energy ? ` [${o.energy}]` : ""}`);
        }
    }
    if (obsRecords.length >= 2) {
        rawObservations.push({
            id: "pat-experiment-notes",
            title: "Active self-discovery evidence",
            hypothesis: `Hypothesis: you have ${obsRecords.length} recorded observation${obsRecords.length === 1 ? "" : "s"} across ${experiments.length} experiment${experiments.length === 1 ? "" : "s"} — enough to revisit what felt energizing or draining.`,
            confidence: obsRecords.length >= 5 ? "moderate" : "low",
            evidenceRecords: obsRecords.slice(-6),
        });
    }

    const visible = rawObservations
        .filter(o => !dismissedSet.has(o.id))
        .map(o => ({
            ...o,
            userCorrection: prefs.corrections[o.id] || "",
        }));

    return {
        observations: visible,
        dismissedCount: prefs.dismissedIds.length,
        totalDerived: rawObservations.length,
        prefs,
    };
}
