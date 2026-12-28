import { ui } from "#domain/state.js";
import { setGoalStatus, deleteGoal, addObjective, editObjective, toggleObjectiveDone, setObjectiveProgress, deleteObjective } from "#application/goals-commands.js";

import { burstConfetti, pulseConfirm } from "#ui/kit/celebrate.js";
import { onAction, onChange, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { destroy } from "./actions.js";
import { openPlanCreator, openPlanEditor } from "./views/plan-creator.js";
import { openPlanDetail } from "./views/view-plan.js";

/* goals.js: everything the Goals screen changes. Goals hold objectives; objectives are measured by check, count or amount.
   Each action is registered with the shared action table (ui-kit.js), so this file is the single place for goal behaviour. */
/* ---- goals */
onAction("data-xgnew", () => {
    openPlanCreator({
        kind: "goal",
        step: 2,
        onCreated: res => {
            if (res?.item?.id) {
                openPlanDetail("goals", res.item.id);
                ui.gOpen = res.item.id;
                ui.gObjNew = res.item.id;
            }
        },
    });
});
onAction("data-xgopen", el => {
    ui.gOpen = ui.gOpen === el.dataset.xgopen ? null : el.dataset.xgopen;
    ui.gEdit = null;
    ui.gObjNew = null;
    ui.gObjEdit = null;
    ui.gArm = null;
    render();
});
onAction("data-xgedit", el => {
    const id = el.dataset.xgedit;
    if (!id) { return; }
    openPlanEditor({ kind: "goal", id });
});
/* data-xgstat holds the new status, data-xg the goal id */
onAction("data-xgstat", el => {
    const next = el.dataset.xgstat;
    setGoalStatus(el.dataset.xg, next);
    if (next === "done") {
        burstConfetti(el, { intensity: "milestone" });
        toast("Goal completed!", false, { tone: "ok" });
    } else if (next === "paused") {
        toast("Goal paused.");
    } else {
        toast("Goal resumed.", false, { tone: "ok" });
    }
});
/* two taps: the first arms the delete, the second deletes */
onAction("data-xgdel", el => {
    const id = el.dataset.xgdel;
    if (ui.gArm !== "g" + id) {
        ui.gArm = "g" + id;
        render();
        return;
    }
    ui.gArm = null;
    destroy(() => {
        const res = deleteGoal(id);
        if (res.ok && ui.gOpen === id)
            {ui.gOpen = null;}
    }, "Goal deleted.");
});
/* ---- objectives */
onAction("data-xonew", el => {
    ui.gObjNew = ui.gObjNew === el.dataset.xonew ? null : el.dataset.xonew;
    render();
});
onAction("data-xosave", el => {
    const res = addObjective(el.dataset.xosave, {
        name: document.getElementById("xo-name").value,
        mode: document.getElementById("xo-mode").value,
        target: document.getElementById("xo-target").value,
        unit: document.getElementById("xo-unit").value,
        due: document.getElementById("xo-due").value,
    });
    if (!res.ok) {
        if (res.error)
            {toast(res.error);}
        return;
    }
    ui.gObjNew = null;
    render();
    toast("Objective added.", false, { tone: "ok" });
});
onAction("data-xoedit", el => {
    ui.gObjEdit = ui.gObjEdit === el.dataset.xoedit ? null : el.dataset.xoedit;
    render();
});
onAction("data-xoeditsave", el => {
    const res = editObjective(el.dataset.xoeditsave, {
        name: document.getElementById("xoe-name").value,
        mode: document.getElementById("xoe-mode").value,
        target: document.getElementById("xoe-target").value,
        unit: document.getElementById("xoe-unit").value,
        due: document.getElementById("xoe-due").value,
    });
    if (!res.ok) {
        if (res.error)
            {toast(res.error);}
        return;
    }
    ui.gObjEdit = null;
    render();
    toast("Objective updated.", false, { tone: "ok" });
});
onAction("data-xocheck", el => {
    const wasDone = el.getAttribute("aria-pressed") === "true" || el.classList.contains("on") || /undo/i.test(el.textContent || "");
    toggleObjectiveDone(el.dataset.xocheck);
    if (!wasDone) {
        burstConfetti(el, { intensity: "normal" });
        pulseConfirm(el);
        toast("Objective completed!", false, { tone: "ok" });
    } else {
        toast("Marked not done.");
    }
});
onAction("data-xodel", el => {
    const id = el.dataset.xodel;
    if (ui.gArm !== "o" + id) {
        ui.gArm = "o" + id;
        render();
        return;
    }
    ui.gArm = null;
    destroy(() => {
        deleteObjective(id);
    }, "Objective deleted.");
});
/* progress for a counted objective */
onChange("data-xcur", el => {
    setObjectiveProgress(el.dataset.xcur, el.value);
    pulseConfirm(el);
    toast("Progress saved.", false, { tone: "ok", duration: 2000 });
});
