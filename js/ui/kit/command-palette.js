import { state, ui, getViewState } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { toggleSleep } from "#application/home-commands.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "./template.js";
import { openFormDialog } from "./dialog.js";
import { render, onAction } from "./ui-kit.js";
import { toast } from "./toast.js";
import { navPush } from "./nav.js";
import { isVoiceInputSupported, triggerVoiceInput } from "./voice-input.js";

/* command-palette.js: zero-dependency Ctrl/Cmd+K quick actions & navigation palette. */

let activeClose = null;
let initialized = false;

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

function buildCommands() {
    const isSleep = Boolean(state.settings?.sleep?.active);
    const focusOn = Boolean(state.focusMode?.active);
    return [
        { id: "go-home", label: "Go to Today", hint: "Navigation", run: () => goView("home") },
        { id: "go-plan", label: "Go to Plan", hint: "Navigation", run: () => goView("plan") },
        { id: "go-insights", label: "Go to Insights", hint: "Navigation", run: () => goView("insights") },
        { id: "go-guide", label: "Go to Coach", hint: "Navigation", run: () => goView("guide") },
        { id: "go-palace", label: "Go to Memory Palace", hint: "Navigation", run: () => goView("palace") },
        { id: "go-set", label: "Open Settings", hint: "Navigation", run: () => goView("set") },
        { id: "go-prof", label: "Open Profile & Sync", hint: "Navigation", run: () => goView("prof") },
        {
            id: "new-idea",
            label: "Capture idea or link",
            hint: "Brain",
            run: async () => {
                const { knowledgeCreateForm } = await import("#ui/views/knowledge-cards.js");
                openFormDialog({
                    title: "Capture idea or link",
                    bodyHtml: knowledgeCreateForm(null),
                    focusSelector: "#kb-create-url",
                });
            },
        },
        {
            id: "new-refl",
            label: "Write reflection",
            hint: "Reflect",
            run: () => {
                openSec["home-reflect"] = true;
                getViewState("homeCards", {}).showReflForm = true;
                goView("home");
                revealSection('[data-sec="home-reflect"]', '[data-sec="home-reflect"] textarea, [data-sec="home-reflect"] input');
            },
        },
        {
            id: "new-plan",
            label: "Draft a plan",
            hint: "Reflect",
            run: () => {
                openSec["home-reflect"] = true;
                getViewState("homeCards", {}).showPlanForm = true;
                goView("home");
                revealSection('[data-sec="home-reflect"]', '[data-sec="home-reflect"] input, [data-sec="home-reflect"] textarea');
            },
        },
        {
            id: "open-qtimer",
            label: "Open Quick Timer",
            hint: "Today",
            run: () => {
                openSec.qtimer = true;
                goView("home");
                revealSection('[data-sec="qtimer"]', '[data-sec="qtimer"] button, [data-sec="qtimer"] input');
            },
        },
        {
            id: "toggle-mood",
            label: "Toggle Mood & Day Context",
            hint: "Today",
            run: () => {
                ui.moodOpen = !ui.moodOpen;
                goView("home");
            },
        },
        {
            id: "explore-home",
            label: "Explore Home & Garden",
            hint: "Today",
            run: () => {
                navPush();
                ui.view = "home";
                ui.exploreHome = true;
                render();
            },
        },
        {
            id: "toggle-sleep",
            label: isSleep ? "Log Awake (end sleep)" : "Start Sleep",
            hint: "Action",
            run: () => {
                const r = toggleSleep();
                toast(r.woke
                    ? `Good morning! Logged ${Math.round(r.mins)} min of sleep.`
                    : (r.paused ? "Good night! Sleep started (active timer saved)." : "Good night! Sleep started."));
            },
        },
        {
            id: "toggle-focus",
            label: focusOn ? "Turn off Focus Mode" : "Turn on Focus Mode",
            hint: "Action",
            run: () => {
                dispatch("focus/set", { active: !focusOn });
                toast(!focusOn ? "Focus Mode on." : "Focus Mode off.", false, { tone: "info", duration: 2000 });
                render();
            },
        },
        ...(isVoiceInputSupported() ? [
            {
                id: "voice-refl",
                label: "Dictate reflection",
                hint: "Voice",
                run: () => {
                    openSec["home-reflect"] = true;
                    getViewState("homeCards", {}).showReflForm = true;
                    goView("home");
                    triggerVoiceInput("refl-text");
                },
            },
            {
                id: "voice-idea",
                label: "Dictate idea or link note",
                hint: "Voice",
                run: () => {
                    openSec["home-brain"] = true;
                    getViewState("knowledge", {}).showForm = true;
                    goView("home");
                    triggerVoiceInput("kb-create-summary");
                },
            },
        ] : []),
    ];
}

function renderList(listEl, items, selectedIdx) {
    if (!items.length) {
        listEl.innerHTML = html`<div class="los-palette-empty meta">No matching commands.</div>`;
        return;
    }
    // html-safe: every item label/hint is escaped through the html`...` tagged template.
    listEl.innerHTML = html`${items.map((cmd, idx) => html`
        <button type="button" class="los-palette-item${idx === selectedIdx ? " active" : ""}" role="option" aria-selected="${String(idx === selectedIdx)}" data-cmd-idx="${idx}">
            <span class="los-palette-label">${cmd.label}</span>
            <span class="los-badge">${cmd.hint}</span>
        </button>`)}`;
}

function createPaletteBackdrop() {
    const dialog = document.createElement("dialog");
    dialog.className = "los-confirm-backdrop los-palette-backdrop los-dialog";
    dialog.setAttribute("aria-label", "Quick actions");
    dialog.innerHTML = html`
      <div class="los-confirm-card los-palette-card">
        <input type="search" class="los-palette-input" placeholder="Type a command or destination…" aria-label="Search commands" autocomplete="off">
        <div class="los-palette-list" role="listbox" aria-label="Commands"></div>
        <div class="los-palette-foot meta">Ctrl/Cmd+K Open · ↑↓ Navigate · Enter Run · Esc Close</div>
      </div>`;
    return dialog;
}

function handlePaletteKey(e, stateRef, listEl, finish) {
    if (e.key === "Escape") { e.preventDefault(); finish(null); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const len = stateRef.filtered.length;
        if (!len) { return; }
        const step = e.key === "ArrowDown" ? 1 : -1;
        stateRef.selected = (stateRef.selected + step + len) % len;
        renderList(listEl, stateRef.filtered, stateRef.selected);
        return;
    }
    if (e.key === "Enter" && stateRef.filtered[stateRef.selected]) {
        e.preventDefault();
        finish(stateRef.filtered[stateRef.selected]);
    }
}

export function closeCommandPalette() {
    if (activeClose) { activeClose(); }
}

export function openCommandPalette() {
    if (typeof document === "undefined" || !document.body) { return; }
    if (activeClose) { activeClose(); return; }

    const prevFocus = document.activeElement;
    const all = buildCommands();
    const stateRef = { filtered: all.slice(), selected: 0 };

    const dialog = createPaletteBackdrop();
    document.body.appendChild(dialog);
    const useNativeModal = typeof dialog.showModal === "function";

    const input = dialog.querySelector(".los-palette-input");
    const listEl = dialog.querySelector(".los-palette-list");
    renderList(listEl, stateRef.filtered, stateRef.selected);

    let done = false;
    const finish = (runCmd) => {
        if (done) { return; }
        done = true;
        if (activeClose === closeOnly) { activeClose = null; }
        document.removeEventListener("keydown", onKey);
        if (useNativeModal && dialog.open) {
            try { dialog.close(); } catch { /* ignore */ }
        }
        dialog.remove();
        if (runCmd) {
            runCmd.run();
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
        const q = input.value.trim().toLowerCase();
        stateRef.filtered = q
            ? all.filter(c => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q))
            : all.slice();
        stateRef.selected = 0;
        renderList(listEl, stateRef.filtered, stateRef.selected);
    });
    listEl?.addEventListener("click", e => {
        const btn = e.target.closest?.("[data-cmd-idx]");
        const idx = btn ? Number(btn.dataset.cmdIdx) : -1;
        if (stateRef.filtered[idx]) { finish(stateRef.filtered[idx]); }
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
