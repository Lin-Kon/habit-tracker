import { state } from "#domain/state.js";
import { save } from "#domain/core.js";
import { cycleEnd, freq, habitNameTaken, nameMsg, reorderSubset, safeColor, setSlots, slotNamesError, dayVal } from "#domain/habits.js";
import { runStop, stopBg } from "#domain/timer-logic.js";
import { commit } from "./commit.js";
import { getCloud } from "./ports.js";

/* habit-commands.js: what a person can change about a habit, as functions. No screen, no element, no toast: each one changes the data, saves it, and returns a plain result.
   A front end reads its input, calls the command, and shows the result. The result is { ok } and, when there is something to show:
     error    why the change was refused (the front end shows it and puts `restore` back in the field)
     restore  the text the field should show again
     value    the value that was actually kept (a number clamped into range), for the field to show
     notice   something that happened as a side effect, to tell the user
     redraw   the front end must redraw although nothing changed (the refused value is still on the screen)
   Typing in a text field saves without telling the screen to redraw (a redraw would take the cursor away); choices and boxes commit, which redraws.
   An id that matches no habit changes nothing and returns { ok: false }. */
const find = id => state.habits.find(x => x.id === id);
const kidsOf = h => state.habits.filter(k => k.parent === h.id);

function unpublishIfPublic(habit) {
    if (habit?.visibility === "public" && state.account?.enabled && state.account?.userId) {
        getCloud()?.publicFeed?.unpublishHabit?.({ userId: state.account.userId, habitId: habit.id });
    }
}

/* ---- one field of the edit panel */
/* The boxes: "bg" (can run in the background), "timer", "holPause" (pause on national holidays), "weekPause" (lower the weekly goal on off days). */
export function setHabitFlag(id, flag, on) {
    const h = find(id);
    if (!h)
        {return { ok: false };}
    if (flag === "bg") {
        if (on)
            {h.bg = true;}
        else {
            delete h.bg;
            if (state.settings.bg && state.settings.bg.id === h.id)
                {stopBg();}
        }
    }
    else if (flag === "timer") {
        if (on)
            {h.timer = true;}
        else {
            if (state.settings.run && state.settings.run.id === h.id)
                {runStop();}
            // Keep h.ent intact; dayVal() and minsOf() still read stored entries for time-unit numeric habits.
            delete h.timer;
        }
    }
    else if (flag === "holPause" || flag === "weekPause")
        {h[flag] = on;}
    else
        {return { ok: false };}
    commit();
    return { ok: true };
}
/* The other fields: name, desc, unit, target, tiny, mpu, cat, parent, freq, fn (days per week), by (finish by), need (sessions needed), slots (session names), obj. */
export function setHabitField(id, field, text) {
    const h = find(id);
    if (!h)
        {return { ok: false };}
    if (field === "obj") {
        if (text)
            {h.obj = text;}
        else
            {delete h.obj;}
        commit();
        return { ok: true };
    }
    const v = String(text).trim();
    if (field === "name") {
        if (!v)
            {return { ok: false, error: "A habit needs a name.", restore: h.name };}
        const dup = habitNameTaken(v, h.id);
        if (dup)
            {return { ok: false, error: nameMsg(v, dup), restore: h.name };}
        h.name = v;
    }
    else if (field === "desc") {
        if (v)
            {h.desc = v;}
        else
            {delete h.desc;}
    }
    else if (field === "cue") {
        const cue = v.slice(0, 140);
        if (cue) { h.cue = cue; }
        else { delete h.cue; }
    }
    else if (field === "unit")
        {h.unit = v;}
    else if (field === "cat") {
        h.cat = v;
        if (h.type === "group")
            {kidsOf(h).forEach(k => { k.cat = v; });}
        commit();
        return { ok: true };
    }
    else if (field === "parent") {
        const g = find(v);
        if (g) {
            h.parent = g.id;
            h.cat = g.cat;
        }
        else
            {delete h.parent;}
        commit();
        return { ok: true };
    }
    else if (field === "freq") {
        h.freq = v === "days" ? { t: "days", days: freq(h).days || [] } : v === "weekly" ? { t: "weekly", n: freq(h).n || 3 } : { t: v };
        if (v === "weekly")
            {delete h.by;}
        commit();
        return { ok: true };
    }
    else if (field === "fn") {
        const n = Math.min(7, Math.max(1, parseInt(v) || 1));
        h.freq = { t: "weekly", n };
        save();
        return { ok: true, value: n };
    }
    else if (field === "by") {
        if (v)
            {h.by = v;}
        else
            {delete h.by;}
    }
    else if (field === "tier") {
        h.tier = ["anchor", "growth", "optional"].includes(v) ? v : "growth";
        commit();
        return { ok: true };
    }
    else if (field === "need") {
        const n = Math.min((h.slots || []).length || 1, Math.max(1, parseInt(v) || 1));
        h.need = n;
        save();
        return { ok: true, value: n };
    }
    else if (field === "slots") {
        const names = v.split(",").map(s => s.trim()).filter(Boolean), err = slotNamesError(names);
        if (err)
            {return { ok: false, error: err, restore: (h.slots || []).map(s => s.name).join(", ") };}
        let notice;
        if (names.length >= 2 && h.timer) {
            if (state.settings.run && state.settings.run.id === h.id)
                {runStop();}
            // Materialize entry-backed numeric totals into h.done before setSlots() wraps them into slot objects.
            if (h.type === "num" && h.ent) {
                Object.keys(h.ent).forEach(d => {
                    if (h.done[d] === undefined && h.ent[d] && h.ent[d].length)
                        {h.done[d] = dayVal(h, d);}
                });
            }
            delete h.timer;
            notice = "Timer turned off: it is not available with several times a day.";
        }
        setSlots(h, names);
        commit();
        return notice ? { ok: true, notice } : { ok: true };
    }
    else if (field === "tiny") {
        if (!v)
            {delete h.tiny;}
        else {
            const g = parseFloat(v);
            if (g > 0 && (!h.target || g < h.target))
                {h.tiny = g;}
            else
                {return { ok: false, error: "The small step must be smaller than your goal (" + h.target + "). Your earlier value was kept.", redraw: true };}
        }
        commit();
        return { ok: true };
    }
    else if (field === "mpu") {
        const g = parseFloat(v);
        if (g > 0)
            {h.mpu = g;}
        else
            {delete h.mpu;}
    }
    else if (field === "target") {
        if (h.type === "time") {
            if (v)
                {h.target = v;}
            else
                {delete h.target;}
        }
        else {
            const g = parseFloat(v);
            if (g > 0)
                {h.target = g;}
            else
                {delete h.target;}
        }
    }
    save();
    return { ok: true };
}
/* When a session's list of names is shown with "finish by" choices: the period a session must be done by ("" for none). */
export function setSlotDeadline(id, slotId, by) {
    const h = find(id), s = h && (h.slots || []).find(x => x.id === slotId);
    if (!s)
        {return { ok: false };}
    s.by = by;
    save();
    return { ok: true };
}

/* ---- the buttons on a habit */
export function setHabitColor(id, color) {
    const h = find(id);
    if (!h)
        {return { ok: false };}
    h.color = safeColor(color, h.color);
    commit();
    return { ok: true };
}
export function setHabitIcon(id, icon) {
    const h = find(id);
    if (!h)
        {return { ok: false };}
    if (icon)
        {h.icon = icon;}
    else
        {delete h.icon;}
    commit();
    return { ok: true };
}
/* Archiving a group archives its sub-habits; restoring it restores them. */
export function toggleArchived(id) {
    const h = find(id);
    if (!h)
        {return { ok: false };}
    h.archived = !h.archived;
    if (h.archived) { unpublishIfPublic(h); }
    kidsOf(h).forEach(k => {
        k.archived = h.archived;
    if (k.archived) { unpublishIfPublic(k); }
    });
    commit();
    return { ok: true };
}
/* Deleting a group does not delete its sub-habits: they become habits of their own. */
export function deleteHabit(id) {
    const target = find(id);
    unpublishIfPublic(target);
    state.habits = state.habits.filter(h => h.id !== id);
    state.habits.forEach(h => { if (h.parent === id)
        {delete h.parent;} });
    commit();
    return { ok: true };
}
/* Tapping a weekday on a habit of "specific days": switches it on or off. */
export function toggleWeekday(id, weekday) {
    const h = find(id);
    if (!h)
        {return { ok: false };}
    const days = freq(h).days || [];
    h.freq = { t: "days", days: days.includes(weekday) ? days.filter(x => x !== weekday) : days.concat(weekday) };
    commit();
    return { ok: true };
}
/* Adds another 66 days. The result has the habit and the new last day. */
export function extendCycle(id) {
    const h = find(id);
    if (!h)
        {return { ok: false };}
    h.cycles = (h.cycles || 1) + 1;
    commit();
    return { ok: true, habit: h, until: cycleEnd(h) };
}

/* ---- adding a habit (buildNewHabit in habit-form-logic.js validates the form and makes it) and the list's own settings */
export function addHabit(habit) {
    state.habits.push(habit);
    state.settings.hcollapsed[habit.cat] = false;
    commit();
    return { ok: true };
}
export function toggleCategoryCollapsed(key) {
    state.settings.hcollapsed[key] = !state.settings.hcollapsed[key];
    commit();
}
export function setAllCollapsed(collapse) {
    state.cats.forEach(c => { state.settings.hcollapsed[c.id] = collapse; });
    state.settings.hcollapsed._arch = collapse;
    commit();
}
export function setHabitsViewMode(mode) { state.settings.hv.mode = mode; commit(); }
export function setHabitsSort(sort) { state.settings.hv.sort = sort; commit(); }
export function reorder(kind, ids) {
    if (kind === "cats")
        {state.cats = ids.map(id => state.cats.find(c => c.id === id)).filter(Boolean).concat(state.cats.filter(c => !ids.includes(c.id)));}
    else
        {reorderSubset(ids);}
    commit();
}
