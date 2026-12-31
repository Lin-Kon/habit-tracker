import { state } from "#domain/state.js";
import { TODAY } from "#domain/time-math.js";
import { derivePatternObservations, normalizeExperiments } from "#domain/self-discovery.js";
import {
    addDiscoveryExperiment,
    correctPatternObservation,
    dismissPatternObservation,
    logDiscoveryObservation,
    removeDiscoveryExperiment,
    restorePatternObservations,
    updateDiscoveryLearning,
} from "#application/settings-commands.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { html } from "#ui/kit/template.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* discovery-card.js: Low-pressure self-discovery experiments (DISC-001) and
   evidence-backed pattern observations (DISC-002). */

const DISC_PAGE_SIZE = 6;
let expPage = 1;
let obsPage = 1;

function experimentItem(exp) {
    return html`
        <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:6px">
            <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                <b class="grow">${exp.question}</b>
                <span class="los-badge${exp.status === "completed" ? " los-badge-active" : ""}">${exp.status}</span>
                <button type="button" class="nb chip" data-disc-del="${exp.id}">Remove</button>
            </div>
            ${exp.idea ? html`<span class="meta">Idea: ${exp.idea}</span>` : ""}
            ${exp.observations.length ? html`
                <ul class="los-list" style="width:100%">
                    ${exp.observations.slice(-4).map(o => html`
                        <li class="los-list-item"><span class="meta">${o.date || "Note"}${o.energy ? ` · ${o.energy}` : ""}: ${o.text}</span></li>`)}
                </ul>` : html`<span class="meta">No observations yet.</span>`}
            <form class="row wrap" data-disc-obs-form="${exp.id}" style="gap:6px;width:100%">
                <input name="text" placeholder="Record an observation…" aria-label="Add observation" style="flex:1;min-width:140px">
                <select name="energy" aria-label="Energy level">
                    <option value="">Energy?</option>
                    <option value="low">Low</option>
                    <option value="steady">Steady</option>
                    <option value="high">High</option>
                </select>
                <button type="submit" class="btn">Log</button>
            </form>
            <form class="row wrap" data-disc-learn-form="${exp.id}" style="gap:6px;width:100%">
                <input name="learning" value="${exp.learning}" placeholder="Optional takeaway / learning…" aria-label="Experiment learning" style="flex:1;min-width:140px">
                <select name="status" aria-label="Experiment status">
                    <option value="active"${exp.status === "active" ? " selected" : ""}>Active</option>
                    <option value="paused"${exp.status === "paused" ? " selected" : ""}>Paused</option>
                    <option value="completed"${exp.status === "completed" ? " selected" : ""}>Completed</option>
                </select>
                <button type="submit" class="nb chip">Save</button>
            </form>
        </li>`;
}

function observationItem(obs) {
    return html`
        <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:6px">
            <div class="row wrap" style="gap:6px;align-items:center;width:100%">
                <b class="grow">${obs.title}</b>
                <span class="los-badge">${obs.confidence} confidence</span>
            </div>
            <p class="muted" style="margin:0">${obs.hypothesis}</p>
            ${obs.userCorrection ? html`<p class="meta" style="margin:0"><b>Your correction:</b> ${obs.userCorrection}</p>` : ""}
            <details class="los-disclosure" style="width:100%">
                <summary>Supporting records (${obs.evidenceRecords.length})</summary>
                <ul class="los-list">
                    ${obs.evidenceRecords.map(r => html`<li class="los-list-item"><span class="meta">${r}</span></li>`)}
                </ul>
            </details>
            <form class="row wrap" data-obs-corr-form="${obs.id}" style="gap:6px;width:100%">
                <input name="note" value="${obs.userCorrection}" placeholder="Correct or add context…" aria-label="Correct observation" style="flex:1;min-width:140px">
                <button type="submit" class="nb chip">Save note</button>
                <button type="button" class="nb chip" data-obs-dismiss="${obs.id}">Dismiss</button>
            </form>
        </li>`;
}

export function discoveryCard() {
    const experiments = normalizeExperiments(state.experiments);
    const derived = derivePatternObservations(state, state.settings.observationPrefs);
    const expTotal = experiments.length;
    const expTotalPages = Math.max(1, Math.ceil(expTotal / DISC_PAGE_SIZE));
    expPage = Math.max(1, Math.min(expTotalPages, expPage));
    const expStart = (expPage - 1) * DISC_PAGE_SIZE;
    const expSlice = experiments.slice(expStart, expStart + DISC_PAGE_SIZE);
    const expPager = paginationBar({
        page: expPage,
        totalPages: expTotalPages,
        total: expTotal,
        summary: expTotal > DISC_PAGE_SIZE ? `${expStart + 1}–${Math.min(expTotal, expStart + expSlice.length)} of ${expTotal}` : "",
        attr: "data-disc-exp-page",
        label: "Experiments pagination",
    });

    const obsTotal = derived.observations.length;
    const obsTotalPages = Math.max(1, Math.ceil(obsTotal / DISC_PAGE_SIZE));
    obsPage = Math.max(1, Math.min(obsTotalPages, obsPage));
    const obsStart = (obsPage - 1) * DISC_PAGE_SIZE;
    const obsSlice = derived.observations.slice(obsStart, obsStart + DISC_PAGE_SIZE);
    const obsPager = paginationBar({
        page: obsPage,
        totalPages: obsTotalPages,
        total: obsTotal,
        summary: obsTotal > DISC_PAGE_SIZE ? `${obsStart + 1}–${Math.min(obsTotal, obsStart + obsSlice.length)} of ${obsTotal}` : "",
        attr: "data-disc-obs-page",
        label: "Pattern observations pagination",
    });

    return html`
        <section class="los-card" aria-label="Self-Discovery Experiments and Observations">
            <div class="los-card-head">
                <div>
                    <h3>Self-Discovery &amp; Patterns</h3>
                    <p class="muted">Explore small questions without a fixed goal, and review tentative pattern hypotheses.</p>
                </div>
                <span class="los-badge">${expTotal} experiments</span>
            </div>
            <form id="disc-new-form" class="row wrap" style="gap:6px;margin-bottom:8px">
                <input name="question" required placeholder="Question to explore (e.g. Tea vs coffee?)" aria-label="Experiment question" style="flex:2;min-width:160px">
                <input name="idea" placeholder="Tiny idea (optional)" aria-label="Experiment idea" style="flex:1;min-width:120px">
                <button type="submit" class="btn primary">Start</button>
            </form>
            ${expSlice.length ? html`
                <ul class="los-list">${expSlice.map(experimentItem)}</ul>${expPager}` : html`<p class="meta">No experiments yet — start with any small curiosity above.</p>`}
            <details class="los-disclosure" style="margin-top:8px" open>
                <summary>Pattern observations (${obsTotal} active)</summary>
                ${obsSlice.length
                    ? html`<ul class="los-list">${obsSlice.map(observationItem)}</ul>${obsPager}`
                    : html`<p class="meta">Not enough records yet for tentative pattern observations.</p>`}
                ${derived.dismissedCount > 0 ? html`
                    <div class="row wrap" style="margin-top:6px">
                        <button type="button" class="link" data-obs-restore="1">Restore dismissed (${derived.dismissedCount})</button>
                    </div>` : ""}
            </details>
        </section>`;
}

onSubmit("disc-new-form", form => {
    const fd = new FormData(form);
    const res = addDiscoveryExperiment(fd.get("question"), fd.get("idea"));
    if (res.ok) {
        form.reset();
        toast("Experiment added.", false, { tone: "ok", duration: 1800 });
    } else if (res.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onAction("data-disc-del", el => {
    removeDiscoveryExperiment(el.dataset.discDel);
    toast("Experiment removed.", false, { tone: "ok", duration: 1800 });
});

onSubmit("data-disc-obs-form", form => {
    const id = form.dataset.discObsForm;
    const fd = new FormData(form);
    const res = logDiscoveryObservation(id, fd.get("text"), fd.get("energy"), TODAY());
    if (res.ok) {
        form.reset();
        toast("Observation logged.", false, { tone: "ok", duration: 1800 });
    } else if (res.error) {
        toast(res.error, false, { tone: "err" });
    }
});

onSubmit("data-disc-learn-form", form => {
    const id = form.dataset.discLearnForm;
    const fd = new FormData(form);
    const res = updateDiscoveryLearning(id, fd.get("learning"), fd.get("status"));
    if (res.ok) {
        toast("Learning updated.", false, { tone: "ok", duration: 1800 });
    }
});

onSubmit("data-obs-corr-form", form => {
    const id = form.dataset.obsCorrForm;
    const fd = new FormData(form);
    correctPatternObservation(id, fd.get("note"));
    toast("Correction saved.", false, { tone: "ok", duration: 1800 });
});

onAction("data-obs-dismiss", el => {
    dismissPatternObservation(el.dataset.obsDismiss);
    toast("Observation dismissed.", false, { tone: "ok", duration: 1800 });
});

onAction("data-obs-restore", () => {
    restorePatternObservations();
    obsPage = 1;
    toast("Dismissed observations restored.", false, { tone: "ok", duration: 1800 });
});

onAction("data-disc-exp-page", el => {
    const next = Number(el.dataset.discExpPage);
    if (Number.isFinite(next) && next >= 1) {
        expPage = Math.floor(next);
        render();
    }
});

onAction("data-disc-obs-page", el => {
    const next = Number(el.dataset.discObsPage);
    if (Number.isFinite(next) && next >= 1) {
        obsPage = Math.floor(next);
        render();
    }
});
