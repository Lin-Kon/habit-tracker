import { state, ui, getViewState } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { safeColor } from "#domain/habits.js";
import { homeDomainSnapshot, homeTimers, pickNextAction, rankHomeUtilities } from "#domain/home-logic.js";
import { selectOpenTasks } from "#domain/selectors.js";
import { parseVoiceLogTranscript } from "#domain/voice-log.js";
import { normalizeVoiceSettings, voiceLangToBcp47 } from "#domain/voice-prefs.js";
import { openFriendChat } from "#ui/chat.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { toggleFeelingCheckInDialog } from "./mood-card.js";
import { feelingDetailView } from "./feeling-detail.js";
import { routineHomeCard } from "./routine-card.js";
import { isSimpleScreen } from "#domain/ui-mode.js"; import { simpleHomeView } from "./simple-home.js";
import { exploreHomeView } from "./explore-home.js";
import { welcomeReturnCard } from "./home-cards.js";
import { homeOverviewStrip, homeSecondarySystems, renderCalmNextAction } from "./home-hub-sections.js";
import { TODAY, addDays, fmtClock, hmFmt } from "#domain/time-math.js";
import { planToday } from "#domain/today-logic.js";
import { mmss, stillTimingDue, orphDue } from "#domain/timer-logic.js";
import { byName } from "#domain/today-logic.js";

import { cancelSleep, clearRoughDay, isLikelyBedtime, setRoughDay, takeRestDay, undoRestDay } from "#application/home-commands.js";
import { setAmount, toggleDone } from "#application/log-commands.js";
import { dispatch } from "#application/dispatcher.js";

import { adjustChips, orphCard } from "#ui/timers.js";
import { dateStrip } from "#ui/kit/date-strip.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { html, markup } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { getSpeechRecognitionCtor, isVoiceInputSupported, triggerVoiceInput } from "#ui/kit/voice-input.js";
import { confirmVoiceLogDialog } from "#ui/kit/voice-log-dialog.js";
import { todayPrefs, todayListBody, todayHeader } from "./view-today.js";
import { openSleepDialog } from "./sleep-dialog.js";
import { ic } from "./view-day.js";

const MOOD_EMOJIS = ["", "😞", "😕", "😐", "🙂", "😄"];

/* view-home.js: the Today tab.
   Order: compact Yesterday/Tomorrow jump bar, priority-sorted quick utility bar (top 4 inline + overflow ⋮), optional expanded feeling drawer,
   active timers (when running), hero progress + next up, today's habits, and a slim quick-start timer strip. */
const HOME_UTIL_INLINE_LIMIT = 4;

function renderHomeUtilInline(id, ctx) {
    const { active, sleepLabel, sleepAria, sleepElapsed, moodText, los } = ctx;
    if (id === "mood") {
        return html`<button type="button" class="btn-ghost home-util-btn${ui.moodOpen ? " on" : ""}" data-mood-toggle aria-expanded="${String(!!ui.moodOpen)}" title="Feeling and day context">${moodText}</button>`;
    }
    if (id === "sleep") {
        return html`<button type="button" class="btn-ghost home-util-btn" data-sleeptog aria-pressed="${String(!!active)}" aria-label="${sleepAria}">${sleepLabel}${sleepElapsed}</button>`;
    }
    if (id === "focus") {
        return html`<section aria-label="Focus Mode and Alerts" class="home-util-slot">
            <button type="button" class="btn-ghost home-util-btn${los.focusActive ? " on" : ""}" data-los-focus="${los.focusActive ? "0" : "1"}" aria-pressed="${String(!!los.focusActive)}">${los.focusActive ? "🔕 Focus" : "🔔 Focus"}${los.notificationsCount > 0 ? html` <span class="set-badge">${los.notificationsCount}</span>` : ""}</button>
        </section>`;
    }
    if (id === "pomo") {
        return html`<button type="button" class="btn-ghost home-util-btn" data-view="timer" aria-label="Open timer">⏱ Timer</button>`;
    }
    if (id === "voice") {
        return html`<button type="button" class="btn-ghost home-util-btn" data-quick-voice aria-label="Voice capture" title="Voice capture: habit, task, promise, goal, idea, mood, or reflection">🎙️ Voice</button>`;
    }
    return html`<button type="button" class="btn-ghost home-util-btn" data-explore-open aria-label="Explore home">🏡 Explore</button>`;
}

function toHomeUtilMenuItem(id, ctx) {
    const { active, moodText, los } = ctx;
    if (id === "mood") {
        return { label: moodText, attr: "data-mood-toggle", active: Boolean(ui.moodOpen), expanded: Boolean(ui.moodOpen) };
    }
    if (id === "sleep") {
        return { label: active ? `☀️ Awake (${hmFmt(Math.max(0, (Date.now() - active) / 60000))})` : "🌙 Sleep", attr: "data-sleeptog", active: Boolean(active), pressed: Boolean(active) };
    }
    if (id === "focus") {
        const count = Number(los.notificationsCount) || 0;
        return { label: `${los.focusActive ? "🔕 Focus" : "🔔 Focus"}${count > 0 ? ` (${count})` : ""}`, attr: "data-los-focus", value: los.focusActive ? "0" : "1", active: Boolean(los.focusActive), pressed: Boolean(los.focusActive) };
    }
    if (id === "pomo") {
        return { label: "⏱ Timer", attr: "data-view", value: "timer" };
    }
    if (id === "voice") {
        return { label: "🎙️ Voice capture", attr: "data-quick-voice" };
    }
    return { label: "🏡 Explore home", attr: "data-explore-open" };
}

export function homeUtilities(T, los) {
    const sleep = state.settings.sleep || {};
    const active = sleep.active;
    const ctx = {
        active,
        sleepLabel: active ? (sleep.activeKind === "nap" ? "☀️ End nap" : "☀️ Awake") : "🌙 Sleep",
        sleepAria: active ? (sleep.activeKind === "nap" ? "End nap" : "I'm awake") : "Sleep or nap",
        sleepElapsed: active ? html` <span class="meta">(${hmFmt(Math.max(0, (Date.now() - active) / 60000))})</span>` : "",
        P: T.pomo,
        moodText: los.activeShock !== "none" ? `${MOOD_EMOJIS[los.latestMood.mood] || "🙂"} ${los.schedule.mode}` : `${MOOD_EMOJIS[los.latestMood.mood] || "🙂"} Mood`,
        los,
    };
    const order = rankHomeUtilities({
        sleepStart: sleep.start,
        sleepEnd: sleep.end,
        sleepActive: Boolean(active),
        focusActive: Boolean(los.focusActive),
        notificationsCount: Number(los.notificationsCount) || 0,
        pomoOn: Boolean(ctx.P.on),
        timerActive: T.mode === "running" || T.mode === "break",
        moodOpen: Boolean(ui.moodOpen),
        hasMoodToday: Array.isArray(los.recentMoods) && los.recentMoods.some(e => e.date === TODAY()),
        hasActiveShock: los.activeShock !== "none",
        voiceSupported: isVoiceInputSupported(),
    });
    const inlineIds = order.slice(0, HOME_UTIL_INLINE_LIMIT);
    const overflowItems = order.slice(HOME_UTIL_INLINE_LIMIT).map(id => toHomeUtilMenuItem(id, ctx));
    return html`<div class="home-utils" role="toolbar" aria-label="Quick toggles"><div class="home-utils-inline">${inlineIds.map(id => renderHomeUtilInline(id, ctx))}</div>${overflowItems.length ? overflowMenu({ label: "More quick actions", title: "More quick actions", className: "home-utils-more", items: overflowItems }) : ""}</div>`;
}

function syncHomeHeaderTitle() {
    if (typeof document === "undefined") { return; }
    const h1 = document.querySelector(".hdr-brand h1");
    if (!h1) { return; }
    const title = ui.feelingDetailDate ? "Feeling" : (ui.exploreHome ? "Explore" : "Life OS");
    if (h1.textContent !== title) { h1.textContent = title; }
}

function renderFocusBanner() {
    const approvedPlan = (state.periodPlans || []).find(p => p && p.status === "approved");
    if (!approvedPlan) { return ""; }
    const approvedCount = (approvedPlan.goalIds || []).length + (approvedPlan.taskIds || []).length + (approvedPlan.habitIds || []).length + (approvedPlan.knowledgeIds || []).length;
    return html`<div class="los-card los-focus-plan" aria-label="Active plan focus">
        <div class="row wrap los-focus-plan-row">
            <span class="meta"><b>${approvedPlan.period} focus:</b> ${approvedPlan.title}${approvedCount ? ` · ${approvedCount} linked` : ""}</span>
            <span class="los-badge los-badge-active">Approved</span>
        </div>
    </div>`;
}

function renderSleepBanner({ pendingCount, needsReflection }) {
    const sleep = state.settings.sleep || {};
    if (sleep.active) {
        return html`<div class="los-card sleep-active-bar" role="status" aria-live="polite">
            <span class="meta"><b>${sleep.activeKind === "nap" ? "Nap" : "Night sleep"} running</b> · ${hmFmt(Math.max(0, (Date.now() - Number(sleep.active)) / 60000))}</span>
            <div class="row sleep-active-actions">
                <button type="button" class="btn-ghost" data-sleeptog>${sleep.activeKind === "nap" ? "End nap" : "Wake up"}</button>
                <button type="button" class="btn-ghost" data-sleep-discard-inline="1">Discard</button>
            </div>
        </div>`;
    }
    if (isLikelyBedtime(new Date(), sleep.start) && (pendingCount > 0 || needsReflection)) {
        const parts = [];
        if (pendingCount > 0) { parts.push(`${pendingCount} left`); }
        if (needsReflection) { parts.push("reflection open"); }
        return html`<div class="los-card sleep-active-bar" role="status" aria-live="polite">
            <span class="meta">Ready to wind down?${parts.length ? ` · ${parts.join(", ")}` : ""}</span>
            <button type="button" class="btn-ghost" data-sleeptog>End of day</button>
        </div>`;
    }
    return "";
}

function renderHomeDayJump(t) {
    const yesterday = addDays(t, -1);
    const tomorrow = addDays(t, 1);
    const yesterdayPending = planToday({ t: yesterday }).pending.length;
    const tomorrowScheduled = planToday({ t: tomorrow }).all.length;
    return dateStrip(t, {
        dates: [yesterday, tomorrow],
        label: "Yesterday and tomorrow",
        plain: true,
        formatLabel: (_iso, { isYesterday, isTomorrow, weekday }) => (isYesterday ? "‹ Yesterday" : isTomorrow ? "Tomorrow ›" : weekday),
        formatSub: () => "",
        getDayMeta: d => {
            if (d === yesterday && yesterdayPending > 0) {
                return { dot: true, ariaLabel: `Yesterday, ${yesterdayPending} unlogged` };
            }
            if (d === tomorrow && tomorrowScheduled > 0) {
                return { dot: true, ariaLabel: `Tomorrow, ${tomorrowScheduled} scheduled` };
            }
            return null;
        },
        className: "home-day-jump",
    });
}

export function homeView() {
    syncHomeHeaderTitle();
    if (ui.feelingDetailDate) { return feelingDetailView(ui.feelingDetailDate); }
    if (isSimpleScreen(state.settings, "home")) { return simpleHomeView(); }
    if (ui.exploreHome) { return exploreHomeView() };
    const t = TODAY();
    const p = todayPrefs();
    const plan = planToday({ sort: p.sort, cat: p.cat, t });
    const T = homeTimers();
    const los = buildLifeOsViewModel(t);
    const hasTools = Boolean(orphDue() || T.mode === "running" || T.active || T.mode === "break" || (T.mode === "ready" && T.ready.any));
    const sideCards = hasTools
        ? html`${orphCard()}${T.mode === "running" ? runningCard(T) : ""}${T.active ? backgroundCard(T) : ""}${T.mode === "break" ? breakCard(T) : ""}${T.mode === "ready" && T.ready.any ? readyCard(T) : ""}`
        : "";
    const snap = homeDomainSnapshot(state, { habitsDone: plan.all.filter(x => x.done).length, habitsTotal: plan.all.length, today: t });
    const hasReflectionToday = (state.periodReflections || []).some(r =>
        r && r.period === "daily" && String(r.date || r.createdAt || "").slice(0, 10) === t
    );
    const nextAction = pickNextAction(plan, { ...los, openTasks: selectOpenTasks(state.tasks), needsReflection: !hasReflectionToday }, T);
    const listCount = plan.pending.length;
    const todayListOpen = openSec["today-list"] === true;
    return html`
    <div class="today-page">
        ${homeUtilities(T, los)}
        ${renderSleepBanner({ pendingCount: listCount, needsReflection: !hasReflectionToday })}
        ${welcomeReturnCard()}
        <div class="today-bento${hasTools ? " has-tools" : ""}">
            <div class="today-bento-hero">${todayHeader(plan.all)}${renderCalmNextAction(nextAction, t)}${homeOverviewStrip(snap)}${renderFocusBanner()}</div>
            ${hasTools ? html`<aside class="today-bento-timer" aria-label="Timers and tools">${sideCards}</aside>` : ""}
        </div>
        ${routineHomeCard(los)}
        <div class="today-primary">
            ${renderHomeDayJump(t)}
            ${plan.all.length
                ? html`<details class="today-disclosure today-list-disclosure" data-sec="today-list"${todayListOpen ? " open" : ""}>
                <summary><span>Today's habits${listCount ? ` (${listCount} left)` : ""}</span><span class="los-badge">${todayListOpen ? "Hide" : "Show all"}</span></summary>
                <div class="today-disclosure-body">
                    ${todayListBody(plan, t)}
                </div>
            </details>`
                : todayListBody(plan, t)}
            ${homeSecondarySystems(los)}
        </div>
    </div>`;
}

/* a habit's timer is running: its clock, the focus round, and Stop */
export function runningCard(T) {
    const r = T.run, still = stillTimingDue();
    return html`
        <section class="hcard main" style="--c:${safeColor(r.habit.color)}">
            <div class="hlab">Now</div>
            <div class="hname">${ic(r.habit)}${r.habit.name}</div>
            <div class="bigt" data-tkat="${r.at}">${fmtClock((Date.now() - r.at) / 1000)}</div>
            ${r.focusing ? html`
            <div class="hsub">🍅 Round ${r.round} · 
                <b data-tkleft="${r.focusUntil}">${mmss(r.focusUntil - Date.now())}</b> left in this focus
            </div>` : ""}${still ? html`
            <div class="runbar orph" style="margin-top:8px">Still timing <b>${r.habit.name}</b>? 
                <span class="row">
                    <button class="nb" data-xkeep>Yes, keep going</button>
                </span>
            </div>`: r.long ? html`
            <p class="hint">This has been running for over 6 hours. If you forgot to stop it, stop it and fix the time in the Log.</p>` : ""}
            ${adjustChips("run", `habit:${r.habit.id}`, r.at)}
            <div class="row wrap">
                <button class="add" data-xend>Stop and save</button>
                <button class="nb tadj-tog" data-xadjopen="run" data-xadjid="habit:${r.habit.id}" aria-label="Adjust minutes">± min</button>
            </div>
        </section>`;
}

/* a break between focus rounds: its countdown, the next round, and End session */
export function breakCard(T) {
    const b = T.brk;
    return html`<section class="hcard" style="--c:var(--moss)"><div class="hlab">${b.kind === "long" ? "Long break" : "Break"}</div>${b.over
        ? html`<div class="hname">Break is over</div>`
        : html`<div class="bigt" data-tkleft="${b.until}">${mmss(b.until - Date.now())}</div>`}<div class="row wrap">${b.habit ? html`<button class="add" data-xpnext>Start next round: ${b.habit.name}</button>` : ""}<button class="btn" data-xend>End session</button></div></section>`;
}

/* a quick-pick chip for a habit. attr is the action it triggers. */
export const timeChip = (x, attr) => html`<button class="qchip" style="--c:${safeColor(x.color)}" ${markup(attr)}="${x.id}">${ic(x)}${x.name}</button>`;
export const timeOptions = list => list.slice().sort(byName).map(x => html`<option value="${x.id}">${x.name}</option>`);

/* nothing is running: slim quick-start timer strip with recent chips and a dropdown */
export function readyCard(T) {
    const r = T.ready;
    const isOpen = openSec.qtimer === true;
    return html`<section class="hcard home-ready" style="--c:var(--moss)">
    <div class="home-ready-wrap">
      <details class="home-ready-disclosure" data-sec="qtimer"${isOpen ? " open" : ""}>
        <summary class="home-ready-head">
          <span class="home-ready-title">
            <span class="hlab">Quick timer</span>
            <span class="home-ready-caret" aria-hidden="true">▾</span>
          </span>
        </summary>
        ${r.any
              ? html`<div class="qs">${r.recent.map(x => timeChip(x, "data-xstart"))}</div>`
              : html`<p class="meta">No habit can be timed yet. Add one in the Plan tab.</p>`}
      </details>
      ${r.any ? html`<select id="xhsel" class="home-ready-sel" aria-label="Choose a habit to time"><option value="">More…</option>${timeOptions(r.all)}</select>` : ""}
      <button type="button" class="nb" data-view="timer">Timer</button>
    </div>
  </section>`;
}

/* background timer: running (with Stop), or the habits that can run in the background */
export function backgroundCard(T) {
    if (T.bg) {
        const b = T.bg;
        return html`
            <section class="hcard bgc" style="--c:${safeColor(b.habit.color)}">
                <div class="hlab">Background</div>
                <div class="mh">
                    <div class="hname sm">🎧 ${ic(b.habit)}${b.habit.name}</div>
                    <b class="tk" data-tkat="${b.at}">${fmtClock((Date.now() - b.at) / 1000)}</b>
                </div>
                ${adjustChips("bg", `habit:${b.habit.id}`, b.at)}
                <div class="row wrap">
                    <button class="btn" data-xswapbg>Make main</button>
                    <button class="btn" data-xbgstop>Stop background</button>
                    <button class="nb tadj-tog" data-xadjopen="bg" data-xadjid="habit:${b.habit.id}" aria-label="Adjust minutes">± min</button>
                    <button type="button" class="nb" data-view="timer">Timer</button>
                </div>
            </section>`;
    }
    const c = T.bgChoices;
    const bgSelectList = c.other.length ? c.other : c.quick;
    return html`<section class="hcard bgc" style="--c:var(--mute)"><div class="hlab">Background (optional)</div>${c.quick.length
        ? html`<div class="qs">${c.quick.map(x => timeChip(x, "data-xbg"))}</div>`
        : html`<p class="meta">Something playing while you work, like a TV series or music. Pick one below and it is remembered here.</p>`}${bgSelectList.length
            ? html`<select id="xbgsel" aria-label="Add a background habit"><option value="">Add a background habit…</option>${timeOptions(bgSelectList)}</select>`
            : ""}</section>`;
}

/* ---- Today and Home: rest days, rough days, feeling drawer and sleep toggle */
onAction("data-mood-toggle", () => { toggleFeelingCheckInDialog(TODAY()); });
onAction("data-quick-voice", () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || (typeof navigator !== "undefined" && navigator.onLine === false)) {
        openSec["home-reflect"] = true;
        getViewState("homeCards", {}).showReflForm = true;
        render();
        triggerVoiceInput("refl-text", { scroll: true });
        return;
    }
    const browserLang = typeof navigator !== "undefined" ? navigator.language : "";
    const voicePrefs = normalizeVoiceSettings(state.settings?.voice, { settings: state.settings, browserLang });
    const rec = new Ctor();
    rec.lang = voiceLangToBcp47(voicePrefs.lang, browserLang);
    rec.interimResults = false;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    toast("Listening… say a habit, minutes, or mood.", false, { tone: "info", duration: 2000 });
    rec.onresult = async event => {
        const transcript = event?.results?.[0]?.[0]?.transcript || "";
        if (!transcript.trim()) { return; }
        const parsed = parseVoiceLogTranscript(transcript, {
            habits: state.habits,
            tasks: state.tasks,
        });
        const confirmed = await confirmVoiceLogDialog(parsed, { habits: state.habits });
        if (!confirmed) { return; }
        const t = TODAY();
        const text = confirmed.title || confirmed.note || parsed.raw;
        let res = { ok: true };
        if (confirmed.domain === "task") {
            res = parsed.matchedTaskId
                ? dispatch("tasks/complete", { id: parsed.matchedTaskId })
                : dispatch("tasks/create", { title: text, notes: confirmed.note || "" });
        } else if (confirmed.domain === "promise") {
            res = dispatch("promises/create", { title: text, notes: confirmed.note || "" });
        } else if (confirmed.domain === "goal") {
            res = dispatch("goals/add", { name: text, desc: confirmed.note || "" });
        } else if (confirmed.domain === "knowledge") {
            res = dispatch("knowledge/create", { title: text, summary: confirmed.note || "" });
        } else if (confirmed.domain === "reflection") {
            res = dispatch("reflections/createPeriod", { period: "daily", text: confirmed.note || text });
        } else if (confirmed.domain === "habit") {
            if (!confirmed.habitId) {
                toast("Select a habit to log.", false, { tone: "warn", duration: 2200 });
                return;
            }
            if (confirmed.durationMin) {
                setAmount(confirmed.habitId, t, String(confirmed.durationMin));
            } else {
                toggleDone(confirmed.habitId, t);
            }
        }
        if (confirmed.mood) {
            dispatch("mood/log", {
                date: t,
                mood: confirmed.mood.value,
                note: confirmed.note || "",
            });
        }
        if (res && res.ok === false) {
            toast(res.error || "Could not save voice entry.", false, { tone: "warn", duration: 2400 });
            return;
        }
        toast(confirmed.domain === "task" && parsed.matchedTaskId ? "Task completed." : "Voice entry saved.", false, { tone: "ok", duration: 2200 });
        render();
    };
    rec.onerror = () => {
        toast("Couldn't hear that. You can type a reflection below.", false, { tone: "warn", duration: 2200 });
    };
    try { rec.start(); }
    catch { toast("Couldn't start voice capture.", false, { tone: "warn", duration: 2200 }); }
});
onAction("data-explore-open", () => { ui.exploreHome = true; render(); });
onAction("data-rough", () => { ui.roughOpen = !ui.roughOpen; render(); });
onAction("data-roughon", () => { ui.roughOpen = false; setRoughDay(); });
onAction("data-roughoff", () => { clearRoughDay(); });
onAction("data-rest", () => {
    ui.roughOpen = false;
    const n = takeRestDay();
    toast(n ? "Rest day set. " + n + " habits are left out of today's totals." : "Rest day set.");
});
onAction("data-restundo", () => { undoRestDay(); });
onAction("data-sleeptog", () => {
    openSleepDialog();
});
onAction("data-sleep-discard-inline", () => {
    const r = cancelSleep();
    toast(r.kind === "nap" ? "Nap discarded." : "Sleep discarded.", false, { tone: "info", duration: 1800 });
    render();
});
onAction("data-return-choice", async el => {
    const choice = el.dataset.returnChoice;
    ui.welcomeDismissedDate = TODAY();
    if (choice === "rest") {
        ui.exploreHome = true;
        const returnDay = TODAY();
        await dispatch("garden/recordCare", { kind: "roots", amount: 1, reason: "Gentle rest return", sourceKind: "day", sourceId: returnDay, dateKey: returnDay, actionKind: "gentle_return" });
        toast("Taking it slow—your garden is here whenever you are.");
        render();
        return;
    }
    if (choice === "talk") {
        render();
        openFriendChat(state.settings.selectedFriendId || "mira");
        return;
    }
    if (choice === "explore") {
        ui.exploreHome = true;
        render();
        return;
    }
    // choice === "continue"
    render();
});
onAction("data-home-task-done", el => {
    const id = el.dataset.homeTaskDone;
    if (!id) { return; }
    const res = dispatch("tasks/complete", { id });
    if (res && res.ok === false) {
        toast(res.error || "Could not complete task.", false, { tone: "warn", duration: 2200 });
        return;
    }
    toast("Task completed.", false, { tone: "ok", duration: 2000 });
    render();
});
onAction("data-home-open-habits", () => {
    openSec["today-list"] = true;
    render();
    if (typeof document !== "undefined") {
        const el = document.querySelector(".today-list-disclosure");
        el?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
});
onAction("data-home-reflect-open", () => {
    openSec["home-reflect"] = true;
    getViewState("homeCards", {}).showReflForm = true;
    render();
    if (typeof document !== "undefined") {
        const el = document.querySelector('[data-sec="home-reflect"]');
        el?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
});
