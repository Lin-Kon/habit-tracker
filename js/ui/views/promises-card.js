import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { dispatch } from "#application/dispatcher.js";
import { burstConfetti } from "#ui/kit/celebrate.js";
import { itemCard, itemGrid } from "#ui/kit/item-grid.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* promises-card.js: Evidence-Gated Promises creation, progress, and evaluation card. */
let promiseFilter = "all";
let showPromiseForm = false;

const PROMISE_PRESETS = [
  { label: "📖 Read 10m", title: "Read 10 minutes", target: 5, periodDays: 7, consequenceType: "timer_freeze" },
  { label: "🏃 Move 20m", title: "Move 20 minutes", target: 4, periodDays: 7, consequenceType: "habit_cooldown" },
  { label: "🧘 Meditate", title: "Meditate 5 minutes", target: 7, periodDays: 7, consequenceType: "timer_freeze" },
  { label: "💧 Hydrate", title: "Drink 2L water", target: 5, periodDays: 7, consequenceType: "habit_cooldown" },
];

const PERIOD_PILLS = [3, 7, 14, 30];

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg, false, { tone: "ok" }); }
  } else if (res && res.error) {
    toast(res.error, false, { tone: "err" });
  }
}

export function promisesCard(vm = buildLifeOsViewModel(), { viewMode = "list" } = {}) {
  const active = vm.activePromises || [];
  const past = vm.pastPromises || [];
  const filtered = promiseFilter === "all"
    ? active
    : active.filter(p => p.consequenceType === promiseFilter);
  const filteredPast = promiseFilter === "all"
    ? past
    : past.filter(p => p.consequenceType === promiseFilter);

  const daysLeft = (endDate) => {
    if (!endDate || !vm.today) { return null; }
    const ms = new Date(endDate + "T00:00:00Z") - new Date(vm.today + "T00:00:00Z");
    return Math.ceil(ms / 86400000);
  };

  return html`
      <section class="los-card" aria-label="Evidence-Gated Promises" style="gap:14px">
        <div class="los-card-head">
          <div>
            <h3>Evidence-Gated Promises</h3>
            <p class="muted">
              Commit only to what your recent effort supports. Rough, grief, or illness days are always protected.
            </p>
          </div>
          <div class="los-stats-row">
            <span class="los-badge los-badge-active">Active: <b>${active.length}</b></span>
            ${vm.habitCooldownActive ? html`<span class="los-badge los-badge-warn">⏸️ Habit cooldown</span>` : ""}
            ${vm.timerFreezeActive ? html`<span class="los-badge los-badge-warn">🧊 Timer freeze</span>` : ""}
          </div>
        </div>

        ${showPromiseForm ? html`
        <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
          <span class="meta" style="margin-right:2px">Quick templates:</span>
          ${PROMISE_PRESETS.map((preset, idx) => html`
            <button type="button" class="btn-ghost" data-los-preset="${idx}">${preset.label}</button>`)}
        </div>

        <form id="los-promise-form" class="los-form-panel">
          <div style="display:grid;gap:4px">
            <label for="los-promise-title" class="meta">Promise</label>
            <input id="los-promise-title" name="title" type="text" placeholder="e.g. Read 10 min before bed" required>
          </div>

          <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
            <div style="display:grid;gap:4px">
              <label for="los-promise-target" class="meta">Target count</label>
              <input id="los-promise-target" name="target" type="number" min="1" step="1" value="1" style="width:96px" aria-label="Target">
            </div>
            <div style="display:grid;gap:4px">
              <label for="los-promise-period" class="meta">Window (days)</label>
              <div class="row" style="gap:4px;align-items:center">
                <input id="los-promise-period" name="periodDays" type="number" min="1" max="30" value="7" style="width:76px" aria-label="Period days">
                ${PERIOD_PILLS.map(d => html`
                  <button type="button" class="nb" data-los-period="${d}" style="font-size:.78rem;padding:4px 8px">${d}d</button>`)}
              </div>
            </div>
            <div style="display:grid;gap:4px;flex:1;min-width:190px">
              <label for="los-promise-consequence" class="meta">Bounded consequence</label>
              <select id="los-promise-consequence" name="consequenceType" aria-label="Consequence">
                <option value="habit_cooldown">1-week new-habit cooldown</option>
                <option value="timer_freeze">1-day timer freeze</option>
              </select>
            </div>
          </div>

          <label class="row" style="gap:8px;align-items:center;cursor:pointer">
            <input name="consent" type="checkbox">
            <span class="meta">I accept the bounded consequence if missed (never applies on rough, grief, breakup, or illness days).</span>
          </label>

          <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="meta">Evidence-gated: targets above your recent baseline are automatically blocked.</span>
            <div class="row" style="gap:8px">
              <button type="button" class="btn-ghost" data-los-promise-new-toggle>Cancel</button>
              <button type="submit" class="btn primary">Create Promise</button>
            </div>
          </div>
        </form>` : ""}

        <div style="display:grid;gap:8px">
          <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="meta"><b>Active Commitments</b> (${filtered.length})</span>
            ${active.length > 0 ? html`
              <div class="row" style="gap:4px">
                <button type="button" class="nb" data-los-pfilter="all" aria-pressed="${String(promiseFilter === "all")}" style="font-size:.78rem;padding:3px 9px">All</button>
                <button type="button" class="nb" data-los-pfilter="habit_cooldown" aria-pressed="${String(promiseFilter === "habit_cooldown")}" style="font-size:.78rem;padding:3px 9px">Cooldown</button>
                <button type="button" class="nb" data-los-pfilter="timer_freeze" aria-pressed="${String(promiseFilter === "timer_freeze")}" style="font-size:.78rem;padding:3px 9px">Timer Freeze</button>
              </div>` : ""}
          </div>

          ${filtered.length === 0 ? html`
            <p class="muted" style="margin:4px 0">
              ${active.length === 0
        ? html`No active promises yet. ${showPromiseForm ? "Pick a quick template above or craft a custom commitment." : html`<button type="button" class="link-btn" data-los-promise-new-toggle>Create your first promise</button>`}`
        : "No promises match this filter."}
            </p>` : itemGrid({
              viewMode,
              items: filtered.map(p => {
                const progress = Number(p.progress || 0);
                const target = Math.max(1, Number(p.target || 1));
                const pct = Math.min(100, Math.round((progress / target) * 100));
                const rem = daysLeft(p.endDate);
                const remLabel = rem === null ? `due ${p.endDate}` : rem <= 0 ? "due today" : `${rem}d left`;
                const cLabel = p.consequenceType === "timer_freeze" ? "🧊 1d timer freeze" : "⏸️ 7d habit cooldown";
                const isFull = progress >= target;
                const loggedToday = Number(p.periodDays || 1) > 1 && target <= Number(p.periodDays || 1) && p.lastLoggedDate === vm.today;
                const logDisabled = isFull || loggedToday;
                const logLabel = isFull ? "Full" : loggedToday ? "Logged today" : "+1 Log";
                return itemCard({
                  viewMode,
                  title: p.title,
                  description: `${progress}/${target} completed · ${remLabel} · ${cLabel}`,
                  extra: html`<div class="los-bar"><div class="los-bar-fill" style="width:${pct}%"></div></div>`,
                  actions: html`
                    <button type="button" class="btn" data-los-log-promise="${p.id}"${logDisabled ? " disabled" : ""}>${logLabel}</button>
                    <button type="button" class="btn-ghost" data-los-eval-promise="${p.id}">${isFull ? "Complete" : "Evaluate"}</button>`,
                });
              }),
            })}
        </div>

        ${filteredPast.length > 0 ? html`
          <div style="display:grid;gap:8px;margin-top:4px;padding-top:10px;border-top:1px solid var(--line)">
            <span class="meta"><b>Past Commitments</b> (${filteredPast.length})</span>
            ${itemGrid({
              viewMode,
              items: filteredPast.slice().reverse().map(p => {
                const statusBadge = p.status === "kept" ? "✅ Kept" : p.status === "forgiven" ? "🛡️ Forgiven" : "⚠️ Missed";
                return itemCard({
                  viewMode,
                  title: p.title,
                  description: `${p.progress || 0}/${p.target} · ended ${p.endDate}`,
                  badge: html`<span class="los-badge">${statusBadge}</span>`,
                });
              }),
            })}
          </div>` : ""}
      </section>`;
}

onSubmit("los-promise-form", form => {
  const fd = new FormData(form);
  const res = dispatch("promises/create", {
    title: String(fd.get("title") || ""),
    target: Number(fd.get("target") || 1),
    periodDays: Number(fd.get("periodDays") || 7),
    consequenceType: String(fd.get("consequenceType") || "habit_cooldown"),
    consentAcknowledged: fd.get("consent") === "on",
  });
  reportResult(res, "Promise created");
  if (res && res.ok) { form.reset(); showPromiseForm = false; render(); }
});

onAction("data-los-log-promise", el => {
  const vm = buildLifeOsViewModel();
  const res = dispatch("promises/progress", {
    id: el.dataset.losLogPromise,
    delta: 1,
    today: vm.today,
  });
  const p = res?.promise;
  const reached = p && p.progress >= p.target;
  if (res?.ok && reached) {
    burstConfetti(el, { intensity: "normal" });
  }
  const msg = reached
    ? `Target reached (${p.progress}/${p.target})! Click Complete to finish.`
    : `Progress logged (${p?.progress ?? "?"}/${p?.target ?? "?"})`;
  reportResult(res, msg);
});

onAction("data-los-eval-promise", el => {
  const vm = buildLifeOsViewModel();
  const res = dispatch("promises/evaluate", {
    id: el.dataset.losEvalPromise,
    today: vm.today,
    context: vm.activeShock,
  });
  if (res?.ok && res?.promise?.status === "kept") {
    burstConfetti(el, { intensity: "milestone" });
  }
  reportResult(res, res.message || "Promise evaluated");
});

onAction("data-los-preset", el => {
  const preset = PROMISE_PRESETS[Number(el.dataset.losPreset)];
  const form = document.getElementById("los-promise-form");
  if (!preset || !form) { return; }
  if (form.elements.title) { form.elements.title.value = preset.title; }
  if (form.elements.target) { form.elements.target.value = String(preset.target); }
  if (form.elements.periodDays) { form.elements.periodDays.value = String(preset.periodDays); }
  if (form.elements.consequenceType) { form.elements.consequenceType.value = preset.consequenceType; }
});

onAction("data-los-period", el => {
  const form = document.getElementById("los-promise-form");
  if (form && form.elements.periodDays) {
    form.elements.periodDays.value = String(Number(el.dataset.losPeriod) || 7);
  }
});

onAction("data-los-pfilter", el => {
  promiseFilter = el.dataset.losPfilter || "all";
  render();
});

onAction("data-los-promise-new-toggle", () => {
  showPromiseForm = !showPromiseForm;
  render();
  if (showPromiseForm) {
    const titleEl = document.getElementById("los-promise-title");
    titleEl?.scrollIntoView?.({ block: "center" });
    titleEl?.focus?.();
  }
});
