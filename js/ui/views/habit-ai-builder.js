import { state, ui } from "#domain/state.js";
import { buildNewHabit, setSlots } from "#domain/habits.js";
import { TODAY } from "#domain/time-math.js";

import { addHabit } from "#application/habit-commands.js";
import { getAI } from "#application/ports.js";

import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { formErr, onAction, render } from "#ui/kit/ui-kit.js";

/* habit-ai-builder.js: local-AI prompt parsing and subtask breakdown state,
   preview templates, and click handlers for the Habits new/edit forms. */

export const aiBuilder = { busy: false, steps: [], parentId: null, fr: "", by: "", timer: false, bg: false, slots: [], tiny: 0 };

export function resetAiBuilder() {
    aiBuilder.fr = "";
    aiBuilder.by = "";
    aiBuilder.timer = false;
    aiBuilder.bg = false;
    aiBuilder.slots = [];
    aiBuilder.tiny = 0;
    aiBuilder.steps = [];
    aiBuilder.parentId = null;
}

export function applyAiBuilderToHabit(habit) {
    if (aiBuilder.fr) {
        habit.freq = aiBuilder.fr === "d" ? { t: "daily" } : aiBuilder.fr === "wd" ? { t: "weekdays" } : { t: "weekly", n: +aiBuilder.fr.slice(1) };
    }
    if (aiBuilder.by && habit.freq?.t !== "weekly") { habit.by = aiBuilder.by; }
    if (aiBuilder.timer && habit.type !== "group") { habit.timer = true; }
    if (aiBuilder.bg && habit.type !== "group") { habit.bg = true; }
    if (aiBuilder.tiny && habit.type === "num") { habit.tiny = aiBuilder.tiny; }
    if (aiBuilder.slots.length && habit.type !== "group") { setSlots(habit, aiBuilder.slots); }
    resetAiBuilder();
}

export function aiNewPreview() {
    const preview = !aiBuilder.parentId && aiBuilder.steps.length
        ? html`<div class="ai-subbox"><p class="note">Suggested sub-habits:</p><ul>${aiBuilder.steps.map(s => html`<li>${s}</li>`)}</ul><button type="button" class="btn-ai" data-ai-add-group="1">Add as group + ${aiBuilder.steps.length} sub-habits</button></div>`
        : "";
    const status = aiBuilder.busy === "parse" || aiBuilder.busy === "subtasks"
        ? html`<p class="note ai-status" role="status">⏳ Thinking with local AI…</p>`
        : "";
    return { preview, status };
}

export function aiEditPreview(habitId) {
    const editSub = aiBuilder.parentId === habitId && aiBuilder.steps.length
        ? html`
            <div class="ai-subbox">
                <p class="note">Suggested sub-habits:</p>
                <ul>${aiBuilder.steps.map(s => html`<li>${s}</li>`)}</ul>
                <button type="button" class="btn-ai" data-ai-add-subhabits="${habitId}">Add ${aiBuilder.steps.length} sub-habits</button>
            </div>`
        : "";
    const aiLabel = aiBuilder.busy === "edit-subtasks" && aiBuilder.parentId === habitId
        ? "⏳ Generating…"
        : "✨ Break into sub-habits (AI)";
    return { editSub, aiLabel };
}

onAction("data-ai-parse", async () => {
    const inp = document.getElementById("n");
    const raw = inp?.value.trim();
    if (!raw) { formErr("Type a habit description first, e.g. 'Read 20 pages every weekday morning'."); return; }
    formErr("");
    aiBuilder.busy = "parse";
    render();
    try {
        const parsed = await getAI().parseHabitPrompt(raw, state.cats.map(c => c.name));
        const nEl = document.getElementById("n"), tEl = document.getElementById("t"), catEl = document.getElementById("cat");
        if (nEl) { nEl.value = parsed.name; }
        if (catEl && parsed.cat) {
            const match = state.cats.find(c => c.name.toLowerCase() === parsed.cat.toLowerCase());
            if (match) { catEl.value = match.id; }
        }
        if (tEl) {
            tEl.value = parsed.type;
            tEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
        if (parsed.type === "num") {
            const uEl = document.getElementById("u"), gEl = document.getElementById("g");
            if (uEl) { uEl.value = parsed.unit; }
            if (gEl && parsed.target) { gEl.value = String(parsed.target); }
        } else if (parsed.type === "time" && parsed.target) {
            const ttEl = document.getElementById("tt");
            if (ttEl) { ttEl.value = parsed.target; }
        }
        aiBuilder.fr = parsed.fr;
        aiBuilder.by = parsed.by;
        aiBuilder.timer = parsed.timer;
        aiBuilder.bg = parsed.bg;
        aiBuilder.slots = parsed.slots;
        aiBuilder.tiny = parsed.tiny;
        toast("Pre-filled from AI! Review and click Add habit.", false, { tone: "ok" });
    } catch {
        toast("Local AI is offline or couldn't parse that. Start your local AI server on port 8080.", false, { tone: "err" });
    } finally {
        aiBuilder.busy = false;
        const nVal = document.getElementById("n")?.value;
        const catVal = document.getElementById("cat")?.value;
        const tVal = document.getElementById("t")?.value;
        const uVal = document.getElementById("u")?.value;
        const gVal = document.getElementById("g")?.value;
        const ttVal = document.getElementById("tt")?.value;
        render();
        if (nVal !== undefined && document.getElementById("n")) { document.getElementById("n").value = nVal; }
        if (catVal && document.getElementById("cat")) { document.getElementById("cat").value = catVal; }
        if (tVal && document.getElementById("t")) {
            document.getElementById("t").value = tVal;
            document.getElementById("t").dispatchEvent(new Event("change", { bubbles: true }));
        }
        if (uVal !== undefined && document.getElementById("u")) { document.getElementById("u").value = uVal; }
        if (gVal !== undefined && document.getElementById("g")) { document.getElementById("g").value = gVal; }
        if (ttVal !== undefined && document.getElementById("tt")) { document.getElementById("tt").value = ttVal; }
    }
});

onAction("data-ai-subtasks", async () => {
    const raw = document.getElementById("n")?.value.trim();
    if (!raw) { formErr("Enter a habit name first."); return; }
    formErr("");
    aiBuilder.busy = "subtasks";
    aiBuilder.parentId = null;
    render();
    try {
        aiBuilder.steps = await getAI().generateSubtasks(raw);
        if (!aiBuilder.steps.length) { toast("Couldn't generate sub-habits.", false, { tone: "warn" }); }
    } catch {
        toast("Local AI is offline. Start your local AI server on port 8080.", false, { tone: "err" });
    } finally {
        aiBuilder.busy = false;
        render();
        const nEl = document.getElementById("n");
        if (nEl && !nEl.value) { nEl.value = raw; }
    }
});

onAction("data-ai-add-group", () => {
    const name = document.getElementById("n")?.value.trim();
    const cat = document.getElementById("cat")?.value || state.cats[0].id;
    const start = document.getElementById("sd")?.value || TODAY();
    const grp = buildNewHabit({ name, type: "group", cat, start });
    if (grp.error) { formErr(grp.error); return; }
    addHabit(grp.habit);
    let added = 0;
    for (const step of aiBuilder.steps) {
        const sub = buildNewHabit({ name: step, type: "yes", cat, start });
        if (!sub.error) {
            sub.habit.parent = grp.habit.id;
            addHabit(sub.habit);
            added++;
        }
    }
    aiBuilder.steps = [];
    aiBuilder.parentId = null;
    ui.showNew = false;
    ui.editing = grp.habit.id;
    render();
    toast(`Added group "${grp.habit.name}" with ${added} sub-habits.`, false, { tone: "ok" });
});

onAction("data-ai-edit-subtasks", async el => {
    const id = el.dataset.aiEditSubtasks;
    const h = state.habits.find(x => x.id === id);
    if (!h) { return; }
    aiBuilder.busy = "edit-subtasks";
    aiBuilder.parentId = id;
    render();
    try {
        aiBuilder.steps = await getAI().generateSubtasks(h.name);
        if (!aiBuilder.steps.length) { toast("Couldn't generate sub-habits.", false, { tone: "warn" }); }
    } catch {
        toast("Local AI is offline. Start your local AI server on port 8080.", false, { tone: "err" });
    } finally {
        aiBuilder.busy = false;
        render();
    }
});

onAction("data-ai-add-subhabits", el => {
    const id = el.dataset.aiAddSubhabits;
    const h = state.habits.find(x => x.id === id);
    if (!h) { return; }
    let targetGroupId = h.type === "group" ? h.id : null;
    if (!targetGroupId) {
        const grp = buildNewHabit({ name: `${h.name} (Group)`, type: "group", cat: h.cat, start: TODAY() });
        if (grp.error) { toast(grp.error, false, { tone: "err" }); return; }
        addHabit(grp.habit);
        targetGroupId = grp.habit.id;
    }
    let added = 0;
    for (const step of aiBuilder.steps) {
        const sub = buildNewHabit({ name: step, type: "yes", cat: h.cat, start: TODAY() });
        if (!sub.error) {
            sub.habit.parent = targetGroupId;
            addHabit(sub.habit);
            added++;
        }
    }
    aiBuilder.steps = [];
    aiBuilder.parentId = null;
    render();
    toast(`Added ${added} sub-habits.`, false, { tone: "ok" });
});
