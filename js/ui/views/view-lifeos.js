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

const MOOD_EMOJIS = ["", "😞", "😕", "😐", "🙂", "😄"];
const MOOD_LABELS = ["", "Low", "Down", "Okay", "Good", "Great"];

export function adaptiveDayCard(vm = buildLifeOsViewModel()) {
    const recent = Array.isArray(vm.recentMoods) ? vm.recentMoods : [];
    const shockLabels = Object.fromEntries(SHOCK_OPTIONS);
    return html`
      <section id="los-adaptive-day" class="los-card" aria-label="Adaptive Day and Mood">
        <div class="los-card-head">
          <div>
            <h3>Adaptive Day &amp; Mood</h3>
            <p class="muted">${vm.schedule.reason}</p>
          </div>
          <span class="los-badge los-badge-active">${vm.schedule.mode} · ${vm.schedule.factor}x</span>
        </div>
        <div class="los-mood-grid" role="group" aria-label="Rate your mood">
          ${[1, 2, 3, 4, 5].map(n => html`
            <button type="button" class="btn los-mood-btn${vm.latestMood.mood === n ? " primary" : ""}" data-los-mood="${n}" aria-pressed="${String(vm.latestMood.mood === n)}">
              <span class="los-mood-emoji">${MOOD_EMOJIS[n]}</span>
              <span>${MOOD_LABELS[n]}</span>
            </button>`)}
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between">
          <div class="row" style="gap:6px;align-items:center">
            <label for="los-shock" class="meta">Context:</label>
            <select id="los-shock" data-los-shock="1">
              ${SHOCK_OPTIONS.map(([val, lbl]) => html`
                <option value="${val}"${vm.activeShock === val ? " selected" : ""}>${lbl}</option>`)}
            </select>
          </div>
          <span class="meta">${vm.schedule.slots.length} slot(s) · ${vm.moodSummary.count} check-in(s)</span>
        </div>
        ${recent.length > 0 ? html`
          <details style="margin-top:2px;padding-top:8px;border-top:1px solid var(--line)">
            <summary class="meta" style="cursor:pointer"><b>Mood history</b> (${recent.length} recent)</summary>
            <ul class="los-list" style="margin-top:8px">
              ${recent.map(entry => {
                  const m = Math.max(1, Math.min(5, Number(entry.mood) || 3));
                  const shockTag = (entry.tags || []).find(t => ["rush", "free_day", "breakup", "grief", "illness"].includes(t)) || "none";
                  const when = entry.at ? String(entry.at).slice(0, 16).replace("T", " ") : (entry.date || "");
                  return html`
                    <li class="los-list-item">
                      <span>${MOOD_EMOJIS[m]} <b>${MOOD_LABELS[m]}</b>${shockTag !== "none" ? html` · <span class="meta">${shockLabels[shockTag] || shockTag}</span>` : ""}</span>
                      <span class="meta">${when}</span>
                    </li>`;
              })}
            </ul>
          </details>` : ""}
      </section>`;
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
          ${vm.techniques.map(t => html`
            <li class="los-list-item" style="align-items:flex-start;flex-direction:column;gap:2px">
              <b>${t.name}</b>
              <span class="muted" style="margin:0">${t.summary}</span>
            </li>`)}
        </ul>
      </section>`;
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

const PROMISE_PRESETS = [
    { label: "📖 Read 10m", title: "Read 10 minutes", target: 5, periodDays: 7, consequenceType: "timer_freeze" },
    { label: "🏃 Move 20m", title: "Move 20 minutes", target: 4, periodDays: 7, consequenceType: "habit_cooldown" },
    { label: "🧘 Meditate", title: "Meditate 5 minutes", target: 7, periodDays: 7, consequenceType: "timer_freeze" },
    { label: "💧 Hydrate", title: "Drink 2L water", target: 5, periodDays: 7, consequenceType: "habit_cooldown" },
];

const PERIOD_PILLS = [3, 7, 14, 30];

let promiseFilter = "all";

export function promisesCard(vm = buildLifeOsViewModel()) {
    const active = vm.activePromises || [];
    const past = vm.pastPromises || [];
    const filtered = promiseFilter === "all"
        ? active
        : active.filter(p => p.consequenceType === promiseFilter);
    const filteredPast = promiseFilter === "all"
        ? past
        : past.filter(p => p.consequenceType === promiseFilter);

    const daysLeft = (endDate) => {
        if (!endDate || !vm.today) { return null; }
        const ms = new Date(endDate + "T00:00:00Z") - new Date(vm.today + "T00:00:00Z");
        return Math.ceil(ms / 86400000);
    };

    return html`
      <section class="los-card" aria-label="Evidence-Gated Promises" style="gap:14px">
        <div class="los-card-head">
          <div>
            <h3>Evidence-Gated Promises</h3>
            <p class="muted">
              Commit only to what your recent effort supports. Rough, grief, or illness days are always protected.
            </p>
          </div>
          <div class="los-stats-row">
            <span class="los-badge los-badge-active">Active: <b>${active.length}</b></span>
            ${vm.habitCooldownActive ? html`<span class="los-badge los-badge-warn">⏸️ Habit cooldown</span>` : ""}
            ${vm.timerFreezeActive ? html`<span class="los-badge los-badge-warn">🧊 Timer freeze</span>` : ""}
          </div>
        </div>

        <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center">
          <span class="meta" style="margin-right:2px">Quick templates:</span>
          ${PROMISE_PRESETS.map((preset, idx) => html`
            <button type="button" class="nb" data-los-preset="${idx}" style="font-size:.82rem;padding:4px 10px">${preset.label}</button>`)}
        </div>

        <form id="los-promise-form" class="los-form-panel">
          <div style="display:grid;gap:4px">
            <label for="los-promise-title" class="meta">Promise</label>
            <input id="los-promise-title" name="title" type="text" placeholder="e.g. Read 10 min before bed" required>
          </div>

          <div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
            <div style="display:grid;gap:4px">
              <label for="los-promise-target" class="meta">Target count</label>
              <input id="los-promise-target" name="target" type="number" min="1" step="1" value="1" style="width:96px" aria-label="Target">
            </div>
            <div style="display:grid;gap:4px">
              <label for="los-promise-period" class="meta">Window (days)</label>
              <div class="row" style="gap:4px;align-items:center">
                <input id="los-promise-period" name="periodDays" type="number" min="1" max="30" value="7" style="width:76px" aria-label="Period days">
                ${PERIOD_PILLS.map(d => html`
                  <button type="button" class="nb" data-los-period="${d}" style="font-size:.78rem;padding:4px 8px">${d}d</button>`)}
              </div>
            </div>
            <div style="display:grid;gap:4px;flex:1;min-width:190px">
              <label for="los-promise-consequence" class="meta">Bounded consequence</label>
              <select id="los-promise-consequence" name="consequenceType" aria-label="Consequence">
                <option value="habit_cooldown">1-week new-habit cooldown</option>
                <option value="timer_freeze">1-day timer freeze</option>
              </select>
            </div>
          </div>

          <label class="row" style="gap:8px;align-items:center;cursor:pointer">
            <input name="consent" type="checkbox">
            <span class="meta">I accept the bounded consequence if missed (never applies on rough, grief, breakup, or illness days).</span>
          </label>

          <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="meta">Evidence-gated: targets above your recent baseline are automatically blocked.</span>
            <button type="submit" class="btn primary">Create Promise</button>
          </div>
        </form>

        <div style="display:grid;gap:8px">
          <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="meta"><b>Active Commitments</b> (${filtered.length})</span>
            ${active.length > 0 ? html`
              <div class="row" style="gap:4px">
                <button type="button" class="nb" data-los-pfilter="all" aria-pressed="${String(promiseFilter === "all")}" style="font-size:.78rem;padding:3px 9px">All</button>
                <button type="button" class="nb" data-los-pfilter="habit_cooldown" aria-pressed="${String(promiseFilter === "habit_cooldown")}" style="font-size:.78rem;padding:3px 9px">Cooldown</button>
                <button type="button" class="nb" data-los-pfilter="timer_freeze" aria-pressed="${String(promiseFilter === "timer_freeze")}" style="font-size:.78rem;padding:3px 9px">Timer Freeze</button>
              </div>` : ""}
          </div>

          ${filtered.length === 0 ? html`
            <p class="muted" style="margin:4px 0">
              ${active.length === 0
                  ? "No active promises yet. Pick a quick template above or craft a custom commitment."
                  : "No promises match this filter."}
            </p>` : filtered.map(p => {
                const progress = Number(p.progress || 0);
                const target = Math.max(1, Number(p.target || 1));
                const pct = Math.min(100, Math.round((progress / target) * 100));
                const rem = daysLeft(p.endDate);
                const remLabel = rem === null ? `due ${p.endDate}` : rem <= 0 ? "due today" : `${rem}d left`;
                const cLabel = p.consequenceType === "timer_freeze" ? "🧊 1d timer freeze" : "⏸️ 7d habit cooldown";
                const isFull = progress >= target;
                const loggedToday = Number(p.periodDays || 1) > 1 && target <= Number(p.periodDays || 1) && p.lastLoggedDate === vm.today;
                const logDisabled = isFull || loggedToday;
                const logLabel = isFull ? "Full" : loggedToday ? "Logged today" : "+1 Log";
                return html`
                  <div class="los-list-item" style="flex-direction:column;align-items:stretch;gap:8px">
                    <div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                      <div>
                        <b>${p.title}</b>
                        <div class="meta" style="margin-top:2px">${progress}/${target} completed · ${remLabel} · ${cLabel}</div>
                      </div>
                      <div class="row" style="gap:6px">
                        <button type="button" class="btn primary" data-los-log-promise="${p.id}"${logDisabled ? " disabled" : ""}>${logLabel}</button>
                        <button type="button" class="btn" data-los-eval-promise="${p.id}">${isFull ? "Complete" : "Evaluate"}</button>
                      </div>
                    </div>
                    <div class="los-bar">
                      <div class="los-bar-fill" style="width:${pct}%"></div>
                    </div>
                  </div>`;
            })}
        </div>

        ${filteredPast.length > 0 ? html`
          <div style="display:grid;gap:8px;margin-top:4px;padding-top:10px;border-top:1px solid var(--line)">
            <span class="meta"><b>Past Commitments</b> (${filteredPast.length})</span>
            ${filteredPast.slice().reverse().map(p => {
                const statusBadge = p.status === "kept" ? "✅ Kept" : p.status === "forgiven" ? "🛡️ Forgiven" : "⚠️ Missed";
                return html`
                  <div class="los-list-item">
                    <div>
                      <b>${p.title}</b>
                      <div class="meta">${p.progress || 0}/${p.target} · ended ${p.endDate}</div>
                    </div>
                    <span class="los-badge">${statusBadge}</span>
                  </div>`;
            })}
          </div>` : ""}
      </section>`;
}

onAction("data-los-mood", el => {
    const mood = Number(el.dataset.losMood) || 3;
    const vm = buildLifeOsViewModel();
    const tags = vm.activeShock !== "none" ? [vm.activeShock] : [];
    const res = dispatch("mood/log", { mood, energy: mood, tags });
    reportResult(res, `${MOOD_EMOJIS[mood]} Mood: ${MOOD_LABELS[mood]}`);
});

onChange("data-los-shock", el => {
    const shock = el.value || "none";
    const vm = buildLifeOsViewModel();
    const tags = shock !== "none" ? [shock] : [];
    const shockLabel = (SHOCK_OPTIONS.find(([v]) => v === shock) || [shock, shock])[1];
    const res = dispatch("mood/log", {
        mood: vm.latestMood.mood,
        energy: vm.latestMood.energy,
        tags,
        recordCheckIn: false,
    });
    reportResult(res, `Day context: ${shockLabel}`);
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

onAction("data-los-log-promise", el => {
    const vm = buildLifeOsViewModel();
    const res = dispatch("promises/progress", {
        id: el.dataset.losLogPromise,
        delta: 1,
        today: vm.today,
    });
    const p = res?.promise;
    const msg = p && p.progress >= p.target
        ? `Target reached (${p.progress}/${p.target})! Click Complete to finish.`
        : `Progress logged (${p?.progress ?? "?"}/${p?.target ?? "?"})`;
    reportResult(res, msg);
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

onAction("data-los-preset", el => {
    const preset = PROMISE_PRESETS[Number(el.dataset.losPreset)];
    const form = document.getElementById("los-promise-form");
    if (!preset || !form) { return; }
    if (form.elements.title) { form.elements.title.value = preset.title; }
    if (form.elements.target) { form.elements.target.value = String(preset.target); }
    if (form.elements.periodDays) { form.elements.periodDays.value = String(preset.periodDays); }
    if (form.elements.consequenceType) { form.elements.consequenceType.value = preset.consequenceType; }
});

onAction("data-los-period", el => {
    const form = document.getElementById("los-promise-form");
    if (form && form.elements.periodDays) {
        form.elements.periodDays.value = String(Number(el.dataset.losPeriod) || 7);
    }
});

onAction("data-los-pfilter", el => {
    promiseFilter = el.dataset.losPfilter || "all";
    render();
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
