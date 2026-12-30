/* intelligence-inspector.js: Transparent "How Coach Sees Today" drawer/card.
   Displays:
   - Dual-horizon 7d fast vs. 30d slow adherence SVG sparkline & classified regime
   - Selective avoidance vs. burnout differentiation
   - Discounted contextual Beta-Bernoulli lever calibration (pin / mute / reset)
   - Live local Evidence Graph search with en / bn / bn-roman Banglish expansion.
   Zero raw color literals, zero forbidden inline styles, 100% local & inspectable. */

import { state, getViewState } from "#domain/state.js";
import { TODAY } from "#domain/time-math.js";
import { normalizeIntensity } from "#domain/intensity.js";
import { estimatePersonalState } from "#domain/intelligence/state-estimator.js";
import { normalizeBanditState, selectContextualLever } from "#domain/intelligence/lever-bandit.js";
import { queryEvidenceGraph } from "#domain/intelligence/evidence-graph.js";
import { simulateScenario } from "#domain/intelligence/counterfactual.js";
import { formatWilsonRange, wilsonInterval } from "#domain/intelligence/stat-bounds.js";
import { summarizeMentorOutcomes } from "#domain/mentor-outcomes.js";
import { dispatch } from "#application/dispatcher.js";
import { html, markup } from "#ui/kit/template.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

const inspUi = () => getViewState("intelInspector", { graphQuery: "" });

export function adherenceSparklineSvg(series = []) {
    if (!series.length) { return ""; }
    const w = 260;
    const h = 58;
    const padX = 8;
    const padY = 8;
    const usableW = w - padX * 2;
    const usableH = h - padY * 2;
    const xOf = i => padX + (i / Math.max(1, series.length - 1)) * usableW;
    const yOf = v => padY + (1 - Math.max(0, Math.min(1, v))) * usableH;

    const linePath = key => {
        const pts = [];
        series.forEach((pt, i) => {
            if (pt[key] === null || pt[key] === undefined) { return; }
            pts.push(`${pts.length ? "L" : "M"}${xOf(i).toFixed(1)} ${yOf(pt[key]).toFixed(1)}`);
        });
        return pts.join(" ");
    };

    const restTicks = series
        .map((pt, i) => pt.isRest ? `<rect class="intel-spark-rest" x="${(xOf(i) - 3).toFixed(1)}" y="4" width="6" height="${h - 8}" rx="2"/>` : "")
        .join("");
    const dots = series
        .map((pt, i) => pt.rate === null ? "" : `<circle class="intel-spark-dot" cx="${xOf(i).toFixed(1)}" cy="${yOf(pt.rate).toFixed(1)}" r="2"/>`)
        .join("");

    return markup(`<svg class="intel-spark" viewBox="0 0 ${w} ${h}" role="img" aria-label="14-day adherence sparkline comparing 7-day pace to 30-day baseline">
        <line class="intel-spark-grid" x1="${padX}" y1="${yOf(0.5).toFixed(1)}" x2="${w - padX}" y2="${yOf(0.5).toFixed(1)}"/>
        ${restTicks}
        <path class="intel-spark-slow" d="${linePath("slow")}"/>
        <path class="intel-spark-fast" d="${linePath("fast")}"/>
        ${dots}
    </svg>`);
}

function overallFeedbackCi(summary) {
    const helpfulVotes = summary.byMentor.reduce((acc, m) => acc + (m.helpfulVotes || 0), 0);
    const totalVotes = summary.byMentor.reduce((acc, m) => acc + (m.totalVotes || 0), 0);
    const ci = wilsonInterval(helpfulVotes, totalVotes);
    return {
        helpfulVotes,
        totalVotes,
        pct: totalVotes > 0 ? Math.round((helpfulVotes / totalVotes) * 100) : null,
        range: formatWilsonRange(ci),
    };
}

/** Shared local intelligence summary block for Weekly Wrapped and Settings. */
export function intelligenceSummaryBlock({ simOpen = false, showCoachLink = false } = {}) {
    const today = TODAY();
    const est = estimatePersonalState(state, { today });
    const outcomes = summarizeMentorOutcomes(state.settings?.mentorOutcomes);
    const fb = overallFeedbackCi(outcomes);
    const restSim = simulateScenario(state, { kind: "rest_days", days: 3 }, { today });
    const badgeCls = est.regime === "burnout_risk" ? " intel-badge-soft" : est.regime === "in_flow" ? " los-badge-active" : "";
    const fbText = fb.totalVotes > 0
        ? `${fb.pct}% helpful (${fb.helpfulVotes}/${fb.totalVotes}) · 95% Wilson CI: ${fb.range}`
        : `No feedback votes yet (${outcomes.totalSamples} outcome${outcomes.totalSamples === 1 ? "" : "s"} logged)`;
    return html`
        <div class="intel-section intel-summary" aria-label="Local intelligence summary">
            <div class="intel-row-head">
                <b>Adherence &amp; coach signals</b>
                <span class="los-badge${badgeCls}">${est.label}</span>
            </div>
            ${intelMetricsStrip(est)}
            <div class="intel-ci-row">
                <span class="meta"><b>Feedback CI:</b> ${fbText}</span>
                <span class="los-badge">${outcomes.label}</span>
            </div>
            <details class="los-disclosure intel-sim-disclosure"${simOpen ? " open" : ""}>
                <summary><b>What if I take 3 rest days?</b></summary>
                <p class="meta intel-note">${restSim.summary}</p>
                <div class="los-stats-row">
                    <span class="los-badge">Roots: <b>${Math.round(restSim.baseline.rootDepth * 100)}% → ${Math.round(restSim.projected.rootDepth * 100)}%</b></span>
                    <span class="los-badge">Vigor: <b>${Math.round(restSim.projected.vigor * 100)}%</b></span>
                    <span class="los-badge">Load: <b>${restSim.projected.dailyMinutes} min/day</b></span>
                </div>
                <small class="meta">${restSim.guarantees.join(" · ")}</small>
            </details>
            ${showCoachLink ? html`<div class="row wrap" style="gap:6px"><button type="button" class="btn-ghost" data-view="guide">Inspect full Coach signals →</button></div>` : ""}
        </div>`;
}

function intelMetricsStrip(est) {
    const fastPct = est.fastAdherence === null ? "—" : `${Math.round(est.fastAdherence * 100)}%`;
    const slowPct = est.slowAdherence === null ? "—" : `${Math.round(est.slowAdherence * 100)}%`;
    return html`
        <div class="intel-metrics">
            <div><span class="meta">7d pace</span><b class="intel-kpi">${fastPct}</b></div>
            <div><span class="meta">30d baseline</span><b class="intel-kpi">${slowPct}</b></div>
            <div><span class="meta">Energy</span><b class="intel-kpi">${est.energyBucket}</b></div>
            <div><span class="meta">Confidence</span><b class="intel-kpi">${est.confidence}</b></div>
        </div>
        ${adherenceSparklineSvg(est.sparkline14d)}
        <p class="meta intel-note">${est.evidence[0] || "Collecting baseline data locally."}</p>`;
}

function intelLeversSection(bandit) {
    return html`
        <div class="intel-section">
            <div class="intel-row-head">
                <b>Adaptive framing levers</b>
                ${bandit.safetyMaskActive ? html`<span class="los-badge">Safety mask on</span>` : ""}
                <button type="button" class="link-btn" data-intel-reset="1">Reset weights</button>
            </div>
            <p class="meta intel-note">${bandit.reason}</p>
            <ul class="intel-lever-list">
                ${bandit.ranked.map(r => html`
                    <li class="intel-lever-row${r.lever === bandit.chosen.lever ? " is-active" : ""}">
                        <span class="intel-lever-name">${r.label}${r.maskedBySafety ? " (paused)" : r.mutedByUser ? " (muted)" : r.pinned ? " (pinned)" : ""}</span>
                        <div class="los-bar"><div class="los-bar-fill" style="width:${Math.round(r.mean * 100)}%"></div></div>
                        <span class="meta ltree-num">${Math.round(r.mean * 100)}% ±${Math.round(r.std * 100)}</span>
                        <button type="button" class="btn-ghost" data-intel-pin="${r.lever}" aria-label="${r.pinned ? "Unpin" : "Pin"} ${r.label}">${r.pinned ? "Unpin" : "Pin"}</button>
                        <button type="button" class="btn-ghost" data-intel-mute="${r.lever}" aria-label="${r.mutedByUser ? "Unmute" : "Mute"} ${r.label}">${r.mutedByUser ? "Show" : "Mute"}</button>
                    </li>`)}
            </ul>
        </div>`;
}

function intelGraphSection(query, graphRes) {
    return html`
        <div class="intel-section">
            <div class="intel-row-head">
                <b>Evidence graph test</b>
                <span class="meta">Local · Vault excluded</span>
            </div>
            <input type="search" id="intel-graph-q" class="intel-input" value="${query}" placeholder="Try: sleep, ghum, study, focus, kharap…" aria-label="Search connected Life OS evidence graph">
            ${graphRes ? (graphRes.items.length ? html`
                ${graphRes.expandedTerms.length ? html`<small class="meta">Expanded aliases: ${graphRes.expandedTerms.join(", ")}</small>` : ""}
                <ul class="ltree-receipt-list">
                    ${graphRes.items.map(it => html`
                        <li class="ltree-receipt-item">
                            <span class="los-badge">${it.slice}${it.hop > 0 ? " · link" : ""}</span>
                            <span class="grow"><b>${it.label}</b> — ${it.reason}</span>
                        </li>`)}
                </ul>` : html`<p class="meta intel-note">No connected records matched “${query}”.</p>`) : ""}
        </div>`;
}

export function intelligenceInspectorCard({ open = false } = {}) {
    const today = TODAY();
    const est = estimatePersonalState(state, { today });
    const intensity = normalizeIntensity(state.settings);
    const bandit = selectContextualLever(state.settings?.intelligence?.leverBandit, {
        context: { intensityTier: intensity.tier, energyBucket: est.energyBucket, regime: est.regime },
        dateKey: today,
        isRestDay: state.rough?.[today] === 2,
    });
    const q = String(inspUi().graphQuery || "").trim();
    const graphRes = q.length >= 2
        ? queryEvidenceGraph(q, state, { scope: "local", vaultLocked: true, limit: 4 })
        : null;
    const badgeCls = est.regime === "burnout_risk" ? " intel-badge-soft" : est.regime === "in_flow" ? " los-badge-active" : "";

    return html`
        <details class="los-card los-disclosure intel-card" aria-label="How Coach sees today"${open ? " open" : ""}>
            <summary class="intel-sum">
                <b>How Coach sees today</b>
                <span class="los-badge${badgeCls}">${est.label}</span>
            </summary>
            <div class="intel-body">
                ${intelMetricsStrip(est)}
                ${intelLeversSection(bandit)}
                ${intelGraphSection(inspUi().graphQuery, graphRes)}
            </div>
        </details>`;
}

onAction("data-intel-reset", () => {
    dispatch("intelligence/resetLeverBandit");
    toast("Adaptive lever weights reset.", false, { tone: "ok", duration: 1800 });
    render();
});

onAction("data-intel-pin", el => {
    dispatch("intelligence/toggleLeverPin", { lever: el.dataset.intelPin });
    render();
});

onAction("data-intel-mute", el => {
    dispatch("intelligence/toggleLeverMute", { lever: el.dataset.intelMute });
    render();
});

let graphTimer = null;
if (typeof document !== "undefined" && !document.documentElement.dataset.intelGraphBound) {
    document.documentElement.dataset.intelGraphBound = "1";
    document.addEventListener("input", e => {
        if (e.target?.id !== "intel-graph-q") { return; }
        inspUi().graphQuery = e.target.value || "";
        clearTimeout(graphTimer);
        graphTimer = setTimeout(() => {
            render();
            const next = document.getElementById("intel-graph-q");
            if (next) {
                next.focus();
                try { next.setSelectionRange(next.value.length, next.value.length); } catch { /* noop */ }
            }
        }, 160);
    });
}
