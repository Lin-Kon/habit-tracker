/**
 * Standalone Timer workspace renderer for the incubating @lin-kon/timer UI.
 * Zero host-app imports: receives state snapshot and formatters via props.
 */

import { renderTimerPicker } from "./timer-picker.js";

function esc(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function defaultFormatClock(secs) {
    const s = Math.max(0, Math.floor(Number(secs) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function defaultFormatDuration(secs) {
    const mins = Math.max(1, Math.round((Number(secs) || 0) / 60));
    if (mins >= 60) {
        const hrs = Math.round((mins / 60) * 10) / 10;
        return `${hrs} h`;
    }
    return `${mins} min`;
}

function renderLapsAndNotes(main, formatClock) {
    const allLaps = Array.isArray(main.laps) ? main.laps : [];
    const lapStart = Math.max(0, allLaps.length - 5);
    const laps = allLaps.length
        ? `<ul class="tm-laps">${allLaps.slice(lapStart).map((l, idx) => {
            const num = lapStart + idx + 1;
            const label = l.label ? ` · ${esc(l.label)}` : "";
            return `<li class="tm-lap-item"><span>Lap ${num}${label}</span><span>${esc(formatClock(l.elapsedSecs))}</span></li>`;
        }).join("")}</ul>`
        : "";
    const notes = Array.isArray(main.notes) && main.notes.length
        ? `<ul class="tm-notes-list">${main.notes.slice(-5).map(n => `<li class="tm-lap-item"><span>${esc(n.text)}</span></li>`).join("")}</ul>`
        : "";
    return `${laps}${notes}`;
}

function renderMainClock(main, pomo, now, formatClock, formatMmSs) {
    const elapsedSecs = Math.max(0, (now - Number(main.at || now)) / 1000);
    const isCountdown = main.mode === "countdown" && Number(main.durationSecs) > 0;
    if (isCountdown) {
        const endAt = Number(main.at || now) + Number(main.durationSecs) * 1000;
        const leftMs = Math.max(0, endAt - now);
        const pct = Math.min(100, Math.round((elapsedSecs / Number(main.durationSecs)) * 100));
        return {
            clockHtml: `<div class="tm-clock" data-tkleft="${endAt}">${esc(formatMmSs(leftMs))}</div>`,
            subHtml: `<span class="meta">Elapsed: <span data-tkat="${Number(main.at)}">${esc(formatClock(elapsedSecs))}</span> · ${pct}%</span>`,
            progressHtml: `<div class="tm-progress" aria-hidden="true"><div class="tm-progress-fill" style="width:${pct}%"></div></div>`,
        };
    }
    const focusBadge = pomo?.on && pomo.phase === "focus"
        ? `<span class="meta">Round ${Number(pomo.n || 0) + 1}/${Number(pomo.every || 4)} · <b data-tkleft="${Number(pomo.at) + Number(pomo.focus || 25) * 60000}">${esc(formatMmSs(Number(pomo.at) + Number(pomo.focus || 25) * 60000 - now))}</b> left</span>`
        : "";
    return {
        clockHtml: `<div class="tm-clock" data-tkat="${Number(main.at)}">${esc(formatClock(elapsedSecs))}</div>`,
        subHtml: focusBadge,
        progressHtml: "",
    };
}

function renderMainCard(main, pomo, stillTiming, now, formatClock, formatMmSs, renderAdjustChips) {
    const key = main.key || "";
    const label = main.target?.label || main.id || "Timer";
    const icon = main.target?.icon ? `${esc(main.target.icon)} ` : "";
    const { clockHtml, subHtml, progressHtml } = renderMainClock(main, pomo, now, formatClock, formatMmSs);
    const adjustHtml = renderAdjustChips ? renderAdjustChips("run", key || main.id || "", main.at) : "";
    const stillHtml = stillTiming
        ? `<div class="runbar orph" role="alert">Still timing <b>${esc(label)}</b>? <span class="row"><button type="button" class="nb" data-xkeep>Yes, keep going</button><button type="button" class="nb" data-xend>Stop</button></span></div>`
        : "";

    return `<section class="tm-main-card" aria-label="Active main timer">
        ${stillHtml}
        <div class="tm-main-head">
            <div>
                <div class="tm-kicker">${esc(main.mode || "stopwatch")} · Main</div>
                <div class="tm-title">${icon}${esc(label)}</div>
                ${subHtml}
            </div>
            ${clockHtml}
        </div>
        ${progressHtml}
        <div class="tm-actions">
            <button type="button" class="nb tadj-tog" data-xadjopen="run" data-xadjid="${esc(key || main.id || "")}" aria-label="Adjust minutes">±</button>
            <button type="button" class="btn-ghost" data-tm-lap="main">Lap</button>
            <button type="button" class="btn" data-xend>Stop</button>
        </div>
        ${adjustHtml}
        <div class="tm-note-row">
            <input id="tm-main-note" type="text" placeholder="Add a quick session note…" aria-label="Quick session note" />
            <button type="button" class="nb" data-tm-note="main">Save</button>
        </div>
        ${renderLapsAndNotes(main, formatClock)}
    </section>`;
}

function renderBreakCard(pomo, now, formatMmSs) {
    const over = !!pomo.brk.over;
    const left = over ? "Break over" : formatMmSs(Number(pomo.brk.until) - now);
    return `<section class="tm-main-card" aria-label="Pomodoro break">
        <div class="tm-main-head">
            <div>
                <div class="tm-kicker">Pomodoro break</div>
                <div class="tm-title">${over ? "Ready for the next round?" : "Take a short breather"}</div>
            </div>
            <div class="tm-clock"${over ? "" : ` data-tkleft="${Number(pomo.brk.until)}"`}>${esc(left)}</div>
        </div>
        <div class="tm-actions">
            <button type="button" class="btn primary" data-xpnext>Start next round</button>
            <button type="button" class="btn-ghost" data-xend>End session</button>
        </div>
    </section>`;
}

function renderIdleCard(mode, countdownMin, pomo) {
    if (mode === "countdown") {
        const presets = [5, 15, 25, 45, 60].map(m =>
            `<button type="button" class="tm-filter-chip" data-tm-preset="${m}" aria-pressed="${String(Number(countdownMin) === m)}">${m}m</button>`
        ).join("");
        return `<section class="tm-idle-card" aria-label="Countdown setup">
            <div class="tm-kicker">Countdown</div>
            <div class="tm-title">Pick a duration, then start any target below</div>
            <div class="tm-presets" role="group" aria-label="Countdown presets">
                ${presets}
                <input id="tm-countdown-min" class="tm-min-input" type="number" min="1" max="240" value="${esc(countdownMin)}" aria-label="Countdown minutes" />
            </div>
        </section>`;
    }
    if (mode === "pomodoro" || pomo?.on) {
        return `<section class="tm-idle-card" aria-label="Pomodoro ready">
            <div class="tm-kicker">Pomodoro · ${pomo?.on ? "On" : "Off"}</div>
            <div class="tm-title">${Number(pomo?.focus || 25)}m focus · ${Number(pomo?.short || 5)}m short · ${Number(pomo?.long || 15)}m long</div>
            <p class="meta">Round ${Number(pomo?.n || 0) + 1} of ${Number(pomo?.every || 4)}. Pick a target below to begin.</p>
        </section>`;
    }
    return `<section class="tm-idle-card" aria-label="No active timer">
        <div class="tm-kicker">Ready</div>
        <div class="tm-title">No active main timer</div>
        <p class="meta">Search any habit, task, goal, or type a custom label below to start immediately.</p>
    </section>`;
}

function renderPomoSettings(mode, pomo) {
    if (mode !== "pomodoro" && !pomo?.on) { return ""; }
    const p = pomo || {};
    return `<details class="tm-pomo-details">
        <summary class="tm-kicker">Pomodoro settings</summary>
        <div class="tm-pomo-grid">
            <label><span>Focus (m)</span><input type="number" min="5" max="120" value="${esc(p.focus ?? 25)}" data-xpset="focus" /></label>
            <label><span>Short (m)</span><input type="number" min="1" max="60" value="${esc(p.short ?? 5)}" data-xpset="short" /></label>
            <label><span>Long (m)</span><input type="number" min="5" max="60" value="${esc(p.long ?? 15)}" data-xpset="long" /></label>
            <label><span>Every N</span><input type="number" min="2" max="10" value="${esc(p.every ?? 4)}" data-xpset="every" /></label>
        </div>
        <label class="tm-pomo-check"><input type="checkbox"${p.bgKeep !== false ? " checked" : ""} data-xpset="bgKeep" /><span>Keep background timers running during breaks</span></label>
    </details>`;
}

function renderBackgroundsSection(backgrounds, now, formatClock, renderAdjustChips) {
    if (!backgrounds.length) { return ""; }
    const rows = backgrounds.map(bg => {
        const key = bg.key || "";
        const label = bg.target?.label || bg.id || "Background timer";
        const icon = bg.target?.icon ? `${esc(bg.target.icon)} ` : "";
        const elapsed = formatClock((now - Number(bg.at || now)) / 1000);
        const adjustHtml = renderAdjustChips ? renderAdjustChips("bg", key, bg.at) : "";
        return `<div class="tm-bg-row">
            <div class="tm-bg-top">
                <span class="tm-bg-name">${icon}${esc(label)}</span>
                <span class="tm-bg-clock" data-tkat="${Number(bg.at)}">${esc(elapsed)}</span>
            </div>
            <div class="tm-actions">
                <button type="button" class="nb" data-tm-bg-promote="${esc(key)}">Make main</button>
                <button type="button" class="nb tadj-tog" data-xadjopen="bg" data-xadjid="${esc(key)}" aria-label="Adjust minutes">±</button>
                <button type="button" class="btn-ghost" data-tm-bg-stop="${esc(key)}">Stop</button>
            </div>
            ${adjustHtml}
        </div>`;
    }).join("");

    const stopAll = backgrounds.length >= 2
        ? `<button type="button" class="btn-ghost" data-tm-bg-stop-all>Stop all</button>`
        : "";

    return `<section class="tm-section" aria-label="Concurrent background timers">
        <div class="tm-section-head">
            <span class="tm-kicker">Background timers (${backgrounds.length})</span>
            ${stopAll}
        </div>
        <div class="tm-bg-list">${rows}</div>
    </section>`;
}

function buildLogRowMeta(row, formatDate, formatTime) {
    const dateLabel = formatDate ? formatDate(row.date) : row.date;
    const startLabel = row.start ? (formatTime ? formatTime(row.start) : row.start) : "";
    const meta = [dateLabel, startLabel, defaultFormatDuration(row.secs)].filter(Boolean).join(" · ");
    const kind = row.target?.kind || "custom";
    const ref = esc(JSON.stringify({ kind, id: kind === "custom" ? null : (row.target?.id ?? null), label: String(row.target?.label || "Custom timer") }));
    const noteCount = Array.isArray(row.notes) ? row.notes.length : 0;
    const lapCount = Array.isArray(row.laps) ? row.laps.length : 0;
    const parts = [];
    if (lapCount) { parts.push(`${lapCount} ${lapCount === 1 ? "lap" : "laps"}`); }
    if (noteCount) { parts.push(`${noteCount} ${noteCount === 1 ? "note" : "notes"}`); }
    return {
        meta,
        ref,
        sideLabel: row.side === "b" ? "Background" : "Focus",
        stripeCls: row.side === "b" ? "rt-event-flex" : "rt-event-fixed",
        detail: parts.length ? `<div class="tm-log-detail">${parts.join(" · ")}</div>` : "",
    };
}

function renderLogRow(row, formatDate, formatTime) {
    const m = buildLogRowMeta(row, formatDate, formatTime);
    const delBtn = row.id ? `<button type="button" class="btn-ghost" data-tm-log-del="${esc(row.id)}" aria-label="Delete session">Delete</button>` : "";
    return `<div class="rt-block-row ${m.stripeCls}">
        <div class="rt-block-top">
            <div class="tm-picker-meta">
                <div class="row wrap"><span class="tm-log-main">${esc(row.target?.label || "Custom timer")}</span><span class="los-badge">${m.sideLabel}</span></div>
                <span class="tm-log-meta rt-cat-val">${esc(m.meta)}</span>
                ${m.detail}
            </div>
            <div class="tm-actions">
                <button type="button" class="nb" data-tm-start-main="${m.ref}">Repeat</button>
                ${delBtn}
            </div>
        </div>
    </div>`;
}

function renderLogsSection(timeLogs, todayIso, formatDate, formatTime) {
    const list = Array.isArray(timeLogs) ? timeLogs : [];
    const todayRows = todayIso ? list.filter(r => r.date === todayIso) : [];
    const mainSecs = todayRows.filter(r => r.side !== "b").reduce((a, r) => a + (Number(r.secs) || 0), 0);
    const bgSecs = todayRows.filter(r => r.side === "b").reduce((a, r) => a + (Number(r.secs) || 0), 0);
    const summaryHtml = (mainSecs > 0 || bgSecs > 0)
        ? `<div class="tm-summary-bar"><span>Today: <b>${esc(defaultFormatDuration(mainSecs))}</b> focus</span>${bgSecs > 0 ? `<span><b>${esc(defaultFormatDuration(bgSecs))}</b> background</span>` : ""}</div>`
        : "";
    const recent = list.slice(-12).reverse();
    if (!recent.length) {
        return `<section class="tm-section" aria-label="Recent non-habit sessions">
            <div class="tm-kicker">Recent sessions</div>
            <p class="meta">Task, goal, and custom timer sessions appear here. Habit timers still log directly to your habit history.</p>
        </section>`;
    }
    const rows = recent.map(row => renderLogRow(row, formatDate, formatTime)).join("");
    return `<section class="tm-section" aria-label="Recent non-habit sessions">
        <div class="tm-kicker">Recent sessions</div>
        ${summaryHtml}
        <div class="rt-block-list">${rows}</div>
    </section>`;
}

function renderOverlapSection(overlapPairs) {
    if (!Array.isArray(overlapPairs) || !overlapPairs.length) { return ""; }
    const topPairs = overlapPairs.slice(0, 6);
    const maxMin = Math.max(1, ...topPairs.map(p => Number(p.minutes) || 0));
    const rows = topPairs.map(p => {
        const mins = Math.round(Number(p.minutes) || 0);
        const pct = Math.max(4, Math.round((mins / maxMin) * 100));
        return `<div class="rt-block-row rt-event-flex">
            <div class="rt-block-top">
                <span class="tm-log-main">${esc(p.mainLabel)} + ${esc(p.bgLabel)}</span>
                <span class="rt-cat-val">${mins} min</span>
            </div>
            <div class="rt-mini-bar" role="img" aria-label="${mins} minutes overlapped"><div class="rt-seg rt-seg-flex" style="width:${pct}%"></div></div>
        </div>`;
    }).join("");
    return `<section class="tm-section" aria-label="Timer overlap insights">
        <div class="tm-kicker">Top overlaps (last 30 days)</div>
        <div class="rt-block-list">${rows}</div>
    </section>`;
}

/**
 * Render the standalone Timer workspace.
 */
export function renderTimerView(props = {}) {
    const now = Number.isFinite(props.now) ? props.now : Date.now();
    const mode = props.mode === "countdown" || props.mode === "pomodoro" ? props.mode : "stopwatch";
    const countdownMin = Number.isFinite(Number(props.countdownMin)) && Number(props.countdownMin) > 0 ? Number(props.countdownMin) : 25;
    const formatClock = props.formatClock || defaultFormatClock;
    const formatMmSs = props.formatMmSs || (ms => defaultFormatClock(Math.ceil(Math.max(0, ms) / 1000)).replace(/^0:/, ""));
    const backgrounds = Array.isArray(props.backgrounds) ? props.backgrounds : [];
    const pomo = props.pomo || {};

    const modeTabs = ["stopwatch", "countdown", "pomodoro"].map(m => {
        const label = m === "stopwatch" ? "Stopwatch" : (m === "countdown" ? "Countdown" : "Pomodoro");
        return `<button type="button" class="tm-mode-tab" data-tm-mode="${m}" aria-pressed="${String(mode === m)}">${label}</button>`;
    }).join("");
    const pomoToggle = `<button type="button" class="btn-ghost" data-xpomo>${pomo.on ? "Pomodoro: On" : "Pomodoro: Off"}</button>`;

    const hero = props.main
        ? renderMainCard(props.main, pomo, !!props.stillTiming, now, formatClock, formatMmSs, props.renderAdjustChips)
        : (pomo.brk ? renderBreakCard(pomo, now, formatMmSs) : renderIdleCard(mode, countdownMin, pomo));

    return `<div class="tm-shell">
        <div class="tm-mode-tabs" role="group" aria-label="Timer mode">${modeTabs}${pomoToggle}</div>
        ${hero}
        ${renderPomoSettings(mode, pomo)}
        ${renderBackgroundsSection(backgrounds, now, formatClock, props.renderAdjustChips)}
        ${renderTimerPicker({
            query: props.query,
            targets: props.targets,
            kindFilter: props.kindFilter,
            activeMainKey: props.activeMainKey,
            activeBgKeys: props.activeBgKeys,
        })}
        ${renderLogsSection(props.timeLogs, props.todayIso, props.formatDate, props.formatTime)}
        ${renderOverlapSection(props.overlapPairs)}
    </div>`;
}
