/* discover-patterns.js: Multi-signal FDR-controlled taste inference cards,
   inline SVG Wilson 95% CI bars, coverage chips, and patterns view for Discover. */

import { state } from "#domain/state.js";
import { TODAY } from "#domain/time-math.js";
import { analyzeMultiSignalTaste } from "#domain/intelligence/taste-analysis.js";
import { formatWilsonRange } from "#domain/intelligence/stat-bounds.js";
import { analyzeDiscoverTaste } from "#domain/discover-catalog.js";
import { html, markup } from "#ui/kit/template.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { discoveryCard } from "./discovery-card.js";

const TASTE_PAGE_SIZE = 6;
let tastePage = 1;
let withheldPage = 1;

function tasteCiSvg(h) {
  const w = 180;
  const xOf = v => Math.max(2, Math.min(w - 2, Math.round(Math.max(0, Math.min(1, v)) * w)));
  const xLow = xOf(h.ci.lower);
  const xHigh = Math.max(xLow + 2, xOf(h.ci.upper));
  const xRate = xOf(h.rate);
  const xBase = xOf(h.baseRate);
  const label = `Observed ${Math.round(h.rate * 100)}%, 95% Wilson CI ${formatWilsonRange(h.ci)}, baseline ${Math.round(h.baseRate * 100)}%`;
  return markup(`<svg class="taste-ci-svg" viewBox="0 0 ${w} 14" role="img" aria-label="${label}">
    <rect class="taste-ci-track" x="0" y="5" width="${w}" height="4" rx="2"/>
    <rect class="taste-ci-range${h.status === "signal" ? " is-signal" : ""}" x="${xLow}" y="4" width="${xHigh - xLow}" height="6" rx="3"/>
    <line class="taste-ci-base" x1="${xBase}" y1="1" x2="${xBase}" y2="13"/>
    <circle class="taste-ci-dot" cx="${xRate}" cy="7" r="3.2"/>
  </svg>`);
}

function tasteHypothesisItem(h) {
  const statusLabel = h.status === "signal" ? "Tentative signal" : "Early cue";
  const badgeCls = h.status === "signal" ? " los-badge-active" : " intel-badge-soft";
  return html`
    <li class="los-list-item taste-hyp-item">
      <div class="taste-hyp-head">
        <b class="grow">${h.title}</b>
        <span class="los-badge">${h.signalLabel}</span>
        <span class="los-badge${badgeCls}">${statusLabel}</span>
      </div>
      <p class="meta taste-hyp-copy">${h.hypothesis}</p>
      <div class="taste-ci-row">
        ${tasteCiSvg(h)}
        <span class="meta taste-ci-meta">${formatWilsonRange(h.ci)} · base ${Math.round(h.baseRate * 100)}%</span>
      </div>
      ${h.corroboratedBy.length ? html`<p class="meta taste-hyp-copy"><b>Also seen in:</b> ${h.corroboratedBy.join(", ")}</p>` : ""}
      ${h.userCorrection ? html`<p class="meta taste-hyp-copy"><b>Your correction:</b> ${h.userCorrection}</p>` : ""}
      <details class="los-disclosure taste-ev-details">
        <summary>Inspect stats &amp; evidence (${h.k}/${h.n})</summary>
        <p class="meta taste-hyp-copy">lift ${h.lift.toFixed(2)}× · z=${h.z.toFixed(2)} · p=${h.pValue.toFixed(3)} · BH q=${h.qValue.toFixed(3)} (threshold ${h.threshold.toFixed(3)})</p>
        <p class="meta taste-hyp-copy">${h.caveat}</p>
        ${h.evidenceRecords.length ? html`
          <ul class="los-list">
            ${h.evidenceRecords.map(r => html`<li class="los-list-item"><span class="meta">${r}</span></li>`)}
          </ul>` : ""}
      </details>
      <form class="row wrap" data-obs-corr-form="${h.id}" style="gap:6px;width:100%">
        <input name="note" value="${h.userCorrection}" placeholder="Correct or add context…" aria-label="Correct taste pattern" style="flex:1;min-width:140px">
        <button type="submit" class="nb chip">Save note</button>
        <button type="button" class="nb chip" data-obs-dismiss="${h.id}">Dismiss</button>
      </form>
    </li>`;
}

function tasteCoverageSection(cov, topThemes) {
  return html`
    <div class="row wrap" style="gap:6px;margin-bottom:8px">
      <span class="los-badge">${cov.libraryItems} items</span>
      <span class="los-badge">${cov.ratedItems} rated</span>
      <span class="los-badge">${cov.shelvedItems} shelved</span>
      <span class="los-badge">${cov.moodDays} mood days</span>
      <span class="los-badge">${cov.experimentObservations} exp notes</span>
    </div>
    ${topThemes.length ? html`
      <div class="row wrap" style="gap:6px;margin-bottom:8px">
        ${topThemes.map(t => html`<button type="button" class="nb chip" data-tag-open="${t.tag}">#${t.tag} <span class="meta">(${t.score})</span></button>`)}
      </div>` : ""}`;
}

function tasteAlignmentsSection(themes, typeComparison) {
  return html`
    ${themes.length ? html`
      <div class="taste-align-box" aria-label="Multi-signal alignments">
        ${themes.slice(0, 3).map(t => html`<p class="meta taste-hyp-copy"><b>Aligned theme:</b> ${t.summary}</p>`)}
      </div>` : ""}
    ${typeComparison ? html`<p class="meta" style="margin:0 0 8px"><b>Top vs. lowest rated types:</b> ${typeComparison.note}</p>` : ""}`;
}

function discoverTasteCard(data) {
  const taste = analyzeDiscoverTaste(data.catalog, state.habits || []);
  const multi = analyzeMultiSignalTaste(state, {
    today: TODAY(),
    catalog: data.catalog,
    prefs: state.settings?.observationPrefs,
  });
  const fdr = multi.fdrSummary;
  const hypTotalPages = Math.max(1, Math.ceil(multi.hypotheses.length / TASTE_PAGE_SIZE));
  tastePage = Math.max(1, Math.min(hypTotalPages, tastePage));
  const hypSlice = multi.hypotheses.slice((tastePage - 1) * TASTE_PAGE_SIZE, tastePage * TASTE_PAGE_SIZE);
  const whTotalPages = Math.max(1, Math.ceil(multi.withheld.length / TASTE_PAGE_SIZE));
  withheldPage = Math.max(1, Math.min(whTotalPages, withheldPage));
  const whSlice = multi.withheld.slice((withheldPage - 1) * TASTE_PAGE_SIZE, withheldPage * TASTE_PAGE_SIZE);
  return html`
    <section class="los-card los-plan-card" aria-label="Taste and theme patterns">
      <div class="los-plan-card-head">
        <span class="meta"><b>Taste &amp; theme patterns</b> · tentative</span>
        <button type="button" class="btn-ghost" data-dtab="library">Library →</button>
      </div>
      <p class="desc" style="margin:0 0 8px">${multi.summary}</p>
      ${tasteCoverageSection(multi.signalCoverage, taste.topThemes)}
      ${tasteAlignmentsSection(multi.multiSignalThemes, multi.typeComparison)}
      ${multi.hypotheses.length ? html`
        <ul class="los-list">${hypSlice.map(tasteHypothesisItem)}</ul>
        ${paginationBar({ page: tastePage, totalPages: hypTotalPages, total: multi.hypotheses.length, attr: "data-taste-page", label: "Taste hypotheses pages" })}` : ""}
      ${multi.withheld.length ? html`
        <details class="los-disclosure" style="margin-top:8px">
          <summary>Withheld / uncertain checks (${fdr.withheldCount})</summary>
          <ul class="los-list">
            ${whSlice.map(w => html`
              <li class="los-list-item">
                <span class="meta"><b>${w.subjectLabel} · ${w.signalLabel}</b> (${w.k}/${w.n}) — ${w.withheldReason}</span>
              </li>`)}
          </ul>
          ${paginationBar({ page: withheldPage, totalPages: whTotalPages, total: multi.withheld.length, attr: "data-taste-withheld-page", label: "Withheld checks pages" })}
        </details>` : ""}
      ${fdr.dismissedCount > 0 ? html`
        <div class="row wrap" style="margin-top:8px">
          <button type="button" class="btn-ghost" data-obs-restore="1">Restore dismissed patterns (${fdr.dismissedCount})</button>
        </div>` : ""}
    </section>`;
}

export function discoverPatternsView(data) {
  return html`
      <div class="los-plan-overview">
        ${discoverTasteCard(data)}
        ${discoveryCard()}
      </div>`;
}

onAction("data-taste-page", el => {
  tastePage = Math.max(1, Number(el.dataset.tastePage) || 1);
  render();
});
onAction("data-taste-withheld-page", el => {
  withheldPage = Math.max(1, Number(el.dataset.tasteWithheldPage) || 1);
  render();
});
