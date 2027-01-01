import { state, ui } from "#domain/state.js";
import { openSec, norm, setPersistence } from "#domain/core.js";
import { behindList } from "#domain/stats.js";
import { TODAY, fmtClock, formatTime, hm2m, nowMin } from "#domain/time-math.js";
import { isQuietHoursActive } from "#domain/focus.js";

import { reorder } from "#application/habit-commands.js";
import { dispatch, onEvent } from "#application/dispatcher.js";
import { registerAllCommands } from "#application/register-commands.js";
import { start } from "#application/start.js";
import { getPlatform, getStore, getVault } from "#application/ports.js";

import { triggerCelebration } from "#ui/kit/celebrate.js";
import { initCommandPalette } from "#ui/kit/command-palette.js";
import { render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { behindHtml } from "#ui/views/view-day.js";
import { maybeShowNativeImportPrompt } from "#ui/native-import-prompt.js";

/* app.js: event handling (clicks, changes, submit, drag-to-reorder, notifications) and first render. Loaded last. */
document.addEventListener("toggle", e => {
    const s = e.target.dataset && e.target.dataset.sec; if (s) { openSec[s] = e.target.open; }
}, true);
/* record the new open state at click time too, so a quick re-render cannot lose it */
document.addEventListener("click", e => {
    if (e.target.closest && e.target.closest("select, button, input, a")) { return; }
    const sm = e.target.closest && e.target.closest("summary"), d = sm && sm.parentElement;
    if (d && d.dataset && d.dataset.sec) {
        openSec[d.dataset.sec] = !d.open;
    }
}, true);

/* Runs a destructive change immediately, keeps a snapshot (also in localStorage) and offers Undo. */
export const notified = {};
export function notifyBehind() {
    dispatch("notifications/releaseSnoozes", {});
    if (state.rough[TODAY()]) { return; }
    if (isQuietHoursActive(state.settings.quietHours, nowMin())) { return; }
    const canOsNotify = state.settings.notify && typeof Notification !== "undefined" && Notification.permission === "granted";
    behindList().forEach(b => {
        const k = TODAY() + "|" + b.h.id + "|" + (b.slot ? b.slot.id : "");
        if (notified[k]) { return; }
        notified[k] = 1;
        const title = "Behind schedule: " + b.h.name + (b.slot ? " (" + b.slot.name + ")" : "");
        const body = "Due by the end of the " + b.p.name.toLowerCase() + " (" + formatTime(b.p.to) + ").";
        const res = dispatch("notifications/enqueue", {
            title,
            body,
            priority: "normal",
            kind: "reminder",
            actionView: "day",
            dedupeKey: k,
            meta: {
                habitId: b.h.id,
                slotId: b.slot ? b.slot.id : null,
                dateKey: TODAY(),
                habitType: b.h.type || "chk",
                unit: b.h.unit || "",
                target: b.h.target || "",
            },
        });
        if (canOsNotify && !(res && res.deduped)) {
            try { new Notification(title, { body }); }
            catch { /* Notification blocked or unsupported in this browser context. */ }
        }
    });
    const S = state.settings.sleep;
    if (S && S.on !== false && S.start && !S.active) {
        const diff = (hm2m(S.start) - nowMin() + 1440) % 1440;
        const sk = "sleep|" + TODAY();
        if (diff > 0 && diff <= 30 && !notified[sk]) {
            notified[sk] = 1;
            const title = "Wind-down reminder";
            const body = "Your default bedtime is in " + diff + " min.";
            const res = dispatch("notifications/enqueue", { title, body, priority: "low", kind: "sleep", actionView: "home", dedupeKey: sk });
            if (canOsNotify && !(res && res.deduped)) {
                try { new Notification(title, { body }); }
                catch { /* Notification blocked or unsupported in this browser context. */ }
            }
        }
    }
}

/* ---- drag to reorder */
export let drag = null;
export function commitSort(box) {
    const ids = [...box.children].map(x => x.dataset.sid).filter(Boolean), kind = box.dataset.sortbox;
    reorder(kind, ids);
}
document.addEventListener("pointerdown", e => {
    const g = e.target.closest && e.target.closest(".grip");
    if (!g) { return; }
    const item = g.closest("[data-sid]");
    if (!item) { return; }
    e.preventDefault();
    drag = { item, box: item.parentElement };
    item.classList.add("dragging");
    try {
        g.setPointerCapture(e.pointerId);
    }
    catch { /* Pointer capture can fail if the pointer is no longer active. */ }
});
document.addEventListener("pointermove", e => {
    if (!drag) { return; }
    e.preventDefault();
    const sibs = [...drag.box.children].filter(x => x !== drag.item && x.dataset.sid);
    let before = null;
    for (const s of sibs) {
        const r = s.getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) {
            before = s;
            break;
        }
    }
    drag.box.insertBefore(drag.item, before);
    if (e.clientY < 80) { window.scrollBy(0, -12); }
    else if (e.clientY > window.innerHeight - 80) { window.scrollBy(0, 12); }
}, { passive: false });
export function endDrag() {
    if (!drag) { return; } const { item, box } = drag; drag = null; item.classList.remove("dragging"); commitSort(box);
}
document.addEventListener("pointerup", endDrag);
document.addEventListener("pointercancel", endDrag);
document.addEventListener("keydown", e => {
    const g = e.target.closest && e.target.closest(".grip");
    if (!g || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) { return; }
    e.preventDefault();
    const item = g.closest("[data-sid]"), box = item.parentElement, sibs = [...box.children].filter(x => x.dataset.sid), i = sibs.indexOf(item), j = i + (e.key === "ArrowUp" ? -1 : 1);
    if (j < 0 || j >= sibs.length) { return; }
    if (j < i) { box.insertBefore(item, sibs[j]); }
    else { box.insertBefore(sibs[j], item); }
    const id = item.dataset.sid;
    commitSort(box);
    setTimeout(() => {
        const n = document.querySelector('[data-sid="' + id + '"] .grip'); if (n) { n.focus(); }
    }, 0);
});
/* ---- clicks */
/* ---- changes */
/* ---- submit */
setInterval(() => {
    notifyBehind();
    const el = document.getElementById("behindbar");
    if (el && ui.view === "day" && ui.sel === TODAY()) {
        // html-safe: behindHtml() uses the escaping html`...` tagged template
        el.innerHTML = behindHtml();
    }
}, 60000);
setInterval(() => {
    const el = document.getElementById("runel");
    if (el && state.settings.run) {
        el.textContent = fmtClock((Date.now() - state.settings.run.at) / 1000);
    }
}, 1000);

const DEEP_LINK_VIEWS = new Set(["day", "cal", "rep", "guide", "hab", "set", "palace"]);
const DEEP_LINK_ALIASES = { today: "day", home: "day", habits: "hab", reports: "rep", settings: "set" };

export function resolveDeepLink(search = location.search) {
    const params = new URLSearchParams(search || "");
    const rawView = String(params.get("view") || "").toLowerCase();
    const mapped = DEEP_LINK_ALIASES[rawView] || rawView;
    const view = DEEP_LINK_VIEWS.has(mapped) ? mapped : null;
    const action = String(params.get("action") || "").toLowerCase();
    const focus = params.get("focus") === "1" || params.get("focus") === "true";
    const shareTitle = (params.get("share_title") || "").trim();
    const shareText = (params.get("share_text") || "").trim();
    const shareUrl = (params.get("share_url") || "").trim();
    const share = (shareTitle || shareText || shareUrl)
        ? { title: shareTitle, text: shareText, url: shareUrl }
        : null;
    return { view, action: action === "checkin" ? "checkin" : "", focus, share };
}

const deepLink = resolveDeepLink(location.search);
export const qv = deepLink.view;

if (deepLink.share) {
    ui.view = "home";
} else if (deepLink.view) {
    ui.view = deepLink.view;
} else if (deepLink.action === "checkin" || deepLink.focus) {
    ui.view = "day";
}
registerAllCommands();

onEvent("celebration/triggered", ev => triggerCelebration(ev.data));

function openShareSaveDialog(share) {
    if (typeof document === "undefined" || !document.body) { return; }
    const existing = document.getElementById("los-share-sheet");
    if (existing) { existing.remove(); }
    const safeUrl = /^https?:\/\//i.test(share.url || "") ? share.url : "";
    const dialog = document.createElement("dialog");
    dialog.id = "los-share-sheet";
    dialog.className = "los-confirm-backdrop los-dialog";
    dialog.setAttribute("aria-labelledby", "los-share-sheet-title");
    dialog.innerHTML = "";
    const form = document.createElement("form");
    form.method = "dialog";
    form.className = "los-confirm-card los-share-card";

    const titleEl = document.createElement("h3");
    titleEl.id = "los-share-sheet-title";
    titleEl.className = "los-confirm-title";
    titleEl.textContent = "Save shared item";

    const mkField = (labelText, name, value, isTextarea = false) => {
        const label = document.createElement("label");
        label.className = "field";
        const span = document.createElement("span");
        span.className = "meta";
        span.textContent = labelText;
        const input = document.createElement(isTextarea ? "textarea" : "input");
        if (!isTextarea) { input.type = name === "url" ? "url" : "text"; }
        else { input.rows = 3; }
        input.name = name;
        input.value = value || "";
        label.appendChild(span);
        label.appendChild(input);
        return { label, input };
    };

    const domainLabel = document.createElement("label");
    domainLabel.className = "field";
    const domainSpan = document.createElement("span");
    domainSpan.className = "meta";
    domainSpan.textContent = "Save to";
    const domainSel = document.createElement("select");
    domainSel.name = "domain";
    for (const [val, lbl] of [
        ["knowledge", "Brain (Idea / Link)"],
        ["task", "Task"],
        ["promise", "Promise"],
        ["goal", "Goal"],
        ["reflection", "Reflection"],
    ]) {
        const opt = document.createElement("option");
        opt.value = val;
        opt.textContent = lbl;
        domainSel.appendChild(opt);
    }
    domainLabel.appendChild(domainSpan);
    domainLabel.appendChild(domainSel);

    const titleField = mkField("Title", "title", share.title || "");
    const urlField = mkField("URL", "url", safeUrl);
    const noteField = mkField("Note", "summary", share.text || "", true);

    const syncShareFields = () => {
        const d = domainSel.value;
        urlField.label.hidden = d !== "knowledge";
        titleField.label.hidden = d === "reflection";
    };
    domainSel.addEventListener("change", syncShareFields);
    syncShareFields();

    const actions = document.createElement("div");
    actions.className = "los-confirm-actions";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn los-confirm-cancel";
    cancelBtn.textContent = "Cancel";
    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "btn primary los-confirm-ok";
    saveBtn.textContent = "Save";
    actions.appendChild(cancelBtn);
    actions.appendChild(saveBtn);

    form.appendChild(titleEl);
    form.appendChild(domainLabel);
    form.appendChild(titleField.label);
    form.appendChild(urlField.label);
    form.appendChild(noteField.label);
    form.appendChild(actions);
    dialog.appendChild(form);
    document.body.appendChild(dialog);

    const useNativeModal = typeof dialog.showModal === "function";
    const closeSheet = () => {
        dialog.classList.remove("show");
        if (useNativeModal && dialog.open) {
            try { dialog.close(); } catch { /* ignore */ }
        }
        dialog.remove();
    };

    cancelBtn.addEventListener("click", closeSheet);
    dialog.addEventListener("cancel", e => { e.preventDefault(); closeSheet(); });
    dialog.addEventListener("click", e => { if (e.target === dialog) { closeSheet(); } });
    form.addEventListener("submit", e => {
        e.preventDefault();
        const domain = domainSel.value;
        const title = titleField.input.value.trim();
        const url = urlField.input.value.trim();
        const summary = noteField.input.value.trim();
        const fallbackTitle = title || summary || url;
        let res;
        let okMsg;
        if (domain === "task") {
            res = dispatch("tasks/create", { title: fallbackTitle, notes: summary });
            okMsg = "Saved to Tasks.";
        } else if (domain === "promise") {
            res = dispatch("promises/create", { title: fallbackTitle, notes: summary });
            okMsg = "Saved to Promises.";
        } else if (domain === "goal") {
            res = dispatch("goals/add", { name: fallbackTitle, desc: summary });
            okMsg = "Saved to Goals.";
        } else if (domain === "reflection") {
            res = dispatch("reflections/createPeriod", { period: "daily", text: summary || title || url });
            okMsg = "Saved to Reflections.";
        } else {
            res = dispatch("knowledge/create", { title, url, summary });
            okMsg = "Saved to Brain.";
        }
        if (res && res.ok) {
            closeSheet();
            toast(okMsg, false, { tone: "ok", duration: 2200 });
            render();
        } else {
            toast(res?.error || "Could not save shared item.", false, { tone: "warn" });
        }
    });

    if (useNativeModal) { dialog.showModal(); }
    else {
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
    }
    dialog.classList.add("show");
    (titleField.input || urlField.input).focus?.({ preventScroll: true });
}

function applyShareTarget(share) {
    render();
    openShareSaveDialog(share);
}

function applyDeepLinkAction() {
    if (deepLink.share) {
        applyShareTarget(deepLink.share);
        const clean = new URL(location.href);
        clean.searchParams.delete("share_title");
        clean.searchParams.delete("share_text");
        clean.searchParams.delete("share_url");
        history.replaceState?.(null, "", clean.pathname + clean.search + clean.hash);
        deepLink.share = null;
        return;
    }
    if (!deepLink.action && !deepLink.focus) { return; }
    const target = deepLink.action === "checkin"
        ? (document.getElementById("los-adaptive-day") || document.querySelector("[data-los-mood]"))
        : (document.querySelector(".focus-bar, #behindbar, .day-list, #los-adaptive-day"));
    if (target) {
        target.scrollIntoView?.({ behavior: "smooth", block: "center" });
        const focusable = target.matches?.("button, input, select")
            ? target
            : target.querySelector?.("button[data-los-mood], button, input, select");
        focusable?.focus?.({ preventScroll: true });
    }
    if (deepLink.action === "checkin") {
        toast("Quick check-in ready.", false, { tone: "info", duration: 2200 });
    }
    const clean = new URL(location.href);
    clean.searchParams.delete("action");
    clean.searchParams.delete("focus");
    history.replaceState?.(null, "", clean.pathname + clean.search + clean.hash);
    deepLink.action = "";
    deepLink.focus = false;
}

export async function boot() {
    const {
        askPersistent,
        flushStore,
        hasPendingWrites,
        idbReadChangedSlices,
        loadStored,
        getStoreStatus,
        onExternalStoreWrite,
        onStoreConflict,
        persistState,
    } = getStore();
    setPersistence(persistState);   /* the rules save through this; storage is plugged in here, at the start */
    const { storeMode: mode, storeErr: err } = await start({
        load: async () => {
            const data = await loadStored();
            return { data, ...getStoreStatus() };
        },
        persist: askPersistent
    });
    ui.storeReady = true;

    const DANGEROUS_SLICE_KEYS = new Set(["__proto__", "constructor", "prototype", "v"]);
    let tabNoticeShown = false;
    let reconciling = false;

    const isEditingField = () => {
        const el = typeof document !== "undefined" ? document.activeElement : null;
        return Boolean(el && (el.matches?.("input, textarea, select") || el.isContentEditable));
    };

    onExternalStoreWrite(async msg => {
        const changed = Array.isArray(msg?.changed) ? msg.changed.filter(k => k && !DANGEROUS_SLICE_KEYS.has(k)) : [];
        if (!changed.length || hasPendingWrites() || isEditingField() || reconciling) {
            if (!tabNoticeShown) {
                tabNoticeShown = true;
                toast("Updated in another tab. Reload to get the latest changes.", false, { tone: "warn", duration: 6000 });
            }
            return;
        }
        reconciling = true;
        try {
            const { slices } = await idbReadChangedSlices(changed);
            for (const [k, val] of Object.entries(slices)) {
                if (!DANGEROUS_SLICE_KEYS.has(k)) {
                    state[k] = val;
                }
            }
            norm();
            const vault = getVault();
            if (vault?.isVaultUnlocked?.()) {
                await vault.rehydratePlain();
            }
            render();
            toast("Synced latest changes from another tab.", false, { tone: "info", duration: 2500 });
        } catch {
            if (!tabNoticeShown) {
                tabNoticeShown = true;
                toast("Updated in another tab. Reload to get the latest changes.", false, { tone: "warn", duration: 6000 });
            }
        } finally {
            reconciling = false;
        }
    });
    onStoreConflict(info => {
        const msg = info?.overlap?.length
            ? `Concurrent edit in another tab (${info.overlap.join(", ")}). Reload to avoid overwriting.`
            : "Data changed in another tab. Reload to stay in sync.";
        toast(msg, false, { tone: "warn", duration: 7000 });
    });
    if (typeof window !== "undefined") {
        window.addEventListener("pagehide", () => {
            if (hasPendingWrites()) { flushStore(); }
        });
        window.addEventListener("beforeunload", e => {
            if (hasPendingWrites()) {
                flushStore();
                e.preventDefault();
                e.returnValue = "";
            }
        });
    }

    notifyBehind();
    initCommandPalette();
    render();
    applyDeepLinkAction();
    if (mode !== "idb") { toast("Using older browser storage. Your data is still saved. " + err); }
    maybeShowNativeImportPrompt();
}
if (!getPlatform().isNative && "serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.getRegistration().then(reg => {
        if (!reg) { return; }
        const promptUpdate = () => toast("App update ready. Close and reopen or reload to update.");
        if (reg.waiting && navigator.serviceWorker.controller) { promptUpdate(); }
        reg.addEventListener("updatefound", () => {
            const nw = reg.installing;
            if (!nw) { return; }
            nw.addEventListener("statechange", () => {
                if (nw.state === "installed" && navigator.serviceWorker.controller) { promptUpdate(); }
            });
        });
    }).catch(() => { });
}

