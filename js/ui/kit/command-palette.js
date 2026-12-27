import { state, ui, getViewState } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { buildAppContext } from "#domain/intelligence-context.js";
import {
    GLOBAL_SEARCH_SCOPES,
    buildGlobalSearchIndex,
    searchGlobalIndex,
} from "#domain/global-search.js";
import { toggleSleep } from "#application/home-commands.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "./template.js";
import { openFormDialog } from "./dialog.js";
import { render, onAction } from "./ui-kit.js";
import { toast } from "./toast.js";
import { navPush } from "./nav.js";
import { isVoiceInputSupported, triggerVoiceInput } from "./voice-input.js";

/* command-palette.js: zero-dependency Ctrl/Cmd+K intelligent search & action palette.
   Features scrollable category count pills, adaptive time-of-day + live-state suggestions,
   recent/popular personalization, direct create actions, and optional inline Edit. */

const USAGE_STORAGE_KEY = "lifeos_palette_usage_v1";
let activeClose = null;
let initialized = false;

function readUsageMap() {
    try {
        if (typeof localStorage === "undefined") { return {}; }
        const raw = localStorage.getItem(USAGE_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        return {};
    }
}

function recordUsage(entryId) {
    if (!entryId) { return; }
    try {
        if (typeof localStorage === "undefined") { return; }
        const map = readUsageMap();
        const prev = map[entryId] && typeof map[entryId] === "object" ? map[entryId] : { count: 0, lastUsed: 0 };
        map[entryId] = {
            count: (Number(prev.count) || 0) + 1,
            lastUsed: Date.now(),
        };
        localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(map));
    } catch {
        /* ignore storage quota or privacy-mode errors */
    }
}

function buildLiveContext() {
    return buildAppContext(state, {
        hasActiveTimer: Boolean(ui.ovTimer || ui.ovStop || state.settings?.activeTimer?.running),
    });
}

function goView(view) {
    navPush();
    ui.exploreHome = false;
    ui.view = view;
    render();
}

function revealSection(secSelector, focusSelector) {
    setTimeout(() => {
        const sec = document.querySelector(secSelector);
        if (sec && typeof sec.scrollIntoView === "function") {
            sec.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        const target = (focusSelector && document.querySelector(focusSelector)) || null;
        if (target && typeof target.focus === "function") {
            try { target.focus(); } catch { /* ignore */ }
        }
    }, 0);
}

async function openKnowledgeCaptureDialog({ focusSelector = "#kb-create-url", voiceFieldId = "" } = {}) {
    const { knowledgeCreateForm } = await import("#ui/views/knowledge-cards.js");
    openFormDialog({
        title: "Capture idea or link",
        bodyHtml: knowledgeCreateForm(null),
        focusSelector,
    });
    if (voiceFieldId) {
        triggerVoiceInput(voiceFieldId);
    }
}

async function executeTarget(target) {
    if (!target || typeof target !== "object") { return; }
    switch (target.type) {
        case "view":
            goView(target.view);
            return;
        case "plan-tab": {
            navPush();
            const { openPlanTab } = await import("#ui/views/view-plan.js");
            openPlanTab(target.tab, target.itemId || "");
            return;
        }
        case "insights-tab": {
            navPush();
            const { openInsightsTab } = await import("#ui/views/view-plan.js");
            openInsightsTab(target.tab);
            return;
        }
        case "create-plan-item": {
            const { openPlanCreator } = await import("#ui/views/plan-creator.js");
            openPlanCreator({ kind: target.kind || "task", step: 2 });
            return;
        }
        case "edit-plan-item": {
            const { openPlanEditor } = await import("#ui/views/plan-creator.js");
            openPlanEditor({ kind: target.kind || "task", id: target.itemId || "" });
            return;
        }
        case "palace": {
            navPush();
            ui.exploreHome = false;
            ui.view = "palace";
            if (target.palaceId) {
                const { openPalaceById } = await import("#ui/views/view-memory-palace.js");
                openPalaceById(target.palaceId);
            } else {
                render();
            }
            return;
        }
        case "palace-room": {
            navPush();
            ui.exploreHome = false;
            ui.view = "palace";
            const { openPalaceById } = await import("#ui/views/view-memory-palace.js");
            openPalaceById(target.palaceId, { roomId: target.roomId || "", tab: "explore" });
            return;
        }
        case "palace-tab": {
            navPush();
            ui.exploreHome = false;
            ui.view = "palace";
            const { openPalaceTab } = await import("#ui/views/view-memory-palace.js");
            openPalaceTab(target.tab || "explore");
            return;
        }
        case "create-palace": {
            navPush();
            ui.exploreHome = false;
            ui.view = "palace";
            const { openCreatePalaceForm } = await import("#ui/views/view-memory-palace.js");
            openCreatePalaceForm();
            return;
        }
        case "edit-palace": {
            navPush();
            ui.exploreHome = false;
            ui.view = "palace";
            const { openPalaceById } = await import("#ui/views/view-memory-palace.js");
            openPalaceById(target.palaceId, { showMetaEdit: true });
            return;
        }
        case "knowledge": {
            openSec["home-brain"] = true;
            if (target.itemId) {
                getViewState("knowledge", {}).selectedId = target.itemId;
            }
            goView("home");
            revealSection('[data-sec="home-brain"]', '[data-sec="home-brain"] input, [data-sec="home-brain"] button');
            return;
        }
        case "open-reflection": {
            openSec["home-reflect"] = true;
            goView("home");
            revealSection('[data-sec="home-reflect"]', '[data-sec="home-reflect"] textarea, [data-sec="home-reflect"] input');
            return;
        }
        case "new-idea":
            await openKnowledgeCaptureDialog({ focusSelector: "#kb-create-url" });
            return;
        case "voice-idea":
            await openKnowledgeCaptureDialog({ focusSelector: "#kb-create-summary", voiceFieldId: "kb-create-summary" });
            return;
        case "new-refl":
            openSec["home-reflect"] = true;
            getViewState("homeCards", {}).showReflForm = true;
            goView("home");
            revealSection('[data-sec="home-reflect"]', '[data-sec="home-reflect"] textarea, [data-sec="home-reflect"] input');
            return;
        case "voice-refl":
            openSec["home-reflect"] = true;
            getViewState("homeCards", {}).showReflForm = true;
            goView("home");
            triggerVoiceInput("refl-text");
            return;
        case "new-plan":
            openSec["home-reflect"] = true;
            getViewState("homeCards", {}).showPlanForm = true;
            goView("home");
            revealSection('[data-sec="home-reflect"]', '[data-sec="home-reflect"] input, [data-sec="home-reflect"] textarea');
            return;
        case "open-qtimer":
            openSec.qtimer = true;
            goView("home");
            revealSection('[data-sec="qtimer"]', '[data-sec="qtimer"] button, [data-sec="qtimer"] input');
            return;
        case "toggle-mood":
            ui.moodOpen = !ui.moodOpen;
            goView("home");
            return;
        case "explore-home":
            navPush();
            ui.view = "home";
            ui.exploreHome = true;
            render();
            return;
        case "toggle-sleep": {
            const r = toggleSleep();
            toast(r.woke
                ? `Good morning! Logged ${Math.round(r.mins)} min of sleep.`
                : (r.paused ? "Good night! Sleep started (active timer saved)." : "Good night! Sleep started."));
            return;
        }
        case "toggle-focus": {
            const focusOn = Boolean(state.focusMode?.active);
            dispatch("focus/set", { active: !focusOn });
            toast(!focusOn ? "Focus Mode on." : "Focus Mode off.", false, { tone: "info", duration: 2000 });
            render();
            return;
        }
        default:
            break;
    }
}

function renderPills(pillsEl, result) {
    if (!pillsEl) { return; }
    // Show scrollable category count pills (All, Actions (N), Goals (N), Habits (N), ...)
    const pills = GLOBAL_SEARCH_SCOPES.filter(s => s.id === "all" || s.id === "actions" || (result.counts[s.id] || 0) > 0 || result.scope === s.id);
    // html-safe: labels and counts are escaped through html`...` tagged template.
    pillsEl.innerHTML = html`${pills.map(s => {
        const count = s.id === "all" ? result.total : (result.counts[s.id] || 0);
        const active = result.scope === s.id;
        return html`<button type="button" class="los-palette-pill${active ? " on" : ""}" aria-pressed="${String(active)}" data-cmd-scope="${s.id}">${s.label} (${count})</button>`;
    })}`;
}

function updateActiveOption(listEl, selectedIdx) {
    if (!listEl) { return; }
    const rows = listEl.querySelectorAll("[data-cmd-idx]");
    let activeRow = null;
    for (const row of rows) {
        const isActive = Number(row.dataset.cmdIdx) === selectedIdx;
        row.classList.toggle("active", isActive);
        row.setAttribute("aria-selected", String(isActive));
        if (isActive) { activeRow = row; }
    }
    if (activeRow && typeof activeRow.scrollIntoView === "function") {
        activeRow.scrollIntoView({ block: "nearest" });
    }
}

function renderList(listEl, result, selectedIdx) {
    if (!listEl) { return; }
    if (!result.items.length) {
        listEl.innerHTML = html`<div class="los-palette-empty meta">No matching actions or content.</div>`;
        return;
    }
    const showGroupHeaders = result.groups.length > 1 || result.groups.some(g => g.id === "suggested" || g.id === "recent" || g.id === "popular");
    let flatIdx = 0;
    // html-safe: every label, subtitle, and hint is escaped through html`...` tagged template.
    listEl.innerHTML = html`${result.groups.map(group => {
        const heading = showGroupHeaders
            ? html`<div class="los-palette-group-title">${group.label}${group.total > group.items.length ? ` (${group.items.length} of ${group.total})` : ` (${group.total})`}</div>`
            : "";
        const rows = group.items.map(item => {
            const idx = flatIdx;
            flatIdx += 1;
            const active = idx === selectedIdx;
            return html`
              <div class="los-palette-item${active ? " active" : ""}" role="option" aria-selected="${String(active)}" data-cmd-idx="${idx}">
                <span class="los-palette-item-copy">
                  <span class="los-palette-label">${item.label}</span>
                  ${item.subtitle ? html`<span class="los-palette-sub">${item.subtitle}</span>` : ""}
                </span>
                <span class="los-palette-actions">
                  ${item.editTarget ? html`<button type="button" class="los-palette-edit-btn" data-cmd-edit-idx="${idx}" aria-label="Edit ${item.label}">Edit</button>` : ""}
                  <span class="los-badge">${item.hint}</span>
                </span>
              </div>`;
        });
        return html`${heading}${rows}`;
    })}`;
}

function createPaletteBackdrop() {
    const dialog = document.createElement("dialog");
    dialog.className = "los-confirm-backdrop los-palette-backdrop los-dialog";
    dialog.setAttribute("aria-label", "Search and quick actions");
    dialog.innerHTML = html`
      <div class="los-confirm-card los-palette-card">
        <input type="search" class="los-palette-input" placeholder="Search actions, habits, tasks, goals, rooms, notes…" aria-label="Search actions and content" autocomplete="off">
        <div class="los-palette-pills" role="group" aria-label="Filter results by category"></div>
        <div class="los-palette-list" role="listbox" aria-label="Search results"></div>
        <div class="los-palette-foot meta">Ctrl/Cmd+K Open · ↑↓ Navigate · Enter Open · Shift+Enter Edit · Esc Close</div>
      </div>`;
    return dialog;
}

function handlePaletteKey(e, stateRef, listEl, finish) {
    if (e.key === "Escape") { e.preventDefault(); finish(null); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const len = stateRef.result.items.length;
        if (!len) { return; }
        const step = e.key === "ArrowDown" ? 1 : -1;
        stateRef.selected = (stateRef.selected + step + len) % len;
        updateActiveOption(listEl, stateRef.selected);
        return;
    }
    const current = stateRef.result.items[stateRef.selected];
    if (e.key === "Enter" && current) {
        e.preventDefault();
        const useEdit = Boolean(e.shiftKey && current.editTarget);
        finish(useEdit ? current.editTarget : current.target, current.id);
    }
}

export function closeCommandPalette() {
    if (activeClose) { activeClose(); }
}

export function openCommandPalette() {
    if (typeof document === "undefined" || !document.body) { return; }
    if (activeClose) { activeClose(); return; }

    const prevFocus = document.activeElement;
    const usageMap = readUsageMap();
    const context = buildLiveContext();
    const index = buildGlobalSearchIndex(state, {
        ...context,
        voiceSupported: isVoiceInputSupported(),
    });
    const stateRef = {
        query: "",
        scope: "all",
        selected: 0,
        result: searchGlobalIndex(index, { query: "", scope: "all", usageMap, context }),
    };

    const dialog = createPaletteBackdrop();
    document.body.appendChild(dialog);
    const useNativeModal = typeof dialog.showModal === "function";

    const input = dialog.querySelector(".los-palette-input");
    const pillsEl = dialog.querySelector(".los-palette-pills");
    const listEl = dialog.querySelector(".los-palette-list");

    const refresh = () => {
        stateRef.result = searchGlobalIndex(index, {
            query: stateRef.query,
            scope: stateRef.scope,
            usageMap,
            context,
        });
        stateRef.selected = 0;
        renderPills(pillsEl, stateRef.result);
        renderList(listEl, stateRef.result, stateRef.selected);
        if (listEl) { listEl.scrollTop = 0; }
    };
    refresh();

    let done = false;
    const finish = (target, entryId = "") => {
        if (done) { return; }
        done = true;
        if (activeClose === closeOnly) { activeClose = null; }
        document.removeEventListener("keydown", onKey);
        if (useNativeModal && dialog.open) {
            try { dialog.close(); } catch { /* ignore */ }
        }
        dialog.remove();
        if (target) {
            if (entryId) { recordUsage(entryId); }
            void executeTarget(target);
        } else {
            try { prevFocus?.focus?.({ preventScroll: true }); } catch { /* ignore */ }
        }
    };
    const closeOnly = () => finish(null);
    const onKey = e => handlePaletteKey(e, stateRef, listEl, finish);

    activeClose = closeOnly;
    if (useNativeModal) {
        dialog.addEventListener("cancel", e => { e.preventDefault(); finish(null); });
        dialog.showModal();
    } else {
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
    }
    document.addEventListener("keydown", onKey);
    dialog.addEventListener("click", e => { if (e.target === dialog) { finish(null); } });
    input?.addEventListener("input", () => {
        stateRef.query = input.value || "";
        refresh();
    });
    pillsEl?.addEventListener("click", e => {
        const pill = e.target.closest?.("[data-cmd-scope]");
        if (!pill) { return; }
        stateRef.scope = pill.dataset.cmdScope || "all";
        refresh();
        input?.focus?.({ preventScroll: true });
    });
    listEl?.addEventListener("click", e => {
        const editBtn = e.target.closest?.("[data-cmd-edit-idx]");
        if (editBtn) {
            e.stopPropagation();
            const eIdx = Number(editBtn.dataset.cmdEditIdx);
            const entry = stateRef.result.items[eIdx];
            if (entry?.editTarget) { finish(entry.editTarget, entry.id); }
            return;
        }
        const row = e.target.closest?.("[data-cmd-idx]");
        const idx = row ? Number(row.dataset.cmdIdx) : -1;
        const entry = stateRef.result.items[idx];
        if (entry?.target) { finish(entry.target, entry.id); }
    });

    const focusInput = () => { dialog.classList.add("show"); input?.focus?.({ preventScroll: true }); };
    if (typeof requestAnimationFrame === "function") { requestAnimationFrame(focusInput); }
    else { focusInput(); }
}

export function initCommandPalette() {
    if (initialized || typeof document === "undefined") { return; }
    initialized = true;
    onAction("data-cmd-open", () => openCommandPalette());
    document.addEventListener("keydown", e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !e.shiftKey && !e.altKey) {
            e.preventDefault();
            openCommandPalette();
        }
    });
}
