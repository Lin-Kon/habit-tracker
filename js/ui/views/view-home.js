import { state, ui, getViewState } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { safeColor } from "#domain/habits.js";
import { homeDomainSnapshot, homeTimers, pickNextAction, rankHomeUtilities } from "#domain/home-logic.js";
import { selectGardenStage } from "#domain/selectors.js";
import { ecologyStageLabel } from "#domain/garden.js";
import { parseVoiceLogTranscript } from "#domain/voice-log.js";
import { openFriendChat } from "#ui/chat.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { adaptiveDayCard } from "./mood-card.js";
import { routineHomeCard } from "./routine-card.js";
import { isSimpleScreen } from "#domain/ui-mode.js"; import { simpleHomeView } from "./simple-home.js";
import { exploreHomeView } from "./explore-home.js";
import { gardenCard, gardenMetricsCard, periodReflectionCard, reflectionSuggestionActions, periodPlanCard, knowledgeBankCard, knowledgeEditCard, welcomeReturnCard, hasActiveReflectionUi } from "./home-cards.js";
import { TODAY, fmtClock, hmFmt } from "#domain/time-math.js";
import { planToday } from "#domain/today-logic.js";
import { mmss, stillTimingDue, orphDue } from "#domain/timer-logic.js";
import { byName } from "#domain/today-logic.js";

import { clearRoughDay, setRoughDay, takeRestDay, toggleSleep, undoRestDay } from "#application/home-commands.js";
import { setAmount, toggleDone } from "#application/log-commands.js";
import { dispatch } from "#application/dispatcher.js";

import { adjustChips, orphCard } from "#ui/timers.js";
import { dateStrip } from "#ui/kit/nav.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js";
import { html, markup } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { getSpeechRecognitionCtor, isVoiceInputSupported, triggerVoiceInput } from "#ui/kit/voice-input.js";
import { confirmVoiceLogDialog } from "#ui/kit/voice-log-dialog.js";
import { todayPrefs, todayListBody, todayHeader } from "./view-today.js";
import { ic } from "./view-day.js";

const MOOD_EMOJIS = ["", "😞", "😕", "😐", "🙂", "😄"];

/* view-home.js: the Today tab.
   Order: date strip, priority-sorted quick utility bar (top 4 inline + overflow ⋮), optional expanded feeling drawer,
   active timers (when running), hero progress + next up, today's habits, and a slim quick-start timer strip. */
const HOME_UTIL_INLINE_LIMIT = 4;

function renderHomeUtilInline(id, ctx) {
    const { active, sleepLabel, sleepAria, sleepElapsed, P, moodText, los } = ctx;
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
        return html`<button type="button" class="btn-ghost home-util-btn" data-xpomo aria-pressed="${String(P.on)}" aria-label="Pomo ${P.on ? P.focus + "/" + P.short + " on" : "off"}">🍅${P.on ? " " + P.focus + "/" + P.short : " Pomo"}</button>`;
    }
    if (id === "voice") {
        return html`<button type="button" class="btn-ghost home-util-btn" data-quick-voice aria-label="Voice capture" title="Voice capture: habit, task, promise, goal, idea, mood, or reflection">🎙️ Voice</button>`;
    }
    return html`<button type="button" class="btn-ghost home-util-btn" data-explore-open aria-label="Explore home">🏡 Explore</button>`;
}

function toHomeUtilMenuItem(id, ctx) {
    const { active, P, moodText, los } = ctx;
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
        return { label: `🍅${P.on ? ` ${P.focus}/${P.short}` : " Pomo"}`, attr: "data-xpomo", active: Boolean(P.on), pressed: Boolean(P.on) };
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
        sleepLabel: active ? "☀️ Awake" : "🌙 Sleep",
        sleepAria: active ? "I'm awake" : "Going to sleep",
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

export function homeView() {
    if (isSimpleScreen(state.settings, "home")) { return simpleHomeView(); }
    if (ui.exploreHome) { return exploreHomeView() };
    const t = TODAY();
    const p = todayPrefs();
    const plan = planToday({ sort: p.sort, cat: p.cat, t });
    const T = homeTimers();
    const los = buildLifeOsViewModel(t);
    const moodDrawer = ui.moodOpen ? adaptiveDayCard(los, { compact: true }) : "";

    const hasTools = Boolean(
        orphDue() ||
        T.mode === "running" ||
        T.active ||
        T.mode === "break" ||
        (T.mode === "ready" && T.ready.any)
    );

    const sideCards = hasTools
        ? html`${orphCard()}${T.mode === "running" ? runningCard(T) : ""}${T.active ? backgroundCard(T) : ""}${T.mode === "break" ? breakCard(T) : ""}${T.mode === "ready" && T.ready.any ? readyCard(T) : ""}`
        : "";

    const approvedPlan = (state.periodPlans || []).find(p => p && p.status === "approved");
    const approvedCount = approvedPlan
        ? ((approvedPlan.goalIds || []).length + (approvedPlan.taskIds || []).length + (approvedPlan.habitIds || []).length + (approvedPlan.knowledgeIds || []).length)
        : 0;
    const focusBanner = approvedPlan
        ? html`<div class="los-card los-focus-plan" aria-label="Active plan focus">
            <div class="row wrap los-focus-plan-row">
                <span class="meta"><b>${approvedPlan.period} focus:</b> ${approvedPlan.title}${approvedCount ? ` · ${approvedCount} linked` : ""}</span>
                <span class="los-badge los-badge-active">Approved</span>
            </div>
        </div>`
        : "";

    const snap = homeDomainSnapshot(state, {
        habitsDone: plan.all.filter(x => x.done).length,
        habitsTotal: plan.all.length,
    });
    const overviewStrip = homeOverviewStrip(snap);
    const nextAction = pickNextAction(plan, los, T);
    const calmActionCard = renderCalmNextAction(nextAction, t);
    const listCount = plan.pending.length;
    const todayListOpen = openSec["today-list"] === true;
    return html`
    <div class="today-page">
        ${dateStrip(t)}
        ${homeUtilities(T, los)}
        ${welcomeReturnCard()}
        ${moodDrawer}
        <div class="today-bento${hasTools ? " has-tools" : ""}">
            <div class="today-bento-hero">${todayHeader(plan.all)}${calmActionCard}${overviewStrip}${focusBanner}</div>
            ${hasTools ? html`<aside class="today-bento-timer" aria-label="Timers and tools">${sideCards}</aside>` : ""}
        </div>
        ${routineHomeCard(los)}
        <div class="today-primary">
            ${plan.all.length
                ? html`<details class="today-disclosure today-list-disclosure" data-sec="today-list"${todayListOpen ? " open" : ""}>
                <summary><span>Today's habits${listCount ? ` (${listCount} left)` : ""}</span><span class="los-badge">${todayListOpen ? "Hide" : "Show all"}</span></summary>
                <div class="today-disclosure-body">
                    ${todayListBody(plan, t)}
                </div>
            </details>`
                : todayListBody(plan, t)}
            ${homeSecondarySystems()}
        </div>
    </div>`;
}

function renderCalmNextAction(action, t) {
    if (!action || action.kind === "idle" || action.kind === "done") { return ""; }
    let btn = "";
    if (action.kind === "habit" && action.habit) {
        const h = action.habit;
        btn = action.actionLabel === "Start"
            ? html`<button type="button" class="nb home-next-btn" data-xstart="${h.id}" aria-label="Start ${h.name}">▶ Start</button>`
            : h.type === "yes"
                ? html`<button type="button" class="nb home-next-btn chk" data-id="${h.id}" data-d="${t}" aria-label="Mark ${h.name} done">✓ Done</button>`
                : html`<button type="button" class="nb home-next-btn" data-nt="${h.id}" aria-label="Log ${h.name}">Log</button>`;
    } else if (action.kind === "break") {
        btn = html`<button type="button" class="nb home-next-btn" data-xend>End session</button>`;
    }
    return html`<section class="los-card today-calm-next" aria-label="Next action">
        <div class="row wrap today-calm-next-row">
            <span class="meta"><b>Next up:</b> ${action.title}${action.subtitle ? ` · ${action.subtitle}` : ""}</span>
            ${btn}
        </div>
    </section>`;
}

/* Zone 3 secondary life systems folded by default to keep Today calm (Phase 3A). */
function homeSecondarySystems() {
    const gardenStage = selectGardenStage(state.garden);
    const gardenBadge = gardenStage === 0 ? "Seed" : `${ecologyStageLabel(gardenStage)} · S${gardenStage}`;
    const reflCount = (state.periodReflections || []).length;
    const planCount = (state.periodPlans || []).length;
    const kbCount = (state.knowledgeBank || []).length;
    const editCardHtml = knowledgeEditCard();
    const gardenOpen = openSec["home-garden"] === true;
    const reflectOpen = openSec["home-reflect"] === true || hasActiveReflectionUi();
    const brainOpen = openSec["home-brain"] === true || Boolean(editCardHtml);
    return html`<div class="today-secondary" aria-label="More life systems">
        <details class="today-disclosure" data-sec="home-garden"${gardenOpen ? " open" : ""}>
            <summary><span>Garden</span><span class="los-badge">${gardenBadge}</span></summary>
            <div class="today-disclosure-body">
                ${gardenCard()}
                ${gardenMetricsCard()}
            </div>
        </details>
        <details class="today-disclosure" data-sec="home-reflect"${reflectOpen ? " open" : ""}>
            <summary><span>Reflect &amp; Plan</span><span class="los-badge">${reflCount} refl · ${planCount} plan</span></summary>
            <div class="today-disclosure-body">
                ${periodReflectionCard()}
                ${reflectionSuggestionActions()}
                ${periodPlanCard()}
            </div>
        </details>
        <details class="today-disclosure" data-sec="home-brain"${brainOpen ? " open" : ""}>
            <summary><span>Brain</span><span class="los-badge">${kbCount} ideas</span></summary>
            <div class="today-disclosure-body">
                ${knowledgeBankCard()}
                ${editCardHtml}
            </div>
        </details>
    </div>`;
}

/* Compact cross-domain overview strip linking to detail screens (TODAY-003). */
function homeOverviewStrip(snap) {
    return html`<div class="los-stats-row" aria-label="Today overview">
        <button type="button" class="los-badge" data-view="plan">Tasks: ${snap.tasks.open}</button>
        <button type="button" class="los-badge" data-view="plan">Promises: ${snap.promises.active}</button>
        <button type="button" class="los-badge" data-view="goals">Goals: ${snap.goals.active}</button>
        <button type="button" class="los-badge" data-view="insights">Learning: ${snap.learning.count}</button>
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
            ${adjustChips("run", r.habit.id, r.at)}
            <div class="row wrap">
                <button class="add" data-xend>Stop and save</button>
                <button class="nb tadj-tog" data-xadjopen="run" data-xadjid="${r.habit.id}" aria-label="Adjust minutes">± min</button>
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
                ${!T.run && !T.brk ? html`
                <p class="hint" style="margin:6px 0 0">Main task stopped — switch this to main or stop it.</p>` : ""}
                ${adjustChips("bg", b.habit.id, b.at)}
                <div class="row wrap">
                    <button class="btn" data-xswapbg>Make main</button>
                    <button class="btn" data-xbgstop>Stop background</button>
                    <button class="nb tadj-tog" data-xadjopen="bg" data-xadjid="${b.habit.id}" aria-label="Adjust minutes">± min</button>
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
onAction("data-mood-toggle", () => { ui.moodOpen = !ui.moodOpen; render(); });
onAction("data-quick-voice", () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || (typeof navigator !== "undefined" && navigator.onLine === false)) {
        openSec["home-reflect"] = true;
        getViewState("homeCards", {}).showReflForm = true;
        render();
        triggerVoiceInput("refl-text", { scroll: true });
        return;
    }
    const rec = new Ctor();
    rec.lang = (typeof navigator !== "undefined" && navigator.language) || "en-US";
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
    const r = toggleSleep();
    toast(r.woke
        ? `Good morning! Slept ${hmFmt(r.mins)}.`
        : (r.paused ? "Good night! Sleep started (active timer saved)." : "Good night! Sleep started."));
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
