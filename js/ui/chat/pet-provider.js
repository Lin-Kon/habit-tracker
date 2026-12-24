import { state } from "#domain/state.js";
import { getPetState, PET_PROFILES } from "#domain/pets.js";
import { dispatch } from "#application/dispatcher.js";
import { mentor } from "../mentor.js";
import { esc, registerChatProvider } from "./registry.js";

/* pet-provider.js: garden pet chat provider with interactive mood stage and proactive pings. */
const PET_ACTIONS = [
    ["pet", "🤍 Pet"],
    ["feed", "🍪 Feed"],
    ["play", "🎾 Play"],
    ["rest", "💤 Rest"],
];
const ACTION_MOOD = { feed: "content", play: "playful", pet: "petting", rest: "sleeping" };
let petIdleTimer = null;

function clearPetIdleTimer() {
    if (petIdleTimer) {
        clearTimeout(petIdleTimer);
        petIdleTimer = null;
    }
}

function petSvgImg(petType, mood, petEmoji, size = 72) {
    const safeType = esc(petType || "cat");
    const safeMood = esc(mood || "resting");
    const safeSize = Number(size) || 72;
    const src = `assets/pets/${safeType}/${safeMood}.svg`;
    return `<img class="cchat-pet-reply-svg" src="${src}" alt="" width="${safeSize}" height="${safeSize}" data-fallback="${petEmoji}" onerror="this.replaceWith(document.createTextNode(this.dataset.fallback))" />`;
}

function renderPetMomentsHtml(pet) {
    const petMood = esc(pet.mood || "resting");
    const petType = esc(pet.type || "cat");
    const petEmoji = esc(pet.emoji || "🐾");
    const history = Array.isArray(pet.history) ? pet.history.slice().reverse() : [];
    const introText = PET_PROFILES[petType]?.intro || pet.line || `${pet.name} is ${petMood}.`;

    const introHtml = `<div class="cchat-msg ai">
        <span class="cchat-av" aria-hidden="true">${petEmoji}</span>
        <div class="cchat-bubble cchat-pet-reply">
            <div class="cchat-pet-reply-art">${petSvgImg(petType, "resting", petEmoji, 76)}</div>
            <p class="note">${esc(introText)}</p>
        </div>
    </div>`;

    const momentsHtml = history.map(entry => {
        const entryMood = esc(entry.mood || ACTION_MOOD[entry.action] || petMood);
        const userBubble = entry.userLine
            ? `<div class="cchat-msg user"><div class="cchat-bubble"><p>${esc(entry.userLine)}</p></div></div>`
            : "";
        const petBubble = `<div class="cchat-msg ai">
            <span class="cchat-av" aria-hidden="true">${petEmoji}</span>
            <div class="cchat-bubble cchat-pet-reply">
                <div class="cchat-pet-reply-art">${petSvgImg(petType, entryMood, petEmoji, 76)}</div>
                <p class="note">${esc(entry.line)}</p>
            </div>
        </div>`;
        return `${userBubble}${petBubble}`;
    }).join("");

    return `${introHtml}${momentsHtml}`;
}

function updatePetChatInPlace(ctx) {
    const dlg = ctx.getDialog();
    const log = dlg?.querySelector("#cchatLog");
    if (!log) {
        ctx.renderDialog();
        return;
    }
    const pet = getPetState(state.garden);
    const petMood = esc(pet.mood || "resting");
    const petType = esc(pet.type || "cat");
    const petEmoji = esc(pet.emoji || "🐾");
    const petBondPoints = Math.max(0, Number(state.garden?.petBondPoints || 0));

    const pill = dlg.querySelector(".cchat-pill");
    if (pill) { pill.innerHTML = `<i></i>${esc(`${pet.bond} · Offline-ready`)}`; }

    const stage = log.querySelector(".cchat-pet-stage");
    if (stage) {
        stage.className = `cchat-pet-stage mood-${petMood}`;
        stage.dataset.petMood = petMood;
        stage.setAttribute("aria-label", `${pet.name} the ${petType} is ${petMood}`);
        const fig = stage.querySelector(".cchat-pet-figure");
        // html-safe: petType, petMood, and petEmoji are escaped via esc()
        if (fig) { fig.innerHTML = petSvgImg(petType, petMood, petEmoji, 56); }
        const span = stage.querySelector(".cchat-pet-meta span");
        if (span) { span.textContent = `${petMood} · ${pet.bond} · All pets: ${petBondPoints}`; }
    }

    const latest = Array.isArray(pet.history) ? pet.history[0] : null;
    if (latest) {
        const entryMood = esc(latest.mood || ACTION_MOOD[latest.action] || petMood);
        const frag = document.createElement("template");
        // html-safe: all interpolated fields are escaped via esc()
        frag.innerHTML = `${latest.userLine ? `<div class="cchat-msg user"><div class="cchat-bubble"><p>${esc(latest.userLine)}</p></div></div>` : ""}<div class="cchat-msg ai">
            <span class="cchat-av" aria-hidden="true">${petEmoji}</span>
            <div class="cchat-bubble cchat-pet-reply">
                <div class="cchat-pet-reply-art">${petSvgImg(petType, entryMood, petEmoji, 76)}</div>
                <p class="note">${esc(latest.line)}</p>
            </div>
        </div>`;
        log.appendChild(frag.content);
    }

    const inp = dlg.querySelector("#cchatInput");
    if (inp) {
        inp.value = "";
        inp.style.height = "auto";
    }
    requestAnimationFrame(() => {
        log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
    });
    schedulePetIdlePing(ctx);
}

function triggerProactivePetPing(ctx, minCooldownMs = 60_000) {
    if (!ctx.open || ctx.target.kind !== "pet") { return; }
    if (state.focusMode?.active) { return; }
    const pet = getPetState(state.garden);
    const latest = Array.isArray(pet.history) ? pet.history[0] : null;
    const lastMs = latest?.at ? Date.parse(latest.at) : 0;
    if (Number.isFinite(lastMs) && Date.now() - lastMs < minCooldownMs) { return; }
    const res = dispatch("garden/petProactive");
    if (res?.ok) {
        updatePetChatInPlace(ctx);
        ctx.redrawApp();
    }
}

function schedulePetIdlePing(ctx) {
    clearPetIdleTimer();
    if (!ctx.open || ctx.target.kind !== "pet" || state.focusMode?.active) { return; }
    petIdleTimer = setTimeout(() => {
        triggerProactivePetPing(ctx, 20_000);
    }, 25_000);
}

registerChatProvider({
    kind: "pet",
    capabilities: { streaming: false, clear: false, copy: false },
    listTargets() {
        const pet = getPetState(state.garden);
        return [{ kind: "pet", id: null, name: pet.name, emoji: pet.emoji, color: mentor().color }];
    },
    resolve() {
        const pet = getPetState(state.garden);
        return { kind: "pet", id: null, name: pet.name, emoji: pet.emoji, color: mentor().color, meta: pet };
    },
    getStatus: target => ({ label: `${target.meta.bond} · Offline-ready`, state: "on" }),
    getStarters: () => [],
    getEmptyCopy: () => ({ title: "", subtitle: "" }),
    getHistory: () => [],
    getPlaceholder: target => `Say something gentle to ${target.name}...`,
    getSendLabel: () => "Pet",
    renderCustomBody(target) {
        const pet = target.meta;
        const petMood = esc(pet.mood || "resting");
        const petType = esc(pet.type || "cat");
        const petEmoji = esc(pet.emoji || "🐾");
        const petBondPoints = Math.max(0, Number(state.garden?.petBondPoints || 0));
        const stageHtml = `<div class="cchat-pet-stage mood-${petMood}" data-pet-type="${petType}" data-pet-mood="${petMood}" role="img" aria-label="${esc(pet.name)} the ${petType} is ${petMood}">
            <span class="cchat-pet-figure" aria-hidden="true">${petSvgImg(petType, petMood, petEmoji, 56)}</span>
            <div class="cchat-pet-meta">
                <b>${esc(pet.name)} the ${petType}</b>
                <span>${petMood} · ${esc(pet.bond)} · All pets: ${petBondPoints}</span>
            </div>
        </div>`;
        return `${stageHtml}${renderPetMomentsHtml(pet)}`;
    },
    renderActionBar() {
        return `<div class="cchat-pet-bar" role="group" aria-label="Pet actions">
            ${PET_ACTIONS.map(([act, label]) => `<button type="button" class="cchat-chip" data-cc-pet-care="${act}">${label}</button>`).join("")}
        </div>`;
    },
    bindEvents(dlg, _target, ctx) {
        dlg.querySelectorAll("[data-cc-pet-care]").forEach(b => b.addEventListener("click", () => {
            const res = dispatch("garden/petCare", { action: b.dataset.ccPetCare });
            if (res?.ok) {
                updatePetChatInPlace(ctx);
                ctx.redrawApp();
            }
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
            updatePetChatInPlace(ctx);
            ctx.redrawApp();
        }
    }
});
