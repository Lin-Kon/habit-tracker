import { state, ui, getViewState } from '#domain/state.js';
import { selectGoals } from '#domain/selectors.js';
import { TODAY } from '#domain/time-math.js';
import { detectHomeAbsence } from '#domain/garden.js';
import { dispatch } from '#application/dispatcher.js';
import { getVault } from '#application/ports.js';
import { html } from '#ui/kit/template.js';
import { paginationBar } from '#ui/kit/pagination.js';
import { onAction, onSubmit, render, runBusy } from '#ui/kit/ui-kit.js';
import { toast } from '#ui/kit/toast.js';
import { voiceButton } from '#ui/kit/voice-input.js';
import { summarizeButton } from '#ui/kit/summarize-button.js';

export { gardenCard, gardenMetricsCard } from './garden-card.js';
export { knowledgeBankCard, knowledgeEditCard } from './knowledge-cards.js';

/* home-cards.js: Reflection, Plan-a-Horizon & Welcome Return cards (plus barrel re-exports for garden & knowledge cards). */

const HIST_PAGE_SIZE = 5;
let reflectionSuggestions = [];
let reflPage = 1;
let planPage = 1;
const homeCardsUi = () => getViewState('homeCards', { showReflForm: false, showPlanForm: false });
export const hasActiveReflectionUi = () => {
  const uiState = homeCardsUi();
  return Boolean(uiState.showReflForm || uiState.showPlanForm || reflectionSuggestions.length > 0);
};

export function periodReflectionCard() {
  const vault = getVault();
  const { showReflForm } = homeCardsUi();
  const reflections = state.periodReflections || [];
  const latest = reflections[0];
  const history = reflections.slice(1);
  const reflTotalPages = Math.max(1, Math.ceil(history.length / HIST_PAGE_SIZE));
  reflPage = Math.max(1, Math.min(reflTotalPages, reflPage));
  const reflSlice = history.slice((reflPage - 1) * HIST_PAGE_SIZE, reflPage * HIST_PAGE_SIZE);
  const reflPreview = r => vault.fieldLocked(r, 'text')
    ? '🔒 Locked reflection — unlock the Vault to read.'
    : vault.fieldGet(r, 'text', vault.periodReflFieldKey(r, 'text'));
  return html`
    <section class="los-card period-reflection" aria-label="Reflection">
      <div class="los-card-head">
        <div>
          <h3>Reflection</h3>
          <p class="muted">Notice what mattered. No task completion required.</p>
        </div>
        <button type="button" class="nb" data-refl-new-toggle>${showReflForm ? 'Cancel' : '+ New reflection'}</button>
      </div>
      ${showReflForm ? html`
      <form id="period-reflection-form" class="reflection-form">
        <select name="period" aria-label="Reflection period">
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
        </select>
        <div class="row wrap">
          <label class="note grow" for="refl-text">Reflection</label>
          ${summarizeButton('refl-text', 'Summarize reflection')}
          ${voiceButton('refl-text', 'Dictate reflection')}
        </div>
        <textarea id="refl-text" name="text" rows="3" required placeholder="What is present for you right now?"></textarea>
        <div class="row wrap">
          <input name="whatMattered" placeholder="What mattered?" aria-label="What mattered" />
          <input name="learned" placeholder="What did you learn?" aria-label="What did you learn" />
          <button type="submit" class="btn primary">Save reflection</button>
        </div>
      </form>`: ''}
      ${latest ? html`
      <p class="meta">Last ${latest.period} reflection: ${reflPreview(latest)}</p>
      <div class="row wrap">
        <button type="button" class="btn" data-reflection-plan="${latest.id}">Create draft plan</button>
        <button type="button" class="btn" data-reflection-suggest="${latest.id}">Suggest next directions</button>
      </div>
      ${reflectionSuggestions.length ? html`
      <div class="rt-block-list">
        ${reflectionSuggestions.map((item) => html`
        <div class="rt-block-row rt-event-rest">
          <div class="rt-block-top"><span>${item.text}</span></div>
        </div>`,)}
      </div>`: ''}
      ${history.length ? html`
      <details class="los-disclosure">
        <summary class="meta">Earlier reflections (${history.length})</summary>
        <div class="rt-block-list">
          ${reflSlice.map((r) => html`
          <div class="rt-block-row rt-event-flex">
            <div class="rt-block-meta">${r.period}</div>
            <div>${reflPreview(r)}</div>
          </div>`,)}
        </div>
        ${paginationBar({ page: reflPage, totalPages: reflTotalPages, total: history.length, attr: 'data-refl-page', label: 'Reflection history pages' })}
      </details>`: ''}` : !showReflForm ? html`
      <p class="hint">No reflections yet.</p>`: ''}
    </section>
  `;
}

function periodPlanLinkCheckboxes(goals, tasks, habits, ideas) {
  if (!goals.length && !tasks.length && !habits.length && !ideas.length) { return ''; }
  return html`
    <details>
      <summary class="meta">Link existing records (optional)</summary>
      <div class="row wrap">
        ${goals.map((g) => html`
        <label class="meta">
          <input type="checkbox" name="goalIds" value="${g.id}" />
          Goal: ${g.title || g.name || g.id}
        </label>`,)}
        ${tasks.map((t) => html`
        <label class="meta">
          <input type="checkbox" name="taskIds" value="${t.id}" />
          Task: ${t.title || t.id}
        </label>`,)}
        ${habits.map((h) => html`
        <label class="meta">
          <input type="checkbox" name="habitIds" value="${h.id}" />
          Habit: ${h.name || h.id}
        </label>`,)}
        ${ideas.map((k) => html`
        <label class="meta">
          <input type="checkbox" name="knowledgeIds" value="${k.id}" />
          Idea: ${k.title}
        </label>`,)}
      </div>
    </details>`;
}

function periodPlanForm() {
  const goals = selectGoals(state).filter((g) => !g.archived).slice(0, 6);
  const tasks = (state.tasks || []).filter((t) => t && t.status === 'open').slice(0, 6);
  const habits = (state.habits || []).filter((h) => !h.archived && !h.arch).slice(0, 6);
  const ideas = (state.knowledgeBank || []).slice(-6).reverse();
  return html`
    <form id="period-plan-form" class="reflection-form">
      <select name="period" aria-label="Plan period">
        <option value="daily">Daily</option>
        <option value="weekly">Weekly</option>
        <option value="monthly">Monthly</option>
        <option value="yearly">Yearly</option>
      </select>
      <input name="title" placeholder="What matters for this period?" aria-label="Plan title" />
      <div class="row wrap">
        <label class="note grow" for="plan-notes">Notes</label>
        ${voiceButton('plan-notes', 'Dictate plan notes')}
      </div>
      <textarea id="plan-notes" name="notes" rows="2" placeholder="Priorities, learning, recovery, or a gentle next direction"></textarea>
      ${periodPlanLinkCheckboxes(goals, tasks, habits, ideas)}
      <button type="submit" class="btn primary">Save draft plan</button>
    </form>`;
}

export function periodPlanCard() {
  const { showPlanForm } = homeCardsUi();
  const plans = state.periodPlans || [];
  const latest = plans[0];
  const history = plans.slice(1);
  const planTotalPages = Math.max(1, Math.ceil(history.length / HIST_PAGE_SIZE));
  planPage = Math.max(1, Math.min(planTotalPages, planPage));
  const planSlice = history.slice((planPage - 1) * HIST_PAGE_SIZE, planPage * HIST_PAGE_SIZE);
  return html`
    <section class="los-card period-plan" aria-label="Period plan">
      <div class="los-card-head">
        <div>
          <h3>Plan a horizon</h3>
          <p class="muted">Draft direction before changing your routines.</p>
        </div>
        <button type="button" class="nb" data-plan-new-toggle>${showPlanForm ? 'Cancel' : '+ New plan'}</button>
      </div>
      ${showPlanForm ? periodPlanForm() : ''}
      ${latest ? html`
      <div class="meta">
        Latest ${latest.status}: ${latest.title} ·
        ${(latest.goalIds || []).length + (latest.taskIds || []).length + (latest.habitIds || []).length + (latest.knowledgeIds || []).length}
        linked records
      </div>
      <div class="row wrap">
        <button type="button" class="nb" data-plan-status="approved" data-plan-id="${latest.id}">Approve draft</button>
        <button type="button" class="nb" data-plan-status="archived" data-plan-id="${latest.id}">Archive</button>
      </div>
      ${history.length ? html`
      <details class="los-disclosure">
        <summary class="meta">Earlier plans (${history.length})</summary>
        <ul class="los-list">
          ${planSlice.map((p) => html`
          <li class="los-list-item">
            <span class="meta">${p.period} · ${p.status}:</span>
            ${p.title}
          </li>`,)}
        </ul>
        ${paginationBar({ page: planPage, totalPages: planTotalPages, total: history.length, attr: 'data-plan-page', label: 'Plan history pages' })}
      </details>`: ''}` : !showPlanForm ? html`
      <p class="hint">No plans yet.</p>`: ''}
    </section>
  `;
}

export function reflectionSuggestionActions() {
  if (!reflectionSuggestions.length) {
    return '';
  }
  return html`
    <section class="los-card" aria-label="Coach suggestions">
      <h3>Possible next directions</h3>
      <div class="knowledge-recall">
        ${reflectionSuggestions.map((item) => html`
        <div class="knowledge-match">
          <span>${item.text}</span>
          <button type="button" class="nb" data-suggestion-plan="${item.text}">Use in draft plan</button>
        </div>`,)}
      </div>
    </section>
  `;
}

export function welcomeReturnCard() {
  const today = TODAY();
  if (ui.welcomeDismissedDate === today) {
    return '';
  }
  const g = state.garden || {};
  const extraTimestamps = [
    ...(Array.isArray(state.periodReflections) ? state.periodReflections.map((r) => r?.at || r?.createdAt) : []),
    ...(Array.isArray(state.friendMessages) ? state.friendMessages.map((m) => m?.at) : []),
    ...(Array.isArray(state.friends) ? state.friends.map((f) => f?.lastSeenAt) : []),
  ];
  const absence = detectHomeAbsence(g, {
    paused: Boolean(state.settings?.presencePaused),
    extraTimestamps,
  });
  if (!absence.absent) {
    return '';
  }

  return html`
    <section class="los-card welcome-return-card" aria-label="Welcome back">
      <div class="los-card-head">
        <div>
          <h3>🌿 ${absence.headline}</h3>
          <p class="muted">${absence.subtext}</p>
        </div>
        <span class="los-badge">${absence.daysAway}d away</span>
      </div>
      <div class="row wrap welcome-return-actions">
        ${absence.choices.map((c) => html`
        <button type="button" class="nb${c.id === 'continue' ? ' on' : ''}" data-return-choice="${c.id}" title="${c.description}">
          ${c.label}
        </button>`,)}
      </div>
    </section>
  `;
}

onAction('data-refl-new-toggle', () => {
  const vs = homeCardsUi();
  vs.showReflForm = !vs.showReflForm;
  render();
});
onAction('data-plan-new-toggle', () => {
  const vs = homeCardsUi();
  vs.showPlanForm = !vs.showPlanForm;
  render();
});
onSubmit('period-reflection-form', async (form) => {
  await runBusy(form, async () => {
    const fd = new FormData(form);
    const res = await dispatch('reflections/createPeriod', {
      period: fd.get('period'),
      text: fd.get('text'),
      whatMattered: fd.get('whatMattered'),
      learned: fd.get('learned'),
    });
    if (res?.ok) {
      homeCardsUi().showReflForm = false;
      reflPage = 1;
      toast('Reflection saved.', false, { tone: 'ok' });
      form.reset();
      render();
    } else if (res?.error) {
      toast(res.error, false, { tone: 'err' });
    }
  });
});
onAction('data-reflection-plan', async (el) => {
  await runBusy(el, async () => {
    const res = await dispatch('plans/createFromReflection', {
      reflectionId: el.dataset.reflectionPlan,
    });
    if (res?.ok) {
      toast('Draft plan created.', false, { tone: 'ok' });
      render();
    } else if (res?.error) {
      toast(res.error, false, { tone: 'err' });
    }
  });
});
onAction('data-reflection-suggest', async (el) => {
  await runBusy(el, async () => {
    const res = await dispatch('plans/suggestRevision', {
      reflectionId: el.dataset.reflectionSuggest,
    });
    reflectionSuggestions = res?.suggestions || [];
    toast(reflectionSuggestions.length ? 'Suggestions updated.' : 'No new suggestions right now.', false, {
      tone: reflectionSuggestions.length ? 'ok' : 'info',
      duration: 2400,
    });
    render();
  });
});
onAction('data-suggestion-plan', async (el) => {
  await runBusy(el, async () => {
    const res = await dispatch('plans/createFromSuggestion', {
      text: el.dataset.suggestionPlan,
      period: 'weekly',
    });
    if (res?.ok) {
      toast('Draft plan created.', false, { tone: 'ok' });
      render();
    } else if (res?.error) {
      toast(res.error, false, { tone: 'err' });
    }
  });
});
onSubmit('period-plan-form', async (form) => {
  await runBusy(form, async () => {
    const fd = new FormData(form);
    const res = await dispatch('plans/createPeriod', {
      period: fd.get('period'),
      title: fd.get('title'),
      notes: fd.get('notes'),
      goalIds: fd.getAll('goalIds').map(String),
      taskIds: fd.getAll('taskIds').map(String),
      habitIds: fd.getAll('habitIds').map(String),
      knowledgeIds: fd.getAll('knowledgeIds').map(String),
    });
    if (res?.ok) {
      homeCardsUi().showPlanForm = false;
      planPage = 1;
      toast('Draft plan saved.', false, { tone: 'ok' });
      form.reset();
      render();
    } else if (res?.error) {
      toast(res.error, false, { tone: 'err' });
    }
  });
});
onAction('data-plan-status', async (el) => {
  await runBusy(el, async () => {
    const res = await dispatch('plans/setStatus', {
      id: el.dataset.planId,
      status: el.dataset.planStatus,
    });
    if (res?.ok) {
      toast(`Plan ${res.plan.status}.`, false, {
        tone: res.plan.status === 'approved' ? 'ok' : 'warn',
      });
      render();
    } else if (res?.error) {
      toast(res.error, false, { tone: 'err' });
    }
  });
});
onAction('data-refl-page', (el) => {
  reflPage = Math.max(1, Number(el.dataset.reflPage) || 1);
  render();
});
onAction('data-plan-page', (el) => {
  planPage = Math.max(1, Number(el.dataset.planPage) || 1);
  render();
});
