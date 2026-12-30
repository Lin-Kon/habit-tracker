import { state } from "#domain/state.js";
import { restDay, undoRest } from "#domain/habits.js";
import { TODAY } from "#domain/time-math.js";
import { endSession } from "#domain/timer-logic.js";
import { commit } from "./commit.js";
import { applyGardenEvidence } from "./evidence-seam.js";

/* home-commands.js: rough day, rest day, and sleep toggle commands. No screen, no element, no toast. */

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

export function toggleSleep() {
    const S = (state.settings.sleep ||= { start: "01:00", end: "09:00", on: true, active: null, log: {} });
    const fmtHM = ts => { const d = new Date(ts); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
    if (S.active) {
        const now = Date.now(), mins = Math.max(1, Math.round((now - S.active) / 60000));
        S.log = S.log || {};
        S.log[TODAY()] = { start: fmtHM(S.active), end: fmtHM(now), mins };
        S.active = null;
        commit();
        return { woke: true, mins };
    }
    const paused = endSession();
    S.active = Date.now();
    commit();
    return { started: true, paused };
}
