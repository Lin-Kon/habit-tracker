import { badgeState, metrics } from "#domain/badges.js";
import { state } from "#domain/state.js";

import { TODAY, fmt, pct, r1 } from "#ui/kit/ui-kit.js";
import { html } from "#ui/kit/template.js";

/* view-badges.js: the Badges tab (level, XP, badge grid), drawn with html templates. */
const badgeCard = b => {
    const e = b.ok || state.badges[b.id];
    return html`<div class="bd${e ? " on" : ""}" style="--c:var(--moss)"><div class="bi">${b.icon}</div><div><b>${b.name}</b><small>${b.desc}</small>${e ? html`<small class="g">Earned ${fmt(state.badges[b.id] || TODAY(), { day: "numeric", month: "short", year: "numeric" })}</small>` : html`<div class="meter"><i style="width:${pct(Math.min(b.v, b.t), b.t)}%"></i></div><small>${Math.min(r1(b.v), b.t)} of ${b.t}</small>`}</div></div>`;
};
export function badgesView() {
    const st = badgeState(), m = metrics(), E = st.filter(b => b.ok || state.badges[b.id]), xp = m.total * 10 + E.length * 50;
    let lv = 1;
    while (xp >= 100 * lv * lv) { lv++; }
    const lo = 100 * (lv - 1) * (lv - 1), hi = 100 * lv * lv;
    return html`
        <div class="lvl">
            <div>
                <b>Level ${lv}</b> 
                <span class="meta">${xp} XP</span>
            </div>
            <div class="meter" style="--c:var(--moss)">
                <i style="width:${pct(xp - lo, hi - lo)}%"></i>
            </div>
            <div class="meta">${hi - xp} XP to level ${lv + 1}. Each completed check-in earns 10 XP and each badge 50 XP.</div>
        </div>
        <p class="meta">${E.length} of ${st.length} badges earned</p>${[...new Set(st.map(b => b.g))].map(g => html`<h2>${g}</h2>
        <div class="bg">${st.filter(b => b.g === g).map(badgeCard)}</div>`)}`;
}
