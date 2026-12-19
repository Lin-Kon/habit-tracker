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

let reviewSlideIdx = 0;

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
      <div class="card">
        <h3>Wrapped Reviews</h3>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <button type="button" class="btn primary" data-los-review="weekly">Weekly Review</button>
          <button type="button" class="btn" data-los-review="monthly">Monthly Review</button>
          <button type="button" class="btn" data-los-review="yearly">Yearly Review</button>
        </div>
        ${vm.latestReview && !vm.latestReview.dismissed ? (() => {
            const rev = vm.latestReview;
            const slide = Math.max(0, Math.min(3, reviewSlideIdx));
            return html`
          <div class="los-wrapped-overlay" style="border:1px solid rgba(108,92,231,0.45);border-radius:14px;padding:14px;margin:8px 0;background:linear-gradient(135deg,rgba(108,92,231,0.14),rgba(0,206,201,0.08))">
            <div class="row" style="gap:4px;margin-bottom:10px">
              ${[0, 1, 2, 3].map(i => html`
                <div style="flex:1;height:4px;border-radius:2px;background:${i <= slide ? "var(--accent,#6c5ce7)" : "rgba(128,128,128,0.25)"}"></div>`)}
            </div>
            <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px">
              <span class="badge" style="text-transform:uppercase">${rev.period} wrapped · ${slide + 1}/4</span>
              <button type="button" class="btn" data-los-review-dismiss="${rev.id}">Dismiss</button>
            </div>

            ${slide === 0 ? html`
              <div style="padding:8px 0">
                <h4 style="margin:0 0 6px;font-size:1.15em">${rev.headline}</h4>
                <div class="row" style="gap:10px;flex-wrap:wrap;margin-top:8px">
                  <span class="badge">Check-ins: <b>${rev.totalCompletions}</b></span>
                  ${rev.avgMood !== null ? html`<span class="badge">Avg mood: <b>${rev.avgMood}/5</b></span>` : ""}
                  ${rev.roughDays ? html`<span class="badge">Rough days protected: <b>${rev.roughDays}</b></span>` : ""}
                </div>
              </div>` : ""}

            ${slide === 1 ? html`
              <div style="padding:6px 0">
                <h4 style="margin:0 0 8px">Top Wins Podium</h4>
                ${(rev.wins || []).length ? rev.wins.map((w, idx) => html`
                  <div style="margin:6px 0">
                    <div class="row" style="justify-content:space-between">
                      <span><b>#${idx + 1} ${w.name}</b></span>
                      <span>${Math.round(w.rate * 100)}%</span>
                    </div>
                    <div style="height:6px;border-radius:3px;background:rgba(128,128,128,0.2);margin-top:3px">
                      <div style="height:100%;width:${Math.round(w.rate * 100)}%;border-radius:3px;background:var(--accent,#6c5ce7)"></div>
                    </div>
                  </div>`) : html`<p class="muted">Log a few check-ins to unlock your top wins podium.</p>`}
              </div>` : ""}

            ${slide === 2 ? html`
              <div style="padding:6px 0">
                <h4 style="margin:0 0 8px">Blind Spots &amp; Gentle Insights</h4>
                ${(rev.blindSpots || []).length ? rev.blindSpots.map(b => html`
                  <div class="row" style="justify-content:space-between;margin:6px 0">
                    <span>${b.name}</span>
                    <span class="badge">${Math.round(b.rate * 100)}%</span>
                  </div>`) : html`<p class="muted">No blind spots flagged this period.</p>`}
              </div>` : ""}

            ${slide === 3 ? html`
              <div style="padding:6px 0">
                <h4 style="margin:0 0 8px">1-Click Plan Revisions</h4>
                ${(rev.proposals || []).length ? rev.proposals.map(p => html`
                  <div style="border-top:1px solid var(--line,#ddd);padding:8px 0">
                    <div><b>${p.title}</b> <small class="badge">${p.status}</small></div>
                    <div class="muted" style="font-size:0.9em;margin:4px 0">${p.reason}</div>
                    ${p.status === "pending" ? html`
                      <div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap">
                        <button type="button" class="btn primary" data-los-prop-apply="${rev.id}" data-los-prop-id="${p.id}">Apply 1-Click Revision</button>
                        <button type="button" class="btn" data-los-prop-rev="${rev.id}" data-los-prop-id="${p.id}" data-los-prop-dec="dismissed">Dismiss</button>
                      </div>` : ""}
                  </div>`) : html`<p class="muted">Your current plan is balanced — no revisions needed.</p>`}
              </div>` : ""}

            <div class="row" style="justify-content:space-between;margin-top:10px">
              ${slide > 0 ? html`<button type="button" class="btn" data-los-review-slide="-1">← Prev</button>` : html`<span></span>`}
              ${slide < 3 ? html`<button type="button" class="btn primary" data-los-review-slide="1">Next →</button>` : html`<span></span>`}
            </div>
          </div>`;
        })() : html`<p class="muted">Generate a review to launch your interactive Wrapped story &amp; 1-click plan revisions.</p>`}
      </div>`;
}

export function lifeOsView() {
    const vm = buildLifeOsViewModel();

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
