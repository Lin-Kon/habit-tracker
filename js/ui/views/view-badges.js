import { badgeState, metrics } from "#domain/badges.js";
import { state } from "#domain/state.js";

import { TODAY, fmt, pct, r1 } from "#ui/kit/ui-kit.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { html } from "#ui/kit/template.js";

/* view-badges.js: the Badges tab (level, XP, closest badge, filterable badge grid). */
let badgeFilter = "all";

const badgeCard = b => {
    const e = b.ok || state.badges[b.id];
    return html`<div class="bd${e ? " on" : ""}" style="--c:var(--moss)"><div class="bi">${b.icon}</div><div><b>${b.name}</b><small>${b.desc}</small>${e ? html`<small class="g">Earned ${fmt(state.badges[b.id] || TODAY(), { day: "numeric", month: "short", year: "numeric" })}</small>` : html`<div class="meter"><i style="width:${pct(Math.min(b.v, b.t), b.t)}%"></i></div><small>${Math.min(r1(b.v), b.t)} of ${b.t}</small>`}</div></div>`;
};

function badgeFilterBar(totalCount, earnedCount, lockedCount) {
    const opts = [
        ["all", "All", totalCount],
        ["earned", "Earned", earnedCount],
        ["locked", "In progress", lockedCount],
    ];
    return html`
      <div class="row wrap" role="group" aria-label="Filter badges" style="gap:4px;margin:8px 0">
        ${opts.map(([id, label, count]) => {
            const on = badgeFilter === id;
            return html`<button type="button" class="btn-ghost" data-badge-filter="${id}" aria-pressed="${String(on)}" style="font-size:.82rem;padding:4px 9px;font-weight:${on ? "600" : "400"}">${label} <span style="opacity:.75;font-variant-numeric:tabular-nums">(${count})</span></button>`;
        })}
      </div>`;
}

export function badgesView() {
    const st = badgeState();
    const m = metrics();
    const earnedList = st.filter(b => b.ok || state.badges[b.id]);
    const lockedList = st.filter(b => !(b.ok || state.badges[b.id]));
    const xp = m.total * 10 + earnedList.length * 50;
    let lv = 1;
    while (xp >= 100 * lv * lv) { lv++; }
    const lo = 100 * (lv - 1) * (lv - 1), hi = 100 * lv * lv;

    const closest = [...lockedList]
        .filter(b => b.t > 0 && b.v > 0)
        .sort((a, b) => (b.v / b.t) - (a.v / a.t))[0] || null;

    const shown = badgeFilter === "earned"
        ? earnedList
        : (badgeFilter === "locked" ? lockedList : st);
    const groups = [...new Set(shown.map(b => b.g))];

    return html`
        <div class="lvl">
            <div class="row" style="justify-content:space-between;align-items:center;gap:8px">
                <span><b>Level ${lv}</b> <span class="meta" style="font-variant-numeric:tabular-nums">${xp} XP</span></span>
                <span class="meta" style="font-variant-numeric:tabular-nums">${earnedList.length}/${st.length} earned</span>
            </div>
            <div class="meter" style="--c:var(--moss)">
                <i style="width:${pct(xp - lo, hi - lo)}%"></i>
            </div>
            <div class="meta">${hi - xp} XP to level ${lv + 1}. Each completed check-in earns 10 XP and each badge 50 XP.</div>
        </div>
        ${closest && badgeFilter !== "earned" ? html`
          <section class="los-card los-plan-card" aria-label="Closest badge to unlocking" style="margin-top:10px">
            <div class="los-plan-card-head">
              <span class="meta"><b>Next milestone</b> · ${closest.icon} ${closest.name}</span>
              <span class="meta" style="font-variant-numeric:tabular-nums">${Math.min(r1(closest.v), closest.t)} / ${closest.t}</span>
            </div>
            <div class="los-bar"><div class="los-bar-fill" style="width:${pct(Math.min(closest.v, closest.t), closest.t)}%"></div></div>
            <small class="meta">${closest.desc}</small>
          </section>` : ""}
        ${badgeFilterBar(st.length, earnedList.length, lockedList.length)}
        ${groups.length
            ? groups.map(g => html`<h2>${g}</h2><div class="bg">${shown.filter(b => b.g === g).map(badgeCard)}</div>`)
            : html`<p class="empty">${badgeFilter === "earned" ? "No badges earned yet. Complete check-ins to unlock your first milestone." : "All badges unlocked!"}</p>`}`;
}

onAction("data-badge-filter", el => {
    const next = el.dataset.badgeFilter;
    badgeFilter = next === "earned" || next === "locked" ? next : "all";
    render();
});
