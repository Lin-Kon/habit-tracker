import { state } from "#domain/state.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { dispatch } from "#application/dispatcher.js";
import { getVault } from "#application/ports.js";
import { getAIProposals } from "#application/ai-proposal-commands.js";
import { html } from "#ui/kit/template.js";
import { paginationBar } from "#ui/kit/pagination.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { familiarityStage, normalizeMentorBoundaries, shouldMentorStaySilent } from "#domain/mentor-silence.js";
import { NARRATIVE_MENTORS, NARRATIVE_MENTOR_IDS, normalizeNarrativeState, recommendMentorForIntensity } from "#domain/narrative-mentors.js";
import { normalizeIntensity } from "#domain/intensity.js";
import { resetMentorBoundariesState, selectNarrativeMentor, setMentorBoundaries, setNarrativeMode } from "#application/settings-commands.js";

/* mentor-cards.js: Focus Mode, Suggested Techniques, Mentor Tone, Base Progression & Friend Transcript cards. */

const TONE_LABELS = {
  compassionate: "Compassionate",
  neutral: "Neutral",
  strict: "Strict",
  dark_humor: "Witty dark humor",
};

const MENTOR_PAGE_SIZE = 5;
let techPage = 1;
let appliedPage = 1;
let knowledgeMatches = [];
let lastKnowledgeQuery = "";
let dismissedKnowledgeIds = [];

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg); }
  } else if (res && res.error) {
    toast(res.error);
  }
}

export function focusModeCard(vm = buildLifeOsViewModel()) {
  return html`
      <section class="los-card" aria-label="Focus Mode and Alerts">
        <div class="los-card-head">
          <div>
            <h3>Focus Mode &amp; Alerts</h3>
            <p class="muted">${vm.focusActive ? "Non-urgent alerts are paused while you focus." : "All reminders and alerts are active."}</p>
          </div>
          <span class="los-badge${vm.focusActive ? " los-badge-active" : ""}">${vm.focusActive ? "🔕 Active" : "🔔 Off"}</span>
        </div>
        <div class="los-stats-row">
          <span class="los-badge">Deferred: <b>${vm.deferredCount}</b></span>
          <span class="los-badge">Queued: <b>${vm.notificationsCount}</b></span>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button type="button" class="btn${vm.focusActive ? " primary" : ""}" data-los-focus="${vm.focusActive ? "0" : "1"}">
            ${vm.focusActive ? "End Focus Mode" : "Start Focus Mode"}
          </button>
        </div>
      </section>`;
}

export function suggestedTechniquesCard(vm = buildLifeOsViewModel()) {
  const allApplied = (state.knowledgeBank || []).filter(item => item.appliedAt).reverse();
  const appliedPages = Math.max(1, Math.ceil(allApplied.length / MENTOR_PAGE_SIZE));
  appliedPage = Math.max(1, Math.min(appliedPages, appliedPage));
  const appliedIdeas = allApplied.slice((appliedPage - 1) * MENTOR_PAGE_SIZE, appliedPage * MENTOR_PAGE_SIZE);
  const techList = Array.isArray(vm.techniques) ? vm.techniques : [];
  const techPages = Math.max(1, Math.ceil(techList.length / MENTOR_PAGE_SIZE));
  techPage = Math.max(1, Math.min(techPages, techPage));
  const techSlice = techList.slice((techPage - 1) * MENTOR_PAGE_SIZE, techPage * MENTOR_PAGE_SIZE);
  return html`
      <section class="los-card" aria-label="Suggested Techniques">
        <div class="los-card-head">
          <div>
            <h3>Suggested Techniques</h3>
            <p class="muted">Matched to your current day context and energy.</p>
          </div>
          <span class="los-badge">${vm.techniques.length} tips</span>
        </div>
        <ul class="los-list">
          ${techSlice.map(t => html`
          <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:2px">
            <b>${t.name}</b>
            <span class="muted" style="margin:0">${t.summary}</span>
          </li>`)}
        </ul>
        ${paginationBar({ page: techPage, totalPages: techPages, total: techList.length, attr: "data-tech-page", label: "Suggested techniques pages" })}
        <details class="los-disclosure"${knowledgeMatches.length || dismissedKnowledgeIds.length ? " open" : ""}>
          <summary><b>Search saved ideas</b> <span class="meta">— recall notes from your Knowledge Bank</span></summary>
          <form id="knowledge-search-form" class="reflection-form" style="margin-top:8px">
            <input name="query" value="${lastKnowledgeQuery}" required placeholder="Ask about a saved idea or topic" aria-label="Search Knowledge Bank">
            <button type="submit" class="btn">Find saved ideas</button>
          </form>
          ${knowledgeMatches.length ? html`
              <div class="knowledge-recall">${knowledgeMatches.map(match => html`
                <div class="knowledge-match"><div>
                <b>${match.item.title}</b>
                <span class="meta">${match.reason}</span>
              </div>
              <div class="row wrap" style="gap:6px">
                <button type="button" class="nb" data-knowledge-edit="${match.item.id}">Edit</button>
                <button type="button" class="nb" data-knowledge-apply="${match.item.id}">Mark applied</button>
                <button type="button" class="nb" data-knowledge-dismiss="${match.item.id}" aria-label="Dismiss ${match.item.title}">Dismiss</button>
              </div>
            </div>`)}
          </div>` : ""}
          ${dismissedKnowledgeIds.length ? html`
          <div class="row wrap" style="gap:6px;align-items:center">
            <span class="meta">${dismissedKnowledgeIds.length} suggestion${dismissedKnowledgeIds.length === 1 ? "" : "s"} dismissed.</span>
            <button type="button" class="nb" data-knowledge-reset-dismissed="1">Show dismissed</button>
          </div>` : ""}
          ${allApplied.length ? html`
          <div class="knowledge-recall">
            <b>Ideas you have used (${allApplied.length})</b>
            ${appliedIdeas.map(item => html`
            <div class="meta">${item.title}</div>`)}
            ${paginationBar({ page: appliedPage, totalPages: appliedPages, total: allApplied.length, attr: "data-applied-page", label: "Applied ideas pages" })}
          </div>` : ""}
        </details>
        ${aiProposalsSection()}
      </section>`;
}

export function aiProposalsSection() {
  const all = getAIProposals({ includeResolved: true });
  const pending = all.filter(p => p.status === "pending");
  const undoable = all.filter(p => p.status === "approved" && p.undoCommand && !p.undoneAt).slice(-2);
  if (!pending.length && !undoable.length) { return ""; }
  return html`
    <div class="knowledge-recall" aria-label="AI proposals">
      ${pending.length ? html`<b>Pending AI suggestions (approval required)</b>` : ""}
      ${pending.map(p => html`
        <div class="knowledge-match">
          <div class="grow">
            <div class="row wrap" style="gap:6px;align-items:center">
              <b>${p.summary}</b>
              ${p.riskTier ? html`<span class="los-badge${p.riskTier === "medium" ? " intel-badge-soft" : ""}">${p.riskTier} risk</span>` : ""}
            </div>
            <span class="meta">${p.diffPreview || p.command}${p.reason ? ` · ${p.reason}` : ""}</span>
            ${p.counterfactualNote ? html`<small class="meta" style="display:block">${p.counterfactualNote}</small>` : ""}
          </div>
          <div class="row wrap" style="gap:6px">
            <button type="button" class="btn primary" data-ai-approve="${p.id}">Approve</button>
            <button type="button" class="btn-ghost" data-ai-reject="${p.id}">Reject</button>
          </div>
        </div>`)}
      ${undoable.map(p => html`
        <div class="knowledge-match">
          <span class="meta grow">Applied: <b>${p.summary}</b></span>
          <button type="button" class="btn-ghost" data-ai-undo="${p.id}">Undo</button>
        </div>`)}
    </div>`;
}

export function mentorToneCard(vm = buildLifeOsViewModel(), { compact = false } = {}) {
  return html`
      <section class="los-card" aria-label="Mentor Tone and Honesty">
        <div class="los-card-head">
          <div>
            <h3>Mentor Tone &amp; Honesty</h3>
            <p class="muted">${compact ? `Tone: ${TONE_LABELS[vm.mentorState.tone] || vm.mentorState.tone} · Adjust in Settings` : "Shape how your mentor speaks to you."}</p>
          </div>
          <div class="los-stats-row">
            <span class="los-badge">Closeness ${vm.mentorState.closeness}/10</span>
            <span class="los-badge los-badge-active">${Math.round(vm.mentorState.honesty * 100)}% honest</span>
          </div>
        </div>
        ${compact ? "" : html`
          <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center">
            <label for="los-tone" class="meta">Tone:</label>
            <select id="los-tone" data-los-tone="1">
              ${vm.mentorTones.map(t => html`
                <option value="${t}"${vm.mentorState.tone === t ? " selected" : ""}>${TONE_LABELS[t] || t}</option>`)}
            </select>
            <button type="button" class="btn" data-los-react="want_direct">More direct</button>
            <button type="button" class="btn" data-los-react="too_harsh">Gentler</button>
          </div>
        `}
        <blockquote>"${vm.mentorSample.text}"</blockquote>
      </section>`;
}

export function baseProgressionCard(vm = buildLifeOsViewModel()) {
  const unlocks = vm.unlocks || [];
  const nextUnlock = unlocks.find(u => !u.unlocked);
  const pct = nextUnlock
    ? Math.min(100, Math.round((vm.base.xp / Math.max(1, nextUnlock.minXp)) * 100))
    : 100;
  return html`
      <section class="los-card" aria-label="Base Progression and Unlocks">
        <div class="los-card-head">
          <div>
            <h3>XP, Level &amp; Unlocks</h3>
            <p class="muted">${nextUnlock ? `Next: ${nextUnlock.label} (${nextUnlock.minXp - vm.base.xp} XP to go)` : "All unlocks achieved!"}</p>
          </div>
          <span class="los-badge los-badge-active">Lv ${vm.base.level} · ${vm.base.xp} XP</span>
        </div>
        <p class="meta" style="margin:0">Earn XP by logging micro-wins, completing habits, and keeping promises. XP levels you up, unlocks app features, and buys upgrades below.</p>
        <div class="los-bar" aria-label="XP progress to next unlock">
          <div class="los-bar-fill" style="width:${pct}%"></div>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button type="button" class="btn primary" data-los-xp="15">✨ Log Micro-Win (+15 XP)</button>
        </div>
        <ul class="los-list">
          ${unlocks.map(u => html`
            <li class="los-list-item">
              <span>${u.unlocked ? "✅" : "🔒"} ${u.label}</span>
              <span class="los-badge${u.unlocked ? " los-badge-active" : ""}">${u.minXp} XP</span>
            </li>`)}
        </ul>
        ${(vm.upgrades || []).length > 0 ? html`
          <div class="row" style="gap:8px;flex-wrap:wrap">
            ${vm.upgrades.map(u => html`
              <button type="button" class="btn${u.owned ? "" : u.canAfford ? " primary" : ""}" data-los-upgrade="${u.id}"${u.owned || !u.canAfford ? " disabled" : ""}>
                ${u.owned ? "Owned: " : ""}${u.label} (${u.cost} XP)
              </button>`)}
          </div>` : ""}
      </section>`;
}

export function friendTranscriptCard() {
  const vault = getVault();
  const id = state.settings.selectedFriendId || "mira";
  const friend = (state.friends || []).find(item => item.id === id);
  const messages = (state.friendMessages || []).filter(message => message.friendId === id).slice(-8);
  if (!friend || !messages.length) { return ""; }
  return html`
    <details class="los-card friend-transcript">
      <summary><b>Recent conversation with ${friend.name}</b>
        <span class="meta">${messages.length} messages</span>
      </summary>
      <div class="transcript-list">
        ${messages.map(message => html`
        <div class="transcript-message">
          <b>${message.from === "user" ? "You" : friend.name}</b>
          <span>${vault.fieldLocked(message, "text") ? "🔒 Locked — unlock Vault to read" : vault.fieldGet(message, "text", vault.friendMsgKey(message))}</span>
          <small class="meta">${new Date(message.at).toLocaleString()}</small>
        </div>`)}
      </div>
    </details>`;
}

async function refreshKnowledgeMatches(query) {
  const res = await dispatch("knowledge/findRelevant", {
    query,
    limit: 3,
    dismissedIds: dismissedKnowledgeIds,
  });
  knowledgeMatches = res?.matches || [];
  render();
}

onSubmit("knowledge-search-form", async form => {
  const fd = new FormData(form);
  const query = String(fd.get("query") || "").trim();
  if (query !== lastKnowledgeQuery) {
    dismissedKnowledgeIds = [];
    lastKnowledgeQuery = query;
  }
  await refreshKnowledgeMatches(query);
});

onAction("data-knowledge-dismiss", async el => {
  const id = el.dataset.knowledgeDismiss;
  if (!id || dismissedKnowledgeIds.includes(id)) { return; }
  dismissedKnowledgeIds.push(id);
  await refreshKnowledgeMatches(lastKnowledgeQuery);
});

onAction("data-knowledge-reset-dismissed", async () => {
  dismissedKnowledgeIds = [];
  await refreshKnowledgeMatches(lastKnowledgeQuery);
});

onAction("data-los-focus", el => {
  const active = el.dataset.losFocus === "1";
  const res = dispatch("focus/set", { active, label: active ? "Deep focus" : "" });
  reportResult(res, active ? "Focus Mode enabled" : `Focus Mode ended (${res.released || 0} released)`);
});

onAction("data-los-xp", el => {
  const amount = Number(el.dataset.losXp) || 10;
  const res = dispatch("base/awardXp", { amount });
  reportResult(res, `+${res.gained || amount} effort XP`);
});

onChange("data-los-tone", el => {
  const res = dispatch("mentor/configure", { tone: el.value });
  reportResult(res, `Mentor tone: ${TONE_LABELS[el.value] || el.value}`);
});

export function mentorBoundariesCard(vm = buildLifeOsViewModel()) {
  const bounds = normalizeMentorBoundaries(state.settings.mentorBoundaries);
  const fam = familiarityStage(vm.mentorState.closeness);
  const status = shouldMentorStaySilent({
    focusActive: vm.focusActive,
    boundaries: bounds,
  });
  return html`
      <section class="los-card" aria-label="Mentor Familiarity and Boundaries">
        <div class="los-card-head">
          <div>
            <h3>Familiarity &amp; Deliberate Silence</h3>
            <p class="muted">${fam.note}</p>
          </div>
          <div class="los-stats-row">
            <span class="los-badge">${fam.label}</span>
            <span class="los-badge${status.silent ? " los-badge-active" : ""}">${status.label}</span>
          </div>
        </div>
        <div class="row wrap" style="gap:12px;align-items:center">
          <label class="chkrow"><input type="checkbox" data-mentor-silence="1"${bounds.deliberateSilence ? " checked" : ""}> Deliberate silence</label>
          <label class="chkrow"><input type="checkbox" data-mentor-quiet="1"${bounds.quietWhenInFlow ? " checked" : ""}> Quiet when in flow</label>
          <button type="button" class="nb" data-mentor-bounds-reset="1">Reset boundaries</button>
        </div>
      </section>`;
}

export function narrativeRosterCard() {
  const narrative = normalizeNarrativeState(state.settings.narrative, NARRATIVE_MENTOR_IDS);
  const { tier } = normalizeIntensity(state.settings);
  const rec = recommendMentorForIntensity(tier);
  const isRecActive = narrative.selectedPersona === rec.mentorId;
  return html`
      <section class="los-card" aria-label="Narrative Mentor Personas">
        <div class="los-card-head">
          <div>
            <h3>Narrative Mode &amp; Personas</h3>
            <p class="muted">Coach recommends a match from your intensity without switching identities automatically.</p>
          </div>
          <label class="chkrow"><input type="checkbox" data-narr-mode="1"${narrative.enabled ? " checked" : ""}> Narrative Mode</label>
        </div>
        ${!isRecActive ? html`
        <div class="los-stats-row" style="justify-content:space-between;align-items:center">
          <span class="meta">Recommended for <b>${tier}</b>: <b>${rec.name}</b> — ${rec.reason}</span>
          <button type="button" class="nb" data-narr-pick="${rec.mentorId}">Switch to ${rec.name}</button>
        </div>` : html`<p class="meta">Currently paired with your <b>${tier}</b> tier recommendation: <b>${rec.name}</b>.</p>`}
        <ul class="los-list">
          ${NARRATIVE_MENTOR_IDS.map(id => {
            const p = NARRATIVE_MENTORS[id];
            const active = narrative.selectedPersona === id;
            return html`
              <li class="los-list-item">
                <div class="grow">
                  <b>${p.emoji} ${p.name}</b> <span class="los-badge">${p.archetype}</span>
                  <div class="meta">${p.signatureLine}</div>
                </div>
                <button type="button" class="btn${active ? " primary" : ""}" data-narr-pick="${id}" aria-pressed="${String(active)}">${active ? "Active" : "Select"}</button>
              </li>`;
          })}
        </ul>
      </section>`;
}

onChange("data-narr-mode", el => {
  setNarrativeMode(Boolean(el.checked));
  toast(el.checked ? "Narrative Mode enabled." : "Narrative Mode turned off.", false, { tone: "ok", duration: 2000 });
});

onAction("data-narr-pick", el => {
  const id = el.dataset.narrPick;
  const res = selectNarrativeMentor(id, NARRATIVE_MENTOR_IDS);
  if (res.ok) {
    const p = NARRATIVE_MENTORS[id];
    toast(`Active persona: ${p ? p.name : id}`, false, { tone: "ok", duration: 2200 });
  } else if (res.error) {
    toast(res.error, false, { tone: "err" });
  }
});

onChange("data-mentor-silence", el => {
  setMentorBoundaries({ deliberateSilence: Boolean(el.checked) });
  toast(el.checked ? "Deliberate silence enabled." : "Deliberate silence disabled.", false, { tone: "ok", duration: 2000 });
});

onChange("data-mentor-quiet", el => {
  setMentorBoundaries({ quietWhenInFlow: Boolean(el.checked) });
  toast(el.checked ? "Mentor will step back when in flow." : "Mentor stays active during flow.", false, { tone: "ok", duration: 2000 });
});

onAction("data-mentor-bounds-reset", () => {
  resetMentorBoundariesState();
  toast("Mentor boundaries reset to defaults.", false, { tone: "ok", duration: 2000 });
});

onAction("data-los-react", el => {
  const res = dispatch("mentor/react", { reaction: el.dataset.losReact });
  reportResult(res, "Mentor honesty calibrated");
});

onAction("data-los-upgrade", el => {
  const res = dispatch("base/purchaseUpgrade", { upgradeId: el.dataset.losUpgrade });
  reportResult(res, res.upgrade ? `Added ${res.upgrade.label}` : "");
});

onAction("data-ai-approve", el => {
  const res = dispatch("ai/approveProposal", { id: el.dataset.aiApprove });
  if (res?.ok && res.undoCommand) {
    const pid = res.proposal?.id;
    toast(`Applied: ${res.proposal?.summary || "change"}`, true, {
      tone: "ok",
      onUndo: () => {
        const uRes = dispatch("ai/undoProposal", { id: pid });
        reportResult(uRes, uRes?.ok ? "Change undone." : "");
        render();
      },
    });
  } else {
    reportResult(res, res?.ok ? `Applied: ${res.proposal?.summary || "change"}` : "");
  }
  render();
});

onAction("data-ai-undo", el => {
  const res = dispatch("ai/undoProposal", { id: el.dataset.aiUndo });
  reportResult(res, res?.ok ? "Change undone." : "");
  render();
});

onAction("data-ai-reject", el => {
  const res = dispatch("ai/rejectProposal", { id: el.dataset.aiReject });
  reportResult(res, res?.ok ? "AI proposal rejected. No changes made." : "");
  render();
});

onAction("data-tech-page", el => {
  techPage = Math.max(1, Number(el.dataset.techPage) || 1);
  render();
});

onAction("data-applied-page", el => {
  appliedPage = Math.max(1, Number(el.dataset.appliedPage) || 1);
  render();
});
