import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* plan-cards.js: Wrapped Reviews & Evidence-Gated Promises cards. */

let reviewSlideIdx = 0;
let promiseFilter = "all";

const PROMISE_PRESETS = [
  { label: "📖 Read 10m", title: "Read 10 minutes", target: 5, periodDays: 7, consequenceType: "timer_freeze" },
  { label: "🏃 Move 20m", title: "Move 20 minutes", target: 4, periodDays: 7, consequenceType: "habit_cooldown" },
  { label: "🧘 Meditate", title: "Meditate 5 minutes", target: 7, periodDays: 7, consequenceType: "timer_freeze" },
  { label: "💧 Hydrate", title: "Drink 2L water", target: 5, periodDays: 7, consequenceType: "habit_cooldown" },
];

const PERIOD_PILLS = [3, 7, 14, 30];

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg); }
  } else if (res && res.error) {
    toast(res.error);
  }
}

export function wrappedReviewsCard() {
  const vm = buildLifeOsViewModel();
  return html`
      <section class="los-card" aria-label="Wrapped Reviews">
        <div class="los-card-head">
          <div>
            <h3>Wrapped Reviews</h3>
            <p class="muted">A calm look back at wins, blind spots, and 1-click plan adjustments.</p>
          </div>
        </div>
        <div class="los-stats-row">
          <button type="button" class="btn primary" data-los-review="weekly">Weekly Review</button>
          <button type="button" class="btn" data-los-review="monthly">Monthly Review</button>
          <button type="button" class="btn" data-los-review="yearly">Yearly Review</button>
        </div>
        ${vm.latestReview && !vm.latestReview.dismissed ? (() => {
      const rev = vm.latestReview;
      const slide = Math.max(0, Math.min(3, reviewSlideIdx));
      return html`
          <div class="los-wrapped-overlay">
            <div class="los-wrapped-steps">
              ${[0, 1, 2, 3].map(i => html`<i${i <= slide ? ' class="on"' : ""}></i>`)}
            </div>
            <div class="los-wrapped-row">
              <span class="los-badge los-badge-active los-wrapped-kicker">${rev.period} wrapped · ${slide + 1}/4</span>
              <button type="button" class="btn" data-los-review-dismiss="${rev.id}">Dismiss</button>
            </div>

            ${slide === 0 ? html`
              <div class="los-wrapped-slide">
                <h4>${rev.headline}</h4>
                <div class="los-stats-row">
                  <span class="los-badge">Check-ins: <b>${rev.totalCompletions}</b></span>
                  ${rev.avgMood !== null ? html`<span class="los-badge">Avg mood: <b>${rev.avgMood}/5</b></span>` : ""}
                  ${rev.roughDays ? html`<span class="los-badge">Rough days protected: <b>${rev.roughDays}</b></span>` : ""}
                </div>
              </div>` : ""}

            ${slide === 1 ? html`
              <div class="los-wrapped-slide">
                <h4>Top Wins Podium</h4>
                ${(rev.wins || []).length ? rev.wins.map((w, idx) => html`
                  <div>
                    <div class="los-wrapped-row">
                      <span><b>#${idx + 1} ${w.name}</b></span>
                      <span class="meta">${Math.round(w.rate * 100)}%</span>
                    </div>
                    <div class="los-bar">
                      <div class="los-bar-fill" style="width:${Math.round(w.rate * 100)}%"></div>
                    </div>
                  </div>`) : html`<p class="muted">Log a few check-ins to unlock your top wins podium.</p>`}
              </div>` : ""}

            ${slide === 2 ? html`
              <div class="los-wrapped-slide">
                <h4>Blind Spots &amp; Gentle Insights</h4>
                ${(rev.blindSpots || []).length ? rev.blindSpots.map(b => html`
                  <div class="los-wrapped-row">
                    <span>${b.name}</span>
                    <span class="los-badge">${Math.round(b.rate * 100)}%</span>
                  </div>`) : html`<p class="muted">No blind spots flagged this period.</p>`}
              </div>` : ""}

            ${slide === 3 ? html`
              <div class="los-wrapped-slide">
                <h4>1-Click Plan Revisions</h4>
                ${(rev.proposals || []).length ? rev.proposals.map(p => html`
                  <div class="los-wrapped-prop">
                    <div class="los-wrapped-row"><b>${p.title}</b> <span class="los-badge">${p.status}</span></div>
                    <div class="muted">${p.reason}</div>
                    ${p.status === "pending" ? html`
                      <div class="los-stats-row">
                        <button type="button" class="btn primary" data-los-prop-apply="${rev.id}" data-los-prop-id="${p.id}">Apply 1-Click Revision</button>
                        <button type="button" class="btn" data-los-prop-rev="${rev.id}" data-los-prop-id="${p.id}" data-los-prop-dec="dismissed">Dismiss</button>
                      </div>` : ""}
                  </div>`) : html`<p class="muted">Your current plan is balanced — no revisions needed.</p>`}
              </div>` : ""}

            <div class="los-wrapped-nav">
              ${slide > 0 ? html`<button type="button" class="btn" data-los-review-slide="-1">← Prev</button>` : html`<span></span>`}
              ${slide < 3 ? html`<button type="button" class="btn primary" data-los-review-slide="1">Next →</button>` : html`<span></span>`}
            </div>
          </div>`;
    })() : html`<p class="muted">Generate a review to launch your interactive Wrapped story &amp; 1-click plan revisions.</p>`}
      </section>`;
}

export function promisesCard(vm = buildLifeOsViewModel()) {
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

        <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
          <span class="meta" style="margin-right:2px">Quick templates:</span>
          ${PROMISE_PRESETS.map((preset, idx) => html`
            <button type="button" class="nb" data-los-preset="${idx}" style="font-size:.82rem;padding:4px 10px">${preset.label}</button>`)}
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
            <button type="submit" class="btn primary">Create Promise</button>
          </div>
        </form>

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
        ? "No active promises yet. Pick a quick template above or craft a custom commitment."
        : "No promises match this filter."}
            </p>` : filtered.map(p => {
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
          return html`
                  <div class="los-list-item" style="flex-direction:column;align-items:stretch;gap:8px">
                    <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                      <div>
                        <b>${p.title}</b>
                        <div class="meta" style="margin-top:2px">${progress}/${target} completed · ${remLabel} · ${cLabel}</div>
                      </div>
                      <div class="row" style="gap:6px">
                        <button type="button" class="btn primary" data-los-log-promise="${p.id}"${logDisabled ? " disabled" : ""}>${logLabel}</button>
                        <button type="button" class="btn" data-los-eval-promise="${p.id}">${isFull ? "Complete" : "Evaluate"}</button>
                      </div>
                    </div>
                    <div class="los-bar">
                      <div class="los-bar-fill" style="width:${pct}%"></div>
                    </div>
                  </div>`;
        })}
        </div>

        ${filteredPast.length > 0 ? html`
          <div style="display:grid;gap:8px;margin-top:4px;padding-top:10px;border-top:1px solid var(--line)">
            <span class="meta"><b>Past Commitments</b> (${filteredPast.length})</span>
            ${filteredPast.slice().reverse().map(p => {
          const statusBadge = p.status === "kept" ? "✅ Kept" : p.status === "forgiven" ? "🛡️ Forgiven" : "⚠️ Missed";
          return html`
                  <div class="los-list-item">
                    <div>
                      <b>${p.title}</b>
                      <div class="meta">${p.progress || 0}/${p.target} · ended ${p.endDate}</div>
                    </div>
                    <span class="los-badge">${statusBadge}</span>
                  </div>`;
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
  if (res && res.ok) { form.reset(); }
});

onAction("data-los-log-promise", el => {
  const vm = buildLifeOsViewModel();
  const res = dispatch("promises/progress", {
    id: el.dataset.losLogPromise,
    delta: 1,
    today: vm.today,
  });
  const p = res?.promise;
  const msg = p && p.progress >= p.target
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

onAction("data-los-review", el => {
  const period = el.dataset.losReview || "weekly";
  reviewSlideIdx = 0;
  const res = dispatch("GENERATE_REVIEW", { period });
  reportResult(res, `${period} review generated`);
  if (res && res.ok) { render(); }
});

onAction("data-los-review-slide", el => {
  const delta = Number(el.dataset.losReviewSlide) || 0;
  reviewSlideIdx = Math.max(0, Math.min(3, reviewSlideIdx + delta));
  render();
});

onAction("data-los-review-dismiss", el => {
  const res = dispatch("DISMISS_REVIEW", { reviewId: el.dataset.losReviewDismiss });
  reportResult(res, "Review dismissed");
  if (res && res.ok) { render(); }
});

onAction("data-los-prop-apply", el => {
  const res = dispatch("APPLY_REVIEW_PLAN_REVISION", {
    reviewId: el.dataset.losPropApply,
    proposalId: el.dataset.losPropId,
  });
  reportResult(res, "Plan revision applied");
  if (res && res.ok) { render(); }
});

onAction("data-los-prop-dec", el => {
  const res = dispatch("reviews/decideProposal", {
    reviewId: el.dataset.losPropRev,
    proposalId: el.dataset.losPropId,
    decision: el.dataset.losPropDec,
  });
  reportResult(res, `Proposal ${el.dataset.losPropDec}`);
  if (res && res.ok) { render(); }
});
