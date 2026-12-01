import { state, ui } from "./state.js";
import { html } from "./template.js";
import { onAction, render } from "./ui-kit.js";

/* nav.js: in-app history for Back and Forward. Keeps the browser's history in step when it is available.
   Imports only the render function and the ui state, so every screen can open another one (navPush) without a cycle. */
export const navList = [null];
export let navIdx = 0, navHS = false;
export const navSnap = () => ({ view: ui.view, sel: ui.sel, repScope: ui.repScope, rng: ui.rng, calMode: ui.calMode, calScope: ui.calScope, calDate: ui.calDate, calPick: ui.calPick, editing: ui.editing });
export function navPush() { navList[navIdx] = navSnap(); navList.length = navIdx + 1; navList.push(null); navIdx++; try {
    history.pushState({ navIdx }, "");
    navHS = true;
}
catch (e) { } }
export function navApply(i) {
    navList[navIdx] = navSnap();
    navIdx = i;
    const s = navList[i];
    if (!s)
        return;
    ui.view = s.view;
    ui.sel = s.sel;
    ui.repScope = s.repScope;
    ui.rng = s.rng;
    ui.calMode = s.calMode;
    ui.calScope = s.calScope;
    ui.calDate = s.calDate;
    ui.calPick = s.calPick;
    ui.editing = s.editing;
    ui.armed = null;
    ui.noteOpen = {};
    render();
    window.scrollTo(0, 0);
}
export function navGo(i) {
    if (i < 0 || i >= navList.length || i === navIdx)
        return;
    if (navHS) {
        const before = navIdx;
        try {
            history.go(i - navIdx);
            setTimeout(() => { if (navIdx === before)
                navApply(i); }, 300);
            return;
        }
        catch (e) { }
    }
    navApply(i);
}
export const goBack = () => navGo(navIdx - 1), goForward = () => navGo(navIdx + 1);
if (typeof window !== "undefined")
    window.addEventListener("popstate", e => { const i = e.state && e.state.navIdx !== undefined ? e.state.navIdx : 0; if (i !== navIdx && i >= 0 && i < navList.length)
        navApply(i); });
export const MORE_VIEWS = ["more", "guide", "set", "prof"];
const MORE_ITEMS = [["guide", "🧭", "Guide", "Coach, my plan and weekly note"], ["set", "⚙️", "Settings", "Templates, categories, backup and timers"], ["prof", "👤", "Profile", "Your name, avatar and device sync"]];
export function moreView() {
    return html`<div class="more">${MORE_ITEMS.map(([v, i, t, s]) => html`<button class="btn tpl" data-view="${v}"><span class="mi">${i}</span>${t}<small>${s}</small></button>`)}</div>`;
}
export function applyA11y() {
    const A = state.settings.a11y || {}, b = document.body.classList, root = document.documentElement;
    const sysReduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const motion = A.motion || "auto";
    b.toggle("hc", !!A.contrast);
    b.toggle("reduce", motion === "reduce" || (motion !== "full" && sysReduce));
    b.toggle("pat", !!A.patterns);
    b.toggle("dys", !!A.dyslexic);
    root.dataset.contrast = A.contrast ? "high" : "normal";
    root.dataset.motion = motion;
    root.dataset.text = String(A.text || 100);
    root.style.fontSize = (A.text || 100) + "%";
}
/* ---- navigation: the bottom bar, the header's Back and Forward, and opening a day */
onAction("data-history", el => { if (el.dataset.history === "back")
    goBack();
else
    goForward(); });
onAction("data-view", el => {
    const next = el.dataset.view;
    if (next !== ui.view) {
        navPush();
        ui.view = next;
    }
    ui.armed = null;
    render();
});
onAction("data-open", el => {
    navPush();
    ui.sel = el.dataset.open;
    ui.view = "day";
    ui.noteOpen = {};
    render();
    window.scrollTo(0, 0);
});
