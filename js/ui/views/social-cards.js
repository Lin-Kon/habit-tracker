import { state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { getPeerDiscovery } from "#application/ports.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, onSubmit, render, runBusy } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* social-cards.js: Peer Discovery, Community Habit Feed & Guidance Circles cards. */

const feedUi = { cat: "", items: [], cursor: null, reportedIds: new Set(), loaded: false, busy: false, error: "" };

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg); }
  } else if (res && res.error) {
    toast(res.error);
  }
}

export function peerDiscoveryCard() {
  const optedIn = getPeerDiscovery().isPeerOptedIn();
  return html`
      <section class="los-card" aria-label="Peer Discovery">
        <div class="los-card-head">
          <div>
            <h3>Peer Discovery (Opt-in)</h3>
            <p class="muted">Nothing is ever shared unless you explicitly opt in.</p>
          </div>
          <span class="los-badge${optedIn ? " los-badge-active" : ""}">${optedIn ? "🟢 Opted in" : "🔒 Local only"}</span>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button type="button" class="btn${optedIn ? " primary" : ""}" data-los-peer-opt="${optedIn ? "0" : "1"}">
            ${optedIn ? "Turn Off Discovery" : "Opt In to Discovery"}
          </button>
          <button type="button" class="btn" data-los-peer-scan="1"${optedIn ? "" : " disabled"}>
            Scan Similar Peers
          </button>
        </div>
      </section>`;
}

export function communityFeedCard() {
  if (!state.account?.enabled) { return ""; }
  return html`
    <section class="los-card" aria-label="Community Habit Feed">
      <div class="los-card-head">
        <div>
          <h3>Community Habit Feed</h3>
          <p class="muted">Optional public habit templates &amp; streaks — clone any habit as private on your device.</p>
        </div>
        <div class="row wrap" style="gap:6px">
          <select id="feed-cat" data-feed-cat="1" aria-label="Filter community feed by category">
            <option value=""${feedUi.cat === "" ? " selected" : ""}>All categories</option>
            ${(state.cats || []).map(c => html`<option value="${c.id}"${feedUi.cat === c.id ? " selected" : ""}>${c.name}</option>`)}
          </select>
          <button type="button" class="btn" data-feed-refresh="1"${feedUi.busy ? " disabled" : ""}>${feedUi.busy ? "Loading..." : "Refresh feed"}</button>
        </div>
      </div>
      ${feedUi.error ? html`<p class="err">${feedUi.error}</p>` : ""}
      ${!feedUi.items.length
      ? html`<p class="meta">${feedUi.loaded ? "No public habits in this category yet." : "Click Refresh feed to browse shared habit templates."}</p>`
      : html`
          <ul class="los-list">
            ${feedUi.items.map((item, idx) => feedUi.reportedIds.has(item.id || item.habitId) ? "" : html`
              <li class="los-list-item">
                <div>
                  <b>${item.name}</b>
                  <span class="muted"> · @${item.authorHandle || "anonymous"} · ${item.streak || 0}d streak</span>
                </div>
                <div class="row" style="gap:6px">
                  <button type="button" class="btn primary" data-feed-clone="${idx}">Clone habit</button>
                  <button type="button" class="nb" data-feed-report="${idx}" aria-label="Report ${item.name}">Report</button>
                </div>
              </li>
            `)}
          </ul>
          ${feedUi.cursor ? html`
            <div style="margin-top:8px">
              <button type="button" class="btn" data-feed-more="1"${feedUi.busy ? " disabled" : ""}>${feedUi.busy ? "Loading..." : "Load more"}</button>
            </div>
          ` : ""}
        `}
    </section>
  `;
}

function circleInviteForm() {
  return html`
    <form id="circ-invite-form" class="los-form-panel">
      <div class="cols">
        <div>
          <label class="note" for="circ-name">Name</label>
          <input id="circ-name" name="name" maxlength="40" placeholder="e.g. Amina or Cousin Tariq" required>
        </div>
        <div>
          <label class="note" for="circ-rel">Relationship</label>
          <select id="circ-rel" name="relationship">
            <option value="friend">Friend</option>
            <option value="partner">Partner</option>
            <option value="child">Child</option>
            <option value="cousin">Cousin</option>
            <option value="parent">Parent</option>
            <option value="sibling">Sibling</option>
          </select>
        </div>
      </div>
      <input name="notes" maxlength="240" placeholder="Optional starter note (recipient can freely edit)">
      <button type="submit" class="btn primary">Create starter invite</button>
    </form>`;
}

function circlePendingList(pending) {
  if (!pending.length) { return ""; }
  return html`
    <div style="display:grid;gap:6px;padding-top:8px;border-top:1px solid var(--line)">
      <span class="meta"><b>Incoming Habit Suggestions (Your Approval Required)</b></span>
      ${pending.map(s => html`
        <div class="los-list-item">
          <div>
            <b>${s.name}</b> <span class="muted">from ${s.fromName}</span>
            ${s.note ? html`<div class="meta">${s.note}</div>` : ""}
          </div>
          <div class="row" style="gap:6px">
            <button type="button" class="btn primary" data-circ-sug="${s.id}" data-circ-dec="accept">Accept as private</button>
            <button type="button" class="btn" data-circ-sug="${s.id}" data-circ-dec="decline">Decline</button>
          </div>
        </div>
      `)}
    </div>`;
}

export function guidanceCirclesCard() {
  if (!state.account?.enabled) { return ""; }
  const members = state.circles?.members || [];
  const pending = (state.circles?.incomingSuggestions || []).filter(s => s.status === "pending");
  const shareableHabits = (state.habits || []).filter(h => !h.archived && !h.arch && (h.visibility === "partners" || h.visibility === "public"));

  return html`
    <section class="los-card" aria-label="Family and Friend Guidance Circles">
      <div class="los-card-head">
        <div>
          <h3>Family &amp; Friend Guidance Circles</h3>
          <p class="muted">Create editable starter entries or invites for loved ones. Nothing is ever forced — you always approve suggestions.</p>
        </div>
        <button type="button" class="btn" data-circ-sync="1">Refresh circle</button>
      </div>
      ${circleInviteForm()}
      ${members.length > 0 ? html`
        <ul class="los-list">
          ${members.map(m => html`
            <li class="los-list-item">
              <div>
                <b>${m.name}</b> <span class="los-badge">${m.relationship}</span>
                ${m.notes ? html`<div class="meta">${m.notes}</div>` : ""}
              </div>
              <button type="button" class="link danger" data-circ-rm="${m.id}">Remove</button>
            </li>
          `)}
        </ul>
      ` : html`<p class="meta">No circle members yet.</p>`}
      ${shareableHabits.length > 0 ? html`
        <div class="row wrap" style="gap:6px;align-items:center">
          <select id="circ-checkin-habit" aria-label="Habit to share check-in">
            ${shareableHabits.map(h => html`<option value="${h.id}">${h.name}</option>`)}
          </select>
          <button type="button" class="btn" data-circ-checkin="1">Share voluntary check-in</button>
        </div>
      ` : ""}
      ${circlePendingList(pending)}
    </section>
  `;
}

onSubmit("circ-invite-form", async form => {
  const fd = new FormData(form);
  const out = dispatch("account/inviteCircleMember", {
    name: String(fd.get("name") || ""),
    relationship: String(fd.get("relationship") || "friend"),
    notes: String(fd.get("notes") || "")
  });
  const res = await out?.result;
  reportResult(res, res?.member ? `Created editable circle entry for ${res.member.name}.` : "");
  if (res?.ok) { form.reset(); render(); }
});

onAction("data-circ-rm", el => {
  dispatch("account/removeCircleMember", { memberId: el.dataset.circRm });
  toast("Removed from circle.");
  render();
});

onAction("data-circ-checkin", el => runBusy(el, async () => {
  const habitId = document.getElementById("circ-checkin-habit")?.value || "";
  const out = dispatch("account/shareCircleCheckIn", { habitId });
  const res = await out?.result;
  reportResult(res, "Voluntary progress check-in shared.");
}));

onAction("data-circ-sync", el => runBusy(el, async () => {
  const out = dispatch("account/syncCircleUpdates");
  const res = await out?.result;
  reportResult(res, "Circle updates refreshed.");
  render();
}));

onAction("data-circ-sug", el => {
  const out = dispatch("account/respondCircleSuggestion", {
    suggestionId: el.dataset.circSug,
    decision: el.dataset.circDec
  });
  const res = out?.result;
  reportResult(res, res?.decision === "accepted" ? `Added "${res.habit.name}" to your private habits.` : "Suggestion declined.");
  render();
});

onAction("data-los-peer-opt", el => {
  const enabled = el.dataset.losPeerOpt === "1";
  getPeerDiscovery().setPeerOptIn(enabled);
  toast(enabled ? "Peer discovery enabled (opt-in)" : "Peer discovery turned off");
  render();
});

onAction("data-los-peer-scan", el => runBusy(el, async () => {
  const token = getPeerDiscovery().buildAnonymousToken({ goals: [], focusAreas: [] });
  const res = await getPeerDiscovery().discoverPeers({ goals: [], focusAreas: token.focusAreas });
  if (!res.ok) {
    toast(res.error, false, { tone: "err" });
    return;
  }
  toast(res.offline ? "Offline mode — no relay transport configured yet." : `Found ${res.peers.length} peer(s).`, false, { tone: res.offline ? "warn" : "ok" });
}));

async function loadFeed({ append = false } = {}) {
  feedUi.busy = true;
  feedUi.error = "";
  render();
  const out = dispatch("account/fetchCommunityFeed", {
    cat: feedUi.cat,
    cursor: append ? feedUi.cursor : null
  });
  const res = await out?.result;
  feedUi.busy = false;
  feedUi.loaded = true;
  if (res?.ok) {
    feedUi.items = append ? [...feedUi.items, ...res.items] : res.items;
    feedUi.cursor = res.cursor ?? null;
  } else {
    feedUi.error = res?.error || "Could not load feed.";
  }
  render();
}

onChange("data-feed-cat", el => {
  feedUi.cat = el.value;
  feedUi.cursor = null;
  loadFeed();
});

onAction("data-feed-refresh", () => {
  loadFeed({ append: false });
});

onAction("data-feed-more", () => {
  if (feedUi.cursor && !feedUi.busy) { loadFeed({ append: true }); }
});

onAction("data-feed-clone", el => {
  const item = feedUi.items[Number(el.dataset.feedClone)];
  if (!item) { return; }
  const out = dispatch("account/cloneCommunityHabit", { item });
  const res = out?.result;
  toast(res?.ok ? `Cloned "${res.habit.name}" to your private habits.` : (res?.error || "Clone failed."));
  render();
});

onAction("data-feed-report", async el => {
  const item = feedUi.items[Number(el.dataset.feedReport)];
  const itemId = item?.id || item?.habitId;
  if (!itemId) { return; }
  const out = dispatch("account/reportItem", { itemId, reason: "user_flag" });
  const res = await out?.result;
  if (res?.ok) {
    feedUi.reportedIds.add(itemId);
  }
  toast(res?.ok ? "Reported and hidden from your feed." : (res?.error || "Could not report item."));
  render();
});
