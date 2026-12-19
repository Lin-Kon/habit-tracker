import { buildLifeOsViewModel } from "#domain/lifeos-logic.js";
import { dispatch } from "#application/dispatcher.js";
import { getPeerDiscovery } from "#application/ports.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, onSubmit, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* view-lifeos.js: Interactive Life OS Hub view.
   Reads ONLY via buildLifeOsViewModel() (never imports core.js directly).
   Writes ONLY via dispatch() (single command entry point). */

const TONE_LABELS = {
    compassionate: "Compassionate",
    neutral: "Neutral",
    strict: "Strict",
    dark_humor: "Witty dark humor",
};

const SHOCK_OPTIONS = [
    ["none", "Normal day"],
    ["rush", "Sudden rush"],
    ["free_day", "Free day"],
    ["breakup", "Breakup"],
    ["grief", "Grief"],
    ["illness", "Illness"],
];

function reportResult(res, okMsg) {
    if (res && res.ok) {
        if (okMsg) { toast(okMsg); }
    } else if (res && res.error) {
        toast(res.error);
    }
}

export function lifeOsView() {
    const vm = buildLifeOsViewModel();
    const firstPalace = vm.palaces[0] || null;
    const firstRoom = firstPalace && firstPalace.rooms && firstPalace.rooms[0] ? firstPalace.rooms[0] : null;

    return html`
    <section class="los-hub" aria-label="Life OS Hub">
      <div class="card">
        <h3>Adaptive Day &amp; Mood</h3>
        <p class="muted">${vm.schedule.reason} (mode: <b>${vm.schedule.mode}</b>, factor: <b>${vm.schedule.factor}x</b>)</p>
        <div class="row" style="gap:6px;flex-wrap:wrap;margin:8px 0">
          ${[1, 2, 3, 4, 5].map(n => html`
            <button type="button" class="btn${vm.latestMood.mood === n ? " primary" : ""}" data-los-mood="${n}">
              Mood ${n}
            </button>`)}
        </div>
        <div class="row" style="gap:6px;flex-wrap:wrap;margin:8px 0;align-items:center">
          <label for="los-shock">Day context:</label>
          <select id="los-shock" data-los-shock="1">
            ${SHOCK_OPTIONS.map(([val, lbl]) => html`
              <option value="${val}"${vm.activeShock === val ? " selected" : ""}>${lbl}</option>`)}
          </select>
        </div>
        <p class="muted">${vm.schedule.slots.length} scheduled slot(s) · ${vm.moodSummary.count} recent check-in(s)</p>
      </div>

      <div class="card">
        <h3>Evidence-Gated Promises</h3>
        <p class="muted">
          Active: <b>${vm.activePromises.length}</b>
          ${vm.habitCooldownActive ? html` · <b>Habit cooldown active</b>` : ""}
          ${vm.timerFreezeActive ? html` · <b>Timer freeze active</b>` : ""}
        </p>
        <form id="los-promise-form" style="display:grid;gap:8px;margin:10px 0">
          <input name="title" type="text" placeholder="Promise title (e.g. Read 10 min)" required>
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <input name="target" type="number" min="1" step="1" value="1" style="width:90px" aria-label="Target">
            <input name="periodDays" type="number" min="1" max="30" value="7" style="width:90px" aria-label="Period days">
            <select name="consequenceType" aria-label="Consequence">
              <option value="habit_cooldown">1-week new-habit cooldown</option>
              <option value="timer_freeze">1-day timer freeze</option>
            </select>
          </div>
          <label class="row" style="gap:6px;align-items:center">
            <input name="consent" type="checkbox">
            <span>I accept the bounded consequence if missed (never applies on rough/grief days).</span>
          </label>
          <div><button type="submit" class="btn primary">Create Promise</button></div>
        </form>
        ${vm.activePromises.map(p => html`
          <div class="row" style="gap:8px;align-items:center;justify-content:space-between;margin:6px 0;flex-wrap:wrap">
            <span><b>${p.title}</b> · target ${p.target} · due ${p.endDate}</span>
            <button type="button" class="btn" data-los-eval-promise="${p.id}">Evaluate</button>
          </div>`)}
      </div>

      <div class="card">
        <h3>Memory Palace</h3>
        <p class="muted">Palaces: <b>${vm.palaces.length}</b> · Due loci: <b>${vm.dueLoci.length}</b></p>
        ${!firstPalace ? html`
          <button type="button" class="btn primary" data-los-quick-palace="1">Create Starter Palace</button>
        ` : html`
          <p class="muted">Active palace: <b>${firstPalace.name}</b> (${(firstPalace.rooms || []).length} room(s))</p>
          <form id="los-room-form" class="row" style="gap:8px;margin:8px 0;flex-wrap:wrap">
            <input name="name" type="text" placeholder="Add room (e.g. Study)" required>
            <button type="submit" class="btn">Add Room</button>
          </form>
          ${firstRoom ? html`
            <form id="los-locus-form" style="display:grid;gap:6px;margin:8px 0">
              <div class="row" style="gap:6px;flex-wrap:wrap">
                <input name="anchor" type="text" placeholder="Anchor (e.g. Desk)" required>
                <input name="cue" type="text" placeholder="Vivid cue">
              </div>
              <input name="fact" type="text" placeholder="Fact to remember" required>
              <div><button type="submit" class="btn primary">Add Locus to ${firstRoom.name}</button></div>
            </form>
          ` : ""}
        `}
        ${vm.dueLoci.slice(0, 5).map(item => html`
          <div style="border-top:1px solid var(--line,#ddd);padding-top:8px;margin-top:8px">
            <div><b>${item.roomName} · ${item.locus.anchor}:</b> ${item.locus.fact}</div>
            ${item.locus.cue ? html`<small class="muted">Cue: ${item.locus.cue}</small>` : ""}
            <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">
              <button type="button" class="btn" data-los-recall-p="${item.palaceId}" data-los-recall-r="${item.roomId}" data-los-recall-l="${item.locus.id}" data-los-recall-q="1">Blanked</button>
              <button type="button" class="btn" data-los-recall-p="${item.palaceId}" data-los-recall-r="${item.roomId}" data-los-recall-l="${item.locus.id}" data-los-recall-q="3">Hard</button>
              <button type="button" class="btn primary" data-los-recall-p="${item.palaceId}" data-los-recall-r="${item.roomId}" data-los-recall-l="${item.locus.id}" data-los-recall-q="5">Vivid</button>
            </div>
          </div>`)}
      </div>

      <div class="card">
        <h3>Focus Mode &amp; Alerts</h3>
        <p class="muted">
          Status: <b>${vm.focusActive ? "Active (silencing non-urgent alerts)" : "Off"}</b> ·
          Deferred: <b>${vm.deferredCount}</b> · Total queued: <b>${vm.notificationsCount}</b>
        </p>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">
          <button type="button" class="btn${vm.focusActive ? " primary" : ""}" data-los-focus="${vm.focusActive ? "0" : "1"}">
            ${vm.focusActive ? "End Focus Mode" : "Start Focus Mode"}
          </button>
          <button type="button" class="btn" data-los-xp="15">Log Micro-Win (+15 XP)</button>
        </div>
      </div>

      <div class="card">
        <h3>Mentor Tone &amp; Honesty</h3>
        <p class="muted">Closeness: <b>${vm.mentorState.closeness}/10</b> · Honesty: <b>${Math.round(vm.mentorState.honesty * 100)}%</b></p>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin:8px 0">
          <label for="los-tone">Tone:</label>
          <select id="los-tone" data-los-tone="1">
            ${vm.mentorTones.map(t => html`
              <option value="${t}"${vm.mentorState.tone === t ? " selected" : ""}>${TONE_LABELS[t] || t}</option>`)}
          </select>
          <button type="button" class="btn" data-los-react="want_direct">More direct</button>
          <button type="button" class="btn" data-los-react="too_harsh">Gentler</button>
        </div>
        <blockquote>"${vm.mentorSample.text}"</blockquote>
      </div>

      <div class="card">
        <h3>Base Progression &amp; Unlocks</h3>
        <p class="muted">Level <b>${vm.base.level}</b> · <b>${vm.base.xp} XP</b></p>
        <ul style="margin:8px 0;padding-left:18px">
          ${vm.unlocks.map(u => html`
            <li>${u.unlocked ? "✅" : "🔒"} ${u.label} (${u.minXp} XP)</li>`)}
        </ul>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          ${vm.upgrades.map(u => html`
            <button type="button" class="btn${u.owned ? "" : u.canAfford ? " primary" : ""}" data-los-upgrade="${u.id}"${u.owned || !u.canAfford ? " disabled" : ""}>
              ${u.owned ? "Owned: " : ""}${u.label} (${u.cost} XP)
            </button>`)}
        </div>
      </div>

      <div class="card">
        <h3>Wrapped Reviews</h3>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <button type="button" class="btn primary" data-los-review="weekly">Weekly Review</button>
          <button type="button" class="btn" data-los-review="monthly">Monthly Review</button>
          <button type="button" class="btn" data-los-review="yearly">Yearly Review</button>
        </div>
        ${vm.latestReview ? html`
          <p><b>${vm.latestReview.headline}</b></p>
          ${vm.latestReview.proposals.map(p => html`
            <div class="row" style="gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap">
              <span>${p.title} <small class="muted">(${p.status})</small></span>
              ${p.status === "pending" ? html`
                <button type="button" class="btn" data-los-prop-rev="${vm.latestReview.id}" data-los-prop-id="${p.id}" data-los-prop-dec="approved">Approve</button>
                <button type="button" class="btn" data-los-prop-rev="${vm.latestReview.id}" data-los-prop-id="${p.id}" data-los-prop-dec="dismissed">Dismiss</button>` : ""}
            </div>`)}` : html`<p class="muted">Generate a review to see wins, blind spots, and suggested plan revisions.</p>`}
      </div>

      <div class="card">
        <h3>Suggested Techniques</h3>
        <ul style="margin:6px 0;padding-left:18px">
          ${vm.techniques.map(t => html`<li><b>${t.name}</b> — ${t.summary}</li>`)}
        </ul>
      </div>

      <div class="card">
        <h3>Peer Discovery (Opt-in)</h3>
        <p class="muted">
          Status: <b>${getPeerDiscovery().isPeerOptedIn() ? "Opted in" : "Off (local only)"}</b> ·
          Nothing is ever shared unless you opt in.
        </p>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">
          <button type="button" class="btn${getPeerDiscovery().isPeerOptedIn() ? " primary" : ""}" data-los-peer-opt="${getPeerDiscovery().isPeerOptedIn() ? "0" : "1"}">
            ${getPeerDiscovery().isPeerOptedIn() ? "Turn Off Discovery" : "Opt In to Discovery"}
          </button>
          <button type="button" class="btn" data-los-peer-scan="1"${getPeerDiscovery().isPeerOptedIn() ? "" : " disabled"}>
            Scan Similar Peers
          </button>
        </div>
      </div>
    </section>`;
}

onAction("data-los-mood", el => {
    const mood = Number(el.dataset.losMood) || 3;
    const vm = buildLifeOsViewModel();
    const tags = vm.activeShock !== "none" ? [vm.activeShock] : [];
    const res = dispatch("mood/log", { mood, energy: mood, tags });
    reportResult(res, `Mood logged: ${mood}/5`);
});

onChange("data-los-shock", el => {
    const shock = el.value || "none";
    const vm = buildLifeOsViewModel();
    const tags = shock !== "none" ? [shock] : [];
    const res = dispatch("mood/log", { mood: vm.latestMood.mood, energy: vm.latestMood.energy, tags });
    reportResult(res, `Day context set: ${shock}`);
});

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

onAction("data-los-eval-promise", el => {
    const vm = buildLifeOsViewModel();
    const res = dispatch("promises/evaluate", {
        id: el.dataset.losEvalPromise,
        today: vm.today,
        context: vm.activeShock,
    });
    reportResult(res, res.message || "Promise evaluated");
});

onAction("data-los-quick-palace", () => {
    const res = dispatch("palace/create", { name: "Home Palace", theme: "home" });
    reportResult(res, "Starter Memory Palace created");
});

onSubmit("los-room-form", form => {
    const vm = buildLifeOsViewModel();
    const palace = vm.palaces[0];
    if (!palace) { return; }
    const fd = new FormData(form);
    const res = dispatch("palace/addRoom", { palaceId: palace.id, name: String(fd.get("name") || "") });
    reportResult(res, "Room added");
    if (res && res.ok) { form.reset(); }
});

onSubmit("los-locus-form", form => {
    const vm = buildLifeOsViewModel();
    const palace = vm.palaces[0];
    const room = palace && palace.rooms && palace.rooms[0];
    if (!palace || !room) { return; }
    const fd = new FormData(form);
    const res = dispatch("palace/addLocus", {
        palaceId: palace.id,
        roomId: room.id,
        anchor: String(fd.get("anchor") || ""),
        cue: String(fd.get("cue") || ""),
        fact: String(fd.get("fact") || ""),
    });
    reportResult(res, "Locus added");
    if (res && res.ok) { form.reset(); }
});

onAction("data-los-recall-l", el => {
    const res = dispatch("palace/recall", {
        palaceId: el.dataset.losRecallP,
        roomId: el.dataset.losRecallR,
        locusId: el.dataset.losRecallL,
        quality: Number(el.dataset.losRecallQ) || 3,
    });
    reportResult(res, res.locus ? `Next review: ${res.locus.nextReview}` : "Recall recorded");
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

onAction("data-los-react", el => {
    const res = dispatch("mentor/react", { reaction: el.dataset.losReact });
    reportResult(res, "Mentor honesty calibrated");
});

onAction("data-los-upgrade", el => {
    const res = dispatch("base/purchaseUpgrade", { upgradeId: el.dataset.losUpgrade });
    reportResult(res, res.upgrade ? `Added ${res.upgrade.label}` : "");
});

onAction("data-los-review", el => {
    const period = el.dataset.losReview || "weekly";
    const res = dispatch("reviews/generate", { period });
    reportResult(res, `${period} review generated`);
});

onAction("data-los-prop-dec", el => {
    const res = dispatch("reviews/decideProposal", {
        reviewId: el.dataset.losPropRev,
        proposalId: el.dataset.losPropId,
        decision: el.dataset.losPropDec,
    });
    reportResult(res, `Proposal ${el.dataset.losPropDec}`);
});

onAction("data-los-peer-opt", el => {
    const enabled = el.dataset.losPeerOpt === "1";
    getPeerDiscovery().setPeerOptIn(enabled);
    toast(enabled ? "Peer discovery enabled (opt-in)" : "Peer discovery turned off");
    render();
});

onAction("data-los-peer-scan", async () => {
    const token = getPeerDiscovery().buildAnonymousToken({ goals: [], focusAreas: [] });
    const res = await getPeerDiscovery().discoverPeers({ goals: [], focusAreas: token.focusAreas });
    if (!res.ok) {
        toast(res.error);
        return;
    }
    toast(res.offline ? "Offline mode — no relay transport configured yet." : `Found ${res.peers.length} peer(s).`);
});
