/* view-routine.js: Visual, interactive Daily Routine page with SVG balance donut,
   clickable hour-by-hour day canvas, preset mini-timelines, and 7-day weekly matrix. */
import { state } from "#domain/state.js";
import {
    BLOCK_KINDS, DAY_GROUPS, DAY_LABELS, STARTER_PRESETS,
    computeRoutineDayStats, findOverlappingRoutineBlocks, formatDayMask,
    normalizeRoutineState, resolveBlocksForDay, sortRoutineBlocks, toMinutes,
} from "#domain/routine.js";
import { formatTime, formatTimeRange, hmFmt } from "#domain/time-math.js";
import { html } from "#ui/kit/template.js";
import { registerRoutineActions } from "./routine-actions.js";

const KIND_LABELS = { fixed: "Fixed", flex: "Flexible", social: "Social", rest: "Rest", commute: "Commute" };
const DONUT_R = 52;
const DONUT_C = 2 * Math.PI * DONUT_R;
const PX_PER_HOUR = 44;

const rtUi = {
    tab: "timeline",
    selectedDay: new Date().getDay(),
    showAllBlocks: false,
    editingBlockId: null,
    addingBlock: false,
    savingPreset: false,
    renamingPresetId: null,
    draftBlockDays: [0, 1, 2, 3, 4, 5, 6],
    draftPresetDays: [1, 2, 3, 4, 5],
    draftStart: "09:00",
    draftEnd: "12:00",
};

const pad2 = n => String(n).padStart(2, "0");
const blockDurationMins = b => {
    const s = toMinutes(b.start), e = toMinutes(b.end);
    return s === null || e === null ? 0 : (e > s ? e - s : (e < s ? 1440 - s + e : 0));
};

function renderMiniBar(blocks, sleepCfg, bufferPct) {
    const stats = computeRoutineDayStats(blocks, sleepCfg, bufferPct);
    return html`<div class="rt-mini-bar" role="img" aria-label="${hmFmt(stats.busyMinutes)} busy, ${hmFmt(stats.freeMinutes)} open">
        ${stats.timeline.map(seg => html`<div class="rt-seg rt-seg-${seg.kind}" style="width:${seg.pct.toFixed(2)}%" title="${seg.label} · ${formatTimeRange(seg.start, seg.end)} (${hmFmt(seg.minutes)})"></div>`)}
    </div>`;
}

function renderBalanceDonut(stats) {
    const total = Math.max(1, stats.totalMinutes);
    let offset = 0;
    const rings = BLOCK_KINDS.map(k => {
        const mins = stats.byKind[k] || 0;
        if (!mins) { return ""; }
        const len = (mins / total) * DONUT_C;
        const dashOffset = -offset;
        offset += len;
        return html`<circle class="rt-donut-seg rt-donut-seg-${k}" cx="66" cy="66" r="${DONUT_R}" stroke-dasharray="${len.toFixed(2)} ${DONUT_C.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"/>`;
    });
    const freePct = Math.round((stats.freeMinutes / total) * 100);
    return html`<div class="rt-balance-row">
        <div class="rt-donut-wrap">
            <svg class="rt-donut" viewBox="0 0 132 132" aria-label="Day balance: ${freePct}% open">
                <circle class="rt-donut-track" cx="66" cy="66" r="${DONUT_R}"/>
                ${rings}
            </svg>
            <div class="rt-donut-center">
                <span class="rt-donut-val">${hmFmt(stats.usableMinutes)}</span>
                <span class="rt-donut-lbl">Usable free</span>
            </div>
        </div>
        <div class="rt-cat-grid">
            ${["free", ...BLOCK_KINDS].map(k => {
                const mins = k === "free" ? stats.freeMinutes : (stats.byKind[k] || 0);
                const pct = Math.round((mins / total) * 100);
                return html`<div class="rt-cat-chip">
                    <span class="rt-cat-left"><span class="rt-dot rt-seg-${k}"></span>${k === "free" ? "Open" : KIND_LABELS[k]}</span>
                    <span class="rt-cat-val">${hmFmt(mins)} · ${pct}%</span>
                </div>`;
            })}
        </div>
    </div>`;
}

function renderHourCanvas(stats, isToday, isDefaultBlocks) {
    const wakeMin = toMinutes(stats.wake) ?? 480;
    const totalMins = Math.max(60, stats.totalMinutes);
    const heightPx = Math.max(360, Math.round((totalMins / 60) * PX_PER_HOUR));
    const firstHour = Math.ceil(wakeMin / 60);
    const endMin = wakeMin + totalMins;
    const hours = [];
    for (let h = firstHour; h * 60 <= endMin; h++) {
        const pct = ((h * 60 - wakeMin) / totalMins) * 100;
        const label = formatTime(`${pad2(h % 24)}:00`);
        hours.push({ pct, label });
    }
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const showNow = isToday && nowMin >= wakeMin && nowMin <= endMin;
    const nowPct = showNow ? ((nowMin - wakeMin) / totalMins) * 100 : 0;

    return html`<div class="rt-canvas-wrap">
        <div class="rt-axis-col" style="height:${heightPx}px">
            ${hours.map(hr => html`<span class="rt-hour-label" style="top:${hr.pct.toFixed(2)}%">${hr.label}</span>`)}
        </div>
        <div class="rt-canvas" style="height:${heightPx}px" aria-label="Interactive day schedule">
            ${hours.map(hr => html`<div class="rt-hour-line" style="top:${hr.pct.toFixed(2)}%"></div>`)}
            ${showNow ? html`<div class="rt-now-line" style="top:${nowPct.toFixed(2)}%" title="Now"><span class="rt-now-dot"></span></div>` : ""}
            ${stats.timeline.map(seg => {
                const startM = toMinutes(seg.start) ?? wakeMin;
                let relStart = startM - wakeMin;
                if (relStart < -60) { relStart += 1440; }
                const topPct = Math.max(0, (relStart / totalMins) * 100);
                const hPct = Math.max(2.2, seg.pct);
                if (seg.type === "free") {
                    if (seg.minutes < 15) { return ""; }
                    return html`<button type="button" class="rt-free-slot" style="top:${topPct.toFixed(2)}%;height:${hPct.toFixed(2)}%" data-rt-canvas-add="${seg.start}|${seg.end}" title="Click to add block from ${formatTimeRange(seg.start, seg.end)}">+ Add block · ${hmFmt(seg.minutes)} free</button>`;
                }
                const isEditing = rtUi.editingBlockId === seg.id;
                const actionAttr = isDefaultBlocks ? html` data-rt-canvas-edit="${seg.id}"` : "";
                return html`<button type="button" class="rt-event rt-event-${seg.kind}${isEditing ? " is-editing" : ""}" style="top:${topPct.toFixed(2)}%;height:${hPct.toFixed(2)}%"${actionAttr} title="${seg.label} · ${formatTimeRange(seg.start, seg.end)} (${hmFmt(seg.minutes)})">
                    <span class="rt-event-title">${seg.label}</span>
                    ${seg.minutes >= 35 ? html`<span class="rt-event-meta">${formatTimeRange(seg.start, seg.end)} · ${hmFmt(seg.minutes)}</span>` : ""}
                </button>`;
            })}
        </div>
    </div>`;
}

function dayCheckboxes(prefix, selectedDays) {
    const set = new Set(selectedDays);
    return html`<div class="rt-day-chips" role="group" aria-label="Active days">
        ${DAY_LABELS.map((lbl, idx) => html`<label class="rt-day-check">
            <input type="checkbox" name="days" value="${idx}" data-${prefix}-day="${idx}"${set.has(idx) ? " checked" : ""}>
            <span>${lbl}</span>
        </label>`)}
    </div>
    <div class="rt-starter-row">
        ${DAY_GROUPS.map(g => html`<button type="button" class="btn-ghost" data-${prefix}-group="${g.days.join(",")}">${g.label}</button>`)}
    </div>`;
}

function renderBlockForm(b, isAdd) {
    const days = b?.days || rtUi.draftBlockDays;
    const startVal = b?.start || rtUi.draftStart;
    const endVal = b?.end || rtUi.draftEnd;
    return html`<form class="rt-form-stack"${isAdd ? html` id="rt-page-add-form"` : html` data-rt-page-edit="${b.id}"`}>
        <div class="row wrap">
            <input name="label" value="${b?.label || ""}" required placeholder="Block name (e.g. Deep work, Gym, Commute)" aria-label="Block name">
            <select name="kind" aria-label="Block type">${BLOCK_KINDS.map(k => html`<option value="${k}"${(b?.kind || "fixed") === k ? " selected" : ""}>${KIND_LABELS[k]}</option>`)}</select>
        </div>
        <div class="cols">
            <div><label class="note">Start</label><input name="start" type="time" value="${startVal}" required></div>
            <div><label class="note">End</label><input name="end" type="time" value="${endVal}" required></div>
        </div>
        ${dayCheckboxes("rt-blk", days)}
        <div class="rt-form-actions">
            <button type="button" class="btn-ghost" data-rt-page-cancel>Cancel</button>
            <button type="submit" class="add">${isAdd ? "Add block" : "Save changes"}</button>
        </div>
    </form>`;
}

function renderHeaderCard(norm, resolved, stats) {
    const todayDow = new Date().getDay();
    return html`<section class="los-card">
        <div class="rt-head-row">
            <div>
                <h3>${DAY_LABELS[rtUi.selectedDay]} · ${resolved.preset ? resolved.preset.name : "Default routine"}</h3>
                <p class="meta">Wake ${formatTime(stats.wake)} → Sleep ${formatTime(stats.sleep)} · ${resolved.bufferPct}% transition buffer</p>
            </div>
            <div class="row wrap">
                <button type="button" class="btn-ghost" data-view="set">Sleep schedule</button>
                <button type="button" class="btn" data-rt-page-add-open>+ Add block</button>
            </div>
        </div>
        <div class="rt-day-strip" role="tablist" aria-label="Select day of week">
            ${DAY_LABELS.map((lbl, dow) => {
                const isToday = dow === todayDow;
                const isActive = dow === rtUi.selectedDay;
                const assigned = norm.dayPresets?.[dow];
                const preset = assigned ? norm.presets.find(p => p.id === assigned) : null;
                return html`<button type="button" role="tab" aria-selected="${String(isActive)}" class="rt-day-pill${isToday ? " is-today" : ""}${isActive ? " is-active" : ""}" data-rt-day="${dow}">
                    <span>${lbl}</span>
                    <span class="rt-day-sub">${preset ? preset.name : (isToday ? "Today" : "Default")}</span>
                </button>`;
            })}
        </div>
    </section>`;
}

function renderTimelineTab(norm, sleepCfg, resolved, stats) {
    const todayDow = new Date().getDay();
    const isDefault = !resolved.preset;
    const allSorted = sortRoutineBlocks(norm.blocks);
    const filtered = rtUi.showAllBlocks
        ? allSorted
        : allSorted.filter(b => !Array.isArray(b.days) || b.days.includes(rtUi.selectedDay));

    return html`<section class="los-card">
        <div class="rt-head-row">
            <h3>Day balance</h3>
            <span class="meta">${hmFmt(stats.busyMinutes)} busy · ${hmFmt(stats.freeMinutes)} open</span>
        </div>
        ${renderBalanceDonut(stats)}
    </section>
    <section class="los-card">
        <div class="rt-head-row">
            <div>
                <h3>Interactive schedule</h3>
                <p class="meta">${isDefault ? "Tap any block to edit it, or hover/tap an open gap to add a block there." : `Showing preset "${resolved.preset.name}". Switch to Presets tab to edit or load it.`}</p>
            </div>
        </div>
        ${rtUi.addingBlock ? renderBlockForm(null, true) : ""}
        ${renderHourCanvas(stats, rtUi.selectedDay === todayDow, isDefault)}
        <div class="rt-buffer-row">
            <label class="note" for="rt-page-buf" id="rt-page-buf-label">Transition buffer (${norm.bufferPct}% of open time kept free)</label>
            <input id="rt-page-buf" type="range" min="0" max="40" step="5" value="${norm.bufferPct}">
        </div>
    </section>
    <section class="los-card" id="rt-blocks-list-sec">
        <div class="rt-head-row">
            <div>
                <h3>Default blocks</h3>
                <p class="meta">${rtUi.showAllBlocks ? `${allSorted.length} total` : `${filtered.length} of ${allSorted.length} on ${DAY_LABELS[rtUi.selectedDay]}`}</p>
            </div>
            <div class="row wrap">
                <button type="button" class="btn-ghost" data-rt-toggle-all>${rtUi.showAllBlocks ? `Filter to ${DAY_LABELS[rtUi.selectedDay]}` : "Show all days"}</button>
                ${norm.blocks.length ? html`<button type="button" class="btn-ghost" data-rt-clear-blocks>Clear all</button>` : ""}
            </div>
        </div>
        ${filtered.length
            ? html`<div class="rt-block-list">
                ${filtered.map(b => {
                    const isEditing = rtUi.editingBlockId === b.id;
                    const overlaps = findOverlappingRoutineBlocks(norm.blocks, b, b.id);
                    return html`<div class="rt-block-row rt-event-${b.kind}${isEditing ? " is-editing" : ""}">
                        <div class="rt-block-top">
                            <div>
                                <div class="row wrap"><b>${b.label}</b><span class="los-badge">${KIND_LABELS[b.kind] || b.kind}</span></div>
                                <div class="rt-block-meta">${formatTimeRange(b.start, b.end)} · ${hmFmt(blockDurationMins(b))} · ${formatDayMask(b.days)}</div>
                                ${overlaps.length ? html`<div class="meta">⚠ Overlaps with ${overlaps.map(o => o.label).join(", ")}</div>` : ""}
                            </div>
                            <div class="row">
                                ${isEditing ? "" : html`<button type="button" class="btn-ghost" data-rt-page-edit-open="${b.id}">Edit</button>`}
                                <button type="button" class="btn-ghost" data-rt-page-dup="${b.id}">Duplicate</button>
                                <button type="button" class="btn-ghost" data-rt-page-del="${b.id}" aria-label="Remove ${b.label}">Remove</button>
                            </div>
                        </div>
                        ${isEditing ? renderBlockForm(b, false) : ""}
                    </div>`;
                })}
            </div>`
            : html`<p class="hint">No blocks for ${rtUi.showAllBlocks ? "your routine" : DAY_LABELS[rtUi.selectedDay]}. Click an open slot above or pick a starter template in Presets.</p>`}
    </section>`;
}

function renderPresetsTab(norm, sleepCfg) {
    return html`<section class="los-card">
        <div class="rt-head-row">
            <div>
                <h3>Saved presets</h3>
                <p class="meta">Visual day previews for weekdays, weekends, WFH, or recovery days.</p>
            </div>
            ${rtUi.savingPreset ? "" : html`<button type="button" class="btn" data-rt-save-preset-open${norm.blocks.length ? "" : " disabled"}>+ Save current as preset</button>`}
        </div>
        ${rtUi.savingPreset
            ? html`<form id="rt-save-preset-form" class="rt-form-stack">
                <div class="row wrap">
                    <input name="name" required placeholder="Preset name (e.g. Office Day, Weekend)" aria-label="Preset name">
                    <input name="description" placeholder="Short note (optional)" aria-label="Preset description">
                </div>
                ${dayCheckboxes("rt-preset", rtUi.draftPresetDays)}
                <label class="rt-day-check"><input type="checkbox" name="assignNow" value="1" checked><span>Assign to these days right away</span></label>
                <div class="rt-form-actions">
                    <button type="button" class="btn-ghost" data-rt-save-preset-cancel>Cancel</button>
                    <button type="submit" class="add">Save preset (${norm.blocks.length} blocks)</button>
                </div>
            </form>`
            : ""}
        ${norm.presets.length
            ? html`<div class="rt-preset-grid">
                ${norm.presets.map(p => {
                    const isActive = p.id === norm.activePresetId;
                    const assignedDays = Object.entries(norm.dayPresets || {}).filter(([, id]) => id === p.id).map(([d]) => Number(d));
                    const isRenaming = rtUi.renamingPresetId === p.id;
                    return html`<div class="rt-preset-card${isActive ? " is-active" : ""}">
                        <div class="rt-preset-head">
                            <div><b>${p.name}</b>${p.description ? html`<div class="meta">${p.description}</div>` : ""}</div>
                            ${isActive ? html`<span class="los-badge los-badge-active">Loaded</span>` : ""}
                        </div>
                        ${renderMiniBar(p.blocks, sleepCfg, p.bufferPct)}
                        <div class="meta">${p.blocks.length} blocks · ${p.bufferPct}% buf · ${assignedDays.length ? `Assigned: ${formatDayMask(assignedDays)}` : `Default: ${formatDayMask(p.days)}`}</div>
                        ${isRenaming
                            ? html`<form class="rt-form-stack" data-rt-rename-preset="${p.id}">
                                <input name="name" value="${p.name}" required aria-label="New preset name">
                                <div class="rt-form-actions">
                                    <button type="button" class="btn-ghost" data-rt-rename-cancel>Cancel</button>
                                    <button type="submit" class="btn">Save</button>
                                </div>
                            </form>`
                            : html`<div class="rt-preset-actions">
                                <button type="button" class="btn" data-rt-preset-load="${p.id}">Load</button>
                                <button type="button" class="btn-ghost" data-rt-preset-assign-group="${p.id}|${p.days.join(",")}">Assign days</button>
                                <button type="button" class="btn-ghost" data-rt-preset-update="${p.id}"${norm.blocks.length ? "" : " disabled"}>Update</button>
                                <button type="button" class="btn-ghost" data-rt-preset-rename="${p.id}">Rename</button>
                                <button type="button" class="btn-ghost" data-rt-preset-del="${p.id}">Delete</button>
                            </div>`}
                    </div>`;
                })}
            </div>`
            : html`<p class="hint">No saved presets yet. Click “Save current as preset” once your blocks are set.</p>`}
    </section>
    <section class="los-card">
        <div class="rt-head-row">
            <div>
                <h3>Starter templates</h3>
                <p class="meta">Preview a ready-made day layout and load it in one tap.</p>
            </div>
        </div>
        <div class="rt-preset-grid">
            ${STARTER_PRESETS.map(p => html`<div class="rt-preset-card">
                <div class="rt-preset-head">
                    <div><b>${p.name}</b><div class="meta">${p.description}</div></div>
                </div>
                ${renderMiniBar(p.blocks, sleepCfg, p.bufferPct)}
                <div class="meta">${p.blocks.length} blocks · ${formatDayMask(p.days)}</div>
                <div class="rt-preset-actions">
                    <button type="button" class="btn" data-rt-starter="${p.id}">Use template</button>
                </div>
            </div>`)}
        </div>
    </section>`;
}

function renderWeekTab(norm, sleepCfg) {
    const todayDow = new Date().getDay();
    return html`<section class="los-card">
        <div class="rt-head-row">
            <div>
                <h3>Weekly matrix</h3>
                <p class="meta">See all 7 days side by side and assign presets for weekdays, weekends, or single days.</p>
            </div>
            ${Object.keys(norm.dayPresets || {}).length ? html`<button type="button" class="btn-ghost" data-rt-week-clear>Reset all to default</button>` : ""}
        </div>
        <div class="rt-week-grid">
            ${DAY_LABELS.map((lbl, dow) => {
                const res = resolveBlocksForDay(norm, dow);
                const stats = computeRoutineDayStats(res.blocks, sleepCfg, res.bufferPct);
                const assigned = norm.dayPresets?.[dow] || "";
                return html`<div class="rt-week-cell${dow === todayDow ? " is-today" : ""}">
                    <div class="rt-head-row">
                        <b>${lbl}${dow === todayDow ? " •" : ""}</b>
                        <button type="button" class="btn-ghost" data-rt-week-preview="${dow}">Open</button>
                    </div>
                    ${renderMiniBar(res.blocks, sleepCfg, res.bufferPct)}
                    <div class="meta">${hmFmt(stats.busyMinutes)} busy · ${hmFmt(stats.usableMinutes)} usable</div>
                    <select data-rt-day-preset="${dow}" aria-label="Preset for ${lbl}"${norm.presets.length ? "" : " disabled"}>
                        <option value=""${!assigned ? " selected" : ""}>Default blocks</option>
                        ${norm.presets.map(p => html`<option value="${p.id}"${assigned === p.id ? " selected" : ""}>${p.name}</option>`)}
                    </select>
                </div>`;
            })}
        </div>
    </section>`;
}

export function routineView() {
    const norm = normalizeRoutineState(state.routine);
    const sleepCfg = state.settings?.sleep || {};
    const resolved = resolveBlocksForDay(norm, rtUi.selectedDay);
    const stats = computeRoutineDayStats(resolved.blocks, sleepCfg, resolved.bufferPct);

    return html`<div class="rt-page">
        ${renderHeaderCard(norm, resolved, stats)}
        <div class="rt-tabs" role="tablist" aria-label="Routine view mode">
            <button type="button" role="tab" aria-selected="${String(rtUi.tab === "timeline")}" class="rt-tab${rtUi.tab === "timeline" ? " is-active" : ""}" data-rt-tab="timeline">Timeline</button>
            <button type="button" role="tab" aria-selected="${String(rtUi.tab === "presets")}" class="rt-tab${rtUi.tab === "presets" ? " is-active" : ""}" data-rt-tab="presets">Presets (${norm.presets.length})</button>
            <button type="button" role="tab" aria-selected="${String(rtUi.tab === "week")}" class="rt-tab${rtUi.tab === "week" ? " is-active" : ""}" data-rt-tab="week">Week</button>
        </div>
        ${rtUi.tab === "presets"
            ? renderPresetsTab(norm, sleepCfg)
            : rtUi.tab === "week"
                ? renderWeekTab(norm, sleepCfg)
                : renderTimelineTab(norm, sleepCfg, resolved, stats)}
    </div>`;
}

registerRoutineActions(rtUi);
