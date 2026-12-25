import { state } from "#domain/state.js";
import { getPetState, PET_PROFILES } from "#domain/pets.js";
import { dispatch } from "#application/dispatcher.js";
import { esc, playSynthClip, registerChatProvider } from "./registry.js";

/* pet-provider.js: garden pet chat provider using the unified message stream, timestamps,
   copy, grouping, and direct audio-only voice clips. */
const PET_ACTIONS = [
    ["pet", "🤍 Pet"],
    ["feed", "🍪 Feed"],
    ["play", "🎾 Play"],
    ["rest", "💤 Rest"],
];
const ACTION_MOOD = { feed: "content", play: "playful", pet: "petting", rest: "sleeping" };
const petVoiceNotes = [];
let petIdleTimer = null;

function clearPetIdleTimer() {
    if (petIdleTimer) {
        clearTimeout(petIdleTimer);
        petIdleTimer = null;
    }
}

function petSvgImg(petType, mood, petEmoji, size = 64) {
    const safeType = esc(petType || "cat");
    const safeMood = esc(mood || "resting");
    const safeSize = Number(size) || 64;
    const src = `assets/pets/${safeType}/${safeMood}.svg`;
    return `<img class="cchat-pet-reply-svg" src="${src}" alt="" width="${safeSize}" height="${safeSize}" data-fallback="${petEmoji}" onerror="this.replaceWith(document.createTextNode(this.dataset.fallback))" />`;
}

function buildPetHistory(pet) {
    const petMood = pet.mood || "resting";
    const petType = pet.type || "cat";
    const petEmoji = esc(pet.emoji || "🐾");
    const raw = Array.isArray(pet.history) ? pet.history.slice().reverse() : [];
    const introText = PET_PROFILES[petType]?.intro || pet.line || `${pet.name} is ${petMood}.`;

    const messages = [{
        role: "assistant",
        content: introText,
        mediaHtml: petSvgImg(petType, "resting", petEmoji, 64),
        createdAt: null,
    }];

    for (const entry of raw) {
        const entryMood = entry.mood || ACTION_MOOD[entry.action] || petMood;
        if (entry.userLine) {
            messages.push({
                role: "user",
                content: entry.userLine,
                createdAt: entry.at || null,
            });
        }
        messages.push({
            role: "assistant",
            content: entry.line,
            mediaHtml: petSvgImg(petType, entryMood, petEmoji, 64),
            createdAt: entry.at || null,
        });
    }

    for (const note of petVoiceNotes) {
        messages.push(note);
    }

    return messages;
}

function triggerProactivePetPing(ctx, minCooldownMs = 60_000) {
    if (!ctx.open || ctx.view !== "thread" || ctx.target.kind !== "pet") { return; }
    if (state.focusMode?.active) { return; }
    const pet = getPetState(state.garden);
    const latest = Array.isArray(pet.history) ? pet.history[0] : null;
    const lastMs = latest?.at ? Date.parse(latest.at) : 0;
    if (Number.isFinite(lastMs) && Date.now() - lastMs < minCooldownMs) { return; }
    const res = dispatch("garden/petProactive");
    if (res?.ok) {
        ctx.renderDialog();
        ctx.redrawApp();
        schedulePetIdlePing(ctx);
    }
}

function schedulePetIdlePing(ctx) {
    clearPetIdleTimer();
    if (!ctx.open || ctx.view !== "thread" || ctx.target.kind !== "pet" || state.focusMode?.active) { return; }
    petIdleTimer = setTimeout(() => {
        triggerProactivePetPing(ctx, 20_000);
    }, 25_000);
}

registerChatProvider({
    kind: "pet",
    capabilities: { streaming: false, clear: false, copy: true },
    listTargets() {
        const pet = getPetState(state.garden);
        return [{ kind: "pet", id: null, name: pet.name, emoji: pet.emoji, color: "var(--emerald)" }];
    },
    resolve() {
        const pet = getPetState(state.garden);
        return { kind: "pet", id: null, name: pet.name, emoji: pet.emoji, color: "var(--emerald)", meta: pet };
    },
    getStatus: target => ({ label: `${target.meta.bond} · Offline-ready`, state: "on" }),
    getStarters: () => [],
    getEmptyCopy: target => ({
        title: `Say hello to ${target.name}`,
        subtitle: PET_PROFILES[target.meta.type]?.intro || "Offline garden companion."
    }),
    getHistory(target) {
        const pet = target?.meta || getPetState(state.garden);
        return buildPetHistory(pet);
    },
    getPlaceholder: target => `Say something gentle to ${target.name}...`,
    getSendLabel: () => "Pet",
    renderBanner(target) {
        const pet = target.meta || getPetState(state.garden);
        const petMood = esc(pet.mood || "resting");
        const petType = esc(pet.type || "cat");
        const petEmoji = esc(pet.emoji || "🐾");
        const petBondPoints = Math.max(0, Number(state.garden?.petBondPoints || 0));
        return `<div class="cchat-pet-stage mood-${petMood}" data-pet-type="${petType}" data-pet-mood="${petMood}" role="img" aria-label="${esc(pet.name)} the ${petType} is ${petMood}">
            <span class="cchat-pet-figure" aria-hidden="true">${petSvgImg(petType, petMood, petEmoji, 44)}</span>
            <div class="cchat-pet-meta">
                <b>${esc(pet.name)} the ${petType}</b>
                <span>${petMood} · ${esc(pet.bond)} · All pets: ${petBondPoints}</span>
            </div>
        </div>`;
    },
    renderActionBar() {
        return `<div class="cchat-pet-bar" role="group" aria-label="Pet actions">
            ${PET_ACTIONS.map(([act, label]) => `<button type="button" class="cchat-chip" data-cc-pet-care="${act}">${label}</button>`).join("")}
            <button type="button" class="cchat-chip" data-cc-pet-voice="1">🔊 Voice</button>
        </div>`;
    },
    bindEvents(dlg, target, ctx) {
        dlg.querySelectorAll("[data-cc-pet-care]").forEach(b => b.addEventListener("click", () => {
            const res = dispatch("garden/petCare", { action: b.dataset.ccPetCare });
            if (res?.ok) {
                ctx.renderDialog();
                ctx.redrawApp();
                schedulePetIdlePing(ctx);
            }
        }));
        dlg.querySelectorAll("[data-cc-pet-voice]").forEach(b => b.addEventListener("click", () => {
            const pet = target?.meta || getPetState(state.garden);
            const soundLabel = pet.type === "bird" || pet.type === "owl" ? "Chirp"
                : pet.type === "dog" || pet.type === "shiba" || pet.type === "fox" ? "Yip"
                    : "Purr";
            petVoiceNotes.push({
                role: "assistant",
                content: "",
                audio: {
                    label: `${pet.name}'s ${soundLabel}`,
                    durationSec: 1,
                    synthKind: pet.type || "cat",
                },
                createdAt: new Date().toISOString(),
            });
            playSynthClip(pet.type || "cat");
            ctx.renderDialog();
        }));
    },
    onSelect(_target, ctx) {
        triggerProactivePetPing(ctx, 60_000);
        schedulePetIdlePing(ctx);
    },
    onOpen(_target, ctx) {
        triggerProactivePetPing(ctx, 60_000);
        schedulePetIdlePing(ctx);
    },
    onClose: clearPetIdleTimer,
    send(_target, prompt, ctx) {
        const lower = prompt.toLowerCase();
        const action = /(feed|snack|treat|food|eat)/.test(lower) ? "feed"
            : /(play|ball|toy|run|fun)/.test(lower) ? "play"
                : /(sleep|nap|rest|quiet|tired)/.test(lower) ? "rest" : "pet";
        const res = dispatch("garden/petCare", { action, userLine: prompt });
        if (res?.ok) {
            ctx.renderDialog();
            ctx.redrawApp();
            schedulePetIdlePing(ctx);
        }
    }
});
