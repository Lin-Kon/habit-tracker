import { state } from "#domain/state.js"; import { isSimpleScreen } from "#domain/ui-mode.js"; import { simpleGuideView } from "./simple-guide.js";
import { openSec } from "#domain/core.js";
import { coachNote, coachOn, FOCUS, phaseInfo, TONES, buildPlan, weekLetter, wisdomToday } from "#domain/coach.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { act, isDone, isDue, isWeekly, vis } from "#domain/habits.js";
import { normName } from "#domain/schedule-rules.js";
import { TODAY, fmt, weekStartOf } from "#domain/time-math.js";

import { addAllPlanSteps, addPlanStep, skipPlanStep, unskipPlanStep } from "#application/guide-commands.js";
import { setCoachTone, toggleCoach } from "#application/settings-commands.js";
import { getAI, getVault } from "#application/ports.js";

import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { applyListQuery, listToolbar } from "#ui/kit/list-toolbar.js";
import { navigateTo } from "#ui/kit/nav.js";
import { overflowMenu } from "#ui/kit/overflow-menu.js"; import { paginationBar } from "#ui/kit/pagination.js";
import { toast } from "#ui/kit/toast.js";
import { html, markup } from "#ui/kit/template.js";
import { onAction, onChange, onInput, render } from "#ui/kit/ui-kit.js";
import { unifiedSearchView } from "#ui/kit/unified-search.js";
import { mentor } from "../mentor.js";
import { PLAN_ICONS } from "./plan-icons.js";
import { ic } from "./view-day.js";
import { finishOb, ob, obView } from "./view-guide-ob.js";
import { mentorBoundariesCard, mentorToneCard, suggestedTechniquesCard } from "./mentor-cards.js";
import { momentCoachCard } from "./moment-coach-card.js";
import { intelligenceInspectorCard } from "./intelligence-inspector.js";
import { mentorOutcomesCard } from "./mentor-outcomes-card.js";
import { lifePhaseCard } from "./life-phase-card.js";

/* view-guide.js: the Coach tab refactored to match the universal Plan/Discover hub pattern.
   - Overview hub: calm daily mentor note banner, universal search, 2x2 tiles (Today, My plan,
     This week, Discover), and split snapshots (One small step today + Weekly reflection).
   - Drill-in pages (← Coach header): Today, My plan, This week, Settings.
   - Explore recommendations now live in Discover (view-discover.js) to avoid duplication. */

export let guideTab = "overview", showHidden = false, showGuideSettings = false; let pastReflPage = 1;

export const disclaimer = html`<p class="legend">Guidance here is general and written to be gentle and safe for most people. It is not medical, legal or financial advice. If you have a health condition, are in pain, or feel unwell or very low for more than a couple of weeks, please talk to a doctor or someone you trust.</p>`;

const hasStepHabit = s => state.habits.some(h => h.step === s.id || normName(h.name) === normName(s.name));

const GUIDE_ICONS = {
    today: html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
    plan: html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>`,
    week: html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14.5"/><path d="M8 7h8M8 11h8M8 15h4"/></svg>`,
    discover: html`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polygon points="15.8 8.2 13.8 13.8 8.2 15.8 10.2 10.2 15.8 8.2"/></svg>`,
};

const GUIDE_PAGE_META = {
    today: { title: "Today", desc: "Mentor note, one small step, moment-aware nudges, and suggested techniques." },
    plan: { title: "My plan", desc: "Starter habit suggestions tailored to your answers." },
    week: { title: "This week", desc: "Weekly letter, encrypted reflection, and usefulness outcomes." },
};

const guideSearchState = {
    query: "",
    scope: "all",
    viewMode: "list",
};

let guideSearchTimer = null;

function toneLabelOf(toneId) {
    const found = TONES.find(t => t[0] === toneId);
    return found ? found[1] : "Gentle";
}

function aiModeSummary() {
    const mode = String(getAI().getAIMode?.() || "proxy").toLowerCase();
    if (mode === "local") { return "Local server"; }
    if (mode === "byok" || mode === "google") { return "BYOK (API key)"; }
    if (mode === "proxy") { return "Cloud proxy"; }
    return "Offline fallback";
}

function guideSearchBar(showViewToggle = true) {
    const config = {
        className: "los-universal-bar",
        label: "Search and layout for Coach",
        search: {
            id: "guide-search",
            value: guideSearchState.query,
            placeholder: "Search plan steps, techniques, saved ideas, reflections…",
            ariaLabel: "Search Coach plan steps, techniques, saved ideas, and reflections",
            attr: "data-guide-search",
            clearAttr: "data-guide-search-clear",
            clearLabel: "Clear Coach search",
        },
    };
    if (showViewToggle) {
        config.view = {
            value: guideSearchState.viewMode,
            ariaLabel: "Coach results layout",
            attr: "data-guide-view",
            options: [
                { value: "cards", label: "Details (1 column)" },
                { value: "compact", label: "Grid (2 columns)" },
                { value: "list", label: "List" },
            ],
        };
    }
    return listToolbar(config);
}

function renderSearchItems(items, { viewMode, badge, tab, getTitle, getDesc, getMeta }) {
    const isCompact = viewMode === "compact";
    return itemGrid({
        viewMode,
        items: items.map(it => itemCard({
            viewMode,
            title: getTitle(it),
            badge: viewMode === "list" ? html`<span class="los-badge">${badge}</span>` : "",
            meta: getMeta ? getMeta(it) : "",
            description: !isCompact && getDesc ? getDesc(it) : "",
            hitAttrs: `data-gtab="${tab}"`,
            ariaLabel: `Open ${getTitle(it)}`,
        })),
    });
}

function guideSearchResults(query) {
    const viewMode = guideSearchState.viewMode;
    const locked = getVault().vaultLocked();
    const steps = applyListQuery(buildPlan(state.profile), {
        query,
        getSearchText: s => `${s?.name || ""} ${s?.area || ""} ${s?.why || ""}`,
    });
    const los = buildLifeOsViewModel(TODAY());
    const techniques = applyListQuery(los.techniques || [], {
        query,
        getSearchText: t => `${t?.name || ""} ${t?.summary || ""}`,
    });
    const ideas = applyListQuery(state.knowledgeBank || [], {
        query,
        getSearchText: k => `${k?.title || ""} ${k?.summary || ""}`,
    });
    const reflectionKeys = locked ? [] : Object.keys(state.reflections || {}).sort().reverse();
    const reflections = applyListQuery(
        reflectionKeys.map(k => ({ key: k, text: getVault().reflGet(k) || "" })).filter(r => r.text),
        { query, getSearchText: r => `${r.key} ${r.text}` },
    );

    return unifiedSearchView({
        query,
        activeScope: guideSearchState.scope,
        scopeAttr: "data-guide-scope",
        expandAttr: "data-guide-scope",
        label: "Search results across Coach",
        pillsLabel: "Filter Coach search results",
        emptyText: `No plan steps, techniques, saved ideas, or reflections match “${query}”.`,
        sections: [
            {
                id: "plan",
                title: "Plan steps",
                count: steps.length,
                previewLimit: 4,
                render: expanded => renderSearchItems(expanded ? steps : steps.slice(0, 4), {
                    viewMode,
                    badge: "Step",
                    tab: "plan",
                    getTitle: s => `${s.icon ? `${s.icon} ` : ""}${s.name}`,
                    getMeta: s => hasStepHabit(s) ? "Added" : s.area,
                    getDesc: s => s.why || "",
                }),
            },
            {
                id: "techniques",
                title: "Techniques",
                count: techniques.length,
                previewLimit: 4,
                render: expanded => renderSearchItems(expanded ? techniques : techniques.slice(0, 4), {
                    viewMode,
                    badge: "Tip",
                    tab: "today",
                    getTitle: t => t.name || "Technique",
                    getDesc: t => t.summary || "",
                }),
            },
            {
                id: "ideas",
                title: "Saved ideas",
                count: ideas.length,
                previewLimit: 4,
                render: expanded => renderSearchItems(expanded ? ideas : ideas.slice(0, 4), {
                    viewMode,
                    badge: "Idea",
                    tab: "today",
                    getTitle: k => k.title || "Untitled idea",
                    getMeta: k => k.appliedAt ? "Applied" : "Saved",
                    getDesc: k => k.summary || "",
                }),
            },
            {
                id: "week",
                title: "Reflections",
                count: reflections.length,
                previewLimit: 4,
                render: expanded => renderSearchItems(expanded ? reflections : reflections.slice(0, 4), {
                    viewMode,
                    badge: "Reflection",
                    tab: "week",
                    getTitle: r => `Week of ${fmt(r.key, { day: "numeric", month: "short" })}`,
                    getDesc: r => r.text,
                }),
            },
        ],
    });
}

function syncGuideHeaderTitle() {
    if (typeof document === "undefined") { return; }
    const h1 = document.querySelector(".hdr-brand h1");
    if (!h1) { return; }
    let title = "Life OS";
    if (ob) {
        title = "Coach";
    } else if (showGuideSettings) {
        title = "Settings";
    } else if (guideTab !== "overview") {
        title = GUIDE_PAGE_META[guideTab]?.title || "Life OS";
    }
    if (h1.textContent !== title) { h1.textContent = title; }
}

function guideHero() {
    const p = state.profile;
    const m = mentor();
    const ph = phaseInfo(p);
    const on = coachOn();
    const statusBadge = on
        ? html`<span class="los-badge los-badge-active">${toneLabelOf(p?.tone)}</span>`
        : html`<span class="los-badge">Paused</span>`;
    const overflow = overflowMenu({
        label: "More options for Coach",
        items: [
            { label: on ? "Pause coach notes" : "Turn coach notes on", attr: "data-coachtoggle", pressed: !on },
            { label: "Update answers", attr: "data-obstart" },
            { label: "Settings", attr: "data-guide-toggle-settings" },
        ],
    });

    if (guideTab !== "overview") {
        const meta = GUIDE_PAGE_META[guideTab] || GUIDE_PAGE_META.today;
        const plan = guideTab === "plan" ? buildPlan(p) : [];
        const remaining = guideTab === "plan"
            ? plan.filter(s => state.plan[s.id] !== "skip" && !hasStepHabit(s)).length
            : 0;
        const primary = guideTab === "plan" && remaining > 0
            ? html`<button type="button" class="btn primary" data-stepall>Add remaining (${remaining})</button>`
            : html`<button type="button" class="btn primary" data-chat-coach aria-label="Open Coach chat">✨ Chat</button>`;
        return html`
          <div class="los-sh-top">
            <button type="button" class="btn-ghost" data-gtab="overview" aria-label="Back to Coach overview">← Coach</button>
            <div class="los-sh-actions">${primary}${overflow}</div>
          </div>
          <p class="meta" style="margin:0">${meta.desc}</p>`;
    }

    return html`
      <div class="los-card los-section-header">
        <div class="los-sh-top">
          <div class="row wrap" style="gap:8px;align-items:center;min-width:0">
            <h2 class="los-sh-title">Coach</h2>
            ${statusBadge}
          </div>
          <div class="los-sh-actions">
            <button type="button" class="btn primary" data-chat-coach aria-label="Open Coach chat">✨ Chat</button>
            ${overflow}
          </div>
        </div>
        <p class="meta" style="margin:0"><span aria-hidden="true">${m.emoji}</span> ${m.name} · ${ph.title}</p>
      </div>`;
}

function guideTile({ label, icon, badge, desc, extra = "", attrs, addAttrs = "", addLabel = "" }) {
    const openAttrs = attrs ? markup(` ${attrs.trim()}`) : "";
    const plusAttrs = addAttrs ? markup(` ${addAttrs.trim()}`) : "";
    return html`
      <article class="los-plan-tile">
        <button type="button" class="los-plan-tile-open"${openAttrs}>
          <span class="los-plan-tile-head">
            <span class="los-plan-tile-label">
              <span class="los-plan-tile-icon" aria-hidden="true">${icon}</span>
              <span>${label}</span>
            </span>
          </span>
          <span class="los-plan-tile-desc">${desc}</span>
          ${extra}
          <span class="los-plan-tile-foot">${badge}</span>
        </button>
        ${plusAttrs ? html`<button type="button" class="los-plan-add-btn"${plusAttrs} aria-label="${addLabel}" title="${addLabel}">${PLAN_ICONS.plus}</button>` : ""}
      </article>`;
}

function mentorNoteBanner() {
    const p = state.profile, m = mentor();
    if (!coachOn()) {
        return html`
          <article class="los-coach-note los-coach-note-paused" aria-label="Coach notes paused">
            <div class="los-coach-note-head">
              <span class="los-coach-avatar" aria-hidden="true">${m.emoji}</span>
              <div class="los-coach-note-who grow">
                <b>${m.name}</b>
                <span class="meta">Coach notes are paused</span>
              </div>
              <button type="button" class="btn" data-coachtoggle>Resume notes</button>
            </div>
            <p class="meta" style="margin:0">Daily reflections and quotes are hidden until you turn them back on. Your plan and chat still work normally.</p>
          </article>`;
    }
    return html`
      <article class="los-coach-note" aria-label="Coach note for today">
        <div class="los-coach-note-head">
          <span class="los-coach-avatar" aria-hidden="true">${m.emoji}</span>
          <div class="los-coach-note-who">
            <b>${m.name}</b>
            <span class="meta">${toneLabelOf(p?.tone)} tone · today's note</span>
          </div>
        </div>
        <p class="los-coach-note-text">${coachNote()}</p>
        <p class="los-coach-wisdom">“${wisdomToday()}”</p>
      </article>`;
}

function buildGuideOverviewTiles({ due, doneCount, left, shown, addedCount, pendingCount, planPct, reflBadge }) {
    return [
        guideTile({
            label: "Today",
            icon: GUIDE_ICONS.today,
            badge: html`<span class="los-badge${due.length && !left.length ? " los-badge-active" : ""}">${due.length ? `${doneCount}/${due.length} done` : "Open"}</span>`,
            desc: "One small step, moment cues & tips",
            attrs: `data-gtab="today"`,
        }),
        guideTile({
            label: "My plan",
            icon: GUIDE_ICONS.plan,
            badge: pendingCount
                ? html`<span class="los-badge los-badge-active">${pendingCount} pending</span>`
                : html`<span class="los-badge">All added</span>`,
            desc: shown.length ? `${addedCount}/${shown.length} starter habits added` : "Starter habit suggestions",
            extra: shown.length ? html`<span class="los-bar"><span class="los-bar-fill" style="width:${planPct}%"></span></span>` : "",
            attrs: `data-gtab="plan"`,
            addAttrs: pendingCount ? `data-stepall` : "",
            addLabel: "Add remaining plan steps",
        }),
        guideTile({
            label: "This week",
            icon: GUIDE_ICONS.week,
            badge: reflBadge,
            desc: "Weekly letter, reflection & outcomes",
            attrs: `data-gtab="week"`,
        }),
        guideTile({
            label: "Discover",
            icon: GUIDE_ICONS.discover,
            badge: html`<span class="los-badge">Open →</span>`,
            desc: "Curated picks, ideas & experiments",
            attrs: `data-view="discover"`,
        }),
    ];
}

function guideOverview() {
    const p = state.profile, t = TODAY(), ws = weekStartOf(t);
    const active = act().filter(h => h.type !== "group");
    const due = active.filter(h => vis(h, t) && (isWeekly(h) || isDue(h, t)));
    const doneCount = due.filter(h => isDone(h, t)).length;
    const left = due.filter(h => !isDone(h, t));
    const next = left.find(y => y.tiny) || left[0];
    const dayPct = due.length ? Math.round((doneCount / due.length) * 100) : 0;

    const shown = buildPlan(p).filter(s => state.plan[s.id] !== "skip");
    const addedCount = shown.filter(hasStepHabit).length;
    const pendingCount = shown.length - addedCount;
    const planPct = shown.length ? Math.round((addedCount / shown.length) * 100) : 0;

    const locked = getVault().vaultLocked();
    const curRefl = locked ? "" : (getVault().reflGet(ws) || "");
    const reflBadge = locked
        ? html`<span class="los-badge">Vault locked</span>`
        : html`<span class="los-badge${curRefl ? " los-badge-active" : ""}">${curRefl ? "Saved" : "Not written"}</span>`;

    const stepText = !due.length
        ? "Nothing scheduled yet. Open My plan and add one small habit that feels easy."
        : !left.length
            ? "Everything scheduled is done. Rest well."
            : html`<b>${ic(next)}${next.name}</b>${next.tiny ? ". On a hard day, even " + next.tiny + " " + (next.unit || "") + " counts." : ". Start with the smallest version you can."}`;
    const tiles = buildGuideOverviewTiles({ due, doneCount, left, shown, addedCount, pendingCount, planPct, reflBadge });

    return html`
      <div class="los-plan-overview">
        ${mentorNoteBanner()}
        <div class="los-plan-grid" aria-label="Coach sections">${tiles}</div>
        <div class="los-plan-overview-split">
          <section class="los-card los-plan-card" aria-label="One small step today">
            <div class="los-plan-card-head">
              <b>One small step today</b>
              ${due.length ? html`<span class="meta" style="font-variant-numeric:tabular-nums">${doneCount}/${due.length} done</span>` : ""}
            </div>
            ${due.length ? html`<div class="los-bar"><div class="los-bar-fill" style="width:${dayPct}%"></div></div>` : ""}
            <p class="meta" style="margin:0">${stepText}</p>
            <div class="row wrap" style="gap:6px;margin-top:auto">
              ${!due.length ? html`<button type="button" class="btn-ghost" data-gtab="plan">Browse plan →</button>` : ""}
              <button type="button" class="btn-ghost" data-view="day">Open Log →</button>
            </div>
          </section>
          <section class="los-card los-plan-card" aria-label="Weekly letter preview">
            <div class="los-plan-card-head">
              <b>This week</b>
              <button type="button" class="btn-ghost" data-gtab="week">Open →</button>
            </div>
            <p class="meta" style="margin:0">${locked ? "Reflections are locked in your vault." : (curRefl || "Write a short note on what you are proud of and what would make next week easier.")}</p>
          </section>
        </div>
      </div>`;
}

/* ---- Today: calm mentor note banner, 2-col step & phase grid, moment coach, techniques */
export function guideToday() {
    const p = state.profile, ph = phaseInfo(p), t = TODAY();
    const active = act().filter(h => h.type !== "group");
    const due = active.filter(h => vis(h, t) && (isWeekly(h) || isDue(h, t)));
    const doneCount = due.filter(h => isDone(h, t)).length;
    const left = due.filter(h => !isDone(h, t));
    const next = left.find(y => y.tiny) || left[0];
    const progressPct = due.length ? Math.round((doneCount / due.length) * 100) : 0;
    const step = !due.length
        ? "You have nothing scheduled yet. Open My plan and add one small habit that feels easy."
        : !left.length
            ? "Everything scheduled is done. Rest well."
            : html`<b>${ic(next)}${next.name}</b>${next.tiny ? ". On a hard day, even " + next.tiny + " " + (next.unit || "") + " counts." : ". Start with the smallest version you can."}`;
    const los = buildLifeOsViewModel(t);
    const lifePhase = String(state.settings?.lifePhase || "").trim();
    return html`
      <div class="los-plan-overview">
        ${mentorNoteBanner()}
        <div class="los-coach-grid">
          <section class="los-card los-plan-card" aria-label="One small step today">
            <div class="los-plan-card-head">
              <b>One small step today</b>
              ${due.length ? html`<span class="meta" style="font-variant-numeric:tabular-nums">${doneCount}/${due.length} done</span>` : ""}
            </div>
            ${due.length ? html`<div class="los-bar"><div class="los-bar-fill" style="width:${progressPct}%"></div></div>` : ""}
            <p class="meta" style="margin:0">${step}</p>
            <div class="row wrap" style="gap:6px;margin-top:auto">
              ${!due.length
                  ? html`<button type="button" class="btn primary" data-gtab="plan">Browse plan →</button><button type="button" class="btn-ghost" data-view="day">Open Log →</button>`
                  : html`<button type="button" class="btn-ghost" data-view="day">Open Log →</button>`}
            </div>
          </section>
          <section class="los-card los-plan-card" aria-label="Life stage">
            <div class="los-plan-card-head">
              <div>
                <span class="meta" style="display:block;font-size:11.5px">Life stage</span>
                <b>${ph.title}</b>
              </div>
              <button type="button" class="btn-ghost" data-obstart>Update</button>
            </div>
            <p class="meta" style="margin:0">${ph.text}</p>
            ${lifePhase ? html`
              <div class="row wrap" style="gap:6px;align-items:center;margin-top:auto">
                <span class="los-badge los-badge-active">${lifePhase}</span>
                <button type="button" class="link" data-guide-toggle-settings>Settings</button>
              </div>` : ""}
          </section>
        </div>
        ${momentCoachCard({ open: true })}
        ${intelligenceInspectorCard({ open: false })}
        ${suggestedTechniquesCard(los)}
      </div>`;
}

/* ---- My plan: personalized habit suggestions in a clean 2-col desktop grid */
export function stepCard(s) {
    const have = hasStepHabit(s);
    const freq = s.fr === "d" ? "daily" : s.fr === "wd" ? "weekdays" : s.fr.slice(1) + " days a week";
    const goal = s.type === "num" ? (s.target ? s.target + " " + s.unit : "no fixed goal") : s.type === "time" ? "by " + (s.target || "") : "yes or no";
    return html`
      <article class="los-card los-plan-card step" style="gap:6px">
        <div class="mh" style="gap:8px">
          <b>${s.icon} ${s.name}</b>
          <span class="meta">${freq} · ${goal}${s.tiny ? " · small step " + s.tiny + " " + (s.unit || "") : ""}</span>
        </div>
        <p class="why" style="margin:0">${s.why}</p>
        <div class="row wrap" style="gap:6px;margin-top:auto">
          ${have
              ? html`<span class="los-badge los-badge-active">✓ In your habits</span>`
              : html`<button type="button" class="btn" data-stepadd="${s.id}">+ Add habit</button><button type="button" class="btn-ghost" data-stepskip="${s.id}">Not for me</button>`}
        </div>
      </article>`;
}

const planArea = (areaId, shown) => {
    const items = shown.filter(s => s.area === areaId);
    if (!items.length) { return ""; }
    const focus = FOCUS.find(x => x[0] === areaId);
    return html`
      <section class="los-plan-overview" style="gap:8px">
        <h3 class="cat static" style="margin:6px 0 0">${focus[2]} ${focus[1]}</h3>
        ${areaId === "food" ? html`<p class="meta" style="margin:0">These are gentle eating habits that suit most people. A personal diet plan, with calories, weight goals or medical needs, is best made with a doctor or dietitian.</p>` : ""}
        ${areaId === "fun" ? html`<p class="meta" style="margin:0">Play is part of a good life. The aim is to keep it a choice, so decide when you play and when you stop.</p>` : ""}
        <div class="los-coach-step-grid">${items.map(stepCard)}</div>
      </section>`;
};

export function guidePlan() {
    const p = state.profile, plan = buildPlan(p);
    const shown = plan.filter(s => state.plan[s.id] !== "skip");
    const hid = plan.filter(s => state.plan[s.id] === "skip");
    const addedCount = shown.filter(hasStepHabit).length;
    const remainingCount = shown.length - addedCount;
    const progressPct = shown.length ? Math.round((addedCount / shown.length) * 100) : 0;
    const summaryBar = shown.length ? html`
      <section class="los-card los-plan-card" aria-label="Starter plan progress">
        <div class="los-plan-card-head">
          <span class="meta" style="font-variant-numeric:tabular-nums"><b>${addedCount}/${shown.length}</b> suggestions added</span>
          ${remainingCount > 0 ? html`<button type="button" class="btn" data-stepall>Add remaining (${remainingCount})</button>` : html`<span class="los-badge los-badge-active">All added</span>`}
        </div>
        <div class="los-bar"><div class="los-bar-fill" style="width:${progressPct}%"></div></div>
        <small class="meta">Start with one or two; small and steady wins. Every habit you add can be changed or archived later.</small>
      </section>` : "";
    const hidden = hid.length
        ? html`
          <div class="los-plan-overview" style="gap:6px">
            <button type="button" class="btn-ghost" data-showhidden style="justify-self:start">${showHidden ? "Hide" : "Show"} hidden suggestions (${hid.length})</button>
            ${showHidden ? hid.map(s => html`<div class="los-card row" style="justify-content:space-between;align-items:center;gap:8px"><b>${s.icon} ${s.name}</b><button type="button" class="btn-ghost" data-stepun="${s.id}">Show again</button></div>`) : ""}
          </div>`
        : "";
    const areas = p.focus && p.focus.length ? p.focus : ["move", "sleep", "mind"];
    return html`
      <div class="los-plan-overview">
        ${summaryBar}
        ${areas.map(a => planArea(a, shown))}
        ${hidden}
        ${plan.length ? "" : html`<p class="empty">No suggestions yet. Update your answers to get some.</p>`}
      </div>`;
}

/* ---- This week: editorial weekly letter, encrypted reflections, and usefulness log */
const lockNote = html`<p class="meta">🔒 Locked. Unlock in Settings, under Private reflections, to read and write.</p>`;

export function guideWeek() {
    const t = TODAY(), ws = weekStartOf(t), locked = getVault().vaultLocked();
    const pastAll = Object.keys(state.reflections).filter(k => k !== ws).sort().reverse(), pastPages = Math.max(1, Math.ceil(pastAll.length / 5)); pastReflPage = Math.max(1, Math.min(pastPages, pastReflPage)); const past = pastAll.slice((pastReflPage - 1) * 5, pastReflPage * 5);
    const curRefl = locked ? "" : (getVault().reflGet(ws) || "");
    return html`
      <div class="los-plan-overview">
        <section class="los-card los-plan-card los-coach-letter letter" aria-label="A note on your week">
          <b>A note on your week</b>
          ${weekLetter().map(x => html`<p>${x}</p>`)}
        </section>
        <section class="los-card los-plan-card" aria-label="Your weekly reflection">
          <div class="los-plan-card-head">
            <b>Your reflection</b>
            ${!locked ? html`<span class="meta" style="font-variant-numeric:tabular-nums">${curRefl.length}/600</span>` : ""}
          </div>
          ${locked
              ? lockNote
              : html`
                  <p class="meta" style="margin:0">What are you proud of this week? What would make next week a little easier?</p>
                  <textarea data-refl="${ws}" maxlength="600" rows="4" placeholder="Write a few words. Only you can see this.">${curRefl}</textarea>
                  <small class="meta">Saved locally inside your encrypted reflections vault.</small>`}
        </section>
        ${past.length ? html`
          <section class="los-card los-plan-card" aria-label="Earlier reflections">
            <b>Earlier reflections</b>
            <ul class="los-list" style="margin:0">
              ${past.map(k => html`<li class="los-list-item"><span class="meta"><b>Week of ${fmt(k, { day: "numeric", month: "short" })}:</b> ${locked ? "🔒 locked" : getVault().reflGet(k)}</span></li>`)}
            </ul>${paginationBar({ page: pastReflPage, totalPages: pastPages, total: pastAll.length, attr: "data-guide-refl-page", label: "Earlier reflections pages" })}
          </section>` : ""}
        ${mentorOutcomesCard()}
      </div>`;
}

/* ---- Settings: unified Coach, Mentor voice/boundaries, Life Phase & AI Engine status */
const coachSettingsCard = () => html`
    <details data-sec="coach"${openSec.coach !== false ? " open" : ""}>
        <summary><span class="set-sum"><span>Coach &amp; privacy settings</span><span class="set-badge">${coachOn() ? "On" : "Paused"}</span></span></summary>
        <div class="set-body">
            <p class="note">Your answers (name, age range, situation, goals) are stored only in this browser and are included in your JSON export. Nothing is sent anywhere.</p>
            ${state.profile
                ? html`
                    <label class="note" for="tonesel">How I talk to you</label>
                    <select id="tonesel">${TONES.map(t => html`<option value="${t[0]}"${state.profile.tone === t[0] ? " selected" : ""}>${t[1]}</option>`)}</select>
                    <div class="row wrap">
                        <button type="button" class="btn" data-coachtoggle>${coachOn() ? "Turn coach notes off" : "Turn coach notes on"}</button>
                        <button type="button" class="btn" data-obstart>Update my answers</button>
                        <button type="button" class="btn btn-danger" data-profreset>Remove my profile</button>
                    </div>
                    <small class="meta">Removing your profile only clears questionnaire answers; your habits and logs stay untouched.</small>`
                : html`<button type="button" class="btn" data-obstart>Take the questionnaire</button>`}
        </div>
    </details>`;

function aiEngineStatusCard() {
    return html`
      <section class="los-card los-plan-card" aria-label="AI Engine">
        <div class="los-coach-ai-row">
          <div>
            <b>AI Engine</b>
            <p class="meta" style="margin:2px 0 0">Optional plugin for Coach chat. Core guidance works offline without AI.</p>
          </div>
          <span class="los-badge">${aiModeSummary()}</span>
        </div>
        <div class="row wrap" style="gap:6px">
          <button type="button" class="btn-ghost" data-view="set">Configure AI in Settings (AI section) →</button>
        </div>
      </section>`;
}

function guideSettingsView() {
    const p = state.profile;
    const on = coachOn();
    return html`
      <section class="los-section-header" aria-label="Coach Settings">
        <div class="los-sh-top">
          <button type="button" class="btn-ghost" data-guide-toggle-settings>← Coach</button>
          ${p ? (on ? html`<span class="los-badge los-badge-active">${toneLabelOf(p.tone)}</span>` : html`<span class="los-badge">Paused</span>`) : ""}
        </div>
        <p class="meta" style="margin:0">Configure coach tone, mentor honesty &amp; boundaries, life phase, privacy, and AI engine.</p>
        ${coachSettingsCard()}
        ${mentorToneCard(undefined, { compact: false })}
        ${mentorBoundariesCard()}
        ${lifePhaseCard()}
        ${aiEngineStatusCard()}
        ${disclaimer}
      </section>`;
}

export function guideView() { syncGuideHeaderTitle(); if (ob) { return obView(); } if (showGuideSettings) { return guideSettingsView(); } if (isSimpleScreen(state.settings, "guide")) { return simpleGuideView(); }
    if (!state.profile) {
        return html`
          <section class="los-card los-section-header" aria-label="Coach setup">
            <div class="los-sh-top">
              <div>
                <h2 class="los-sh-title">Guidance that fits your life</h2>
                <p class="meta" style="margin:2px 0 0">Answer a few short questions about your age range, what life is like now, and what you want help with. You get small, doable steps and a coach who cheers for small wins. Everything stays on this device.</p>
              </div>
              <div class="los-sh-actions">
                ${overflowMenu({
                    label: "More options for Coach",
                    items: [
                        { label: "Settings", attr: "data-guide-toggle-settings" },
                    ],
                })}
              </div>
            </div>
            <div class="row wrap" style="gap:8px">
              <button type="button" class="btn primary" data-obstart>Take the questionnaire</button>
              <button type="button" class="btn-ghost" data-chat-coach>✨ Open chat</button>
            </div>
          </section>`;
    }
    const query = guideSearchState.query.trim();
    const showViewToggle = Boolean(query);
    const body = {
        overview: guideOverview,
        today: guideToday,
        plan: guidePlan,
        week: guideWeek,
    }[guideTab] || guideOverview;
    return html`<div class="los-section-header">${guideHero()}${guideSearchBar(showViewToggle)}${query ? guideSearchResults(query) : body()}${disclaimer}</div>`;
}

if (typeof document !== "undefined" && !document.documentElement.dataset.guideSearchBound) {
    document.documentElement.dataset.guideSearchBound = "1";
    document.addEventListener("input", e => {
        const el = e.target;
        if (!el || el.id !== "guide-search") { return; }
        guideSearchState.query = el.value || "";
        clearTimeout(guideSearchTimer);
        guideSearchTimer = setTimeout(() => {
            render();
            const next = document.getElementById("guide-search");
            if (next) {
                next.focus();
                try { next.setSelectionRange(next.value.length, next.value.length); } catch { /* noop */ }
            }
        }, 150);
    });
    document.addEventListener("keydown", e => {
        if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) { return; }
        const view = document.getElementById("guide-search");
        if (!view) { return; }
        const tag = e.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) { return; }
        e.preventDefault();
        view.focus();
    });
}

/* ---- Guide tab, search, and starter-plan event handlers */
onAction("data-gtab", el => {
    const next = el.dataset.gtab || "overview";
    guideTab = ["overview", "today", "plan", "week"].includes(next) ? next : "overview";
    guideSearchState.query = "";
    guideSearchState.scope = "all";
    showGuideSettings = false;
    navigateTo("guide");
});
onAction("data-guide-search-clear", () => {
    guideSearchState.query = "";
    guideSearchState.scope = "all";
    render();
    document.getElementById("guide-search")?.focus();
});
onAction("data-guide-scope", el => {
    const next = el.dataset.guideScope || "all";
    guideSearchState.scope = ["all", "plan", "techniques", "ideas", "week"].includes(next) ? next : "all";
    render();
});
onAction("data-guide-view", el => {
    const v = el.dataset.guideView;
    guideSearchState.viewMode = v === "cards" || v === "compact" ? v : "list";
    render();
});
onAction("data-guide-toggle-settings", () => {
    showGuideSettings = !showGuideSettings;
    navigateTo("guide");
});
onAction("data-coachtoggle", () => toggleCoach());
onInput("tonesel", el => setCoachTone(el.value));
onAction("data-obfinish", () => finishOb(() => { guideTab = "plan"; showGuideSettings = false; }));

onAction("data-stepadd", el => {
    const r = addPlanStep(el.dataset.stepadd);
    if (r.ok) { toast(r.habit ? "Added “" + r.habit.name + "”. You will find it in your Log." : "That habit already exists."); }
});
onAction("data-stepall", () => {
    const n = addAllPlanSteps().added;
    toast(n ? "Added " + n + " habits. Start with one or two and archive the rest for later." : "Everything in your plan is already added.");
});
onAction("data-stepskip", el => skipPlanStep(el.dataset.stepskip));
onAction("data-stepun", el => unskipPlanStep(el.dataset.stepun));
onAction("data-showhidden", () => { showHidden = !showHidden; render(); });

/* Weekly reflection: saved through the encrypted vault. */
onChange("data-refl", el => { const k = el.dataset.refl, v = el.value.trim().slice(0, 600); getVault().reflSet(k, v); }); onAction("data-guide-refl-page", el => { pastReflPage = Math.max(1, Number(el.dataset.guideReflPage) || 1); render(); });
