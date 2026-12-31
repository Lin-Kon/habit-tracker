import { ui } from "#domain/state.js";
import { onBadgesUnlocked } from "#domain/badges.js";
import { act, isDone } from "#domain/habits.js";
import { holReset } from "#domain/holidays.js";

import { onCommit } from "#application/commit.js";
import { dispatch } from "#application/dispatcher.js";
import { getVault } from "#application/ports.js";

import { overlapBlock, timelineHtml } from "#ui/insights.js";
import { runHtml, tSigSync } from "#ui/timers.js";
import { syncNotifications } from "#ui/notifications.js";

import { applyA11y, moreView, navIdx, navList, navSnap, syncMoreMenu } from "#ui/kit/nav.js";
import { observeCardDensity, mountRings, render, setRenderer } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

import { calView } from "#ui/views/view-calendar.js";
import { dayView } from "#ui/views/view-day.js";
import { goalsView } from "#ui/views/view-goals.js";
import { guideView } from "#ui/views/view-guide.js";
import { habitsScreen } from "#ui/views/view-habits.js";
import { homeView } from "#ui/views/view-home.js";
import { discoverView } from "#ui/views/view-discover.js";
import { barOf, insightsView, loadReportsView, planView } from "#ui/views/view-plan.js";
import { avatarHtml, avatarSize, profileView } from "#ui/views/view-profile.js";
import { settingsView } from "#ui/views/view-settings.js";

/* Lazy-loaded secondary views keep initial startup lean. */
let timerMod = null;
let timerLoading = false;
function loadTimerView() {
    if (timerMod) {
        return timerMod.timerView();
    }
    if (!timerLoading) {
        timerLoading = true;
        import("#ui/views/view-timer.js").then(m => {
            timerMod = m;
            if (ui.view === "timer") { renderScreen(); }
        }).catch(() => {
            timerLoading = false;
        });
    }
    return `<section class="gcard"><p class="meta">Loading Timer…</p></section>`;
}
let routineMod = null;
let routineLoading = false;
function loadRoutineView() {
    if (routineMod) {
        return routineMod.routineView();
    }
    if (!routineLoading) {
        routineLoading = true;
        import("#ui/views/view-routine.js").then(m => {
            routineMod = m;
            if (ui.view === "routine") { renderScreen(); }
        }).catch(() => {
            routineLoading = false;
        });
    }
    return `<section class="gcard"><p class="meta">Loading Daily Routine…</p></section>`;
}
let palaceMod = null;
let palaceLoading = false;
function loadPalaceView() {
    if (palaceMod) {
        return palaceMod.memoryPalaceView();
    }
    if (!palaceLoading) {
        palaceLoading = true;
        import("#ui/views/view-memory-palace.js").then(m => {
            palaceMod = m;
            if (ui.view === "palace") { renderScreen(); }
        }).catch(() => {
            palaceLoading = false;
        });
    }
    return `<section class="gcard"><p class="meta">Loading Memory Palace…</p></section>`;
}

let adminMod = null;
let adminLoading = false;
function loadAdminView() {
    if (adminMod) {
        return adminMod.adminView();
    }
    if (!adminLoading) {
        adminLoading = true;
        import("#ui/views/view-admin.js").then(m => {
            adminMod = m;
            if (ui.view === "admin") { renderScreen(); }
        }).catch(() => {
            adminLoading = false;
        });
    }
    return `<section class="gcard"><p class="meta">Loading Admin Console…</p></section>`;
}

/* ui.js: render(), the More menu and in-app navigation history (Back and Forward buttons, kept in sync with the browser history when it is available). */
function focusKey(root) {
    const el = document.activeElement;
    if (!el || !root.contains(el)) { return null; }
    if (el.id) { return { sel: "#" + CSS.escape(el.id), start: el.selectionStart, end: el.selectionEnd }; }
    const attrs = ["data-id", "data-d", "data-slot", "data-f", "data-cmode", "data-view", "data-tsort", "data-tcat"];
    const parts = attrs.filter(a => el.hasAttribute(a)).map(a => `[${a}="${CSS.escape(el.getAttribute(a))}"]`);
    return parts.length ? { sel: el.tagName.toLowerCase() + parts.join(""), start: el.selectionStart, end: el.selectionEnd } : null;
}

function restoreFocus(root, fk) {
    if (!fk) { return; }
    const next = root.querySelector(fk.sel);
    if (!next || next === document.activeElement) { return; }
    next.focus({ preventScroll: true });
    if (typeof fk.start === "number" && typeof next.setSelectionRange === "function") {
        try { next.setSelectionRange(fk.start, fk.end); } catch (e) { }
    }
}

let lastView = null;

function syncProps(oldEl, newEl, prevAttrVal) {
    const tag = oldEl.tagName;
    if (tag === "INPUT") {
        if (oldEl.type === "checkbox" || oldEl.type === "radio") {
            if (oldEl.checked !== newEl.checked) { oldEl.checked = newEl.checked; }
        } else if (oldEl !== document.activeElement && oldEl.value !== newEl.value) {
            const nextAttrVal = newEl.getAttribute("value");
            if (prevAttrVal !== nextAttrVal) { oldEl.value = newEl.value; }
        }
    } else if (tag === "TEXTAREA" && oldEl !== document.activeElement) {
        if (oldEl.value !== newEl.value && prevAttrVal !== newEl.textContent) { oldEl.value = newEl.value; }
    } else if (tag === "SELECT" && oldEl !== document.activeElement) {
        const nextAttrVal = newEl.querySelector("option[selected]")?.getAttribute("value") ?? null;
        if (oldEl.value !== newEl.value && prevAttrVal !== nextAttrVal) { oldEl.value = newEl.value; }
    }
}

function morphChildren(oldParent, newParent) {
    const oldKids = [...oldParent.childNodes], newKids = [...newParent.childNodes];
    const max = Math.max(oldKids.length, newKids.length);
    for (let i = 0; i < max; i++) {
        const o = oldKids[i], n = newKids[i];
        if (!n) {
            oldParent.removeChild(o);
        } else if (!o) {
            oldParent.appendChild(n);
        } else if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) {
            oldParent.replaceChild(n, o);
        } else if (o.nodeType === Node.TEXT_NODE || o.nodeType === Node.COMMENT_NODE) {
            if (o.nodeValue !== n.nodeValue) { o.nodeValue = n.nodeValue; }
        } else if (o.nodeName.toLowerCase() === "svg") {
            if (o.outerHTML !== n.outerHTML) { oldParent.replaceChild(n, o); }
        } else {
            const oTag = o.tagName;
            const prevAttrVal = oTag === "INPUT"
                ? o.getAttribute("value")
                : oTag === "TEXTAREA"
                    ? o.textContent
                    : oTag === "SELECT"
                        ? (o.querySelector("option[selected]")?.getAttribute("value") ?? null)
                        : null;
            for (const a of [...o.attributes]) { if (!n.hasAttribute(a.name)) { o.removeAttribute(a.name); } }
            for (const a of [...n.attributes]) { if (o.getAttribute(a.name) !== a.value) { o.setAttribute(a.name, a.value); } }
            morphChildren(o, n);
            syncProps(o, n, prevAttrVal);
        }
    }
}

function morphHtml(root, nextHtml) {
    const tpl = document.createElement("template");
    // html-safe: nextHtml is produced by escaping html`...` view renderers
    tpl.innerHTML = nextHtml;
    morphChildren(root, tpl.content);
}

export function renderScreen() {
    applyA11y();
    holReset();
    const A = act(), n = A.filter(h => isDone(h, ui.sel)).length;
    navList[navIdx] = navSnap();
    // html-safe: runHtml() uses the escaping html`...` tagged template
    document.getElementById("runbar").innerHTML = (ui.view === "home" || ui.view === "timer") ? "" : runHtml();
    const subs = {
        prof: "Your profile and device sync", home: "Focus now, track the rest",
        day: A.length ? n + " of " + A.length + " done" : "No habits yet",
        plan: "", discover: "", insights: "Reports and achievements",
        cal: "Weekly detail, monthly overview", rep: "Totals, trends, time and combinations",
        guide: "Guidance, small steps and achievements",
        hab: "Add, edit and archive", set: "Preferences, display, lock and backup",
        goals: "Goals, objectives and progress", more: "More from Life OS",
        timer: "Focus, background tracks and session log",
        routine: "Time blocks, saved presets and weekly schedule",
        admin: "Limits, diagnostics and admin controls"
    };
    const subEl = document.getElementById("sub");
    if (subEl) {
        const subText = subs[ui.view] || "";
        subEl.textContent = subText;
        subEl.hidden = !subText;
    }
    const appMenu = document.getElementById("app-menu");
    const menuBtn = document.getElementById("menu-btn");
    if (lastView !== null && lastView !== ui.view && appMenu && !appMenu.hidden) {
        appMenu.hidden = true;
        menuBtn?.setAttribute("aria-expanded", "false");
    }
    // document.getElementById("back").disabled = navIdx <= 0;
    // document.getElementById("fwd").disabled = navIdx >= navList.length - 1;
    document.querySelectorAll(".bnav button").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === barOf(ui.view)));
    syncMoreMenu();
    syncNotifications();
    const screens = {
        palace: loadPalaceView,
        admin: loadAdminView,
        prof: profileView, home: homeView, plan: planView, discover: discoverView, insights: insightsView, more: moreView,
        day: () => dayView() + timelineHtml(ui.sel),
        cal: calView, rep: () => loadReportsView() + overlapBlock(), guide: guideView, hab: habitsScreen,
        set: settingsView, goals: goalsView, timer: loadTimerView, routine: loadRoutineView,
    };
    const viewEl = document.getElementById("view");
    const fk = focusKey(viewEl);
    const brandH1 = document.querySelector(".hdr-brand h1");
    if (brandH1) {
        if (ui.view === "timer") {
            if (brandH1.textContent !== "Timer") { brandH1.textContent = "Timer"; }
        } else if (ui.view === "routine") {
            if (brandH1.textContent !== "Daily Routine") { brandH1.textContent = "Daily Routine"; }
        } else if (ui.view !== "discover" && ui.view !== "plan" && ui.view !== "guide" && ui.view !== "home" && brandH1.textContent !== "Life OS") {
            brandH1.textContent = "Life OS";
        }
    }
    const screenFn = typeof screens[ui.view] === "function" ? screens[ui.view] : screens.home;
    const nextHtml = screenFn();
    if (lastView === ui.view) { morphHtml(viewEl, nextHtml); }
    // html-safe: nextHtml is produced by escaping html`...` view renderers
    else { viewEl.innerHTML = nextHtml; }
    if (ui.view === "palace" && palaceMod && !viewEl.dataset.mpBound) {
        viewEl.dataset.mpBound = "1";
        palaceMod.bindMemoryPalace(viewEl);
    }
    lastView = ui.view;
    mountRings(viewEl);
    observeCardDensity(viewEl);
    restoreFocus(viewEl, fk);
    const av = document.getElementById("avatar");
    // html-safe: avatarHtml() uses the escaping html`...` tagged template
    if (av) { av.innerHTML = avatarHtml(avatarSize("nav")); }
    if (typeof tSigSync === "function") { tSigSync(); }
    getVault().armIdle();
}
setRenderer(renderScreen);
onCommit(render);   /* this front end redraws after every committed change */
onBadgesUnlocked(fresh => {
    const names = fresh.map(b => b.icon + " " + b.name).join(", ");
    dispatch("notifications/enqueue", {
        title: "Badge unlocked!",
        body: names,
        priority: "low",
        kind: "badge",
        actionView: "insights",
    });
    toast("🏆 Badge unlocked: " + names);
});

if (typeof document !== "undefined" && !document.documentElement.dataset.appMenuBound) {
    document.documentElement.dataset.appMenuBound = "1";
    const closeAppMenu = () => {
        const menu = document.getElementById("app-menu");
        const btn = document.getElementById("menu-btn");
        if (menu && !menu.hidden) {
            menu.hidden = true;
            btn?.setAttribute("aria-expanded", "false");
        }
    };
    document.addEventListener("click", e => {
        const target = e.target;
        const btn = target instanceof Element ? target.closest("[data-app-menu-toggle]") : null;
        if (btn) {
            const menu = document.getElementById("app-menu");
            if (!menu) { return; }
            const open = menu.hidden;
            menu.hidden = !open;
            btn.setAttribute("aria-expanded", String(open));
            return;
        }
        const menu = document.getElementById("app-menu");
        if (!menu || menu.hidden) { return; }
        if (target instanceof Element && target.closest("#app-menu [role='menuitem']")) {
            closeAppMenu();
            return;
        }
        if (!(target instanceof Element && target.closest("#app-menu"))) {
            closeAppMenu();
        }
    });
    document.addEventListener("keydown", e => {
        if (e.key === "Escape") { closeAppMenu(); }
    });
}
