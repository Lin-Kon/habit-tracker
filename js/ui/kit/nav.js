import { state, ui } from "#domain/state.js";
import { getIntensityAttributes } from "#domain/intensity.js";
import { TODAY, addDays } from "#domain/time-math.js";

import { onAction, render, withViewTransition } from "#ui/kit/ui-kit.js";
import { html } from "./template.js";

/* nav.js: in-app history for Back and Forward. Keeps the browser's history in step when it is available.
   Imports only the render function and the ui state, so every screen can open another one (navPush) without a cycle. */
export const navList = [null];
export let navIdx = 0, navHS = false;
// Screen-state keys persisted in in-app navigation history snapshots.
const NAV_KEYS = ["view", "sel", "repScope", "rng", "calMode", "calScope", "calDate", "calPick", "editing"];

/** Reset transient UI flags when switching screens or restoring history. */
export function resetTransientUi() {
    ui.armed = null;
    ui.noteOpen = {};
}

// Capture the UI fields needed to restore a screen when navigating backward or forward.
export const navSnap = () => Object.fromEntries(NAV_KEYS.map(k => [k, ui[k]]));
export function navPush() {
    navList[navIdx] = navSnap(); navList.length = navIdx + 1; navList.push(null); navIdx++; try {
        history.pushState({ navIdx }, "");
        navHS = true;
    }
        catch (e) { }
}
export function navApply(i) {
    navList[navIdx] = navSnap();
    navIdx = i;
    const s = navList[i];
    if (!s) { return; }
    for (const k of NAV_KEYS) { ui[k] = s[k]; }
    resetTransientUi();
    withViewTransition(() => {
        render();
        window.scrollTo(0, 0);
    });
}
export function navGo(i) {
    if (i < 0 || i >= navList.length || i === navIdx) { return; }
    if (navHS) {
        const before = navIdx;
        try {
            // Prefer native browser history; apply locally if no popstate arrives.
            history.go(i - navIdx);
            setTimeout(() => {
                if (navIdx === before) { navApply(i); }
            }, 300);
            return;
        }
        catch (e) { }
    }
    navApply(i);
}
export const goBack = () => navGo(navIdx - 1), goForward = () => navGo(navIdx + 1);

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function dateStrip(activeDate = TODAY()) {
    const today = TODAY();
    // Show the six days before today plus today, with the selected date marked active.
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    return html`<div class="date-strip" role="group" aria-label="Last 7 days">${days.map(d => {
        const dt = new Date(d + "T12:00:00");
        const isToday = d === today;
        const isActive = d === activeDate;
        return html`<button type="button" class="date-pill${isActive ? " active" : ""}" data-pickday="${d}" aria-pressed="${String(isActive)}"><span>${isToday ? "Today" : DAY_NAMES[dt.getDay()]}</span><b>${dt.getDate()}</b></button>`;
    })}</div>`;
}
/** Transition to a view with optional selected date, history push, and scroll reset. */
export function navigateTo(view, { sel, push = false, resetNotes = false, scrollTop = true } = {}) {
    ui.moreOpen = false;
    const viewChanged = view !== ui.view;
    if (push && viewChanged) { navPush(); }
    if (sel !== undefined) { ui.sel = sel; }
    ui.view = view;
    if (resetNotes) { ui.noteOpen = {}; }
    ui.armed = null;
    if (viewChanged) {
        withViewTransition(() => {
            render();
            if (typeof window !== "undefined") { window.scrollTo(0, 0); }
        });
    } else {
        render();
        if (scrollTop && typeof window !== "undefined") { window.scrollTo(0, 0); }
    }
}

onAction("data-pickday", el => {
    const d = el.dataset.pickday;
    if (!d) { return; }
    if (d === TODAY()) {
        navigateTo("home");
    } else {
        navigateTo("day", { sel: d });
    }
});
if (typeof window !== "undefined") {
    window.addEventListener("popstate", e => {
        const i = e.state && e.state.navIdx !== undefined ? e.state.navIdx : 0; if (i !== navIdx && i >= 0 && i < navList.length) { navApply(i); }
    });
}

/**
    Sub Menu 
*/
export const MORE_VIEWS = ["more", "guide", "set", "prof"];
// const MORE_ITEMS = [["guide", "🧭", "Guide", "Coach, my plan and weekly note"], ["set", "⚙️", "Settings", "Preferences, display, lock and backup"], ["prof", "👤", "Profile", "Your name, avatar and device sync"]];
const MORE_ITEMS = [["guide", "🧭", "Guide"], ["set", "⚙️", "Settings"], ["prof", "👤", "Profile"]];
export function moreView() {
    // return html`<div class="more">${MORE_ITEMS.map(([v, i, t, s]) => html`<button class="btn tpl" data-view="${v}"><span class="mi">${i}</span>${t}<small>${s}</small></button>`)}</div>`;
    return html`<div class="more">${MORE_ITEMS.map(([v, i, _t, _s]) => html`<button class="btn tpl" data-view="${v}">${i}</button>`)}</div>`;
}

export function syncMoreMenu() {
    if (typeof document === "undefined") { return; }
    const menu = document.getElementById("more-menu");
    const btn = document.querySelector('.bnav button[data-view="more"]');
    if (!menu || !btn) { return; }
    if (!menu.hasChildNodes()) {
        menu.innerHTML = html`${MORE_ITEMS.map(([v, i, t, s = ""]) => html`<button class="more-item" role="menuitem" data-view="${v}"><span class="mi">${i}</span><span><b>${t}</b><small>${s}</small></span></button>`)}`;
    }
    menu.hidden = !ui.moreOpen;
    btn.setAttribute("aria-expanded", String(!!ui.moreOpen));
    menu.querySelectorAll("[data-view]").forEach(el => el.setAttribute("aria-current", el.dataset.view === ui.view ? "page" : "false"));
}

if (typeof document !== "undefined") {
    let moreHoverT;
    const isMouseDevice = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    const openMoreOnHover = e => {
        if (e.pointerType !== "mouse" || !isMouseDevice()) { return; }
        clearTimeout(moreHoverT);
        if (!ui.moreOpen) {
            ui.moreOpen = true;
            syncMoreMenu();
        }
    };

    const closeMoreOnLeave = e => {
        if (e.pointerType !== "mouse" || !isMouseDevice()) { return; }
        clearTimeout(moreHoverT);
        moreHoverT = setTimeout(() => {
            if (ui.moreOpen) {
                ui.moreOpen = false;
                syncMoreMenu();
            }
        }, 160);
    };

    const bindMoreHover = () => {
        const btn = document.querySelector('.bnav button[data-view="more"]');
        const menu = document.getElementById("more-menu");
        if (!btn || !menu || btn.dataset.hoverBound) { return; }
        btn.dataset.hoverBound = "1";

        btn.addEventListener("pointerenter", openMoreOnHover);
        btn.addEventListener("pointerleave", closeMoreOnLeave);
        menu.addEventListener("pointerenter", openMoreOnHover);
        menu.addEventListener("pointerleave", closeMoreOnLeave);
    };

    // Bind immediately if DOM is ready, or once DOMContentLoaded fires
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bindMoreHover);
    } else {
        bindMoreHover();
    }

    document.addEventListener("click", e => {
        if (!ui.moreOpen) { return; }
        if (e.target.closest && (e.target.closest("#more-menu") || e.target.closest('.bnav button[data-view="more"]'))) { return; }
        ui.moreOpen = false;
        syncMoreMenu();
    });

    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && ui.moreOpen) {
            ui.moreOpen = false;
            syncMoreMenu();
            const btn = document.querySelector('.bnav button[data-view="more"]');
            if (btn) { btn.focus(); }
        }
    });
}

export function applyA11y() {
    const A = state.settings.a11y || {}, b = document.body.classList, root = document.documentElement;
    const sysReduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const motion = A.motion || "auto";
    const theme = A.theme || "auto";
    if (theme === "light" || theme === "dark" || theme === "hud") { root.dataset.theme = theme; }
    else { delete root.dataset.theme; }
    const surface = A.surface || "bento";
    if (surface !== "bento") {
        root.dataset.surface = surface;
    } else {
        delete root.dataset.surface;
    }
    const accent = A.accent || "moss";
    if (accent !== "moss") { root.dataset.accent = accent; }
    else { delete root.dataset.accent; }
    b.toggle("hc", !!A.contrast);
    b.toggle("reduce", motion === "reduce" || (motion !== "full" && sysReduce));
    b.toggle("pat", !!A.patterns);
    b.toggle("dys", !!A.dyslexic);
    root.dataset.contrast = A.contrast ? "high" : "normal";
    root.dataset.motion = motion;
    root.dataset.text = String(A.text || 100);
    root.style.fontSize = (A.text || 100) + "%";
    const gi = getIntensityAttributes(state.settings);
    root.dataset.intensity = gi.intensity;
    root.dataset.visualPressure = gi.visualPressure;
    root.dataset.suppressCooling = gi.suppressCooling ? "1" : "0";
}
/* ---- navigation: the bottom bar, the header's Back and Forward, and opening a day */
onAction("data-history", el => {
    if (el.dataset.history === "back") { goBack(); }
    else { goForward(); }
});
onAction("data-view", el => {
    const next = el.dataset.view;
    if (next === "more") {
        ui.moreOpen = !ui.moreOpen;
        syncMoreMenu();
        return;
    }
    navigateTo(next, { push: next !== ui.view });
});
onAction("data-open", el => {
    navPush();
    navigateTo("day", { sel: el.dataset.open, resetNotes: true, scrollTop: true });
});
