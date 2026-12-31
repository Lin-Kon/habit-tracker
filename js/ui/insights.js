import { state, ui } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { act, safeColor } from "#domain/habits.js";
import { keepDays } from "#domain/stats.js";
import { TODAY, formatTime, hm2m, hmFmt, nowMin, pad2, pct, tstr } from "#domain/time-math.js";
import { overlapData } from "#domain/timer-logic.js";

import { html, markup } from "#ui/kit/template.js";
import { scienceNote } from "#ui/kit/science-note.js";
import { ic } from "#ui/views/view-day.js";

const rsec = (id, title, body, def, count) => {
    const o = openSec[id] === undefined ? def : openSec[id];
    return html`<details class="rs" data-sec="${id}"${o ? " open" : ""}><summary>${title}${count !== undefined ? html` <span class="meta">(${count})</span>` : ""}</summary>${markup(body)}</details>`;
};

/* insights.js: extras layered on existing views by wrapping them (view-day, view-reports, view-habits, view-settings are unchanged):
   overlap report, timers timeline on the Log tab, habit views and sorting, "Supports objective" and "Can run in background" in the edit panel, pomodoro settings. */
/* ---- Reports: combinations of main and background */
export const overlapBlock = () => (act().length || (state.timeLogs || []).length || (state.settings?.ivs || []).length) ? overlapSection() : "";
function resolveOverlapLabel(key) {
    const raw = String(key || "");
    const id = raw.includes(":") ? raw.slice(raw.indexOf(":") + 1) : raw;
    if (raw.startsWith("habit:") || !raw.includes(":")) {
        const h = state.habits.find(x => x.id === id);
        return h ? html`${ic(h)}${h.name}` : "(deleted)";
    }
    if (raw.startsWith("task:")) {
        const t = (state.tasks || []).find(x => x.id === id);
        return t ? t.title : id;
    }
    if (raw.startsWith("goal:")) {
        const g = (state.settings?.goals || []).find(x => x.id === id);
        return g ? (g.name || g.title || id) : id;
    }
    if (raw.startsWith("promise:")) {
        const p = (state.promises || []).find(x => x.id === id);
        return p ? p.title : id;
    }
    if (raw.startsWith("palace:")) {
        const mp = (state.memoryPalaces || []).find(x => x.id === id);
        return mp ? mp.name : id;
    }
    if (raw.startsWith("note:")) {
        const kb = (state.knowledgeBank || []).find(x => x.id === id);
        return kb ? kb.title : id;
    }
    return id || "Custom timer";
}
export function overlapSection() {
    const D = overlapData(ui.rng), nm = resolveOverlapLabel;
    const pairs = Object.entries(D.pair).sort((a, b) => b[1] - a[1]);
    if (!pairs.length) {
        return rsec("ov", "Combinations: main and background",
            html`<p class="empty">No overlap yet. Start a background timer on the Home tab while a main timer runs, and the combinations appear here.</p>`, false);
    }
    const P = Object.keys(D.pWith).sort((a, b) => D.pWith[b] - D.pWith[a]), B = Object.keys(D.bTot).filter(b => pairs.some(x => x[0].endsWith("|" + b)));
    const top = b => pairs.filter(x => x[0].endsWith("|" + b)).slice(0, 3).map((x, i) => html`${i ? ", " : ""}${nm(x[0].split("|")[0])} (${hmFmt(x[1])})`);
    const maxPair = pairs[0][1] || 1;
    const body = html`
        <h2 style="margin-top:0">Top combinations</h2>
        <div class="rt-block-list">
            ${pairs.slice(0, 5).map(([k, m]) => {
        const [p, b] = k.split("|"), w = Math.max(4, Math.min(100, pct(m, maxPair)));
        return html`
            <div class="rt-block-row rt-event-fixed">
                <div class="rt-block-top">
                    <span>${nm(p)} <span class="meta">+</span> ${nm(b)}</span>
                    <span class="rt-cat-val">${hmFmt(m)}</span>
                </div>
                <div class="rt-mini-bar"><span class="rt-seg rt-seg-fixed" style="width:${w}%"></span><span class="rt-seg rt-seg-free" style="width:${100 - w}%"></span></div>
            </div>`;
    })}
        </div>
        <h2>Main tasks: share of time with a background</h2>
        <div class="rt-block-list">
            ${P.map(p => {
        const sh = Math.min(100, pct(D.pWith[p], D.pTot[p]));
        return html`
            <div class="rt-block-row rt-event-flex">
                <div class="rt-block-top">
                    <span>${nm(p)}</span>
                    <span class="rt-cat-val">${sh}%</span>
                </div>
                <div class="rt-mini-bar"><span class="rt-seg rt-seg-flex" style="width:${sh}%"></span><span class="rt-seg rt-seg-free" style="width:${Math.max(0, 100 - sh)}%"></span></div>
            </div>`;
    })}
        </div>
        <h2>Background habits: what you are usually doing</h2>
        <div class="rt-block-list">
            ${B.map(b => html`
            <div class="rt-block-row rt-event-social">
                <div class="rt-block-top">
                    <span>${nm(b)}</span>
                </div>
                <div class="rt-block-meta">${top(b)}</div>
            </div>`)}
        </div>
        <p class="legend">Based on timers you ran live in the selected range. Manual entries are not included. Intervals are kept for 180 days.</p>`;
    return rsec("ov", "Combinations: main and background", body, false, pairs.length);
}
/* ---- Log: timeline of the day's timers, main above background */
const fmtHourAmPm = h => { const hr = ((h % 24) + 24) % 24; return formatTime(`${pad2(hr)}:00`, undefined, { compact: true }); };
const fmtMinAmPm = m => formatTime(tstr(m));

export function timelineHtml(d) {
    const E = [];
    state.habits.forEach(h => {
        if (h.type === "group") { return; } ((h.ent && h.ent[d]) || []).forEach(e => {
            if (e.t && !e.c) { E.push({ h, e }); }
        });
    });
    (state.timeLogs || []).forEach(row => {
        if (!row || row.date !== d || !row.start || row.c) { return; }
        const label = row.target?.label || "Custom timer";
        const color = row.target?.color || (row.side === "b" ? "var(--indigo)" : "var(--moss)");
        E.push({ h: { name: label, color }, e: { t: row.start, d: Number(row.secs) || 0, s: row.side } });
    });
    if (!E.length) { return ""; }
    const r = state.settings.rollover * 60, pos = t => (hm2m(t) - r + 1440) % 1440, bg = x => x.e.s === "b";
    const isToday = d === TODAY(), nowPct = isToday ? ((nowMin() - r + 1440) % 1440) / 14.4 : -1;
    const S = state.settings.sleep || { start: "01:00", end: "09:00", on: true };
    const sleepBands = () => {
        if (S.on === false || !S.start || !S.end) { return ""; }
        const s0 = pos(S.start), s1 = pos(S.end), lbl = `Sleep: ${fmtMinAmPm(hm2m(S.start))} – ${fmtMinAmPm(hm2m(S.end))}`;
        const segs = s0 < s1 ? [[s0, s1 - s0]] : [[s0, 1440 - s0], [0, s1]];
        return segs.filter(([, w]) => w > 0).map(([l, w]) => html`<span class="sleep-band" title="${lbl}" style="left:${l / 14.4}%;width:${w / 14.4}%"></span>`);
    };
    const nowMarker = () => isToday ? html`<span class="rt-now-dot" title="Now" style="left:${nowPct}%;top:0;bottom:0;width:2px;height:auto;border-radius:0;z-index:4;pointer-events:none"></span>` : "";
    const track = f => html`
        <div class="trk">
            ${sleepBands()}
            ${E.filter(x => bg(x) === f).map(x => {
        const p = pos(x.e.t); return html`
            <i title="${x.h.name} · ${hmFmt(x.e.d / 60)}" style="left:${p / 14.4}%;width:${Math.max(.6, Math.min(1440 - p, x.e.d / 60) / 14.4)}%;background:${safeColor(x.h.color)}"></i>`;
    })}
            ${nowMarker()}
            </div>`;
    const ax = [0, 6, 12, 18].map(k => html`<span>${fmtHourAmPm(state.settings.rollover + k)}</span>`);
    E.sort((a, b) => pos(a.e.t) - pos(b.e.t));
    return html`
        <h2>Timers this day</h2>
        <div class="tline">
            <div class="meta">Main</div>
            ${track(false)}
            <div class="meta">Background</div>
            ${track(true)}
            <div class="axis">${ax}</div>
        </div>
        <div class="rt-block-list">
            ${E.map(x => html`
            <div class="rt-block-row ${bg(x) ? "rt-event-flex" : "rt-event-fixed"}">
                <div class="rt-block-top">
                    <span class="row" style="gap:6px;align-items:center">
                        <i class="dot" style="background:${safeColor(x.h.color)}"></i>
                        <b>${x.h.name}</b>
                        <span class="los-badge">${bg(x) ? "Background" : "Focus"}</span>
                    </span>
                    <span class="rt-cat-val">${hmFmt(x.e.d / 60)}</span>
                </div>
                <div class="rt-block-meta">${fmtMinAmPm(hm2m(x.e.t))}</div>
            </div>`)}
        </div>`;
}
/* ---- Today: timers and pomodoro settings */
export function pomodoroSection() {
    const P = state.settings.pomo, n = (k, l, lo, hi) => html`<div><label class="note">${l}</label><input type="number" data-xpset="${k}" min="${lo}" max="${hi}" value="${P[k]}"></div>`;
    const keepOpts = [[7, "7 days"], [30, "30 days"], [66, "66 days (one cycle)"], [90, "90 days"]];
    const autoOpts = [[0, "Off"], [2, "After 2 hours"], [4, "After 4 hours"], [6, "After 6 hours"], [8, "After 8 hours"]];
    return html`
        <details class="pom-set" data-sec="pom"${openSec.pom ? " open" : ""}>
            <summary>
                <span class="set-sum">
                    <span>Timer &amp; Pomodoro settings</span>
                    <span class="set-badge">${P.focus}/${P.short} min</span>
                </span>
            </summary>
            <div class="set-body">
                <p class="note">A focus round is logged to your habit, then a break starts. Breaks are not logged.</p>
                ${scienceNote("briefBreaks", { label: "Why short breaks work", compact: true })}
                <div class="cols">
                    ${n("focus", "Focus minutes", 5, 120)}
                    ${n("short", "Short break minutes", 1, 60)}
                    ${n("long", "Long break minutes", 5, 60)}
                    ${n("every", "Long break after (rounds)", 2, 10)}
                </div>
                <label class="chkrow">
                    <input type="checkbox" data-xpset="bgKeep"${P.bgKeep ? " checked" : ""}> Keep the background timer running during breaks
                </label>
                <label class="note" for="xautopause">Auto-pause forgotten timer (prompts first, then pauses after 15 min)</label>
                <select id="xautopause">${autoOpts.map(([v, l]) => html`
                    <option value="${v}"${String(P.autoPause ?? 4) === String(v) ? " selected" : ""}>${l}</option>`)}
                </select>
                <label class="note" for="kd">Keep detailed timer entries for (older ones merge into daily totals)</label>
                <select id="kd">${keepOpts.map(([v, l]) => html`
                    <option value="${v}"${String(keepDays()) === String(v) ? " selected" : ""}>${l}</option>`)}
                </select>
            </div>
        </details>`;
}
