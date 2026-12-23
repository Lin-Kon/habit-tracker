import { state } from "#domain/state.js";
import { safeColor } from "#domain/habits.js";
import { coachContextSnapshot } from "#domain/coach.js";
import { normalizeMentorState } from "#domain/mentor-engine.js";
import { recommendTechniques } from "#domain/techniques.js";

import { getAI } from "#application/ports.js";
import { dispatch } from "#application/dispatcher.js";
import { FRIEND_STYLE_TIPS } from "#domain/dialogue/friend-dialogue.js";
import { getPetState, PET_PROFILES } from "#domain/pets.js";
import { offlineCoachReply } from "#domain/coach-offline.js";

import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { mentor } from "./mentor.js";

/* coach-chat.js: modern unified chat dialog for AI Coach (streaming) and authored Friends (local, offline-first). */

const STARTERS = [
    "Plan my remaining day",
    "Which habit needs focus?",
    "I'm low on energy today",
    "Suggest a focus technique",
    "Review my streaks"
];

const FRIEND_STARTERS = [
    "I want a quiet evening",
    "I learned something interesting today",
    "Tell me something light",
    "How is the garden doing?"
];

const PET_ACTIONS = [
    ["pet", "🤍 Pet"],
    ["feed", "🍪 Feed"],
    ["play", "🎾 Play"],
    ["rest", "💤 Rest"],
];

const chat = {
    open: false,
    online: null,
    streaming: false,
    abort: null,
    models: [],
    target: { kind: "coach", id: null }, // { kind: "coach" } | { kind: "friend", id } | { kind: "pet" }
    history: [] // Coach session history: { role: "user" | "assistant", content: string }
};

let dlgEl = null;

function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
}

function formatReply(text) {
    const safe = esc(text);
    return safe
        .split(/\n{2,}/)
        .map(block => {
            const lines = block.split("\n");
            const isList = lines.every(l => /^\s*[-*•]\s+/.test(l));
            const inline = s => s
                .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
                .replace(/`([^`]+)`/g, "<code>$1</code>");
            if (isList) {
                return `<ul>${lines.map(l => `<li>${inline(l.replace(/^\s*[-*•]\s+/, ""))}</li>`).join("")}</ul>`;
            }
            return `<p>${lines.map(inline).join("<br>")}</p>`;
        })
        .join("");
}

function ensureDialog() {
    if (dlgEl) { return dlgEl; }
    dlgEl = document.createElement("dialog");
    dlgEl.className = "cchat-dlg";
    dlgEl.setAttribute("aria-labelledby", "cchatTitle");
    dlgEl.addEventListener("click", e => {
        if (e.target === dlgEl) { closeChat(); }
    });
    dlgEl.addEventListener("close", () => {
        chat.open = false;
        clearPetIdleTimer();
        if (chat.abort) {
            chat.abort.abort();
            chat.abort = null;
        }
        chat.streaming = false;
    });
    document.body.appendChild(dlgEl);
    return dlgEl;
}

const formatModelName = id => String(id || "").split(/[/\\]/).pop().replace(/\.gguf$/i, "");

function isLocalEndpoint(url) {
    if (!url) { return false; }
    try {
        const { hostname } = new URL(url, window.location.href);
        return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname.endsWith(".local");
    } catch {
        return false;
    }
}

function isLocalMode() {
    return String(getAI().getAIMode() || "").toLowerCase() === "local" && isLocalEndpoint(getAI().getAIBaseUrl());
}

function getPrivacyNote() {
    const mode = String(getAI().getAIMode() || "").toLowerCase();
    if (isLocalMode()) {
        return "Grounded in your habits, streaks, and today’s plan. Runs locally on your configured local server.";
    }
    if (mode === "byok" || mode === "google") {
        return "Grounded in your habits, streaks, and today’s plan. Prompts and habit context are sent to Google.";
    }
    if (mode === "proxy") {
        return "Grounded in your habits, streaks, and today’s plan. Prompts and habit context are sent to your configured proxy.";
    }
    return "Grounded in your habits, streaks, and today’s plan. Prompts and habit context are sent to your configured AI provider.";
}

function getOfflineMessage() {
    const mode = String(getAI().getAIMode() || "").toLowerCase();
    if (isLocalMode()) {
        return "Local AI is offline. Start your local AI server and try again.";
    }
    if (mode === "proxy" && !getAI().hasProxyUrl()) {
        return "No cloud proxy URL is configured yet. Add one in AI settings or switch to Google or Local mode.";
    }
    return "Configured AI provider is unreachable. Check your AI settings and try again.";
}

function renderModelControl() {
    if (!getAI().getShowModelInChat() || !chat.online || !chat.models.length) { return ""; }
    if (chat.models.length === 1) {
        const id = chat.models[0];
        return `<span class="cchat-model-name" title="${esc(getAI().describeModel(id))}">${esc(formatModelName(id))}</span>`;
    }
    return `<select class="cchat-model" id="cchatModel" aria-label="AI model"${chat.streaming ? " disabled" : ""}>${chat.models.map(id => {
        const label = formatModelName(id);
        const tag = getAI().describeModel(id);
        return `<option value="${esc(id)}"${id === getAI().getSelectedModel() ? " selected" : ""}>${esc(label)} (${esc(tag)})</option>`;
    }).join("")}</select>`;
}

function activeFriend() {
    if (chat.target.kind !== "friend") { return null; }
    const list = state.friends || [];
    return list.find(f => f && f.id === chat.target.id) || list[0] || null;
}

function renderTabs() {
    const m = mentor();
    const friends = state.friends || [];
    const pet = getPetState(state.garden);
    const coachActive = chat.target.kind === "coach";
    const petActive = chat.target.kind === "pet";
    const tabs = [
        `<button type="button" class="cchat-tab${coachActive ? " on" : ""}" data-cc-tab="coach" aria-pressed="${coachActive ? "true" : "false"}">${esc(m.emoji)} Coach</button>`,
        `<button type="button" class="cchat-tab${petActive ? " on" : ""}" data-cc-tab="pet" aria-pressed="${petActive ? "true" : "false"}">${esc(pet.emoji)} ${esc(pet.name)}</button>`,
        ...friends.map(f => {
            const on = chat.target.kind === "friend" && chat.target.id === f.id;
            return `<button type="button" class="cchat-tab${on ? " on" : ""}" data-cc-tab="friend" data-cc-fid="${esc(f.id)}" aria-pressed="${on ? "true" : "false"}">${esc(f.emoji)} ${esc(f.name)}</button>`;
        })
    ];
    return `<nav class="cchat-tabs" aria-label="Switch chat companion">${tabs.join("")}</nav>`;
}

let petIdleTimer = null;

function clearPetIdleTimer() {
    if (petIdleTimer) {
        clearTimeout(petIdleTimer);
        petIdleTimer = null;
    }
}

function triggerProactivePetPing(minCooldownMs = 60_000) {
    if (!chat.open || chat.target.kind !== "pet") { return; }
    if (state.focusMode?.active) { return; } // Respect Focus Mode quiet hours

    const pet = getPetState(state.garden);
    const latest = Array.isArray(pet.history) ? pet.history[0] : null;
    const lastMs = latest?.at ? Date.parse(latest.at) : 0;
    if (Number.isFinite(lastMs) && Date.now() - lastMs < minCooldownMs) { return; }

    const res = dispatch("garden/petProactive");
    if (res?.ok) {
        updatePetChatInPlace();
        render();
    }
}

function schedulePetIdlePing() {
    clearPetIdleTimer();
    if (!chat.open || chat.target.kind !== "pet" || state.focusMode?.active) { return; }
    petIdleTimer = setTimeout(() => {
        triggerProactivePetPing(20_000);
    }, 25_000);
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

function updatePetChatInPlace() {
    const log = dlgEl?.querySelector("#cchatLog");
    if (!log) {
        renderDialog();
        return;
    }
    const pet = getPetState(state.garden);
    const petMood = esc(pet.mood || "resting");
    const petType = esc(pet.type || "cat");
    const petEmoji = esc(pet.emoji || "🐾");
    const petBondPoints = Math.max(0, Number(state.garden?.petBondPoints || 0));

    // 1. Update header pill & top stage without destroying #cchatLog scroll position
    const pill = dlgEl.querySelector(".cchat-pill");
    if (pill) { pill.innerHTML = `<i></i>${esc(`${pet.bond} · Offline-ready`)}`; }

    const stage = log.querySelector(".cchat-pet-stage");
    if (stage) {
        stage.className = `cchat-pet-stage mood-${petMood}`;
        stage.dataset.petMood = petMood;
        stage.setAttribute("aria-label", `${pet.name} the ${petType} is ${petMood}`);
        const fig = stage.querySelector(".cchat-pet-figure");
        if (fig) { fig.innerHTML = petSvgImg(petType, petMood, petEmoji, 56); }
        const span = stage.querySelector(".cchat-pet-meta span");
        if (span) { span.textContent = `${petMood} · ${pet.bond} · All pets: ${petBondPoints}`; }
    }

    // 2. Append only the newest user + pet bubbles so existing scroll & SVGs stay intact
    const latest = Array.isArray(pet.history) ? pet.history[0] : null;
    if (latest) {
        const entryMood = esc(latest.mood || ACTION_MOOD[latest.action] || petMood);
        const frag = document.createElement("template");
        frag.innerHTML = `${latest.userLine ? `<div class="cchat-msg user"><div class="cchat-bubble"><p>${esc(latest.userLine)}</p></div></div>` : ""}<div class="cchat-msg ai">
            <span class="cchat-av" aria-hidden="true">${petEmoji}</span>
            <div class="cchat-bubble cchat-pet-reply">
                <div class="cchat-pet-reply-art">${petSvgImg(petType, entryMood, petEmoji, 76)}</div>
                <p class="note">${esc(latest.line)}</p>
            </div>
        </div>`;
        log.appendChild(frag.content);
    }

    // 3. Clear input & smoothly scroll to the new reply
    const inp = dlgEl.querySelector("#cchatInput");
    if (inp) {
        inp.value = "";
        inp.style.height = "auto";
    }
    requestAnimationFrame(() => {
        log.scrollTo({ top: log.scrollHeight, behavior: "smooth" });
    });
    schedulePetIdlePing();
}

const ACTION_MOOD = { feed: "content", play: "playful", pet: "petting", rest: "sleeping" };

function petSvgImg(petType, mood, petEmoji, size = 72) {
    const safeMood = esc(mood || "resting");
    const src = `assets/pets/${petType}/${safeMood}.svg`;
    return `<img class="cchat-pet-reply-svg" src="${src}" alt="" width="${size}" height="${size}" data-fallback="${petEmoji}" onerror="this.replaceWith(document.createTextNode(this.dataset.fallback))" />`;
}

function renderPetBody(pet) {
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
}

function renderDialog() {
    const dlg = ensureDialog();
    const m = mentor();
    const friend = activeFriend();
    const isFriend = Boolean(friend);
    const isPet = chat.target.kind === "pet";
    const pet = isPet ? getPetState(state.garden) : null;
    const activeName = isPet ? pet.name : (isFriend ? friend.name : m.name);
    const activeEmoji = isPet ? pet.emoji : (isFriend ? friend.emoji : m.emoji);
    const statusLabel = isPet
        ? `${pet.bond} · Offline-ready`
        : isFriend
            ? `${friend.style} · Offline-ready`
            : (chat.online === null ? "Checking..." : chat.online ? "Online · AI" : "Offline · Local backup");
    const statusClass = (isPet || isFriend) ? "on" : (chat.online === null ? "pending" : chat.online ? "on" : "pending");

    const friendMessages = isFriend
        ? (state.friendMessages || []).filter(msg => msg.friendId === friend.id)
        : [];
    const displayHistory = isFriend
        ? friendMessages.map(msg => ({ role: msg.from === "user" ? "user" : "assistant", content: msg.text }))
        : chat.history;

    const bodyHtml = isPet
        ? renderPetBody(pet)
        : displayHistory.length
            ? displayHistory.map((msg, i) => {
                const isUser = msg.role === "user";
                const isLastStreaming = !isFriend && !isUser && chat.streaming && i === displayHistory.length - 1;
                return `<div class="cchat-msg ${isUser ? "user" : "ai"}${isLastStreaming ? " streaming" : ""}">
                ${isUser ? "" : `<span class="cchat-av" aria-hidden="true">${esc(activeEmoji)}</span>`}
                <div class="cchat-bubble">
                    ${isUser ? `<p>${esc(msg.content)}</p>` : (msg.content ? formatReply(msg.content) : `<span class="cchat-dots" aria-label="Thinking"><i></i><i></i><i></i></span>`)}
                    ${!isUser && !isLastStreaming && msg.content ? `<button type="button" class="cchat-copy" data-cc-copy="${i}" title="Copy reply">Copy</button>` : ""}
                </div>
            </div>`;
            }).join("")
            // Empty-state hero copy
            : `<div class="cchat-empty">
            <div class="cchat-hero" style="--m:${safeColor(m.color)}">
                <span class="cchat-hero-av" aria-hidden="true">${esc(activeEmoji)}</span>
                <div>
                    <b>${isFriend ? `Chat with ${esc(friend.name)}` : `Ask ${esc(m.name)}`}</b>
                    <p>${isFriend ? esc(FRIEND_STYLE_TIPS[friend.style] || friend.line || "No agenda. Say whatever feels natural.") : esc(getPrivacyNote())}</p>
                </div>
            </div>
            <div class="cchat-chips">
                ${(isFriend ? FRIEND_STARTERS : STARTERS).map(q => `<button type="button" class="cchat-chip" data-cc-prompt="${esc(q)}">${esc(q)}</button>`).join("")}
            </div>
        </div>`;

    dlg.innerHTML = `
        <div class="cchat-shell">
            <header class="cchat-hd" style="--m:${safeColor(m.color)}">
                <div class="cchat-hd-top">
                    <div class="cchat-id">
                        <span class="cchat-hd-av" aria-hidden="true">${esc(activeEmoji)}</span>
                        <div class="cchat-id-text">
                            <h2 id="cchatTitle">${esc(activeName)}</h2>
                            <span class="cchat-pill ${statusClass}"><i></i>${esc(statusLabel)}</span>
                        </div>
                    </div>
                    <div class="cchat-hd-acts">
                        ${isPet ? "" : (isFriend ? `<button type="button" class="cchat-iconbtn" data-cc-suggest="${esc(friend.id)}">Idea</button>` : renderModelControl())}
                        ${!isPet && !isFriend && chat.history.length ? `<button type="button" class="cchat-iconbtn" data-cc-clear="1" title="Clear chat"${chat.streaming ? " disabled" : ""}>Clear</button>` : ""}
                        <button type="button" class="cchat-iconbtn cchat-close" data-cc-close="1" aria-label="Close chat">✕</button>
                    </div>
                </div>
                ${renderTabs()}
            </header>
            <div class="cchat-log" id="cchatLog">${bodyHtml}</div>
                ${isPet ? `<div class="cchat-pet-bar" role="group" aria-label="Pet actions">
                    ${PET_ACTIONS.map(([act, label]) => `<button type="button" class="cchat-chip" data-cc-pet-care="${act}">${label}</button>`).join("")}
            </div>` : ""}
            <form class="cchat-foot" id="cchatForm">
                <textarea id="cchatInput" rows="1" placeholder="${isPet ? `Say something gentle to ${esc(pet.name)}...` : (!isFriend && chat.online === false ? `Ask ${esc(m.name)} (offline backup)...` : `Message ${esc(activeName)}...`)}"${!isPet && !isFriend && chat.streaming ? " disabled" : ""}></textarea>
                ${!isPet && !isFriend && chat.streaming
            ? `<button type="button" class="cchat-send stop" data-cc-stop="1">Stop</button>`
            : `<button type="submit" class="cchat-send">${isPet ? "Pet" : "Send"}</button>`}
            </form>
        </div>`;

    const log = dlg.querySelector("#cchatLog");
    if (log) { log.scrollTop = log.scrollHeight; }

    const form = dlg.querySelector("#cchatForm");
    const inp = dlg.querySelector("#cchatInput");
    if (form && inp) {
        inp.addEventListener("input", () => {
            inp.style.height = "auto";
            inp.style.height = Math.min(120, inp.scrollHeight) + "px";
        });
        inp.addEventListener("keydown", e => {
            if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                form.requestSubmit();
            }
        });
        form.addEventListener("submit", e => {
            e.preventDefault();
            sendPrompt(inp.value);
        });
        const isTouch = typeof window !== "undefined" && window.matchMedia?.("(max-width: 600px)").matches;
        if (!chat.streaming && !isTouch) { inp.focus(); }
    }

    const modelSel = dlg.querySelector("#cchatModel");
    if (modelSel) {
        modelSel.addEventListener("change", () => getAI().setSelectedModel(modelSel.value));
    }
    dlg.querySelectorAll("[data-cc-tab]").forEach(b => b.addEventListener("click", () => {
        if (chat.streaming) { return; }
        if (b.dataset.ccTab === "friend" && b.dataset.ccFid) {
            chat.target = { kind: "friend", id: b.dataset.ccFid };
            dispatch("friends/select", { id: b.dataset.ccFid });
        } else if (b.dataset.ccTab === "pet") {
            chat.target = { kind: "pet", id: null };
            renderDialog();
            triggerProactivePetPing(60_000);
            schedulePetIdlePing();
            return;
        } else {
            chat.target = { kind: "coach", id: null };
        }
        renderDialog();
    }));
    dlg.querySelectorAll("[data-cc-pet-care]").forEach(b => b.addEventListener("click", () => {
        const res = dispatch("garden/petCare", { action: b.dataset.ccPetCare });
        if (res?.ok) {
            updatePetChatInPlace();
            render();
        }
    }));
    dlg.querySelectorAll("[data-cc-suggest]").forEach(b => b.addEventListener("click", () => {
        const res = dispatch("friends/recommend", { id: b.dataset.ccSuggest });
        if (res?.ok && res.ideas?.length) {
            toast(`${res.friend.name} (${res.style}): ${res.ideas[0]}`);
        }
    }));
    dlg.querySelectorAll("[data-cc-close]").forEach(b => b.addEventListener("click", closeChat));
    dlg.querySelectorAll("[data-cc-clear]").forEach(b => b.addEventListener("click", () => {
        chat.history = [];
        renderDialog();
    }));
    dlg.querySelectorAll("[data-cc-stop]").forEach(b => b.addEventListener("click", () => {
        chat.abort?.abort();
    }));
    dlg.querySelectorAll("[data-cc-prompt]").forEach(b => b.addEventListener("click", () => {
        sendPrompt(b.dataset.ccPrompt);
    }));
    dlg.querySelectorAll("[data-cc-copy]").forEach(b => b.addEventListener("click", () => {
        const idx = Number(b.dataset.ccCopy);
        const text = displayHistory[idx]?.content || "";
        navigator.clipboard?.writeText(text).then(() => toast("Copied reply."));
    }));
}

function updateStreamingBubble(text) {
    const log = dlgEl?.querySelector("#cchatLog");
    const last = log?.querySelector(".cchat-msg.ai.streaming .cchat-bubble");
    if (!last) { return; }
    last.innerHTML = formatReply(text);
    log.scrollTop = log.scrollHeight;
}

async function sendPrompt(raw) {
    const prompt = String(raw || "").trim();
    if (chat.target.kind === "pet") {
        const action = /(feed|snack|treat|food|eat)/.test(prompt.toLowerCase()) ? "feed"
            : /(play|ball|toy|run|fun)/.test(prompt.toLowerCase()) ? "play"
                : /(sleep|nap|rest|quiet|tired)/.test(prompt.toLowerCase()) ? "rest" : "pet";
        const res = dispatch("garden/petCare", { action, userLine: prompt });
        if (res?.ok) {
            updatePetChatInPlace();
            render();
        }
        return;
    }
    if (!prompt || chat.streaming) { return; }

    const friend = activeFriend();
    if (friend) {
        const res = dispatch("friends/chat", { id: friend.id, text: prompt });
        if (res?.ok) {
            renderDialog();
            render();
        }
        return;
    }

    chat.history.push({ role: "user", content: prompt });
    const ms = normalizeMentorState(state.mentorState || {});
    if (chat.online === false) {
        const reply = offlineCoachReply(prompt, {
            tone: ms.tone,
            habits: state.habits,
            tasks: state.tasks,
            knowledgeBank: state.knowledgeBank,
            garden: state.garden,
        });
        chat.history.push({ role: "assistant", content: reply });
        renderDialog();
        return;
    }
    chat.history.push({ role: "assistant", content: "" });
    chat.streaming = true;
    chat.abort = new AbortController();
    renderDialog();
    const toneGuide = ms.tone === "dark_humor"
        ? "Use witty, light-hearted dark humor while staying genuinely helpful and kind."
        : ms.tone === "strict"
            ? "Use a direct, firm, no-excuses tone."
            : ms.tone === "neutral"
                ? "Use a calm, concise, objective tone."
                : "Use a supportive, compassionate tone.";
    const recs = recommendTechniques({ struggle: prompt, limit: 2 });
    const techHint = recs.length
        ? `Relevant techniques you can suggest if helpful: ${recs.map(t => `${t.name} (${t.summary})`).join("; ")}.`
        : "";
    const systemPrompt = [
        `You are a concise personal habit coach inside a Life OS app. ${toneGuide}`,
        `Honesty calibration: ${Math.round(ms.honesty * 100)}% (higher = more candid, lower = gentler framing).`,
        coachContextSnapshot(),
        techHint,
        "Keep replies practical, specific to the user's habits above, and under 120 words unless asked for detail."
    ].filter(Boolean).join(" ");

    const windowHistory = chat.history.slice(-7, -1).map(m => ({ role: m.role, content: m.content }));
    const messages = [{ role: "system", content: systemPrompt }, ...windowHistory];

    try {
        const started = Date.now();
        let gotToken = false;
        const thinkTimer = setInterval(() => {
            if (gotToken || !chat.streaming) { return; }
            const sec = Math.floor((Date.now() - started) / 1000);
            if (sec >= 2) {
                const last = dlgEl?.querySelector(".cchat-msg.ai.streaming .cchat-bubble");
                if (last) { last.innerHTML = `<span class="cchat-dots" aria-label="Thinking"><i></i><i></i><i></i></span> <span class="note">Thinking (${sec}s)…</span>`; }
            }
        }, 1000);

        const reply = await getAI().streamCoachChat(messages, {
            signal: chat.abort.signal,
            onToken: (_delta, full) => {
                gotToken = true;
                clearInterval(thinkTimer);
                chat.history[chat.history.length - 1].content = full;
                updateStreamingBubble(full);
            }
        });
        clearInterval(thinkTimer);
        chat.online = true;
        chat.history[chat.history.length - 1].content = reply || "I didn't get a response. Try asking again.";
    } catch (err) {
        if (err?.name === "AbortError") {
            const cur = chat.history[chat.history.length - 1].content;
            if (!cur) { chat.history.pop(); }
        } else {
            chat.online = false;
            chat.models = [];
            chat.history[chat.history.length - 1].content = offlineCoachReply(prompt, {
                tone: ms.tone,
                habits: state.habits,
                tasks: state.tasks,
                knowledgeBank: state.knowledgeBank,
                garden: state.garden,
            });
        }
    } finally {
        chat.streaming = false;
        chat.abort = null;
        renderDialog();
    }
}

export async function openCoachChat() {
    chat.target = { kind: "coach", id: null };
    const dlg = ensureDialog();
    chat.open = true;
    chat.online = null;
    renderDialog();
    if (!dlg.open) { dlg.showModal(); }
    chat.online = await getAI().checkLocalAI();

    // Model discovery inside openCoachChat()
    if (chat.online && String(getAI().getAIMode() || "").toLowerCase() === "local") {
        chat.models = await getAI().getAvailableModels();
        if (chat.models.length && !chat.models.includes(getAI().getSelectedModel())) { getAI().setSelectedModel(chat.models[0]); }
    } else {
        chat.models = [];
    }
    if (chat.open && !chat.streaming) { renderDialog(); }
}

export function openFriendChat(friendId) {
    const friend = (state.friends || []).find(f => f && f.id === friendId) || (state.friends || [])[0];
    if (!friend) { return; }
    chat.target = { kind: "friend", id: friend.id };
    dispatch("friends/select", { id: friend.id });
    const dlg = ensureDialog();
    chat.open = true;
    renderDialog();
    if (!dlg.open) { dlg.showModal(); }
}

export function openPetChat() {
    chat.target = { kind: "pet", id: null };
    const dlg = ensureDialog();
    chat.open = true;
    renderDialog();
    if (!dlg.open) { dlg.showModal(); }
    triggerProactivePetPing(60_000);
    schedulePetIdlePing();
}

export function closeChat() {
    if (dlgEl?.open) { dlgEl.close(); }
}

onAction("data-coach-chat", () => {
    openCoachChat();
});
