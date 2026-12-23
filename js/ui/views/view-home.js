import { state, ui } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { safeColor } from "#domain/habits.js";
import { homeTimers } from "#domain/home-logic.js";
import { getPetState } from "#domain/pets.js";
import { openFriendChat, openPetChat } from "#ui/coach-chat.js";
import { buildLifeOsViewModel } from "#domain/lifeos-logic.js";
import { adaptiveDayCard, gardenCard, gardenMetricsCard, periodReflectionCard, reflectionSuggestionActions, periodPlanCard, knowledgeBankCard, knowledgeEditCard, welcomeReturnCard } from "./view-lifeos.js";
import { TODAY, fmtClock, hmFmt } from "#domain/time-math.js";
import { planToday } from "#domain/today-logic.js";
import { mmss, stillTimingDue, orphDue } from "#domain/timer-logic.js";
import { byName } from "#domain/today-logic.js";
import { COSMETIC_CATALOG, normalizeInventory } from "#domain/cosmetics.js";
import { FRIEND_STYLE_TIPS } from "#domain/dialogue/friend-dialogue.js";

import { clearRoughDay, setRoughDay, takeRestDay, toggleSleep, undoRestDay } from "#application/home-commands.js";
import { dispatch } from "#application/dispatcher.js";

import { adjustChips, orphCard } from "#ui/timers.js";
import { dateStrip } from "#ui/kit/nav.js";
import { html, markup } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onSubmit, render } from "#ui/kit/ui-kit.js";
import { todayPrefs, todayListBody, todayHeader } from "./view-today.js";
import { ic } from "./view-day.js";

const MOOD_EMOJIS = ["", "😞", "😕", "😐", "🙂", "😄"];

/* view-home.js: the Today tab.
   Order: date strip, compact utility bar (feeling, sleep, focus mode, pomodoro), optional expanded feeling drawer,
   active timers (when running), hero progress + next up, today's habits, and a slim quick-start timer strip. */
export function homeUtilities(T, los) {
    const active = state.settings.sleep && state.settings.sleep.active;
    const sleepLabel = active ? "☀️ Awake" : "🌙 Sleep";
    const sleepAria = active ? "I'm awake" : "Going to sleep";
    const sleepElapsed = active ? html` <span class="meta">(${hmFmt(Math.max(0, (Date.now() - active) / 60000))})</span>` : "";
    const P = T.pomo;
    const hasTodayMood = Array.isArray(los.recentMoods) && los.recentMoods.some(e => e.date === TODAY());
    const moodEmoji = MOOD_EMOJIS[los.latestMood.mood] || "🙂";
    const moodText = los.activeShock !== "none"
        ? `${moodEmoji} ${los.schedule.mode}`
        : hasTodayMood
            ? `${moodEmoji} Mood`
            : "🙂 Feeling?";
    return html`<div class="home-utils" role="toolbar" aria-label="Quick toggles">
        <button type="button" class="nb home-util-btn${ui.moodOpen ? " on" : ""}" data-mood-toggle aria-expanded="${String(!!ui.moodOpen)}" aria-label="Feeling and day context">${moodText}</button>
        <button type="button" class="nb home-util-btn" data-sleeptog aria-pressed="${String(!!active)}" aria-label="${sleepAria}">${sleepLabel}${sleepElapsed}</button>
        <section aria-label="Focus Mode and Alerts" class="home-util-slot">
            <button type="button" class="nb home-util-btn${los.focusActive ? " on" : ""}" data-los-focus="${los.focusActive ? "0" : "1"}" aria-pressed="${String(!!los.focusActive)}">${los.focusActive ? "🔕 Focus" : "🔔 Focus"}${los.notificationsCount > 0 ? html` <span class="set-badge">${los.notificationsCount}</span>` : ""}</button>
        </section>
        <button type="button" class="nb home-util-btn" data-xpomo aria-pressed="${String(P.on)}" aria-label="Pomodoro ${P.on ? "on" : "off"}">🍅${P.on ? " " + P.focus + "/" + P.short : " Pomo"}</button>
        <button type="button" class="nb home-util-btn" data-explore-open aria-label="Explore home">🏡 Explore</button>
    </div>`;
}

export function homeView() {
    if (ui.exploreHome) { return exploreHomeView() };
    const t = TODAY();
    const p = todayPrefs();
    const plan = planToday({ sort: p.sort, cat: p.cat, t });
    const T = homeTimers();
    const los = buildLifeOsViewModel(t);
    const moodDrawer = ui.moodOpen ? adaptiveDayCard(los, { compact: true }) : "";

    const hasTools = Boolean(
        orphDue() ||
        T.mode === "running" ||
        T.active ||
        T.mode === "break" ||
        (T.mode === "ready" && T.ready.any)
    );

    const sideCards = hasTools
        ? html`${orphCard()}${T.mode === "running" ? runningCard(T) : ""}${T.active ? backgroundCard(T) : ""}${T.mode === "break" ? breakCard(T) : ""}${T.mode === "ready" && T.ready.any ? readyCard(T) : ""}`
        : "";

    return html`
    <div class="today-page">
        ${dateStrip(t)}
        ${homeUtilities(T, los)}
        ${welcomeReturnCard()}
        ${moodDrawer}
        <div class="today-bento${hasTools ? " has-tools" : ""}">
        <div class="today-bento-hero">${todayHeader(plan.all)}</div>
            ${hasTools ? html`<aside class="today-bento-timer" aria-label="Timers and tools">${sideCards}</aside>` : ""}
        </div>
        <div class="today-primary">
            ${gardenCard()}
            ${gardenMetricsCard()}
            ${periodReflectionCard()}
            ${reflectionSuggestionActions()}
            ${periodPlanCard()}
            ${knowledgeBankCard()}
            ${knowledgeEditCard()}
            ${todayListBody(plan, t)}
        </div>
    </div>`;
}

export function exploreHomeView() {
    const g = state.garden || {};
    const pet = getPetState(g);
    const petBondPoints = Math.max(0, Number(g.petBondPoints || 0));
    const selectedFriendId = state.settings.selectedFriendId || "mira";
    const baseFriend = (state.friends || []).find(entry => entry.id === selectedFriendId) || (state.friends || [])[0];
    const friend = baseFriend || null;
    const inv = normalizeInventory(state.cosmetics);
    const lightingItem = COSMETIC_CATALOG.find(item => item.id === inv.equipped.lighting);
    const decorItem = COSMETIC_CATALOG.find(item => item.id === inv.equipped.decor);
    const outfitItem = COSMETIC_CATALOG.find(item => item.id === inv.equipped.pet_outfit);
    const equippedLabels = [lightingItem, decorItem, outfitItem]
        .filter(Boolean)
        .map(item => `${item.emoji} ${item.label}`)
        .join(" · ");
    const petBond = pet.bond;
    const outfitBadge = outfitItem && outfitItem.id !== "outfit_none" ? ` ${outfitItem.emoji}` : "";
    return html`<div class="today-page explore-home">
        <div class="home-hero">
        <div class="home-hero-body">
            <div class="home-hero-top">
            <b>Welcome home</b>
            <button type="button" class="link" data-explore-close>Return to Today</button>
            </div>
            <p class="meta">You can stay here without completing anything.${lightingItem ? ` · ${lightingItem.emoji} ${lightingItem.label}` : ""}${decorItem && decorItem.id !== "decor_none" ? ` · ${decorItem.emoji} ${decorItem.label}` : ""}</p>
        </div>
        </div>
        ${welcomeReturnCard()}
        ${gardenCard()}
        <section class="los-card explore-room" aria-label="Explore your home">
        <h3>Your spaces</h3>
        <div class="row wrap">
            <button type="button" class="btn" data-view="palace">🧠 Visit Memory Palace</button>
            <button type="button" class="btn" data-view="guide">💬 Talk with Coach</button>
            <button type="button" class="nb" data-mentor-suggest>Coach suggestion</button></div>
            <div class="pet-card">
                <span class="friend-avatar">${pet.emoji || "🐾"}${outfitBadge}</span>
            <div>
                <b>${pet.name} the ${pet.type}</b> 
                <span class="los-badge">${petBond}</span> 
                <span class="los-badge">All pets: ${petBondPoints}</span>
                <p class="muted">${pet.line || `${pet.name} is ${pet.mood}.`}</p>
            </div>
            <button type="button" class="nb" data-pet-open-chat>Chat</button>
            <button type="button" class="nb" data-pet-care="feed">Feed</button>
            <button type="button" class="nb" data-pet-care="play">Play</button>
            <button type="button" class="nb" data-pet-care="rest">Rest</button>
        </div>
        <div class="pet-roster">
            ${["cat", "dog", "snake", "bird"].map(type => html`<button type="button" class="nb${pet.type === type ? " on" : ""}" data-pet-type="${type}">Choose ${type}</button>`)}
        </div>${friend ? html`<div class="friend-card"><span class="friend-avatar">${friend.emoji}</span>
        <div>
            <b>${friend.name}</b> 
            <span class="los-badge">${friend.style}</span>
            ${friend.visits ? html` 
            <span class="meta">· ${friend.visits} visit${friend.visits === 1 ? "" : "s"}</span>` : ""}
            <p class="muted">${friend.line}</p>
            <small class="meta">${FRIEND_STYLE_TIPS[friend.style] || "Companion style: your choice"}</small>
        </div>
        <div class="row wrap">
            <button type="button" class="btn primary" data-friend-open-chat="${friend.id}">Chat with ${friend.name}</button>
            <button type="button" class="btn" data-friend-greet="${friend.id}">Say hello</button>
            <button type="button" class="nb" data-friend-suggest="${friend.id}">Suggest idea</button>
        </div>
    </div>
    <div class="friend-roster" aria-label="Choose a friend">
        ${(state.friends || []).map(entry => html`<button type="button" class="nb${entry.id === friend.id ? " on" : ""}" data-friend-select="${entry.id}">${entry.emoji} ${entry.name}</button>`)}</div>` : ""}
    <details>
        <summary class="meta">Home style (cosmetic only): ${equippedLabels}</summary>
        <p class="meta">Free starter styles are active right away. Locked items are optional future cosmetics that only change how your home looks (Lighting, Decor, Pet outfit)—never habits, progress, or features.</p>
        <div class="row wrap" aria-label="Cosmetic decor">${COSMETIC_CATALOG.map(item => {
        const owned = inv.ownedIds.includes(item.id); const active = inv.equipped[item.category] === item.id; return owned ? html`
            <button type="button" class="nb${active ? " on" : ""}" data-cosmetic-equip="${item.id}">${item.emoji} ${item.label}</button>` : html`<span class="meta">🔒 ${item.emoji} ${item.label}</span>`;
    })}</div>
            </details>
        <p class="muted">Look around, talk, remember, or rest. Your progress stays safe while you are away.</p>
        </section>
    </div>`;
}

/* a habit's timer is running: its clock, the focus round, and Stop */
export function runningCard(T) {
    const r = T.run, still = stillTimingDue();
    return html`<section class="hcard main" style="--c:${safeColor(r.habit.color)}"><div class="hlab">Now</div><div class="hname">${ic(r.habit)}${r.habit.name}</div><div class="bigt" data-tkat="${r.at}">${fmtClock((Date.now() - r.at) / 1000)}</div>${r.focusing
        ? html`<div class="hsub">🍅 Round ${r.round} · <b data-tkleft="${r.focusUntil}">${mmss(r.focusUntil - Date.now())}</b> left in this focus</div>` : ""}${still
            ? html`<div class="runbar orph" style="margin-top:8px">Still timing <b>${r.habit.name}</b>? <span class="row"><button class="nb" data-xkeep>Yes, keep going</button></span></div>`
            : r.long
                ? html`<p class="hint">This has been running for over 6 hours. If you forgot to stop it, stop it and fix the time in the Log.</p>` : ""}${adjustChips("run", r.habit.id, r.at)}<div class="row wrap"><button class="add" data-xend>Stop and save</button><button class="nb tadj-tog" data-xadjopen="run" data-xadjid="${r.habit.id}" aria-label="Adjust minutes">± min</button></div></section>`;
}

/* a break between focus rounds: its countdown, the next round, and End session */
export function breakCard(T) {
    const b = T.brk;
    return html`<section class="hcard" style="--c:var(--moss)"><div class="hlab">${b.kind === "long" ? "Long break" : "Break"}</div>${b.over
        ? html`<div class="hname">Break is over</div>`
        : html`<div class="bigt" data-tkleft="${b.until}">${mmss(b.until - Date.now())}</div>`}<div class="row wrap">${b.habit ? html`<button class="add" data-xpnext>Start next round: ${b.habit.name}</button>` : ""}<button class="btn" data-xend>End session</button></div></section>`;
}

/* a quick-pick chip for a habit. attr is the action it triggers. */
export const timeChip = (x, attr) => html`<button class="qchip" style="--c:${safeColor(x.color)}" ${markup(attr)}="${x.id}">${ic(x)}${x.name}</button>`;
export const timeOptions = list => list.slice().sort(byName).map(x => html`<option value="${x.id}">${x.name}</option>`);

/* nothing is running: slim quick-start timer strip with recent chips and a dropdown */
export function readyCard(T) {
    const r = T.ready;
    const isOpen = openSec.qtimer !== false;
    return html`<section class="hcard home-ready" style="--c:var(--moss)">
    <details class="home-ready-disclosure" data-sec="qtimer"${isOpen ? " open" : ""}>
      <summary class="home-ready-head">
        <span class="home-ready-title">
        <span class="hlab">Quick timer</span>
        <span class="home-ready-caret" aria-hidden="true">▾</span></span>
        ${r.any ? html`<select id="xhsel" class="home-ready-sel" aria-label="Choose a habit to time"><option value="">More…</option>${timeOptions(r.all)}</select>` : ""}
      </summary>
      ${r.any
            ? html`<div class="qs">${r.recent.map(x => timeChip(x, "data-xstart"))}</div>`
            : html`<p class="meta">No habit can be timed yet. Add one in the Plan tab.</p>`}
    </details>
  </section>`;
}

/* background timer: running (with Stop), or the habits that can run in the background */
export function backgroundCard(T) {
    if (T.bg) {
        const b = T.bg;
        return html`<section class="hcard bgc" style="--c:${safeColor(b.habit.color)}"><div class="hlab">Background</div><div class="mh"><div class="hname sm">🎧 ${ic(b.habit)}${b.habit.name}</div><b class="tk" data-tkat="${b.at}">${fmtClock((Date.now() - b.at) / 1000)}</b></div>${!T.run && !T.brk ? html`<p class="hint" style="margin:6px 0 0">Main task stopped — switch this to main or stop it.</p>` : ""}${adjustChips("bg", b.habit.id, b.at)}<div class="row wrap"><button class="btn" data-xswapbg>Make main</button><button class="btn" data-xbgstop>Stop background</button><button class="nb tadj-tog" data-xadjopen="bg" data-xadjid="${b.habit.id}" aria-label="Adjust minutes">± min</button></div></section>`;
    }
    const c = T.bgChoices;
    const bgSelectList = c.other.length ? c.other : c.quick;
    return html`<section class="hcard bgc" style="--c:var(--mute)"><div class="hlab">Background (optional)</div>${c.quick.length
        ? html`<div class="qs">${c.quick.map(x => timeChip(x, "data-xbg"))}</div>`
        : html`<p class="meta">Something playing while you work, like a TV series or music. Pick one below and it is remembered here.</p>`}${bgSelectList.length
            ? html`<select id="xbgsel" aria-label="Add a background habit"><option value="">Add a background habit…</option>${timeOptions(bgSelectList)}</select>`
            : ""}</section>`;
}

/* ---- Today and Home: rest days, rough days, feeling drawer and sleep toggle */
onAction("data-mood-toggle", () => { ui.moodOpen = !ui.moodOpen; render(); });
onAction("data-explore-open", () => { ui.exploreHome = true; render(); });
onAction("data-explore-close", () => { ui.exploreHome = false; render(); });
onAction("data-friend-greet", async el => { const res = await dispatch("friends/greet", { id: el.dataset.friendGreet }); if (res?.ok) { render(); } });
onAction("data-friend-open-chat", el => { openFriendChat(el.dataset.friendOpenChat); });
onAction("data-pet-open-chat", () => { openPetChat(); });
onAction("data-friend-suggest", async el => { const res = await dispatch("friends/recommend", { id: el.dataset.friendSuggest }); if (res?.ok && res.ideas?.length) { toast(`${res.friend.name} (${res.style}): ${res.ideas[0]}`); } });
onAction("data-mentor-suggest", async () => { const res = await dispatch("mentor/recommend"); if (res?.ok && res.suggestion) { toast(`Coach (${res.tone}): ${res.suggestion}`); } });
onAction("data-friend-select", async el => { const res = await dispatch("friends/select", { id: el.dataset.friendSelect }); if (res?.ok) { render(); } });
onAction("data-pet-type", async el => { const res = await dispatch("garden/setPet", { type: el.dataset.petType }); if (res?.ok) { render(); } });
onAction("data-cosmetic-equip", async el => { const res = await dispatch("cosmetics/equip", { id: el.dataset.cosmeticEquip }); if (res?.ok) { toast(`Equipped ${res.item.label}.`); render(); } });
onAction("data-rough", () => { ui.roughOpen = !ui.roughOpen; render(); });
onAction("data-roughon", () => { ui.roughOpen = false; setRoughDay(); });
onAction("data-roughoff", () => { clearRoughDay(); });
onAction("data-rest", () => {
    ui.roughOpen = false;
    const n = takeRestDay();
    toast(n ? "Rest day set. " + n + " habits are left out of today's totals." : "Rest day set.");
});
onAction("data-restundo", () => { undoRestDay(); });
onAction("data-sleeptog", () => {
    const r = toggleSleep();
    toast(r.woke
        ? `Good morning! Slept ${hmFmt(r.mins)}.`
        : (r.paused ? "Good night! Sleep started (active timer saved)." : "Good night! Sleep started."));
});
onAction("data-return-choice", async el => {
    const choice = el.dataset.returnChoice;
    ui.welcomeDismissedDate = TODAY();
    if (choice === "rest") {
        ui.exploreHome = true;
        await dispatch("garden/recordCare", { kind: "roots", amount: 1, reason: "Gentle rest return" });
        toast("Taking it slow—your garden is here whenever you are.");
        render();
        return;
    }
    if (choice === "talk") {
        render();
        openFriendChat(state.settings.selectedFriendId || "mira");
        return;
    }
    if (choice === "explore") {
        ui.exploreHome = true;
        render();
        return;
    }
    // choice === "continue"
    render();
});
