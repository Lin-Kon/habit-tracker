import { state } from "#domain/state.js";
import { restDay, undoRest } from "#domain/habits.js";
import { TODAY } from "#domain/time-math.js";
import { endSession } from "#domain/timer-logic.js";
import { commit } from "./commit.js";
import { applyGardenEvidence } from "./evidence-seam.js";

/* home-commands.js: rough day, rest day, and sleep session commands. No screen, no element, no toast. */

const DEFAULT_SLEEP = () => ({ start: "01:00", end: "09:00", on: true, active: null, activeKind: null, inBedAt: null, log: {}, naps: {} });
const ensureSleep = () => {
    state.settings.sleep = Object.assign(DEFAULT_SLEEP(), state.settings.sleep);
    state.settings.sleep.log = state.settings.sleep.log || {};
    state.settings.sleep.naps = state.settings.sleep.naps || {};
    return state.settings.sleep;
};
const fmtHM = ts => {
    const d = new Date(ts);
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
};

export function isLikelyBedtime(now = new Date(), sleepStart = "01:00") {
    const [sh, sm] = String(sleepStart || "01:00").split(":").map(Number);
    const startMin = ((Number.isFinite(sh) ? sh : 1) * 60 + (Number.isFinite(sm) ? sm : 0) + 1440) % 1440;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const diff = (nowMin - startMin + 1440) % 1440;
    // Likely bedtime from 2 hours before scheduled sleep through 5 hours after.
    return diff <= 300 || diff >= 1320;
}

export function setRoughDay() {
    const t = TODAY();
    state.rough[t] = 1;
    applyGardenEvidence(null, { kind: "roots", amount: 1, reason: "Marked a difficult day and protected capacity", sourceKind: "day", sourceId: t, dateKey: t, actionKind: "rough" });
    commit();
}

export function clearRoughDay() {
    delete state.rough[TODAY()];
    commit();
}

export function takeRestDay() {
    const n = restDay();
    const t = TODAY();
    state.rough[t] = 2;
    applyGardenEvidence(null, { kind: "roots", amount: 1, reason: "Chose a deliberate rest day", sourceKind: "day", sourceId: t, dateKey: t, actionKind: "rest" });
    commit();
    return n;
}

export function undoRestDay() {
    undoRest();
    delete state.rough[TODAY()];
    commit();
}

export function startSleep({ kind = "night", startedAt = Date.now() } = {}) {
    const S = ensureSleep();
    const paused = endSession();
    const safeKind = kind === "nap" ? "nap" : "night";
    S.active = startedAt;
    S.inBedAt = startedAt;
    S.activeKind = safeKind;
    commit();
    return { started: true, kind: safeKind, paused };
}

/** Reset the active sleep start time to now while preserving original inBedAt (for "still awake / scrolled phone"). */
export function resetSleepStart(nowTs = Date.now()) {
    const S = ensureSleep();
    if (!S.active) { return { ok: false }; }
    if (!S.inBedAt) { S.inBedAt = S.active; }
    S.active = nowTs;
    commit();
    return { ok: true, active: S.active, inBedAt: S.inBedAt };
}

/** Shift the active sleep start time forward by deltaMins (clamped to <= nowTs so it never goes into the future). */
export function shiftSleepStart(deltaMins, nowTs = Date.now()) {
    const S = ensureSleep();
    if (!S.active) { return { ok: false, active: null }; }
    if (!S.inBedAt) { S.inBedAt = S.active; }
    const deltaMs = (Number(deltaMins) || 0) * 60000;
    const next = Math.min(nowTs, Number(S.active) + deltaMs);
    S.active = next;
    commit();
    return { ok: true, active: next, inBedAt: S.inBedAt, clamped: next === nowTs };
}

export function cancelSleep() {
    const S = ensureSleep();
    const kind = S.activeKind === "nap" ? "nap" : "night";
    S.active = null;
    S.activeKind = null;
    S.inBedAt = null;
    commit();
    return { canceled: true, kind };
}

export function wakeSleep({ startAt = null, endAt = Date.now(), discardShort = false, quality = null } = {}) {
    const S = ensureSleep();
    if (!S.active && startAt == null) { return { woke: false, mins: 0 }; }
    const kind = S.activeKind === "nap" ? "nap" : "night";
    const startTs = Number.isFinite(startAt) ? startAt : Number(S.active);
    const endTs = Number.isFinite(endAt) ? endAt : Date.now();
    const mins = Math.max(1, Math.round(Math.max(0, endTs - startTs) / 60000));
    const inBedTs = Number.isFinite(S.inBedAt) ? Number(S.inBedAt) : startTs;
    const rawLatency = Math.round(Math.max(0, startTs - inBedTs) / 60000);
    const latencyMins = kind === "night" && rawLatency >= 5 ? rawLatency : 0;
    const date = TODAY();

    if (discardShort && mins < 5) {
        S.active = null;
        S.activeKind = null;
        S.inBedAt = null;
        commit();
        return { discarded: true, kind, mins };
    }

    const qNum = Number(quality);
    const safeQuality = Number.isFinite(qNum) && qNum >= 1 && qNum <= 5 ? Math.round(qNum) : null;
    const seg = { start: fmtHM(startTs), end: fmtHM(endTs), mins };
    let merged = false;

    if (kind === "nap") {
        const list = Array.isArray(S.naps[date]) ? S.naps[date] : [];
        list.push(seg);
        S.naps[date] = list;
    } else {
        const prev = S.log[date];
        if (prev && typeof prev === "object") {
            const segments = Array.isArray(prev.segments) && prev.segments.length
                ? [...prev.segments, seg]
                : [{ start: prev.start, end: prev.end, mins: Number(prev.mins) || 0 }, seg];
            const totalMins = segments.reduce((sum, x) => sum + (Number(x.mins) || 0), 0);
            const totalLatency = (Number(prev.latencyMins) || 0) + latencyMins;
            S.log[date] = {
                start: prev.start || seg.start,
                end: seg.end,
                mins: totalMins,
                segments,
                ...(totalLatency > 0 ? { latencyMins: totalLatency } : {}),
                ...(safeQuality != null ? { quality: safeQuality } : prev.quality != null ? { quality: prev.quality } : {}),
            };
            merged = true;
        } else {
            S.log[date] = {
                ...seg,
                segments: [seg],
                ...(latencyMins > 0 ? { latencyMins } : {}),
                ...(safeQuality != null ? { quality: safeQuality } : {}),
            };
        }
    }

    S.active = null;
    S.activeKind = null;
    S.inBedAt = null;
    commit();
    return { woke: true, kind, mins, merged, quality: safeQuality, latencyMins };
}

export function deleteSleepLog(date) {
    const S = ensureSleep();
    if (!date || !S.log[date]) { return false; }
    delete S.log[date];
    commit();
    return true;
}

export function toggleSleep() {
    const S = ensureSleep();
    if (S.active) {
        return wakeSleep();
    }
    return startSleep({ kind: "night" });
}
