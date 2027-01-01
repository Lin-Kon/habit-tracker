import { state } from "#domain/state.js";
import { dispatch } from "#application/dispatcher.js";
import { getPeerDiscovery } from "#application/ports.js";
import { html } from "#ui/kit/template.js"; import { paginationBar } from "#ui/kit/pagination.js";
import { onAction, onChange, onSubmit, render, runBusy } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* social-cards.js: Peer Discovery, Community Habit Feed & Guidance Circles cards. */

const SOCIAL_PAGE_SIZE = 6; let peerPage = 1, feedPage = 1, circlePage = 1;
const feedUi = { cat: "", items: [], cursor: null, reportedIds: new Set(), loaded: false, busy: false, error: "" };

function reportResult(res, okMsg) {
  if (res && res.ok) {
    if (okMsg) { toast(okMsg); }
  } else if (res && res.error) {
    toast(res.error);
  }
}

const peerUi = { areas: new Set(), scanned: false, offline: false, peers: [] };
const DEFAULT_PEER_AREAS = ["Health", "Reading", "Focus", "Sleep", "Fitness"];
const feedSortOptions = [["trending", "Trending"], ["streak", "Longest streak"], ["newest", "Newest"]];
const hasHabitNamed = name => {
  const key = String(name || "").trim().toLowerCase();
  return Boolean(key) && (state.habits || []).some(h => h && String(h.name || "").trim().toLowerCase() === key);
};

export function peerDiscoveryCard({ embedded = false } = {}) {
  const optedIn = getPeerDiscovery().isPeerOptedIn();
  const areaChoices = (state.cats || []).length
    ? state.cats.map(c => c.name).filter(Boolean).slice(0, 8)
    : DEFAULT_PEER_AREAS;
  const body = html`
        <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:8px">
          <p class="muted" style="margin:0">Choose focus areas for your anonymous match token. Nothing is ever shared unless you opt in.</p>
          <span class="los-badge${optedIn ? " los-badge-active" : ""}">${optedIn ? "🟢 Opted in (local)" : "🔒 Local only"}</span>
        </div>
        <div class="row wrap" style="gap:6px;margin-bottom:8px" aria-label="Peer focus areas">
          ${areaChoices.map(area => {
            const on = peerUi.areas.has(area);
            return html`<button type="button" class="nb${on ? " on" : ""}" data-peer-area="${area}" aria-pressed="${String(on)}"${on ? ' style="border-color:var(--moss);color:var(--moss)"' : ""}>${area}</button>`;
          })}
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button type="button" class="btn${optedIn ? " primary" : ""}" data-los-peer-opt="${optedIn ? "0" : "1"}">
            ${optedIn ? "Turn Off Discovery" : "Opt In to Discovery"}
          </button>
          <button type="button" class="btn" data-los-peer-scan="1"${optedIn ? "" : " disabled"}>
            Scan Similar Peers
          </button>
        </div>
        ${peerUi.scanned ? html`
          <div style="margin-top:8px">
            ${peerUi.offline
              ? html`<p class="meta" style="margin:0">Offline mode — no relay transport configured yet.</p>`
              : peerUi.peers.length
                ? (() => {
                  const totalPages = Math.max(1, Math.ceil(peerUi.peers.length / SOCIAL_PAGE_SIZE)), p = peerPage = Math.max(1, Math.min(totalPages, peerPage));
                  const slice = peerUi.peers.slice((p - 1) * SOCIAL_PAGE_SIZE, p * SOCIAL_PAGE_SIZE);
                  return html`<ul class="los-list">${slice.map(x => html`<li class="los-list-item"><div><b>@${x.handle || "peer"}</b>${(x.focusAreas || []).length ? html` <span class="muted">· ${x.focusAreas.join(", ")}</span>` : ""}</div><span class="los-badge">Match</span></li>`)}</ul>${paginationBar({ page: p, totalPages, total: peerUi.peers.length, attr: "data-peer-page", label: "Matched peers pages" })}`;
                })()
                : html`<p class="meta" style="margin:0">No matching peers found right now. Try selecting more focus areas.</p>`}
          </div>
        ` : ""}`;
  if (embedded) { return body; }
  return html`
      <section class="los-card" aria-label="Peer Discovery">
        <div class="los-card-head">
          <div>
            <h3>Peer Discovery (Opt-in)</h3>
            <p class="muted">Nothing is ever shared unless you explicitly opt in.</p>
          </div>
        </div>
        ${body}
      </section>`;
}

let showCircleInviteForm = false;
let editingCircleMemberId = null;

const CLOUD_REQUIRED_MSG = "Create an account first or enable cloud features.";

function requireCloudAccount() {
  if (state.account?.enabled) { return true; }
  toast(CLOUD_REQUIRED_MSG, false, { tone: "warn" });
  return false;
}

async function shareText({ title, text, url, okMsg }) {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text, ...(url ? { url } : {}) });
      return;
    } catch (err) {
      if (err?.name === "AbortError") { return; }
    }
  }
  const combined = url ? `${text} ${url}` : text;
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(combined);
      toast(okMsg, false, { tone: "ok" });
      return;
    } catch { /* fall through */ }
  }
  toast("Sharing isn't supported in this browser.", false, { tone: "warn" });
}

function feedPreviewList() {
  const samples = [
    ["20-min Morning Walk", "@rafi", "42d streak", "Daily · 20 min · Morning"],
    ["Read 10 Pages Before Bed", "@amina", "19d streak", "Daily · 15 min · Night"],
    ["No Phone First 30 Mins", "@tariq", "28d streak", "Weekdays · 30 min · Morning"],
  ];
  return html`
    <div style="margin-top:4px">
      <p class="meta" style="margin:0 0 6px"><span class="los-badge">Preview</span> Sample shared templates — turn on cloud features to browse live &amp; clone privately:</p>
      <ul class="los-list">
        ${samples.map(([name, author, streak, meta]) => html`
          <li class="los-list-item">
            <div>
              <b>${name}</b>
              <span class="muted"> · ${author} · ${streak}</span>
              <div class="meta">${meta}</div>
            </div>
            ${hasHabitNamed(name)
              ? html`<span class="los-badge los-badge-active">Added</span>`
              : html`<button type="button" class="btn primary" data-cloud-preview="1">Clone habit</button>`}
          </li>`)}
      </ul>
    </div>`;
}

function feedItemsList(sortedItems) {
  const visible = sortedItems.filter(item => !feedUi.reportedIds.has(item.id || item.habitId)), totalPages = Math.max(1, Math.ceil(visible.length / SOCIAL_PAGE_SIZE)); feedPage = Math.max(1, Math.min(totalPages, feedPage)); const slice = visible.slice((feedPage - 1) * SOCIAL_PAGE_SIZE, feedPage * SOCIAL_PAGE_SIZE);
  return html`
    <ul class="los-list">
      ${slice.map(item => { const idx = feedUi.items.indexOf(item); return html`
        <li class="los-list-item">
          <div>
            <b>${item.name}</b>
            <span class="muted"> · @${item.authorHandle || "anonymous"} · ${item.streak || 0}d streak</span>
            ${item.estMinutes || item.by ? html`<div class="meta">${[item.estMinutes && `${item.estMinutes} min`, item.by].filter(Boolean).join(" · ")}</div>` : ""}
          </div>
          <div class="row" style="gap:6px">
            ${hasHabitNamed(item.name)
              ? html`<span class="los-badge los-badge-active">Added</span>`
              : html`<button type="button" class="btn primary" data-feed-clone="${idx}">Clone habit</button>`}
            <button type="button" class="nb" data-feed-report="${idx}" aria-label="Report ${item.name}">Report</button>
          </div>
        </li>`; })}
    </ul>
    ${paginationBar({ page: feedPage, totalPages, total: visible.length, attr: "data-feed-page", label: "Community feed pages" })}
    ${feedUi.cursor ? html`
      <div style="margin-top:8px">
        <button type="button" class="btn" data-feed-more="1"${feedUi.busy ? " disabled" : ""}>${feedUi.busy ? "Loading..." : "Load more"}</button>
      </div>` : ""}`;
}

export function communityFeedCard({ embedded = false } = {}) {
  const sortMode = feedUi.sort || "trending";
  const sortedItems = [...feedUi.items].sort((a, b) => {
    if (sortMode === "streak") { return (Number(b.streak) || 0) - (Number(a.streak) || 0); }
    if (sortMode === "newest") { return String(b.createdAt || b.id || "").localeCompare(String(a.createdAt || a.id || "")); }
    return 0;
  });
  const listContent = !feedUi.items.length && !state.account?.enabled
    ? feedPreviewList()
    : !sortedItems.length
      ? html`<p class="meta">${feedUi.loaded ? "No public habits in this category yet." : "Click Refresh feed to browse shared habit templates."}</p>`
      : feedItemsList(sortedItems);
  const body = html`
      <div class="row wrap" style="gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px">
        <p class="muted" style="margin:0">Browse shared habit templates and clone any habit privately to your device.</p>
        <div class="row wrap" style="gap:6px">
          <select id="feed-cat" data-feed-cat="1" aria-label="Filter community feed by category">
            <option value=""${feedUi.cat === "" ? " selected" : ""}>All categories</option>
            ${(state.cats || []).map(c => html`<option value="${c.id}"${feedUi.cat === c.id ? " selected" : ""}>${c.name}</option>`)}
          </select>
          <button type="button" class="btn" data-feed-refresh="1"${feedUi.busy ? " disabled" : ""}>${feedUi.busy ? "Loading..." : "Refresh feed"}</button>
        </div>
      </div>
      <div class="row wrap" style="gap:6px;margin-bottom:8px" aria-label="Sort community feed">
        ${feedSortOptions.map(([val, label]) => {
          const on = sortMode === val;
          return html`<button type="button" class="nb" data-feed-sort="${val}" aria-pressed="${String(on)}"${on ? ' style="border-color:var(--moss);color:var(--moss)"' : ""}>${label}</button>`;
        })}
      </div>
      ${feedUi.error ? html`<p class="err">${feedUi.error}</p>` : ""}
      ${listContent}`;
  if (embedded) { return body; }
  return html`
    <section class="los-card" aria-label="Community Habit Feed">
      <div class="los-card-head">
        <div>
          <h3>Community Habit Feed</h3>
          <p class="muted">Optional public habit templates &amp; streaks — clone any habit as private on your device.</p>
        </div>
      </div>
      ${body}
    </section>
  `;
}

function circleInviteForm() {
  return html`
    <form id="circ-invite-form" class="gcard reflection-form" style="margin:8px 0">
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
      <div class="row wrap" style="gap:8px;justify-content:flex-end">
        <button type="button" class="nb" data-circ-toggle-form="0">Cancel</button>
        <button type="submit" class="btn primary">Create invite</button>
      </div>
    </form>`;
}

function circleEditForm(m) {
  return html`
    <form class="reflection-form" data-circ-edit="${m.id}" style="margin-top:8px;width:100%">
      <div class="cols">
        <div>
          <label class="note">Name</label>
          <input name="name" maxlength="40" value="${m.name}" required aria-label="Member name">
        </div>
        <div>
          <label class="note">Relationship</label>
          <select name="relationship" aria-label="Relationship">
            ${["friend", "partner", "child", "cousin", "parent", "sibling"].map(rel =>
              html`<option value="${rel}"${m.relationship === rel ? " selected" : ""}>${rel[0].toUpperCase() + rel.slice(1)}</option>`)}
          </select>
        </div>
      </div>
      <input name="notes" maxlength="240" value="${m.notes || ""}" placeholder="Optional note" aria-label="Member note">
      <div class="row wrap" style="gap:8px;justify-content:flex-end">
        <button type="button" class="nb" data-circ-cancel-edit="1">Cancel</button>
        <button type="submit" class="btn primary">Save</button>
      </div>
    </form>`;
}

function circleMemberRow(m) {
  const isEditing = editingCircleMemberId === m.id;
  return html`
    <li class="los-list-item" style="flex-direction:column;align-items:stretch;gap:6px">
      <div class="row wrap" style="justify-content:space-between;align-items:center;gap:8px">
        <div style="min-width:0;flex:1">
          <b>${m.name}</b> <span class="los-badge">${m.relationship}</span>
          ${m.inviteCode ? html` <span class="los-badge los-badge-active">${m.inviteCode}</span>` : ""}
          ${m.notes ? html`<div class="meta">${m.notes}</div>` : ""}
        </div>
        <div class="row wrap" style="gap:6px;flex-shrink:0">
          ${m.inviteCode ? html`<button type="button" class="nb" data-circ-copy-code="${m.inviteCode}">Copy code</button>` : ""}
          <button type="button" class="nb" data-circ-share-member="${m.id}">Share</button>
          ${isEditing ? "" : html`<button type="button" class="nb" data-circ-start-edit="${m.id}">Edit</button>`}
          <button type="button" class="link danger" data-circ-rm="${m.id}">Remove</button>
        </div>
      </div>
      ${isEditing ? circleEditForm(m) : ""}
    </li>`;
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

export function guidanceCirclesCard({ embedded = false } = {}) {
  const members = state.circles?.members || [];
  const pending = (state.circles?.incomingSuggestions || []).filter(s => s.status === "pending");
  const shareableHabits = (state.habits || []).filter(h => !h.archived && !h.arch && (h.visibility === "partners" || h.visibility === "public"));
  const body = html`
      <p class="muted" style="margin:0 0 8px">Share an invite via any app or manage circle members. Nothing is ever forced — you always approve suggestions.</p>
      <div class="row wrap" style="gap:8px;margin-bottom:8px">
        <button type="button" class="btn primary" data-circ-share="1">Share via apps…</button>
        <button type="button" class="btn" data-circ-copy-link="1">Copy link</button>
        <button type="button" class="btn" data-circ-toggle-form="${showCircleInviteForm ? "0" : "1"}">${showCircleInviteForm ? "Close form" : "+ Add member"}</button>
        <button type="button" class="nb" data-circ-sync="1">Refresh</button>
      </div>
      ${showCircleInviteForm ? circleInviteForm() : ""}
      ${members.length > 0 ? (() => {
        const totalPages = Math.max(1, Math.ceil(members.length / SOCIAL_PAGE_SIZE)), p = circlePage = Math.max(1, Math.min(totalPages, circlePage));
        const slice = members.slice((p - 1) * SOCIAL_PAGE_SIZE, p * SOCIAL_PAGE_SIZE);
        return html`<ul class="los-list">${slice.map(circleMemberRow)}</ul>${paginationBar({ page: p, totalPages, total: members.length, attr: "data-circ-page", label: "Circle members pages" })}`;
      })() : !state.account?.enabled ? html`
        <div style="margin-top:4px">
          <p class="meta" style="margin:0 0 6px"><span class="los-badge">Preview</span> Sample circle — turn on cloud features to invite loved ones &amp; swap optional check-ins:</p>
          <ul class="los-list">
            ${[
              ["Amina", "partner", "Morning walk buddy"],
              ["Tariq", "friend", "Weekly reading check-in"],
            ].map(([name, rel, note]) => html`
              <li class="los-list-item">
                <div>
                  <b>${name}</b> <span class="los-badge">${rel}</span>
                  <div class="meta">${note}</div>
                </div>
                <button type="button" class="nb" data-cloud-preview="1">Invite</button>
              </li>
            `)}
          </ul>
        </div>` : html`<p class="meta">No circle members yet.</p>`}
      ${shareableHabits.length > 0 ? html`
        <div class="row wrap" style="gap:6px;align-items:center;margin-top:8px">
          <select id="circ-checkin-habit" aria-label="Habit to share check-in">
            ${shareableHabits.map(h => html`<option value="${h.id}">${h.name}</option>`)}
          </select>
          <button type="button" class="btn" data-circ-checkin="1">Share voluntary check-in</button>
        </div>
      ` : ""}
      ${circlePendingList(pending)}`;
  if (embedded) { return body; }
  return html`
    <section class="los-card" aria-label="Family and Friend Guidance Circles">
      <div class="los-card-head">
        <div>
          <h3>Family &amp; Friend Guidance Circles</h3>
          <p class="muted">Share via social apps or create editable invites for loved ones.</p>
        </div>
      </div>
      ${body}
    </section>
  `;
}

if (typeof document !== "undefined") {
  document.addEventListener("submit", e => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement) || !form.dataset.circEdit) { return; }
    e.preventDefault();
    const fd = new FormData(form);
    const out = dispatch("account/updateCircleMember", {
      memberId: form.dataset.circEdit,
      patch: {
        name: String(fd.get("name") || ""),
        relationship: String(fd.get("relationship") || "friend"),
        notes: String(fd.get("notes") || ""),
      },
    });
    const res = out?.result;
    reportResult(res, "Circle member updated.");
    if (res?.ok) { editingCircleMemberId = null; render(); }
  });
}

onAction("data-circ-toggle-form", el => {
  showCircleInviteForm = el.dataset.circToggleForm === "1";
  if (showCircleInviteForm) { editingCircleMemberId = null; }
  render();
});

onAction("data-circ-start-edit", el => {
  editingCircleMemberId = el.dataset.circStartEdit;
  showCircleInviteForm = false;
  render();
});

onAction("data-circ-cancel-edit", () => {
  editingCircleMemberId = null;
  render();
});

onAction("data-cloud-preview", () => {
  requireCloudAccount();
});

onAction("data-circ-copy-code", async el => {
  const code = el.dataset.circCopyCode || "";
  if (!code || typeof navigator === "undefined" || !navigator.clipboard?.writeText) { return; }
  try {
    await navigator.clipboard.writeText(code);
    toast(`Copied invite code: ${code}`, false, { tone: "ok" });
  } catch {
    toast("Could not copy invite code.", false, { tone: "warn" });
  }
});

onAction("data-circ-share", async () => {
  const shareUrl = typeof location !== "undefined" ? location.origin + location.pathname : "";
  await shareText({
    title: "Join my habit circle",
    text: "I'm tracking daily habits in Life OS. Want to stay accountable together?",
    url: shareUrl,
    okMsg: "Invite message copied — paste it into any app.",
  });
});

onAction("data-circ-share-member", async el => {
  const m = (state.circles?.members || []).find(item => item.id === el.dataset.circShareMember);
  if (!m) { return; }
  const shareUrl = typeof location !== "undefined" ? location.origin + location.pathname : "";
  const parts = [`Hi ${m.name}, want to stay accountable on habits together in Life OS?`];
  if (m.notes) { parts.push(m.notes); }
  if (m.inviteCode) { parts.push(`Invite code: ${m.inviteCode}`); }
  await shareText({
    title: `Invite for ${m.name}`,
    text: parts.join(" "),
    url: shareUrl,
    okMsg: `Invite for ${m.name} copied — paste it into any app.`,
  });
});

onSubmit("circ-invite-form", async form => {
  if (!requireCloudAccount()) { return; }
  const fd = new FormData(form);
  const out = dispatch("account/inviteCircleMember", {
    name: String(fd.get("name") || ""),
    relationship: String(fd.get("relationship") || "friend"),
    notes: String(fd.get("notes") || "")
  });
  const res = await out?.result;
  reportResult(res, res?.member ? `Created editable circle entry for ${res.member.name}.` : "");
  if (res?.ok) { showCircleInviteForm = false; circlePage = 1; form.reset(); render(); }
});

onAction("data-circ-rm", el => {
  const id = el.dataset.circRm;
  dispatch("account/removeCircleMember", { memberId: id });
  if (editingCircleMemberId === id) { editingCircleMemberId = null; }
  toast("Removed from circle.");
  render();
});

onAction("data-circ-checkin", el => {
  if (!requireCloudAccount()) { return; }
  runBusy(el, async () => {
    const habitId = document.getElementById("circ-checkin-habit")?.value || "";
    const out = dispatch("account/shareCircleCheckIn", { habitId });
    const res = await out?.result;
    reportResult(res, "Voluntary progress check-in shared.");
  });
});

onAction("data-circ-sync", el => {
  if (!requireCloudAccount()) { return; }
  runBusy(el, async () => {
    const out = dispatch("account/syncCircleUpdates");
    const res = await out?.result;
    reportResult(res, "Circle updates refreshed.");
    render();
  });
});

onAction("data-circ-sug", el => {
  const out = dispatch("account/respondCircleSuggestion", {
    suggestionId: el.dataset.circSug,
    decision: el.dataset.circDec
  });
  const res = out?.result;
  reportResult(res, res?.decision === "accepted" ? `Added "${res.habit.name}" to your private habits.` : "Suggestion declined.");
  render();
});

onAction("data-peer-area", el => {
  const area = el.dataset.peerArea;
  if (!area) { return; }
  if (peerUi.areas.has(area)) { peerUi.areas.delete(area); }
  else { peerUi.areas.add(area); }
  render();
});

onAction("data-feed-sort", el => { const mode = el.dataset.feedSort; if (!mode) { return; } feedUi.sort = mode; feedPage = 1; render(); });
onAction("data-peer-page", el => { peerPage = Math.max(1, Number(el.dataset.peerPage) || 1); render(); });
onAction("data-feed-page", el => { feedPage = Math.max(1, Number(el.dataset.feedPage) || 1); render(); });
onAction("data-circ-page", el => { circlePage = Math.max(1, Number(el.dataset.circPage) || 1); render(); });

onAction("data-circ-copy-link", async () => {
  const shareUrl = typeof location !== "undefined" ? location.origin + location.pathname : "";
  if (!shareUrl || typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    toast("Copy link isn't supported in this browser.", false, { tone: "warn" });
    return;
  }
  try {
    await navigator.clipboard.writeText(shareUrl);
    toast("Invite link copied.", false, { tone: "ok" });
  } catch {
    toast("Could not copy invite link.", false, { tone: "warn" });
  }
});

onAction("data-los-peer-opt", el => {
  const enabled = el.dataset.losPeerOpt === "1";
  getPeerDiscovery().setPeerOptIn(enabled);
  toast(enabled ? "Peer discovery enabled (opt-in)" : "Peer discovery turned off");
  render();
});

onAction("data-los-peer-scan", el => runBusy(el, async () => {
  const selectedAreas = [...peerUi.areas];
  const token = getPeerDiscovery().buildAnonymousToken({ goals: [], focusAreas: selectedAreas });
  const res = await getPeerDiscovery().discoverPeers({ goals: [], focusAreas: token.focusAreas });
  if (!res.ok) {
    toast(res.error, false, { tone: "err" });
    return;
  }
  peerUi.scanned = true;
  peerUi.offline = Boolean(res.offline);
  peerUi.peers = Array.isArray(res.peers) ? res.peers : []; peerPage = 1;
  toast(res.offline ? "Offline mode — no relay transport configured yet." : `Found ${peerUi.peers.length} peer(s).`, false, { tone: res.offline ? "warn" : "ok" });
  render();
}));

async function loadFeed({ append = false } = {}) {
  if (!requireCloudAccount()) { return; }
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

onChange("data-feed-cat", el => { feedUi.cat = el.value; feedUi.cursor = null; feedPage = 1; loadFeed(); });
onAction("data-feed-refresh", () => { feedPage = 1; loadFeed({ append: false }); });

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
