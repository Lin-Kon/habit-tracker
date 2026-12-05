import { onAction, onChange, render } from "./ui-kit.js";
import { state, ui } from "./state.js";
import { toast } from "./toast.js";
import { findObj, gid, gl } from "./goals-logic.js";
import { TODAY } from "./core.js";
import { commit } from "./commit.js";
import { destroy } from "./actions.js";

/* goals.js: everything the Goals screen changes. Goals hold objectives; objectives are measured by check, count or amount.
   Each action is registered with the shared action table (ui-kit.js), so this file is the single place for goal behaviour. */
/* ---- goals */
onAction("data-xgnew", () => { ui.gNew = !ui.gNew; render(); });
onAction("data-xgsave", () => {
    const name = document.getElementById("xg-name").value.trim();
    if (!name) {
        toast("Enter a name for the goal.");
        return;
    }
    const goal = {
        id: gid(), name,
        desc: document.getElementById("xg-desc").value.trim(),
        due: document.getElementById("xg-due").value || "",
        status: "active", created: TODAY(), obj: [],
    };
    gl().push(goal);
    ui.gOpen = goal.id;
    ui.gNew = false;
    ui.gObjNew = goal.id;
    commit();
    toast("Goal added. Now add an objective you can measure.");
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
    ui.gEdit = ui.gEdit === el.dataset.xgedit ? null : el.dataset.xgedit;
    render();
});
onAction("data-xgeditsave", el => {
    const goal = gl().find(x => x.id === el.dataset.xgeditsave);
    if (!goal)
        return;
    const name = document.getElementById("xge-name").value.trim();
    if (!name) {
        toast("Enter a name for the goal.");
        return;
    }
    goal.name = name;
    goal.desc = document.getElementById("xge-desc").value.trim();
    goal.due = document.getElementById("xge-due").value || "";
    ui.gEdit = null;
    commit();
    toast("Goal updated.");
});
/* data-xgstat holds the new status, data-xg the goal id */
onAction("data-xgstat", el => {
    const goal = gl().find(x => x.id === el.dataset.xg);
    if (goal) {
        goal.status = el.dataset.xgstat;
        commit();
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
    const goal = gl().find(x => x.id === id);
    if (!goal)
        return;
    destroy(() => {
        const ids = goal.obj.map(o => o.id);
        state.habits.forEach(h => { if (ids.includes(h.obj))
            delete h.obj; });
        state.settings.goals = gl().filter(x => x !== goal);
        if (ui.gOpen === goal.id)
            ui.gOpen = null;
    }, "Goal deleted.");
});
/* ---- objectives */
onAction("data-xonew", el => {
    ui.gObjNew = ui.gObjNew === el.dataset.xonew ? null : el.dataset.xonew;
    render();
});
onAction("data-xosave", el => {
    const goal = gl().find(x => x.id === el.dataset.xosave);
    if (!goal)
        return;
    const name = document.getElementById("xo-name").value.trim();
    const mode = document.getElementById("xo-mode").value;
    const target = parseFloat(document.getElementById("xo-target").value);
    if (!name) {
        toast("Enter a name for the objective.");
        return;
    }
    if (mode !== "check" && !(target > 0)) {
        toast("Enter a target above 0.");
        return;
    }
    const objective = { id: gid(), name, mode, created: TODAY(), due: document.getElementById("xo-due").value || "" };
    if (mode !== "check")
        objective.target = target;
    if (mode === "num" || mode === "time")
        objective.unit = document.getElementById("xo-unit").value.trim();
    if (mode === "num")
        objective.cur = 0;
    goal.obj.push(objective);
    ui.gObjNew = null;
    commit();
});
onAction("data-xoedit", el => {
    ui.gObjEdit = ui.gObjEdit === el.dataset.xoedit ? null : el.dataset.xoedit;
    render();
});
onAction("data-xoeditsave", el => {
    const found = findObj(el.dataset.xoeditsave);
    if (!found)
        return;
    const name = document.getElementById("xoe-name").value.trim();
    const mode = document.getElementById("xoe-mode").value;
    const target = parseFloat(document.getElementById("xoe-target").value);
    if (!name) {
        toast("Enter a name for the objective.");
        return;
    }
    if (mode !== "check" && !(target > 0)) {
        toast("Enter a target above 0.");
        return;
    }
    const { o } = found;
    o.name = name;
    o.mode = mode;
    o.due = document.getElementById("xoe-due").value || "";
    if (mode === "check") {
        delete o.target;
        delete o.unit;
        delete o.cur;
    }
    else {
        o.target = target;
        delete o.done;
        if (mode === "num" || mode === "time")
            o.unit = document.getElementById("xoe-unit").value.trim();
        else
            delete o.unit;
        if (mode === "num") {
            if (typeof o.cur !== "number")
                o.cur = 0;
        }
        else {
            delete o.cur;
        }
    }
    ui.gObjEdit = null;
    commit();
    toast("Objective updated.");
});
onAction("data-xocheck", el => {
    const found = findObj(el.dataset.xocheck);
    if (found) {
        found.o.done = !found.o.done;
        commit();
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
    const found = findObj(id);
    if (!found)
        return;
    destroy(() => {
        found.g.obj = found.g.obj.filter(x => x !== found.o);
        state.habits.forEach(h => { if (h.obj === found.o.id)
            delete h.obj; });
    }, "Objective deleted.");
});
/* progress for a counted objective */
onChange("data-xcur", el => {
    const found = findObj(el.dataset.xcur);
    if (found) {
        found.o.cur = Math.max(0, parseFloat(el.value) || 0);
        commit();
    }
});
