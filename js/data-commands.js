import { state } from "./state.js";
import { CAT_ICON, DEFAULT_CATS, PAL, TODAY, dayVal, guessIcon, isDone, skipped } from "./core.js";
import { TEMPLATES } from "./templates.js";
import { makeSample, makeSampleGoals } from "./sample.js";

/* data-commands.js: pure data commands and serialization (application layer).
 * No DOM, toast, IndexedDB, or vault imports belong here. */

/** Escape a value for RFC-4180 CSV output. */
export const csvq = s => '"' + String(s).replace(/"/g, '""') + '"';

/** Build the canonical export payload. */
export const exportObj = () => ({
    v: 6,
    exported: new Date().toISOString(),
    settings: state.settings,
    cats: state.cats,
    habits: state.habits,
});

/** Serialize the full app state as formatted JSON. */
export function exportJson() {
    return JSON.stringify(exportObj(), null, 2);
}

/**
 * Serialize habit history as CSV.
 * @param {(habit: object, date: string) => string} [getNote] Injected note lookup (keeps vault out of application layer).
 */
export function exportCsv(getNote = () => "") {
    const rows = ["date,habit,category,type,value,done,skipped,note"];
    state.habits.forEach(h => {
        const category = (state.cats.find(c => c.id === h.cat) || {}).name || "";
        new Set([...Object.keys(h.done), ...Object.keys(h.notes), ...Object.keys(h.skip || {})]).forEach(d => {
            rows.push([
                d,
                csvq(h.name),
                csvq(category),
                h.type,
                dayVal(h, d) || "",
                isDone(h, d) ? "yes" : "no",
                skipped(h, d) ? "yes" : "",
                csvq(getNote(h, d) || ""),
            ].join(","));
        });
    });
    return rows.join("\n");
}

/**
 * Add habits (and optional group/categories) from a starter template, skipping existing names.
 * TODO: Accept an optional `now` / ID generator if deterministic IDs are needed in tests.
 */
export function applyTemplate(id) {
    const T = TEMPLATES.find(x => x.id === id);
    if (!T)
        {return { added: 0, name: "" };}
    let n = 0, grp = null;
    const catFor = name => {
        let c = state.cats.find(x => x.name.toLowerCase() === name.toLowerCase());
        if (!c) {
            c = { id: "c" + Date.now().toString(36) + n, name, color: PAL[state.cats.length % PAL.length], icon: CAT_ICON[name] || "📁" };
            state.cats.splice(Math.max(0, state.cats.length - 1), 0, c);
        }
        return c;
    };
    if (T.group) {
        grp = state.habits.find(h => h.type === "group" && h.name.toLowerCase() === T.group.toLowerCase());
        if (!grp) {
            const c = catFor(T.habits[0].cat);
            grp = { id: "g" + Date.now().toString(36), name: T.group, type: "group", cat: c.id, color: PAL[state.habits.length % PAL.length], created: TODAY(), cycles: 1, done: {}, notes: {}, icon: T.groupIcon || "📁" };
            state.habits.push(grp);
        }
    }
    T.habits.forEach(d => {
        if (state.habits.some(h => h.name.toLowerCase() === d.name.toLowerCase()))
            {return;}
        const c = grp ? state.cats.find(x => x.id === grp.cat) : catFor(d.cat);
        const h = { id: Date.now().toString(36) + n, name: d.name, type: d.type, cat: c.id, color: PAL[state.habits.length % PAL.length], created: TODAY(), cycles: 1, done: {}, notes: {} };
        const i = guessIcon(d.name);
        if (i)
            {h.icon = i;}
        if (d.freq)
            {h.freq = d.freq;}
        if (d.by)
            {h.by = d.by;}
        if (d.unit)
            {h.unit = d.unit;}
        if (d.mpu)
            {h.mpu = d.mpu;}
        if (d.target)
            {h.target = d.target;}
        if (grp)
            {h.parent = grp.id;}
        state.habits.push(h);
        n++;
    });
    return { added: n, name: T.name };
}

/**
 * Validate and apply a parsed habit export without touching UI or persistence.
 * @returns {{ ok: boolean, error: string | null, count: number }}
 */
export function importHabits(parsed) {
    const list = Array.isArray(parsed) ? parsed : parsed && parsed.habits;
    if (!Array.isArray(list) || list.some(h => !h || !h.id || !h.name || typeof h.done !== "object")) {
        return { ok: false, error: "Import failed: this does not look like a habit export.", count: 0 };
    }
    state.habits = list;
    if (parsed && Array.isArray(parsed.cats) && parsed.cats.length)
        {state.cats = parsed.cats;}
    if (parsed && parsed.settings)
        {Object.assign(state.settings, parsed.settings);}
    return { ok: true, error: null, count: list.length };
}

/** Reset transient UI/session settings shared by sample and clear commands. */
function resetTransientSettings() {
    state.settings.badges = {};
    state.settings.plan = {};
    state.settings.reflections = {};
    state.settings.rough = {};
    state.settings.rest = {};
    state.settings.adjLog = [];
    state.settings.collapsed = {};
    state.settings.hcollapsed = {};
}

/** Replace current data with starter sample habits, goals, and default categories. */
export function loadSampleData() {
    state.habits = makeSample();
    state.cats = DEFAULT_CATS.map(c => ({ ...c }));
    state.settings.goals = makeSampleGoals();
    resetTransientSettings();
    if (!state.settings.profile)
        {state.settings.profile = { name: "Sam", age: "23-29", role: "grad", focus: ["career", "skills", "move", "body", "fun"], rel: "", kids: "", money: "", tone: "warm", at: TODAY() };}
}

/** Clear all user habits, goals, profile, and transient settings. */
export function clearAllData() {
    state.habits = [];
    state.cats = DEFAULT_CATS.map(c => ({ ...c }));
    state.settings.goals = [];
    resetTransientSettings();
    state.settings.periods = null;
    state.settings.profile = null;
}
