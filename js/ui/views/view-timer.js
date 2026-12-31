/* view-timer.js: Thin Life OS host wrapper around the zero-dependency @lin-kon/timer UI shell. */

import { state, getViewState, ui } from "#domain/state.js";
import { TODAY, fmtClock, formatDate, formatTime } from "#domain/time-math.js";
import { bgList, mmss, overlapData, stillTimingDue } from "#domain/timer-logic.js";
import * as T from "#application/timer-commands.js";
import { navigateTo } from "#ui/kit/nav.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onInput, render } from "#ui/kit/ui-kit.js";
import { adjustChips, armTimerAdjust } from "#ui/timer-adjust.js";
import { renderTimerView } from "#ui/timer/timer-view.js";

function timerUi() {
    return getViewState("timer", { query: "", mode: "stopwatch", countdownMin: 25, kindFilter: "all" });
}

function resolveKeyLabel(key) {
    if (!key) { return "Timer"; }
    const raw = String(key);
    const id = raw.includes(":") ? raw.slice(raw.indexOf(":") + 1) : raw;
    if (raw.startsWith("habit:") || !raw.includes(":")) {
        const h = (state.habits || []).find(x => x.id === id);
        if (h) { return h.name; }
    }
    if (raw.startsWith("task:")) {
        const t = (state.tasks || []).find(x => x.id === id);
        if (t) { return t.title; }
    }
    if (raw.startsWith("goal:")) {
        const g = (state.settings?.goals || []).find(x => x.id === id);
        if (g) { return g.name || g.title || id; }
    }
    if (raw.startsWith("promise:")) {
        const p = (state.promises || []).find(x => x.id === id);
        if (p) { return p.title; }
    }
    if (raw.startsWith("palace:")) {
        const mp = (state.memoryPalaces || []).find(x => x.id === id);
        if (mp) { return mp.name; }
    }
    if (raw.startsWith("note:")) {
        const kb = (state.knowledgeBank || []).find(x => x.id === id);
        if (kb) { return kb.title; }
    }
    return raw.startsWith("custom:") ? id : id;
}

function parseTargetAttr(raw) {
    if (!raw) { return null; }
    try { return JSON.parse(raw); } catch { return null; }
}

export function timerView() {
    const v = timerUi();
    const { pair } = overlapData(30);
    const overlapPairs = Object.entries(pair)
        .map(([k, minutes]) => {
            const [a, b] = k.split("|");
            return { mainLabel: resolveKeyLabel(a), bgLabel: resolveKeyLabel(b), minutes };
        })
        .sort((x, y) => y.minutes - x.minutes);
    const main = state.settings.run || null;
    const bgs = bgList();
    const activeMainKey = main ? (main.key || (main.id ? `habit:${main.id}` : "")) : "";
    const activeBgKeys = bgs.map(b => b.key || (b.id ? `habit:${b.id}` : "")).filter(Boolean);

    return renderTimerView({
        main,
        backgrounds: bgs,
        pomo: state.settings.pomo || {},
        mode: v.mode || "stopwatch",
        countdownMin: v.countdownMin || 25,
        kindFilter: v.kindFilter || "all",
        activeMainKey,
        activeBgKeys,
        stillTiming: stillTimingDue(),
        todayIso: TODAY(),
        query: v.query || "",
        targets: T.searchTargets(v.query || ""),
        timeLogs: state.timeLogs || [],
        overlapPairs,
        now: Date.now(),
        formatClock: fmtClock,
        formatMmSs: mmss,
        formatDate,
        formatTime,
        renderAdjustChips: (which, key, startedAt) => adjustChips(which, key, startedAt),
    });
}

onInput("tm-search-input", el => {
    timerUi().query = el.value;
    render();
});

onInput("tm-countdown-min", el => {
    const n = Math.max(1, Math.min(240, Math.round(Number(el.value) || 25)));
    timerUi().countdownMin = n;
});

onAction("data-tm-mode", el => {
    timerUi().mode = el.dataset.tmMode || "stopwatch";
    render();
});

onAction("data-tm-preset", el => {
    const n = Math.max(1, Math.min(240, Math.round(Number(el.dataset.tmPreset) || 25)));
    timerUi().countdownMin = n;
    render();
});

onAction("data-tm-filter", el => {
    timerUi().kindFilter = el.dataset.tmFilter || "all";
    render();
});

onAction("data-tm-start-main", el => {
    const target = parseTargetAttr(el.dataset.tmStartMain);
    if (!target) { return; }
    const v = timerUi();
    const mode = v.mode || "stopwatch";
    const durationSecs = mode === "countdown" ? Math.max(60, Math.round((Number(v.countdownMin) || 25) * 60)) : undefined;
    const res = T.startMain(target, { mode, durationSecs });
    if (!res.ok) { return; }
    if (res.action === "stopped") {
        toast(`Stopped ${target.label}.`);
    } else if (res.action === "promoted") {
        toast(`Moved ${target.label} to main timer.`);
    } else {
        toast(`Started ${target.label}.`);
    }
    v.query = "";
});

onAction("data-tm-start-bg", el => {
    const target = parseTargetAttr(el.dataset.tmStartBg);
    if (!target) { return; }
    const res = T.startBackground(target);
    if (res.ok) {
        armTimerAdjust("bg", res.key);
        toast(`${target.label} running in background.`);
        timerUi().query = "";
    } else if (res.reason === "already_running") {
        toast(`${target.label} is already running.`);
    }
});

onAction("data-tm-bg-stop", el => {
    const key = el.dataset.tmBgStop;
    if (ui.timerAdjust && ui.timerAdjust.which === "bg" && ui.timerAdjust.id === key) {
        ui.timerAdjust = null;
    }
    const res = T.stopBackground(key);
    if (res.ok && res.stopped) {
        const label = res.stopped.h?.name || res.stopped.target?.label || "background timer";
        toast(`Stopped ${label}.`);
    }
});

onAction("data-tm-bg-stop-all", () => {
    const list = bgList().slice();
    let count = 0;
    for (const entry of list) {
        const key = entry.key || entry.id;
        if (T.stopBackground(key).ok) { count++; }
    }
    if (ui.timerAdjust && ui.timerAdjust.which === "bg") { ui.timerAdjust = null; }
    if (count > 0) { toast(`Stopped ${count} background ${count === 1 ? "timer" : "timers"}.`); }
});

onAction("data-tm-bg-promote", el => {
    const key = el.dataset.tmBgPromote;
    ui.timerAdjust = null;
    const res = T.swapBackground(key);
    if (res.ok && res.promoted) {
        const label = res.promoted.name || res.promoted.label || "timer";
        toast(`${label} is now your main timer.`);
    }
});

onAction("data-tm-lap", el => {
    const which = el.dataset.tmLap === "bg" ? "bg" : "main";
    if (T.addLap(which, "").ok) { toast("Lap recorded."); }
});

onAction("data-tm-note", el => {
    const which = el.dataset.tmNote === "bg" ? "bg" : "main";
    const input = document.getElementById("tm-main-note");
    const text = input ? input.value.trim() : "";
    if (!text) { return; }
    if (T.addNote(which, text).ok) {
        if (input) { input.value = ""; }
        toast("Note saved.");
    }
});

onAction("data-tm-open", el => {
    const target = parseTargetAttr(el.dataset.tmOpen);
    if (!target) { return; }
    const viewMap = {
        habit: "hab",
        task: "plan",
        goal: "goals",
        promise: "plan",
        palace: "palace",
        note: "discover",
        experiment: "discover",
    };
    const dest = viewMap[target.kind];
    if (dest) {
        navigateTo(dest, { push: true });
    }
});

onAction("data-tm-log-del", el => {
    const id = el.dataset.tmLogDel;
    if (!id) { return; }
    if (T.deleteTimeLog(id).ok) {
        toast("Session deleted.");
    }
});

if (typeof document !== "undefined") {
    document.addEventListener("keydown", e => {
        if (e.key !== "Enter") { return; }
        const el = e.target;
        if (!(el instanceof HTMLElement)) { return; }
        if (el.id === "tm-main-note") {
            e.preventDefault();
            const btn = document.querySelector("[data-tm-note='main']");
            if (btn instanceof HTMLElement) { btn.click(); }
            return;
        }
        if (el.id === "tm-search-input") {
            e.preventDefault();
            const firstStart = document.querySelector("[data-tm-start-main]");
            if (firstStart instanceof HTMLElement) { firstStart.click(); }
        }
    });
}
