import { state } from "#domain/state.js";
import { BLOCK_KINDS, normalizeRoutineState } from "#domain/routine.js";
import { formatTimeRange } from "#domain/time-math.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, openSec, render, runBusy } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* routine-card.js: Settings editor for daily routine blocks and Home setup/suggestions card.
   Uses data-view="set" to open Settings and formatTime() to respect 12h/24h preference. */

const KIND_LABELS = {
    fixed: "Fixed",
    flex: "Flexible",
    social: "Social",
    rest: "Rest",
    commute: "Commute",
};

const fmtRange = (start, end) => formatTimeRange(start, end);

function editableBlockRow(b) {
    return html`<div class="gcard routine-row">
        <div class="row wrap" style="justify-content:space-between;align-items:center;margin-bottom:6px">
            <span><b>${b.label}</b> · ${fmtRange(b.start, b.end)} <span class="meta">(${KIND_LABELS[b.kind] || b.kind})</span></span>
            <button type="button" class="nb" data-routine-del="${b.id}" aria-label="Remove ${b.label}">Remove</button>
        </div>
        <form class="routine-edit-form" data-routine-edit="${b.id}">
            <div class="row wrap">
                <input name="label" value="${b.label}" required aria-label="Block name">
                <select name="kind" aria-label="Block type">${BLOCK_KINDS.map(k => html`<option value="${k}"${b.kind === k ? " selected" : ""}>${KIND_LABELS[k] || k}</option>`)}</select>
            </div>
            <div class="cols" style="margin-top:4px">
                <div><label class="note">Start</label><input name="start" type="time" value="${b.start}" required></div>
                <div><label class="note">End</label><input name="end" type="time" value="${b.end}" required></div>
            </div>
            <button type="submit" class="nb" style="margin-top:6px">Update time</button>
        </form>
    </div>`;
}

export function routineSettingsCard() {
    const r = normalizeRoutineState(state.routine);
    return html`
        <p class="note">Add the times you're usually busy (school, classes, work, commute, or hangout). The scheduler uses your wake/bedtime plus these blocks to find open time.</p>
        <div class="row wrap" style="margin-bottom:8px">
            <span class="meta">Load default preset:</span>
            <button type="button" class="nb" data-routine-preset="school">School</button>
            <button type="button" class="nb" data-routine-preset="uni">College / Uni</button>
            <button type="button" class="nb" data-routine-preset="work">Work</button>
        </div>
        ${r.blocks.length
            ? r.blocks.map(editableBlockRow)
            : html`<p class="hint">No routine blocks yet. Pick a preset or add one below.</p>`}
        <form id="routine-add-form" class="reflection-form" style="margin-top:8px">
            <div class="row wrap">
                <input name="label" required placeholder="Block name (e.g. School, Hangout)" aria-label="Block name">
                <select name="kind" aria-label="Block type">${BLOCK_KINDS.map(k => html`<option value="${k}">${KIND_LABELS[k] || k}</option>`)}</select>
            </div>
            <div class="cols">
                <div><label class="note" for="rt-start">Start</label><input id="rt-start" name="start" type="time" value="08:00" required></div>
                <div><label class="note" for="rt-end">End</label><input id="rt-end" name="end" type="time" value="14:00" required></div>
            </div>
            <button type="submit" class="btn">Add block</button>
        </form>
        <div style="margin-top:10px">
            <label class="note" for="rt-buf">Transition buffer (${r.bufferPct}% of open time kept free)</label>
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
                <button type="button" class="nb" data-view="set" data-routine-open-set>Customize in Settings</button>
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
    return html`<section class="los-card" aria-label="Your daily routine">
        <div class="los-card-head">
            <div>
                <h3>${items.length ? "Suggested for today" : "Your routine"}</h3>
                <p class="muted">${items.length ? "Draft slots based on your routine blocks." : "Default times loaded — adjust any block below or in Settings."}</p>
            </div>
            <button type="button" class="nb" data-view="set" data-routine-open-set>Edit routine</button>
        </div>
        ${items.length
            ? html`<ul class="nl">${items.map(item => {
                const slotText = item.slot ? fmtRange(item.slot.start, item.slot.end) : "No open slot";
                const reason = item.slot && item.reason === `Fits open ${slotText} block.` ? "Fits an open block." : item.reason;
                const kindTag = item.kind === "task" ? html` <span class="los-badge">Task</span>` : "";
                return html`<li><b>${item.name}</b>${kindTag} · ${slotText} <span class="meta">— ${reason}</span></li>`;
            })}</ul>`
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
            if (res?.ok) { toast("Routine time updated.", false, { tone: "ok" }); render(); }
            else if (res?.error) { toast(res.error, false, { tone: "err" }); }
        });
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
        if (res?.ok) { toast("Routine block added.", false, { tone: "ok" }); form.reset(); render(); }
        else if (res?.error) { toast(res.error, false, { tone: "err" }); }
    });
});

onAction("data-routine-del", async el => {
    await runBusy(el, async () => {
        const res = await dispatch("routine/removeBlock", { id: el.dataset.routineDel });
        if (res?.ok) { toast("Block removed.", false, { tone: "warn" }); render(); }
    });
});

onAction("data-routine-preset", async el => {
    await runBusy(el, async () => {
        const role = el.dataset.routinePreset;
        const res = await dispatch("routine/applyPreset", { role });
        if (res?.ok) {
            openSec.routine = true;
            toast("Default routine loaded. You can adjust the times below.", false, { tone: "ok" });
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
