/* routine-actions.js: event handlers for the dedicated Daily Routine page. */
import { state } from "#domain/state.js";
import { DAY_LABELS, DEFAULT_DAYS, STARTER_PRESETS, normalizeRoutineState } from "#domain/routine.js";
import { dispatch } from "#application/dispatcher.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onSubmit, render, runBusy } from "#ui/kit/ui-kit.js";

function readDaysFromForm(form) {
    const values = [...form.querySelectorAll('input[name="days"]:checked')].map(el => Number(el.value));
    return values.length ? values.sort((a, b) => a - b) : [...DEFAULT_DAYS];
}

function setFormGroupDays(btn, csv) {
    const form = btn.closest("form");
    if (!form) { return; }
    const wanted = new Set(String(csv || "").split(",").map(Number));
    form.querySelectorAll('input[name="days"]').forEach(cb => {
        cb.checked = wanted.has(Number(cb.value));
    });
}

function showResult(res, okMsg) {
    if (res?.ok) {
        if (res.warning) {
            toast(`${okMsg} ${res.warning}`, false, { tone: "warn", duration: 5000 });
        } else if (okMsg) {
            toast(okMsg, false, { tone: "ok" });
        }
        render();
    } else if (res?.error) {
        toast(res.error, false, { tone: "err" });
    }
}

export function registerRoutineActions(rtUi) {
    onAction("data-rt-tab", el => {
        const t = el.dataset.rtTab;
        if (t === "timeline" || t === "presets" || t === "week") {
            rtUi.tab = t;
            render();
        }
    });

    onAction("data-rt-week-preview", el => {
        rtUi.selectedDay = Number(el.dataset.rtWeekPreview) || 0;
        rtUi.tab = "timeline";
        render();
    });

    onAction("data-rt-canvas-edit", el => {
        rtUi.editingBlockId = el.dataset.rtCanvasEdit || null;
        rtUi.addingBlock = false;
        rtUi.showAllBlocks = false;
        render();
        document.getElementById("rt-blocks-list-sec")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    onAction("data-rt-canvas-add", el => {
        const [start, end] = String(el.dataset.rtCanvasAdd || "").split("|");
        rtUi.draftStart = start || "09:00";
        rtUi.draftEnd = end || "10:00";
        rtUi.draftBlockDays = [rtUi.selectedDay];
        rtUi.addingBlock = true;
        rtUi.editingBlockId = null;
        render();
    });

    onAction("data-rt-day", el => {
        rtUi.selectedDay = Number(el.dataset.rtDay) || 0;
        render();
    });

    onAction("data-rt-toggle-all", () => {
        rtUi.showAllBlocks = !rtUi.showAllBlocks;
        render();
    });

    onAction("data-rt-page-add-open", () => {
        rtUi.tab = "timeline";
        rtUi.addingBlock = true;
        rtUi.editingBlockId = null;
        rtUi.draftBlockDays = rtUi.showAllBlocks ? [...DEFAULT_DAYS] : [rtUi.selectedDay];
        render();
    });

    onAction("data-rt-page-edit-open", el => {
        rtUi.editingBlockId = el.dataset.rtPageEditOpen || null;
        rtUi.addingBlock = false;
        render();
    });

    onAction("data-rt-page-cancel", () => {
        rtUi.addingBlock = false;
        rtUi.editingBlockId = null;
        render();
    });

    onAction("data-rt-blk-group", el => setFormGroupDays(el, el.dataset.rtBlkGroup));
    onAction("data-rt-preset-group", el => setFormGroupDays(el, el.dataset.rtPresetGroup));

    onSubmit("rt-page-add-form", async form => {
        await runBusy(form, async () => {
            const fd = new FormData(form);
            const res = await dispatch("routine/addBlock", {
                label: fd.get("label"),
                kind: fd.get("kind"),
                start: fd.get("start"),
                end: fd.get("end"),
                days: readDaysFromForm(form),
            });
            if (res?.ok) { rtUi.addingBlock = false; }
            showResult(res, "Routine block added.");
        });
    });

    onAction("data-rt-page-dup", async el => {
        await runBusy(el, async () => {
            const res = await dispatch("routine/duplicateBlock", { id: el.dataset.rtPageDup });
            showResult(res, "Block duplicated.");
        });
    });

    onAction("data-rt-page-del", async el => {
        await runBusy(el, async () => {
            const id = el.dataset.rtPageDel;
            const res = await dispatch("routine/removeBlock", { id });
            if (res?.ok && rtUi.editingBlockId === id) { rtUi.editingBlockId = null; }
            if (res?.ok) { toast("Block removed.", false, { tone: "warn" }); render(); }
        });
    });

    onAction("data-rt-clear-blocks", async () => {
        const ok = await confirmDialog("Remove all default routine blocks? Saved presets will be kept.", {
            title: "Clear default blocks",
            confirmLabel: "Clear all",
            tone: "danger",
        });
        if (!ok) { return; }
        const res = await dispatch("routine/clearBlocks", {});
        rtUi.editingBlockId = null;
        rtUi.addingBlock = false;
        showResult(res, "Default blocks cleared.");
    });

    onAction("data-rt-starter", async el => {
        const role = el.dataset.rtStarter;
        const meta = STARTER_PRESETS.find(p => p.id === role);
        const norm = normalizeRoutineState(state.routine);
        if (norm.blocks.length) {
            const ok = await confirmDialog(`Replace your ${norm.blocks.length} current default blocks with the "${meta?.name || role}" template?`, {
                title: "Load starter template",
                confirmLabel: "Replace blocks",
            });
            if (!ok) { return; }
        }
        await runBusy(el, async () => {
            const res = await dispatch("routine/applyPreset", { role });
            rtUi.editingBlockId = null;
            rtUi.addingBlock = false;
            showResult(res, `Loaded "${meta?.name || role}" template.`);
        });
    });

    onAction("data-rt-save-preset-open", () => {
        rtUi.savingPreset = true;
        rtUi.renamingPresetId = null;
        render();
    });

    onAction("data-rt-save-preset-cancel", () => {
        rtUi.savingPreset = false;
        render();
    });

    onSubmit("rt-save-preset-form", async form => {
        await runBusy(form, async () => {
            const fd = new FormData(form);
            const days = readDaysFromForm(form);
            const assignNow = fd.get("assignNow") === "1";
            const res = await dispatch("routine/savePreset", {
                name: fd.get("name"),
                description: fd.get("description"),
                days,
                assignDays: assignNow ? days : [],
                createNew: true,
            });
            if (res?.ok) { rtUi.savingPreset = false; }
            showResult(res, `Saved preset "${fd.get("name")}".`);
        });
    });

    onAction("data-rt-preset-load", async el => {
        await runBusy(el, async () => {
            const res = await dispatch("routine/applySavedPreset", { id: el.dataset.rtPresetLoad });
            rtUi.editingBlockId = null;
            rtUi.addingBlock = false;
            showResult(res, res?.preset ? `Loaded "${res.preset.name}".` : "Preset loaded.");
        });
    });

    onAction("data-rt-preset-update", async el => {
        const id = el.dataset.rtPresetUpdate;
        const norm = normalizeRoutineState(state.routine);
        const preset = norm.presets.find(p => p.id === id);
        if (!preset) { return; }
        const ok = await confirmDialog(`Overwrite "${preset.name}" with your current ${norm.blocks.length} default blocks?`, {
            title: "Update preset",
            confirmLabel: "Update",
        });
        if (!ok) { return; }
        await runBusy(el, async () => {
            const res = await dispatch("routine/savePreset", {
                id: preset.id,
                name: preset.name,
                description: preset.description,
                days: preset.days,
                bufferPct: norm.bufferPct,
                blocks: norm.blocks,
            });
            showResult(res, `Updated "${preset.name}".`);
        });
    });

    onAction("data-rt-preset-assign-group", async el => {
        const [presetId, csv] = String(el.dataset.rtPresetAssignGroup || "").split("|");
        const days = String(csv || "").split(",").map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6);
        await runBusy(el, async () => {
            const res = await dispatch("routine/setDayPreset", { presetId, days });
            showResult(res, "Assigned preset to default days.");
        });
    });

    onAction("data-rt-preset-rename", el => {
        rtUi.renamingPresetId = el.dataset.rtPresetRename || null;
        render();
    });

    onAction("data-rt-rename-cancel", () => {
        rtUi.renamingPresetId = null;
        render();
    });

    onAction("data-rt-preset-del", async el => {
        const id = el.dataset.rtPresetDel;
        const norm = normalizeRoutineState(state.routine);
        const preset = norm.presets.find(p => p.id === id);
        if (!preset) { return; }
        const ok = await confirmDialog(`Delete "${preset.name}"? Any days using it will fall back to your default blocks.`, {
            title: "Delete preset",
            confirmLabel: "Delete",
            tone: "danger",
        });
        if (!ok) { return; }
        await runBusy(el, async () => {
            const res = await dispatch("routine/deletePreset", { id });
            showResult(res, `Deleted "${preset.name}".`);
        });
    });

    onAction("data-rt-week-clear", async el => {
        await runBusy(el, async () => {
            const res = await dispatch("routine/setDayPreset", { presetId: null, days: [...DEFAULT_DAYS] });
            showResult(res, "Cleared all weekly preset overrides.");
        });
    });

    if (typeof document !== "undefined") {
        document.addEventListener("submit", async e => {
            const form = e.target;
            if (!(form instanceof HTMLFormElement)) { return; }
            if (form.dataset.rtPageEdit) {
                e.preventDefault();
                await runBusy(form, async () => {
                    const fd = new FormData(form);
                    const res = await dispatch("routine/updateBlock", {
                        id: form.dataset.rtPageEdit,
                        patch: {
                            label: fd.get("label"),
                            kind: fd.get("kind"),
                            start: fd.get("start"),
                            end: fd.get("end"),
                            days: readDaysFromForm(form),
                        },
                    });
                    if (res?.ok) { rtUi.editingBlockId = null; }
                    showResult(res, "Routine block updated.");
                });
                return;
            }
            if (form.dataset.rtRenamePreset) {
                e.preventDefault();
                await runBusy(form, async () => {
                    const fd = new FormData(form);
                    const res = await dispatch("routine/renamePreset", {
                        id: form.dataset.rtRenamePreset,
                        name: fd.get("name"),
                    });
                    if (res?.ok) { rtUi.renamingPresetId = null; }
                    showResult(res, "Preset renamed.");
                });
            }
        });

        document.addEventListener("input", e => {
            const el = e.target;
            if (el && el.id === "rt-page-buf") {
                const lbl = document.getElementById("rt-page-buf-label");
                if (lbl) { lbl.textContent = `Transition buffer (${el.value}% of open time kept free for transitions and rest)`; }
            }
        });

        document.addEventListener("change", async e => {
            const el = e.target;
            if (!el) { return; }
            if (el.id === "rt-page-buf") {
                await dispatch("routine/setBuffer", { bufferPct: Number(el.value) });
                toast(`Buffer set to ${el.value}%.`, false, { tone: "ok", duration: 1800 });
                render();
            } else if (el.dataset && el.dataset.rtDayPreset !== undefined) {
                const day = Number(el.dataset.rtDayPreset);
                const presetId = el.value || null;
                const res = await dispatch("routine/setDayPreset", { day, presetId });
                showResult(res, presetId ? `Updated ${DAY_LABELS[day]} schedule.` : `${DAY_LABELS[day]} set to default blocks.`);
            }
        });
    }
}
