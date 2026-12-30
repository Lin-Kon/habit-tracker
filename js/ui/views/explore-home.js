import { state, ui } from "#domain/state.js";
import { contextualPetLine, getPetState, getUnlockedPetTypes, PET_PROFILES, PET_UNLOCK_REQUIREMENTS } from "#domain/pets.js";
import { computeEcologySnapshot } from "#domain/garden-ecology.js";
import { estimatePersonalState } from "#domain/intelligence/state-estimator.js";
import { TODAY, formatDate } from "#domain/time-math.js";
import { COSMETIC_CATALOG, normalizeInventory } from "#domain/cosmetics.js";
import { FRIEND_STYLE_TIPS } from "#domain/dialogue/friend-dialogue.js";
import { dispatch } from "#application/dispatcher.js";
import { openFriendChat, openPetChat } from "#ui/chat.js";
import { petSvgImg } from "../chat/pet-provider.js";
import { playSynthClip } from "../chat/registry.js";
import { html, markup } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { openQuietMode } from "#ui/kit/quiet-mode.js";
import { gardenCard, welcomeReturnCard } from "./home-cards.js";
import { cosmeticsCard } from "./cosmetics-card.js";

/* explore-home.js: the "Welcome home" room reached from Home's Explore button
   (garden, pet care, friend companion, and optional cosmetic decor). */
const PET_TYPES = ["cat", "dog", "bird", "snake"];
const ACTION_TAGS = {
    pet: "Pet",
    feed: "Feed",
    play: "Play",
    rest: "Rest",
    proactive: "Check-in",
    greet: "Hello",
    suggest: "Idea",
    chat: "Chat",
};

function recentHistoryBlock(items = [], emptyText = "No interactions yet.") {
    const recent = (Array.isArray(items) ? items : []).slice(0, 5);
    if (!recent.length) {
        return html`<p class="meta ltree-empty">${emptyText}</p>`;
    }
    return html`
        <details class="los-disclosure">
            <summary>Recent moments <span class="los-badge">${recent.length}</span></summary>
            <ul class="ltree-receipt-list" aria-live="polite">
                ${recent.map(entry => html`
                    <li class="ltree-receipt-item">
                        <span class="ltree-receipt-pill">${ACTION_TAGS[entry.action] || entry.action || "Note"}</span>
                        <span class="grow">${entry.line || entry.userLine || ""}</span>
                        ${entry.at ? html`<small class="meta ltree-num">${formatDate(entry.at)}</small>` : ""}
                    </li>`)}
            </ul>
        </details>`;
}

function petTileGrid(g, pet, petBondPoints, unlocked) {
    return html`
        <div class="my-pets-section">
            <div class="ltree-inspector-head">
                <b>My pets</b>
                <span class="los-badge">${unlocked.size}/${PET_TYPES.length}</span>
            </div>
            <div class="my-pets-grid" role="group" aria-label="Choose or unlock a pet">
                ${PET_TYPES.map(type => {
                    const profile = PET_PROFILES[type];
                    const isUnlocked = unlocked.has(type);
                    const isActive = pet.type === type;
                    const req = PET_UNLOCK_REQUIREMENTS[type] ?? 0;
                    const canUnlock = !isUnlocked && petBondPoints >= req;
                    if (isUnlocked) {
                        const info = getPetState(g, type);
                        return html`
                            <button type="button" class="pet-tile${isActive ? " is-on" : ""}" aria-pressed="${String(isActive)}" data-pet-type="${type}">
                                <span class="pet-tile-emoji" aria-hidden="true">${profile.emoji}</span>
                                <span class="pet-tile-meta">
                                    <b>${profile.name}</b>
                                    <small class="meta">${info.bond}</small>
                                </span>
                            </button>`;
                    }
                    return html`
                        <button type="button" class="pet-tile is-locked${canUnlock ? " is-ready" : ""}" data-pet-unlock="${type}" aria-label="${canUnlock ? `Unlock ${profile.name}` : `${profile.name} locked (${petBondPoints}/${req} bond)`}">
                            <span class="pet-tile-emoji" aria-hidden="true">${canUnlock ? profile.emoji : "🔒"}</span>
                            <span class="pet-tile-meta">
                                <b>${profile.name}</b>
                                <small class="meta">${canUnlock ? "Tap to unlock" : `${petBondPoints}/${req} bond`}</small>
                            </span>
                        </button>`;
                })}
            </div>
        </div>`;
}

function explorePetCard(g, pet, petBondPoints, outfitBadge, ambient = null) {
    const shownLine = ambient?.line || pet.line || `${pet.name} is ${pet.mood}.`;
    const mood = pet.mood || "resting";
    const unlocked = new Set(getUnlockedPetTypes(g));
    return html`
        <section class="los-card pet-card companion-card" aria-label="My pets">
            <div class="ltree-head">
                <div class="grow ltree-head-info">
                    <h3>${pet.name} the ${pet.type}${outfitBadge}</h3>
                    <p class="meta ltree-hint">${shownLine}</p>
                    <div class="ltree-meta-chips">
                        <span class="ltree-meta-pill">${mood}</span>
                        <span class="ltree-meta-pill">${pet.bond}</span>
                        <span class="ltree-meta-pill">All pets: ${petBondPoints}</span>
                    </div>
                </div>
                <div class="ltree-head-actions">
                    <button type="button" class="btn primary" data-pet-open-chat>Chat</button>
                </div>
            </div>
            <div class="companion-stage mood-${mood}" role="button" tabindex="0" data-pet-care="pet" aria-label="Tap to pet ${pet.name} (${mood})">
                ${markup(petSvgImg(pet.type, mood, pet.emoji || "🐾", 112))}
                <small class="meta">Tap ${pet.name} to pet</small>
            </div>
            <div class="ltree-chip-row" role="group" aria-label="Pet actions">
                <button type="button" class="ltree-chip" data-pet-care="pet">🤍 Pet</button>
                <button type="button" class="ltree-chip" data-pet-care="feed">🍪 Feed</button>
                <button type="button" class="ltree-chip" data-pet-care="play">🎾 Play</button>
                <button type="button" class="ltree-chip" data-pet-care="rest">💤 Rest</button>
                <button type="button" class="ltree-chip" data-pet-voice="${pet.type || "cat"}">🔊 Voice</button>
            </div>
            ${recentHistoryBlock(pet.history, "Care for your pet to see the latest 5 moments here.")}
            ${petTileGrid(g, pet, petBondPoints, unlocked)}
        </section>`;
}

function exploreFriendCard(friend) {
    if (!friend) { return ""; }
    return html`
        <section class="los-card friend-card companion-card" aria-label="Friend companion">
            <div class="ltree-head">
                <div class="grow ltree-head-info">
                    <h3>${friend.emoji} ${friend.name}</h3>
                    <p class="meta ltree-hint">${FRIEND_STYLE_TIPS[friend.style] || "Companion style: your choice"}</p>
                    <div class="ltree-meta-chips">
                        <span class="ltree-meta-pill">${friend.style}</span>
                        ${friend.visits ? html`<span class="ltree-meta-pill">${friend.visits} visit${friend.visits === 1 ? "" : "s"}</span>` : ""}
                    </div>
                </div>
                <div class="ltree-head-actions">
                    <button type="button" class="btn primary" data-friend-open-chat="${friend.id}">Chat</button>
                </div>
            </div>
            <p class="companion-note">${friend.line}</p>
            <div class="ltree-chip-row" role="group" aria-label="Friend actions">
                <button type="button" class="ltree-chip" data-friend-greet="${friend.id}">Say hello</button>
                <button type="button" class="ltree-chip" data-friend-suggest="${friend.id}">Suggest idea</button>
            </div>
            ${recentHistoryBlock(friend.history, "Say hello, ask for an idea, or chat to see the latest 5 moments here.")}
            <div class="friend-roster companion-roster" role="group" aria-label="Choose a friend">
                ${(state.friends || []).map(entry => {
                    const active = entry.id === friend.id;
                    return html`<button type="button" class="ltree-chip${active ? " is-on" : ""}" aria-pressed="${String(active)}" data-friend-select="${entry.id}">${entry.emoji} ${entry.name}</button>`;
                })}
            </div>
        </section>`;
}

export function exploreHomeView() {
    const g = state.garden || {};
    const today = TODAY();
    const est = estimatePersonalState(state, { today });
    const eco = computeEcologySnapshot(g, {
        country: state.settings?.place?.country || "BD",
        isRestDay: state.rough?.[today] === 2,
        regime: est.regime,
    });
    const pet = getPetState(g);
    const ambientPet = contextualPetLine(g, { seasonKey: eco.season.key, regime: est.regime });
    const petBondPoints = Math.max(0, Number(g.petBondPoints || 0));
    const selectedFriendId = state.settings.selectedFriendId || "mira";
    const friend = (state.friends || []).find(entry => entry.id === selectedFriendId) || (state.friends || [])[0] || null;
    const inv = normalizeInventory(state.cosmetics);
    const lightingItem = COSMETIC_CATALOG.find(item => item.id === inv.equipped.lighting);
    const decorItem = COSMETIC_CATALOG.find(item => item.id === inv.equipped.decor);
    const outfitItem = COSMETIC_CATALOG.find(item => item.id === inv.equipped.pet_outfit);
    const equippedLabels = [lightingItem, decorItem, outfitItem]
        .filter(Boolean)
        .map(item => `${item.emoji} ${item.label}`)
        .join(" · ");
    const outfitBadge = outfitItem && outfitItem.id !== "outfit_none" ? ` ${outfitItem.emoji}` : "";
    const decorNote = [
        lightingItem ? ` · ${lightingItem.emoji} ${lightingItem.label}` : "",
        decorItem && decorItem.id !== "decor_none" ? ` · ${decorItem.emoji} ${decorItem.label}` : "",
    ].join("");
    return html`<div class="today-page explore-home">
        <div class="home-hero">
            <div class="home-hero-body">
                <div class="home-hero-top">
                    <b>Welcome home</b>
                    <button type="button" class="link" data-explore-close>Return to Today</button>
                </div>
                <p class="meta">You can stay here without completing anything.${decorNote}</p>
            </div>
        </div>
        ${welcomeReturnCard()}
        ${gardenCard()}
        ${explorePetCard(g, pet, petBondPoints, outfitBadge, ambientPet)}
        ${exploreFriendCard(friend)}
        <section class="los-card explore-room" aria-label="Explore your home">
            <h3>Your spaces</h3>
            <div class="row wrap">
                <button type="button" class="btn" data-view="palace">🧠 Visit Memory Palace</button>
                <button type="button" class="btn" data-view="guide">💬 Talk with Coach</button>
                <button type="button" class="nb" data-mentor-suggest>Coach suggestion</button>
                <button type="button" class="btn-ghost" data-quiet-mode-open>Step away</button>
            </div>
            ${cosmeticsCard(equippedLabels)}
            <p class="muted">Look around, talk, remember, or rest. Your progress stays safe while you are away.</p>
        </section>
    </div>`;
}

onAction("data-explore-close", () => { ui.exploreHome = false; render(); });
onAction("data-quiet-mode-open", () => { openQuietMode(); });
onAction("data-friend-greet", async el => { const res = await dispatch("friends/greet", { id: el.dataset.friendGreet }); if (res?.ok) { render(); } });
onAction("data-friend-open-chat", el => { openFriendChat(el.dataset.friendOpenChat); });
onAction("data-pet-open-chat", () => { openPetChat(); });
onAction("data-pet-voice", el => { playSynthClip(el.dataset.petVoice || "cat"); });
onAction("data-friend-suggest", async el => { const res = await dispatch("friends/recommend", { id: el.dataset.friendSuggest }); if (res?.ok && res.ideas?.length) { toast(`${res.friend.name} (${res.style}): ${res.ideas[0]}`); render(); } });
onAction("data-mentor-suggest", async () => { const res = await dispatch("mentor/recommend"); if (res?.ok && res.suggestion) { toast(`Coach (${res.tone}): ${res.suggestion}`); } });
onAction("data-friend-select", async el => { const res = await dispatch("friends/select", { id: el.dataset.friendSelect }); if (res?.ok) { render(); } });
onAction("data-pet-type", async el => { const res = await dispatch("garden/setPet", { type: el.dataset.petType }); if (res?.ok) { render(); } });
onAction("data-pet-unlock", async el => {
    const res = await dispatch("garden/unlockPet", { type: el.dataset.petUnlock });
    if (res?.ok) {
        toast(`${res.pet.name} joined your garden!`);
        render();
    } else if (res?.error) {
        toast(res.error, null, { tone: "info" });
    }
});
