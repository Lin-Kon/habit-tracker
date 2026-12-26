import { state, ui } from "#domain/state.js";
import { norm, save } from "#domain/core.js";
import { TODAY } from "#domain/time-math.js";

import { commit } from "#application/commit.js";
import { applyTemplate, clearAllData, csvq, exportCsv, exportJson, exportObj, importHabits, loadSampleData } from "#application/data-commands.js";
import { removeProfile } from "#application/guide-commands.js";
import { getMedia, getStore, getSync, getVault } from "#application/ports.js";

import { confirmDialog } from "#ui/kit/confirm.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render, runBusy } from "#ui/kit/ui-kit.js";

export { csvq, exportObj };

/* actions.js: UI-layer handlers for data replacement, backup/restore, import/export, and undo.
 * TODO: Extract IndexedDB/localStorage backup I/O and Blob download into js/backup-io.js if this file grows further.
 * TODO: Extract destroy() and data-undo snapshot lifecycle into js/undo.js. */
export function destroy(fn, text) {
    ui.snap = JSON.stringify({ habits: state.habits, cats: state.cats, settings: state.settings });
    // snap = JSON.stringify({ habits, cats, settings, stamps: SYNC.stamps }); try { localStorage.setItem(KEY + "-backup", snap) } catch (e) { }
    // kvPut("backup", snap).catch(() => { try { localStorage.setItem(KEY + "-backup", snap) } catch (e) { } });
    getStore().kvPut("backup", { at: Date.now(), data: ui.snap }).catch(() => { try {
        localStorage.setItem(getStore().KEY + "-backup", ui.snap);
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
    const { added, name } = applyTemplate(id);
    commit();
    toast(added ? "Added " + added + " habits from " + name + ". Open the Log tab to start." : "All habits in this template already exist.");
}
/* ---- backup, restore, import, export and sample data. Every change keeps a snapshot, so Undo can bring it back. */
export async function restoreBackup() {
    let row = null;
    try {
        row = await getStore().kvGet("backup");
    }
    catch (e) { }
    if (!row) {
        try {
            const raw = localStorage.getItem(getStore().KEY + "-backup");
            if (raw)
                {row = { at: 0, data: raw };}
        }
        catch (e) { }
    }
    if (!row || !row.data) {
        toast("No backup saved yet. A backup is kept each time you clear, import, load sample data or remove a profile.");
        return;
    }
    const when = row.at ? new Date(row.at).toLocaleString() : "an earlier session";
    const ok = await confirmDialog(
        "Restore the backup from " + when + "? Current data will be replaced. You can undo this right after.",
        { title: "Restore backup?", confirmLabel: "Restore", tone: "warn" }
    );
    if (!ok) { return; }
    let s;
    try {
        s = JSON.parse(row.data);
    }
    catch (e) {
        toast("The backup could not be read.");
        return;
    }
    ui.snap = JSON.stringify({ habits: state.habits, cats: state.cats, settings: state.settings });
    getVault().vaultLock();
    ui.vaultRecovery = "";
    state.habits = s.habits;
    state.cats = s.cats;
    if (Array.isArray(s.moodLogs)) { state.moodLogs = s.moodLogs; }
    if (s.reflections && typeof s.reflections === "object") { state.reflections = s.reflections; }
    delete state.settings.vault;
    Object.assign(state.settings, s.settings);
    norm();
    commit();
    toast("Backup from " + when + " restored.", true);
}
onAction("data-restore", () => restoreBackup());
onAction("data-profreset", () => {
    destroy(removeProfile, "Your profile and guidance data were removed.");
});
onAction("data-exp", el => {
    const out = document.getElementById("out");
    out.value = el.dataset.exp === "json" ? exportJson() : exportCsv(getVault().noteGet);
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
    const snap = JSON.stringify({ habits: state.habits, cats: state.cats, settings: state.settings });
    const res = importHabits(p);
    if (!res.ok) {
        toast(res.error);
        return;
    }
    // Normalize before locking the vault or saving backup snapshot so deep invariant errors roll back cleanly.
    try {
        ui.badgeQuiet = true;
        norm();
    }
    // Restore pre-import state and quiet flag if norm() throws on an unexpected field invariant.
    catch (x) {
        const prev = JSON.parse(snap);
        state.habits = prev.habits;
        state.cats = prev.cats;
        state.settings = prev.settings;
        ui.badgeQuiet = false;
        toast("Import failed: data could not be normalized.");
        return;
    }
    // Imported data may belong to a different vault key or have no vault at all.
    getVault().vaultLock();
    ui.vaultRecovery = "";
    // Snapshot and persist only after validation and normalization succeed.
    ui.snap = snap;
    getStore().kvPut("backup", { at: Date.now(), data: ui.snap }).catch(() => { try {
        localStorage.setItem(getStore().KEY + "-backup", ui.snap);
    }
    catch (e) { } });
    save();
    ui.badgeQuiet = false;
    render();
    toast("Imported " + res.count + " habits.", true);
});

onAction("data-dl", () => {
    try {
        const blob = new Blob([exportJson()], { type: "application/json" });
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
onAction("data-sample", async el => {
    await runBusy(el, async () => {
        // Snapshot before awaiting dynamic sample load so Undo restores cleanly.
        ui.snap = JSON.stringify({ habits: state.habits, cats: state.cats, settings: state.settings });
        getStore().kvPut("backup", { at: Date.now(), data: ui.snap }).catch(() => { try {
            localStorage.setItem(getStore().KEY + "-backup", ui.snap);
        }
        catch (e) { } });
        ui.badgeQuiet = true;
        await loadSampleData();
        getVault().vaultClearPlain();
        norm();
        save();
        ui.badgeQuiet = false;
        render();
        toast("Sample data loaded: 14 habits, 2 goals, and about 6 months of history.", true);
    });
});
onAction("data-media-exp", async el => {
    await runBusy(el, async () => {
        const media = getMedia();
        const res = await media.exportMediaArchive({ includeEncrypted: true });
        if (!res?.ok || !res.blob) {
            toast(res?.error || "Media archive export failed.", false, { tone: "warn" });
            return;
        }
        if (res.entryCount === 0) {
            toast("No stored media files to export yet.", false, { duration: 2200 });
            return;
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(res.blob);
        a.download = "lifeos-media-" + TODAY() + ".losm";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch { /* ignore */ } }, 1000);
        toast(`Media archive exported (${res.entryCount} file${res.entryCount === 1 ? "" : "s"}).`, false, { tone: "ok" });
    });
});
onAction("data-media-imp", () => {
    const input = document.getElementById("media-archive-in");
    if (input) {
        input.value = "";
        input.click();
    }
});
if (typeof document !== "undefined") {
    document.addEventListener("change", async e => {
        const input = e.target;
        if (!input || input.id !== "media-archive-in") { return; }
        const file = input.files?.[0];
        if (!file) { return; }
        const res = await getMedia().importMediaArchive(file, { verifyHash: true });
        if (!res?.ok && !res?.imported) {
            toast(res?.error || "Media archive import failed.", false, { tone: "warn" });
            return;
        }
        render();
        const extra = res.failed ? ` (${res.failed} failed verification)` : "";
        toast(`Imported ${res.imported} media file${res.imported === 1 ? "" : "s"}${extra}.`, false, { tone: res.failed ? "warn" : "ok" });
    });
}
onAction("data-clear", () => {
    // Clear unlocked plaintext caches so reflGet/noteGet cannot return deleted text from memory.
    destroy(() => {
        clearAllData();
        getVault().vaultClearPlain();
    }, "All data and history cleared.");
});
onAction("data-undo", () => {
    if (!ui.snap)
        {return;}
    const s = JSON.parse(ui.snap);
    // Close the current vault session and drop any displayed recovery code before restoring snapshot settings.
    getVault().vaultLock();
    ui.vaultRecovery = "";
    state.habits = s.habits;
    state.cats = s.cats;
    if (Array.isArray(s.moodLogs)) { state.moodLogs = s.moodLogs; }
    if (s.reflections && typeof s.reflections === "object") { state.reflections = s.reflections; }
    delete state.settings.vault;
    Object.assign(state.settings, s.settings);
    getVault().vaultLock();
    if (s.stamps)
        {getSync().SYNC.stamps = s.stamps;}
    norm();
    commit();
    toast("Restored.");
});
