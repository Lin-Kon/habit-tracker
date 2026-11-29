import { applyA11y, moreView, navIdx, navList, navSnap } from "./nav.js";
import { holReset } from "./holidays.js";
import { act, isDone } from "./core.js";
import { state, ui } from "./state.js";
import { runHtml, tSigSync } from "./timers.js";
import { barOf, insightsView, planView } from "./view-plan.js";
import { avatarHtml, profileView } from "./view-profile.js";
import { homeView } from "./view-home.js";
import { dayView } from "./view-day.js";
import { overlapBlock, pomodoroSection, timelineHtml } from "./insights.js";
import { calView } from "./view-calendar.js";
import { repView } from "./view-reports.js";
import { guideView } from "./view-guide.js";
import { habitsScreen } from "./view-habits.js";
import { settingsView } from "./view-settings.js";
import { goalsView } from "./view-goals.js";
import { mountRings, render, setRenderer } from "./ui-kit.js";
import { onCommit } from "./commit.js";
import { onBadgesUnlocked } from "./badges.js";
import { toast } from "./toast.js";
import { armIdle } from "./vault.js";

/* ui.js: render(), the More menu and in-app navigation history (Back and Forward buttons, kept in sync with the browser history when it is available). */
export function renderScreen() {
    applyA11y();
    holReset();
    const A = act(), n = A.filter(h => isDone(h, ui.sel)).length;
    navList[navIdx] = navSnap();
    document.getElementById("runbar").innerHTML = ui.view === "home" ? "" : runHtml();
    const subs = { prof: "Your profile and device sync", home: "Focus now, track the rest", day: A.length ? n + " of " + A.length + " done" : "No habits yet", plan: "Calendar, habits and goals", insights: "Reports and achievements", cal: "Weekly detail, monthly overview", rep: "Totals, trends, time and combinations", guide: "Guidance, small steps and achievements", hab: "Add, edit and archive", set: "Templates, categories and backup", goals: "Goals, objectives and progress", more: "More from Life OS" };
    document.getElementById("sub").textContent = subs[ui.view];
    document.getElementById("back").disabled = navIdx <= 0;
    document.getElementById("fwd").disabled = navIdx >= navList.length - 1;
    document.querySelectorAll(".bnav button").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === barOf(ui.view)));
    const screens = {
        prof: profileView, home: homeView, plan: planView, insights: insightsView, more: moreView,
        day: () => dayView() + timelineHtml(ui.sel),
        cal: calView, rep: () => repView() + overlapBlock(), guide: guideView, hab: habitsScreen,
        set: () => settingsView() + pomodoroSection(), goals: goalsView,
    };
    document.getElementById("view").innerHTML = screens[ui.view]();
    mountRings(document.getElementById("view"));
    const av = document.getElementById("avatar");
    if (av)
        av.innerHTML = avatarHtml(32);
    if (typeof tSigSync === "function")
        tSigSync();
    armIdle();
    document.body.classList.toggle("pat", !!state.settings.patterns);
    document.body.classList.toggle("dys", !!state.settings.dyslexic);
}
setRenderer(renderScreen);
onCommit(render);   /* this front end redraws after every committed change */
onBadgesUnlocked(fresh => toast("🏆 Badge unlocked: " + fresh.map(b => b.icon + " " + b.name).join(", ")));
