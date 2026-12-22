import { state } from "#domain/state.js";
import { restDay, undoRest } from "#domain/habits.js";
import { TODAY } from "#domain/time-math.js";
import { endSession } from "#domain/timer-logic.js";
import { commit } from "./commit.js";
import { recordGardenCare } from "#domain/garden.js";

/* home-commands.js: rough day, rest day, and sleep toggle commands. No screen, no element, no toast. */

export function setRoughDay() {
    state.rough[TODAY()] = 1;
    state.garden = recordGardenCare(state.garden, "roots", 1, "Marked a difficult day and protected capacity");
    commit();
}

export function clearRoughDay() {
    delete state.rough[TODAY()];
    commit();
}

export function takeRestDay() {
    const n = restDay();
    state.rough[TODAY()] = 2;
    state.garden = recordGardenCare(state.garden, "roots", 1, "Chose a deliberate rest day");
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
