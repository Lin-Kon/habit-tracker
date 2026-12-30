import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { state } from "#domain/state.js";
import { yearInReviewNarrative } from "#domain/identity.js";
import { dispatch } from "#application/dispatcher.js";
import { html } from "#ui/kit/template.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { onSwipe } from "#ui/kit/swipe.js";
import { intelligenceSummaryBlock } from "./intelligence-inspector.js";

/* reviews-card.js: Wrapped Reviews interactive story & 1-click plan revision card. */
let reviewSlideIdx = 0;

function yearInReviewSection() {
  const year = String(new Date().getFullYear());
  const yir = yearInReviewNarrative(state.habits, year);
  return html`
    <details class="los-disclosure">
      <summary><b>${yir.year} Year in Review</b> (${yir.totalCheckIns} check-ins)</summary>
      <div class="los-stats-row">
        <span class="los-badge">Active months: <b>${yir.activeMonths}</b></span>
        ${yir.topHabit ? html`<span class="los-badge">Anchor: <b>${yir.topHabit.name}</b></span>` : ""}
        ${yir.turningPoint ? html`<span class="los-badge los-badge-active">Peak: <b>${yir.turningPoint.month}</b></span>` : ""}
      </div>
      ${yir.paragraphs.map(p => html`<p class="muted">${p}</p>`)}
    </details>`;
}

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg); }
  } else if (res && res.error) {
    toast(res.error);
  }
}

function renderReviewSlide(rev, slide) {
  if (slide === 0) {
    return html`
      <div class="los-wrapped-slide">
        <h4>${rev.headline}</h4>
        <div class="los-stats-row">
          <span class="los-badge">Check-ins: <b>${rev.totalCompletions}</b></span>
          ${rev.avgMood !== null ? html`<span class="los-badge">Avg mood: <b>${rev.avgMood}/5</b></span>` : ""}
          ${rev.roughDays ? html`<span class="los-badge">Rough days protected: <b>${rev.roughDays}</b></span>` : ""}
        </div>
      </div>`;
  }
  if (slide === 1) {
    return html`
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
      </div>`;
  }
  if (slide === 2) {
    return html`
      <div class="los-wrapped-slide">
        <h4>Blind Spots &amp; Gentle Insights</h4>
        ${(rev.blindSpots || []).length ? rev.blindSpots.map(b => html`
          <div class="los-wrapped-row">
            <span>${b.name}</span>
            <span class="los-badge">${Math.round(b.rate * 100)}%</span>
          </div>`) : html`<p class="muted">No blind spots flagged this period.</p>`}
      </div>`;
  }
  return html`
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
    </div>`;
}

function renderReviewStory(rev) {
  const slide = Math.max(0, Math.min(3, reviewSlideIdx));
  return html`
    <div class="los-wrapped-overlay" data-los-review-swipe>
      <div class="los-wrapped-steps">
        ${[0, 1, 2, 3].map(i => html`<i${i <= slide ? ' class="on"' : ""}></i>`)}
      </div>
      <div class="los-wrapped-row">
        <span class="los-badge los-badge-active los-wrapped-kicker">${rev.period} wrapped · ${slide + 1}/4</span>
        <button type="button" class="btn" data-los-review-dismiss="${rev.id}">Dismiss</button>
      </div>
      ${renderReviewSlide(rev, slide)}
      <div class="los-wrapped-nav">
        ${slide > 0 ? html`<button type="button" class="btn" data-los-review-slide="-1">← Prev</button>` : html`<span></span>`}
        ${slide < 3 ? html`<button type="button" class="btn primary" data-los-review-slide="1">Next →</button>` : html`<span></span>`}
      </div>
    </div>`;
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
        ${vm.latestReview && !vm.latestReview.dismissed
      ? renderReviewStory(vm.latestReview)
      : html`<p class="muted">Generate a review to launch your interactive Wrapped story &amp; 1-click plan revisions.</p>`}
        ${intelligenceSummaryBlock()}
        ${yearInReviewSection()}
      </section>`;
}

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

onSwipe("[data-los-review-swipe]", {
  onLeft: () => { reviewSlideIdx = Math.min(3, reviewSlideIdx + 1); render(); },
  onRight: () => { reviewSlideIdx = Math.max(0, reviewSlideIdx - 1); render(); },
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
  if (res && res.ok) {
    import("#ui/kit/celebrate.js").then(m => m.burstConfetti(el, { intensity: "micro" })).catch(() => {});
  }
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
