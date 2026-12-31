import { state } from "#domain/state.js";
import { BLOCK_KINDS, computeRoutineDayStats, normalizeRoutineState, resolveBlocksForDay } from "#domain/routine.js";
import { formatTimeRange, hmFmt } from "#domain/time-math.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, openSec, render, runBusy } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* routine-card.js: Settings editor for daily routine blocks and Home setup/suggestions card.
   Uses view-first rows so edit forms only open when the user chooses to edit a block. */

const KIND_LABELS = {
    fixed: "Fixed",
    flex: "Flexible",
    social: "Social",
    rest: "Rest",
    commute: "Commute",
};

const fmtRange = (start, end) => formatTimeRange(start, end);

let editingBlockId = null;
let addingBlock = false;

function routineEditForm(b) {
    return html`<form class="routine-edit-form" data-routine-edit="${b.id}" style="margin-top:8px">
        <div class="row wrap">
            <input name="label" value="${b.label}" required aria-label="Block name">
            <select name="kind" aria-label="Block type">${BLOCK_KINDS.map(k => html`<option value="${k}"${b.kind === k ? " selected" : ""}>${KIND_LABELS[k] || k}</option>`)}</select>
        </div>
        <div class="cols" style="margin-top:6px">
            <div><label class="note">Start</label><input name="start" type="time" value="${b.start}" required></div>
            <div><label class="note">End</label><input name="end" type="time" value="${b.end}" required></div>
        </div>
        <div class="row wrap" style="margin-top:10px;gap:8px;justify-content:flex-end">
            <button type="button" class="nb" data-routine-cancel-edit>Cancel</button>
            <button type="submit" class="btn primary">Save</button>
        </div>
    </form>`;
}

function routineBlockRow(b) {
    const isEditing = editingBlockId === b.id;
    return html`<div class="gcard routine-row" style="margin-bottom:8px;${isEditing ? "border-color:var(--moss)" : ""}">
        <div class="row wrap" style="justify-content:space-between;align-items:center;gap:8px">
            <div style="min-width:0;flex:1">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                    <b>${b.label}</b>
                    <span class="los-badge">${KIND_LABELS[b.kind] || b.kind}</span>
                </div>
                <div class="meta" style="margin-top:2px">${fmtRange(b.start, b.end)}</div>
            </div>
            <div class="row" style="gap:6px;flex-shrink:0">
                ${isEditing
                    ? ""
                    : html`<button type="button" class="nb" data-routine-start-edit="${b.id}" aria-label="Edit ${b.label}">Edit</button>`}
                <button type="button" class="nb" data-routine-del="${b.id}" aria-label="Remove ${b.label}">Remove</button>
            </div>
        </div>
        ${isEditing ? routineEditForm(b) : ""}
    </div>`;
}

function routineAddForm(showCancel) {
    return html`<form id="routine-add-form" class="gcard reflection-form" style="margin-top:8px">
        <div class="row wrap">
            <input name="label" required placeholder="Block name (e.g. School, Hangout)" aria-label="Block name">
            <select name="kind" aria-label="Block type">${BLOCK_KINDS.map(k => html`<option value="${k}">${KIND_LABELS[k] || k}</option>`)}</select>
        </div>
        <div class="cols">
            <div><label class="note" for="rt-start">Start</label><input id="rt-start" name="start" type="time" value="08:00" required></div>
            <div><label class="note" for="rt-end">End</label><input id="rt-end" name="end" type="time" value="14:00" required></div>
        </div>
        <div class="row wrap" style="gap:8px;justify-content:flex-end">
            ${showCancel ? html`<button type="button" class="nb" data-routine-cancel-add>Cancel</button>` : ""}
            <button type="submit" class="btn primary">Add block</button>
        </div>
    </form>`;
}

export function routineSettingsCard() {
    const r = normalizeRoutineState(state.routine);
    const hasBlocks = r.blocks.length > 0;
    const showAddForm = !hasBlocks || addingBlock;
    return html`
        <p class="note">Add the times you're usually busy (school, classes, work, commute, or hangout). The scheduler uses your wake/bedtime plus these blocks to find open time.</p>
        <div class="row wrap" style="margin-bottom:10px;align-items:center;gap:6px">
            <span class="meta">Load preset:</span>
            <button type="button" class="nb" data-routine-preset="school">School</button>
            <button type="button" class="nb" data-routine-preset="uni">College / Uni</button>
            <button type="button" class="nb" data-routine-preset="work">Work</button>
        </div>
        ${hasBlocks
            ? r.blocks.map(routineBlockRow)
            : html`<p class="hint">No routine blocks yet. Pick a preset or add one below.</p>`}
        ${showAddForm
            ? routineAddForm(hasBlocks)
            : html`<div style="margin-top:8px"><button type="button" class="btn" data-routine-start-add>+ Add block</button></div>`}
        <div style="margin-top:12px">
            <label class="note" for="rt-buf" id="rt-buf-label">Transition buffer (${r.bufferPct}% of open time kept free)</label>
            <input id="rt-buf" type="range" min="0" max="40" step="5" value="${r.bufferPct}">
        </div>
    `;
}

export function routineHomeCard(los) {
    const r = normalizeRoutineState(state.routine);
    if (!r.blocks.length && !r.setupDismissed) {
        return html`<section class="los-card" aria-label="Set up your daily routine">
            <div class="los-card-head">
                <div>
                    <h3>Set your daily routine</h3>
                    <p class="muted">Pick a starting preset to see default times, then adjust them to match your day.</p>
                </div>
                <button type="button" class="nb" data-routine-dismiss aria-label="Dismiss routine prompt">Dismiss</button>
            </div>
            <div class="row wrap">
                <button type="button" class="btn" data-routine-preset="school">School preset</button>
                <button type="button" class="btn" data-routine-preset="uni">College preset</button>
                <button type="button" class="btn" data-routine-preset="work">Work preset</button>
                <button type="button" class="nb" data-view="routine">Open Daily Routine</button>
            </div>
        </section>`;
    }
    if (!r.blocks.length) { return ""; }

    const all = Array.isArray(los?.routineSuggestions) ? los.routineSuggestions : [];
    const habits = all.filter(i => i.kind !== "task");
    const tasks = all.filter(i => i.kind === "task");
    const items = tasks.length
        ? [...tasks.slice(0, 2), ...habits.slice(0, Math.max(0, 4 - Math.min(2, tasks.length)))]
        : habits.slice(0, 4);
    const resolved = resolveBlocksForDay(r, new Date().getDay());
    const stats = computeRoutineDayStats(resolved.blocks, state.settings?.sleep || {}, resolved.bufferPct);
    const miniBar = html`<div class="rt-mini-bar" role="img" aria-label="${hmFmt(stats.busyMinutes)} busy, ${hmFmt(stats.freeMinutes)} open">${stats.timeline.map(seg => html`<div class="rt-seg rt-seg-${seg.kind}" style="width:${seg.pct.toFixed(2)}%" title="${seg.label} · ${fmtRange(seg.start, seg.end)} (${hmFmt(seg.minutes)})"></div>`)}</div><div class="rt-timeline-axis"><span>${hmFmt(stats.busyMinutes)} busy</span><span>${hmFmt(stats.usableMinutes)} usable</span></div>`;
    return html`<section class="los-card" aria-label="Your daily routine">
        <div class="los-card-head">
            <div>
                <h3>${items.length ? "Suggested for today" : "Your routine"}</h3>
                <p class="muted">${items.length ? "Draft slots based on your routine blocks." : "Default times loaded — adjust any block below or on the Daily Routine page."}</p>
            </div>
            <button type="button" class="nb" data-view="routine">Edit routine</button>
        </div>
        ${miniBar}
        ${items.length
            ? html`<div class="rt-block-list">${items.map(item => {
                const slotText = item.slot ? fmtRange(item.slot.start, item.slot.end) : "No open slot";
                const reason = item.slot && item.reason === `Fits open ${slotText} block.` ? "Fits an open block." : item.reason;
                const isTask = item.kind === "task";
                const kindTag = isTask ? html` <span class="los-badge">Task</span>` : "";
                return html`
                <div class="rt-block-row ${isTask ? "rt-event-flex" : "rt-event-fixed"}">
                    <div class="rt-block-top">
                        <span><b>${item.name}</b>${kindTag}</span>
                        <span class="rt-cat-val">${slotText}</span>
                    </div>
                    <div class="rt-block-meta">${reason}</div>
                </div>`;
            })}</div>`
            : r.blocks.map(b => html`<form class="routine-edit-form" data-routine-edit="${b.id}" style="margin-bottom:6px">
                <div class="row wrap" style="align-items:center;gap:6px">
                    <span style="min-width:96px"><b>${b.label}</b></span>
                    <input name="start" type="time" value="${b.start}" aria-label="${b.label} start time" required>
                    <span class="meta">to</span>
                    <input name="end" type="time" value="${b.end}" aria-label="${b.label} end time" required>
                    <input type="hidden" name="label" value="${b.label}">
                    <input type="hidden" name="kind" value="${b.kind}">
                    <button type="submit" class="nb">Save</button>
                </div>
            </form>`)}
    </section>`;
}

if (typeof document !== "undefined") {
    document.addEventListener("submit", async e => {
        const form = e.target;
        if (!(form instanceof HTMLFormElement) || !form.dataset.routineEdit) { return; }
        e.preventDefault();
        await runBusy(form, async () => {
            const fd = new FormData(form);
            const res = await dispatch("routine/updateBlock", {
                id: form.dataset.routineEdit,
                patch: {
                    label: fd.get("label"),
                    kind: fd.get("kind"),
                    start: fd.get("start"),
                    end: fd.get("end"),
                },
            });
            if (res?.ok) {
                editingBlockId = null;
                if (res.warning) {
                    toast(`Routine block updated. ${res.warning}`, false, { tone: "warn", duration: 5000 });
                } else {
                    toast("Routine block updated.", false, { tone: "ok" });
                }
                render();
            } else if (res?.error) {
                toast(res.error, false, { tone: "err" });
            }
        });
    });
    document.addEventListener("input", e => {
        const el = e.target;
        if (el && el.id === "rt-buf") {
            const lbl = document.getElementById("rt-buf-label");
            if (lbl) { lbl.textContent = `Transition buffer (${el.value}% of open time kept free)`; }
        }
    });
    document.addEventListener("change", async e => {
        const el = e.target;
        if (el && el.id === "rt-buf") {
            await dispatch("routine/setBuffer", { bufferPct: Number(el.value) });
            toast(`Buffer set to ${el.value}%.`, false, { tone: "ok", duration: 1800 });
            render();
        }
    });
}

onSubmit("routine-add-form", async form => {
    await runBusy(form, async () => {
        const fd = new FormData(form);
        const res = await dispatch("routine/addBlock", {
            label: fd.get("label"),
            kind: fd.get("kind"),
            start: fd.get("start"),
            end: fd.get("end"),
        });
        if (res?.ok) {
            addingBlock = false;
            if (res.warning) {
                toast(`Routine block added. ${res.warning}`, false, { tone: "warn", duration: 5000 });
            } else {
                toast("Routine block added.", false, { tone: "ok" });
            }
            form.reset();
            render();
        } else if (res?.error) {
            toast(res.error, false, { tone: "err" });
        }
    });
});

onAction("data-routine-start-edit", el => {
    editingBlockId = el.dataset.routineStartEdit;
    addingBlock = false;
    render();
});

onAction("data-routine-cancel-edit", () => {
    editingBlockId = null;
    render();
});

onAction("data-routine-start-add", () => {
    addingBlock = true;
    editingBlockId = null;
    render();
});

onAction("data-routine-cancel-add", () => {
    addingBlock = false;
    render();
});

onAction("data-routine-del", async el => {
    await runBusy(el, async () => {
        const id = el.dataset.routineDel;
        const res = await dispatch("routine/removeBlock", { id });
        if (res?.ok) {
            if (editingBlockId === id) { editingBlockId = null; }
            toast("Block removed.", false, { tone: "warn" });
            render();
        }
    });
});

onAction("data-routine-preset", async el => {
    await runBusy(el, async () => {
        const role = el.dataset.routinePreset;
        const res = await dispatch("routine/applyPreset", { role });
        if (res?.ok) {
            editingBlockId = null;
            addingBlock = false;
            openSec.routine = true;
            toast("Default routine loaded. Click Edit on any block to adjust it.", false, { tone: "ok" });
            render();
        }
    });
});

onAction("data-routine-dismiss", async el => {
    await runBusy(el, async () => {
        await dispatch("routine/dismissSetup", { dismissed: true });
        toast("Routine prompt dismissed.", false, { duration: 1800 });
        render();
    });
});

onAction("data-routine-open-set", () => {
    openSec.routine = true;
});
