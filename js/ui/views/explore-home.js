import { state, ui } from "#domain/state.js";
import { contextualPetLine, getPetState } from "#domain/pets.js";
import { computeEcologySnapshot } from "#domain/garden-ecology.js";
import { estimatePersonalState } from "#domain/intelligence/state-estimator.js";
import { TODAY } from "#domain/time-math.js";
import { COSMETIC_CATALOG, normalizeInventory } from "#domain/cosmetics.js";
import { FRIEND_STYLE_TIPS } from "#domain/dialogue/friend-dialogue.js";
import { dispatch } from "#application/dispatcher.js";
import { openFriendChat, openPetChat } from "#ui/chat.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { gardenCard, welcomeReturnCard } from "./home-cards.js";
import { cosmeticsCard } from "./cosmetics-card.js";

/* explore-home.js: the "Welcome home" room reached from Home's Explore button
   (garden, pet care, friend companion, and optional cosmetic decor). */
function explorePetSection(pet, petBondPoints, outfitBadge, ambient = null) {
    const shownLine = ambient?.line || pet.line || `${pet.name} is ${pet.mood}.`;
    return html`
        <div class="pet-card">
            <span class="friend-avatar">${pet.emoji || "🐾"}${outfitBadge}</span>
            <div>
                <b>${pet.name} the ${pet.type}</b>
                <span class="los-badge">${pet.bond}</span>
                <span class="los-badge">All pets: ${petBondPoints}</span>
                <p class="muted">${shownLine}</p>
            </div>
            <button type="button" class="nb" data-pet-open-chat>Chat</button>
            <button type="button" class="nb" data-pet-care="feed">Feed</button>
            <button type="button" class="nb" data-pet-care="play">Play</button>
            <button type="button" class="nb" data-pet-care="rest">Rest</button>
        </div>
        <div class="pet-roster">
            ${["cat", "dog", "snake", "bird"].map(type => html`<button type="button" class="nb${pet.type === type ? " on" : ""}" data-pet-type="${type}">Choose ${type}</button>`)}
        </div>`;
}

function exploreFriendSection(friend) {
    if (!friend) { return ""; }
    return html`<div class="friend-card"><span class="friend-avatar">${friend.emoji}</span>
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
        ${(state.friends || []).map(entry => html`<button type="button" class="nb${entry.id === friend.id ? " on" : ""}" data-friend-select="${entry.id}">${entry.emoji} ${entry.name}</button>`)}</div>`;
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
        <section class="los-card explore-room" aria-label="Explore your home">
            <h3>Your spaces</h3>
            <div class="row wrap">
                <button type="button" class="btn" data-view="palace">🧠 Visit Memory Palace</button>
                <button type="button" class="btn" data-view="guide">💬 Talk with Coach</button>
                <button type="button" class="nb" data-mentor-suggest>Coach suggestion</button>
            </div>
            ${explorePetSection(pet, petBondPoints, outfitBadge, ambientPet)}
            ${exploreFriendSection(friend)}
            ${cosmeticsCard(equippedLabels)}
            <p class="muted">Look around, talk, remember, or rest. Your progress stays safe while you are away.</p>
        </section>
    </div>`;
}

onAction("data-explore-close", () => { ui.exploreHome = false; render(); });
onAction("data-friend-greet", async el => { const res = await dispatch("friends/greet", { id: el.dataset.friendGreet }); if (res?.ok) { render(); } });
onAction("data-friend-open-chat", el => { openFriendChat(el.dataset.friendOpenChat); });
onAction("data-pet-open-chat", () => { openPetChat(); });
onAction("data-friend-suggest", async el => { const res = await dispatch("friends/recommend", { id: el.dataset.friendSuggest }); if (res?.ok && res.ideas?.length) { toast(`${res.friend.name} (${res.style}): ${res.ideas[0]}`); } });
onAction("data-mentor-suggest", async () => { const res = await dispatch("mentor/recommend"); if (res?.ok && res.suggestion) { toast(`Coach (${res.tone}): ${res.suggestion}`); } });
onAction("data-friend-select", async el => { const res = await dispatch("friends/select", { id: el.dataset.friendSelect }); if (res?.ok) { render(); } });
onAction("data-pet-type", async el => { const res = await dispatch("garden/setPet", { type: el.dataset.petType }); if (res?.ok) { render(); } });
