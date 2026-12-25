import { state } from "#domain/state.js";
import { findObj, gid, gl, snapshotGoalChange } from "#domain/goals-logic.js";
import { TODAY } from "#domain/time-math.js";
import { commit } from "./commit.js";

/* goals-commands.js: what a person can change on the Goals screen, as functions.
   No screen, no element, no toast: each one changes the data, commits (except deletes,
   which the UI wraps in destroy()), and returns { ok, ... }. */

const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

export function addGoal({ name, desc = "", due = "" }) {
    const trimmed = String(name || "").trim();
    if (!trimmed)
        {return { ok: false, error: "Enter a name for the goal." };}
    if (gl().some(x => x && sameName(x.name, trimmed)))
        {return { ok: false, error: `A goal named "${trimmed}" already exists.` };}
    const goal = {
        id: gid(),
        name: trimmed,
        desc: String(desc || "").trim(),
        due: due || "",
        status: "active",
        created: TODAY(),
        obj: [],
    };
    gl().push(goal);
    commit();
    return { ok: true, goal };
}

export function editGoal(id, { name, desc = "", due = "" }) {
    const goal = gl().find(x => x.id === id);
    if (!goal)
        {return { ok: false };}
    const trimmed = String(name || "").trim();
    if (!trimmed)
        {return { ok: false, error: "Enter a name for the goal." };}
    if (gl().some(x => x && x.id !== id && sameName(x.name, trimmed)))
        {return { ok: false, error: `A goal named "${trimmed}" already exists.` };}
    const trimmedDesc = String(desc || "").trim();
    const cleanDue = due || "";
    const change = snapshotGoalChange(goal, { name: trimmed, desc: trimmedDesc, due: cleanDue, status: goal.status });
    if (change) {
        goal.history = [...(Array.isArray(goal.history) ? goal.history : []), change].slice(-20);
    }
    goal.name = trimmed;
    goal.desc = trimmedDesc;
    goal.due = cleanDue;
    commit();
    return { ok: true, goal, change };
}

export function setGoalStatus(id, status) {
    if (!["active", "paused", "done"].includes(status))
        {return { ok: false };}
    const goal = gl().find(x => x.id === id);
    if (!goal)
        {return { ok: false };}
    const change = snapshotGoalChange(goal, { name: goal.name, desc: goal.desc, due: goal.due, status });
    if (change) {
        goal.history = [...(Array.isArray(goal.history) ? goal.history : []), change].slice(-20);
    }
    goal.status = status;
    commit();
    return { ok: true, goal, change };
}

export function deleteGoal(id) {
    const goal = gl().find(x => x.id === id);
    if (!goal)
        {return { ok: false };}
    const ids = goal.obj.map(o => o.id);
    state.habits.forEach(h => {
        if (ids.includes(h.obj))
            {delete h.obj;}
    });
    state.settings.goals = gl().filter(x => x !== goal);
    return { ok: true, goal };
}

function validateObjective({ name, mode, target }) {
    const trimmed = String(name || "").trim();
    if (!trimmed)
        {return { ok: false, error: "Enter a name for the objective." };}
    const t = parseFloat(target);
    if (mode !== "check" && !(t > 0))
        {return { ok: false, error: "Enter a target above 0." };}
    return { ok: true, name: trimmed, target: t };
}

export function addObjective(goalId, { name, mode, target, unit = "", due = "" }) {
    const goal = gl().find(x => x.id === goalId);
    if (!goal)
        {return { ok: false };}
    const v = validateObjective({ name, mode, target });
    if (!v.ok)
        {return v;}
    if ((goal.obj || []).some(o => o && sameName(o.name, v.name)))
        {return { ok: false, error: `An objective named "${v.name}" already exists in this goal.` };}
    const objective = {
        id: gid(),
        name: v.name,
        mode,
        created: TODAY(),
        due: due || "",
    };
    if (mode !== "check")
        {objective.target = v.target;}
    if (mode === "num" || mode === "time")
        {objective.unit = String(unit || "").trim();}
    if (mode === "num")
        {objective.cur = 0;}
    goal.obj.push(objective);
    commit();
    return { ok: true, objective };
}

export function editObjective(id, { name, mode, target, unit = "", due = "" }) {
    const found = findObj(id);
    if (!found)
        {return { ok: false };}
    const v = validateObjective({ name, mode, target });
    if (!v.ok)
        {return v;}
    const { g, o } = found;
    if ((g.obj || []).some(x => x && x.id !== o.id && sameName(x.name, v.name)))
        {return { ok: false, error: `An objective named "${v.name}" already exists in this goal.` };}
    o.name = v.name;
    o.mode = mode;
    o.due = due || "";
    if (mode === "check") {
        delete o.target;
        delete o.unit;
        delete o.cur;
    }
    else {
        o.target = v.target;
        delete o.done;
        if (mode === "num" || mode === "time")
            {o.unit = String(unit || "").trim();}
        else
            {delete o.unit;}
        if (mode === "num") {
            if (typeof o.cur !== "number")
                {o.cur = 0;}
        }
        else {
            delete o.cur;
        }
    }
    commit();
    return { ok: true, objective: o };
}

export function toggleObjectiveDone(id) {
    const found = findObj(id);
    if (!found)
        {return { ok: false };}
    found.o.done = !found.o.done;
    commit();
    return { ok: true, objective: found.o };
}

export function setObjectiveProgress(id, value) {
    const found = findObj(id);
    if (!found)
        {return { ok: false };}
    found.o.cur = Math.max(0, parseFloat(value) || 0);
    commit();
    return { ok: true, objective: found.o };
}

export function deleteObjective(id) {
    const found = findObj(id);
    if (!found)
        {return { ok: false };}
    found.g.obj = found.g.obj.filter(x => x !== found.o);
    state.habits.forEach(h => {
        if (h.obj === found.o.id)
            {delete h.obj;}
    });
    return { ok: true, objective: found.o };
}
