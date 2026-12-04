import { state, ui } from "./state.js";
import { KEY, kvGet, kvPut } from "./store.js";
import { CAT_ICON, DEFAULT_CATS, PAL, TODAY, dayVal, guessIcon, isDone, norm, save, skipped } from "./core.js";
import { onAction, render } from "./ui-kit.js";
import { toast } from "./toast.js";
import { TEMPLATES } from "./templates.js";
import { commit } from "./commit.js";
import { noteGet, vaultLock } from "./vault.js";
import { makeSample, makeSampleGoals } from "./sample.js";
import { SYNC } from "./sync-core.js";

/* actions.js: changes that replace or clear data. Shared by the main screens and the sync screens. */
export function destroy(fn, text) {
    ui.snap = JSON.stringify({ habits: state.habits, cats: state.cats, settings: state.settings });
    // snap = JSON.stringify({ habits, cats, settings, stamps: SYNC.stamps }); try { localStorage.setItem(KEY + "-backup", snap) } catch (e) { }
    // kvPut("backup", snap).catch(() => { try { localStorage.setItem(KEY + "-backup", snap) } catch (e) { } });
    kvPut("backup", { at: Date.now(), data: ui.snap }).catch(() => { try {
        localStorage.setItem(KEY + "-backup", ui.snap);
    }
    catch (e) { } });
    ui.badgeQuiet = true;
    fn();
    norm();
    save();
    ui.badgeQuiet = false;
    render();
    toast(text, true);
}
/* Add a starter template: its habits, with the group if it has one. */
export function applyTpl(id) {
    const T = TEMPLATES.find(x => x.id === id);
    let n = 0, grp = null;
    const catFor = name => { let c = state.cats.find(x => x.name.toLowerCase() === name.toLowerCase()); if (!c) {
        c = { id: "c" + Date.now().toString(36) + n, name, color: PAL[state.cats.length % PAL.length], icon: CAT_ICON[name] || "📁" };
        state.cats.splice(Math.max(0, state.cats.length - 1), 0, c);
    } return c; };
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
            return;
        const c = grp ? state.cats.find(x => x.id === grp.cat) : catFor(d.cat);
        const h = { id: Date.now().toString(36) + n, name: d.name, type: d.type, cat: c.id, color: PAL[state.habits.length % PAL.length], created: TODAY(), cycles: 1, done: {}, notes: {} };
        const i = guessIcon(d.name);
        if (i)
            h.icon = i;
        if (d.freq)
            h.freq = d.freq;
        if (d.by)
            h.by = d.by;
        if (d.unit)
            h.unit = d.unit;
        if (d.mpu)
            h.mpu = d.mpu;
        if (d.target)
            h.target = d.target;
        if (grp)
            h.parent = grp.id;
        state.habits.push(h);
        n++;
    });
    commit();
    toast(n ? "Added " + n + " habits from " + T.name + ". Open the Log tab to start." : "All habits in this template already exist.");
}
/* ---- backup, restore, import, export and sample data. Every change keeps a snapshot, so Undo can bring it back. */
export const exportObj = () => ({ v: 6, exported: new Date().toISOString(), settings: state.settings, cats: state.cats, habits: state.habits });
export const csvq = s => '"' + String(s).replace(/"/g, '""') + '"';
export async function restoreBackup() {
    let row = null;
    try {
        row = await kvGet("backup");
    }
    catch (e) { }
    if (!row) {
        try {
            const raw = localStorage.getItem(KEY + "-backup");
            if (raw)
                row = { at: 0, data: raw };
        }
        catch (e) { }
    }
    if (!row || !row.data) {
        toast("No backup saved yet. A backup is kept each time you clear, import, load sample data or remove a profile.");
        return;
    }
    const when = row.at ? new Date(row.at).toLocaleString() : "an earlier session";
    if (!confirm("Restore the backup from " + when + "? Current data will be replaced. You can undo this right after."))
        return;
    let s;
    try {
        s = JSON.parse(row.data);
    }
    catch (e) {
        toast("The backup could not be read.");
        return;
    }
    ui.snap = JSON.stringify({ habits: state.habits, cats: state.cats, settings: state.settings });
    vaultLock();
    ui.vaultRecovery = "";
    state.habits = s.habits;
    state.cats = s.cats;
    delete state.settings.vault;
    Object.assign(state.settings, s.settings);
    norm();
    commit();
    toast("Backup from " + when + " restored.", true);
}
onAction("data-restore", () => restoreBackup());
onAction("data-profreset", () => {
    destroy(() => {
        state.settings.profile = null;
        state.settings.plan = {};
        state.settings.reflections = {};
        state.settings.rough = {};
        state.settings.rest = {};
    }, "Your profile and guidance data were removed.");
});
onAction("data-exp", el => {
    const out = document.getElementById("out");
    if (el.dataset.exp === "json") {
        out.value = JSON.stringify(exportObj(), null, 2);
    }
    else {
        const rows = ["date,habit,category,type,value,done,skipped,note"];
        state.habits.forEach(h => {
            const category = (state.cats.find(c => c.id === h.cat) || {}).name || "";
            new Set([...Object.keys(h.done), ...Object.keys(h.notes), ...Object.keys(h.skip || {})]).forEach(d => {
                rows.push([d, csvq(h.name), csvq(category), h.type, dayVal(h, d) || "", isDone(h, d) ? "yes" : "no", skipped(h, d) ? "yes" : "", csvq(noteGet(h, d))].join(","));
            });
        });
        out.value = rows.join("\n");
    }
    out.focus();
    out.select();
    toast("Export ready. Copy the text above and save it somewhere safe.");
});
onAction("data-imp", () => {
    let p;
    try {
        p = JSON.parse(document.getElementById("out").value);
    }
    catch (x) {
        toast("Import failed: the text is not valid JSON.");
        return;
    }
    const list = Array.isArray(p) ? p : p && p.habits;
    if (!Array.isArray(list) || list.some(h => !h || !h.id || !h.name || typeof h.done !== "object")) {
        toast("Import failed: this does not look like a habit export.");
        return;
    }
    destroy(() => {
        state.habits = list;
        if (p && Array.isArray(p.cats) && p.cats.length)
            state.cats = p.cats;
        if (p && p.settings)
            Object.assign(state.settings, p.settings);
    }, "Imported " + list.length + " habits.");
});
onAction("data-dl", () => {
    try {
        const blob = new Blob([JSON.stringify(exportObj(), null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "habit-tracker-" + TODAY() + ".json";
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast("Download started. If nothing downloads here, use Export JSON and copy the text.");
    }
    catch (x) {
        toast("Download is not available here. Use Export JSON and copy the text.");
    }
});
onAction("data-sample", () => {
    destroy(() => {
        state.habits = makeSample();
        state.cats = DEFAULT_CATS.map(c => ({ ...c }));
        state.settings.goals = makeSampleGoals();
        state.settings.badges = {};
        state.settings.plan = {};
        state.settings.reflections = {};
        state.settings.rough = {};
        state.settings.rest = {};
        state.settings.adjLog = [];
        state.settings.collapsed = {};
        state.settings.hcollapsed = {};
        if (!state.settings.profile)
            state.settings.profile = { name: "Sam", age: "23-29", role: "grad", focus: ["career", "skills", "move", "body", "fun"], rel: "", kids: "", money: "", tone: "warm", at: TODAY() };
    }, "Sample data loaded: 14 habits, 2 goals, and about 6 months of history.");
});
onAction("data-clear", () => {
    destroy(() => {
        state.habits = [];
        state.cats = DEFAULT_CATS.map(c => ({ ...c }));
        state.settings.goals = [];
        state.settings.badges = {};
        state.settings.plan = {};
        state.settings.reflections = {};
        state.settings.rough = {};
        state.settings.rest = {};
        state.settings.adjLog = [];
        state.settings.collapsed = {};
        state.settings.hcollapsed = {};
        state.settings.periods = null;
        state.settings.profile = null;
    }, "All data and history cleared.");
});
onAction("data-undo", () => {
    if (!ui.snap)
        return;
    const s = JSON.parse(ui.snap);
    state.habits = s.habits;
    state.cats = s.cats;
    delete state.settings.vault;
    Object.assign(state.settings, s.settings);
    vaultLock();
    if (s.stamps)
        SYNC.stamps = s.stamps;
    norm();
    commit();
    toast("Restored.");
});
