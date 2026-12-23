import { state } from "#domain/state.js";
import { safeColor } from "#domain/habits.js";
import { coachContextSnapshot } from "#domain/coach.js";
import { normalizeMentorState } from "#domain/mentor-engine.js";
import { recommendTechniques } from "#domain/techniques.js";
import { FRIEND_STYLE_TIPS } from "#domain/dialogue/friend-dialogue.js";
import { getPetState, PET_PROFILES } from "#domain/pets.js";
import { offlineCoachReply } from "#domain/coach-offline.js";

import { getAI } from "#application/ports.js";
import { dispatch } from "#application/dispatcher.js";

import { toast } from "#ui/kit/toast.js";
import { mentor } from "./mentor.js";

/* chat-providers.js: extensible provider registry for the standalone chat dialog (chat.js).
   Any chat participant type — AI coach, garden pet, authored friends, developer support,
   or future real people / circle partners — plugs in via registerChatProvider(provider)
   without adding branching to the dialog shell.

   Provider contract:
   - kind: string ("coach" | "pet" | "friend" | "support" | "person" | ...)
   - listTargets(): Array<{ kind, id, name, emoji, color? }>
   - resolve(id): { kind, id, name, emoji, color?, meta? } | null
   - getStatus(target, ctx): { label: string, state: "on" | "pending" | "off" }
   - getStarters(target): string[]
   - getEmptyCopy(target, ctx): { title: string, subtitle: string }
   - getHistory(target, ctx): Array<{ role: "user" | "assistant", content: string }>
   - getPlaceholder(target, ctx): string
   - getSendLabel(target): string
   - capabilities: { streaming?, clear?, copy? }
   - send(target, text, ctx): Promise<void> | void
   - renderHeaderActions?(target, ctx): string
   - renderCustomBody?(target, ctx): string
   - renderActionBar?(target, ctx): string
   - onSelect?(target, ctx): void
   - onClose?(): void
   - onClear?(target, ctx): void
   - bindEvents?(dlg, target, ctx): void */

const providers = new Map();

export function registerChatProvider(provider) {
    if (!provider || !provider.kind) {
        throw new Error("Chat provider must define a kind");
    }
    providers.set(provider.kind, provider);
    return provider;
}

export const getChatProvider = kind => providers.get(kind) || null;

export function listChatTargets() {
    const out = [];
    for (const p of providers.values()) {
        if (typeof p.listTargets === "function") {
            out.push(...p.listTargets());
        }
    }
    return out;
}

export function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
}

export function formatReply(text) {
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

/* ---- shared AI helpers (coach provider) */
const COACH_STARTERS = [
    "Plan my remaining day",
    "Which habit needs focus?",
    "I'm low on energy today",
    "Suggest a focus technique",
    "Review my streaks"
];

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

function getPrivacyNote() {
    const mode = String(getAI().getAIMode() || "").toLowerCase();
    if (mode === "local" && isLocalEndpoint(getAI().getAIBaseUrl())) {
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

function renderModelControl(ctx) {
    if (!getAI().getShowModelInChat() || !ctx.online || !ctx.models.length) { return ""; }
    if (ctx.models.length === 1) {
        const id = ctx.models[0];
        return `<span class="cchat-model-name" title="${esc(getAI().describeModel(id))}">${esc(formatModelName(id))}</span>`;
    }
    return `<select class="cchat-model" id="cchatModel" aria-label="AI model"${ctx.streaming ? " disabled" : ""}>${ctx.models.map(id => {
        const label = formatModelName(id);
        const tag = getAI().describeModel(id);
        return `<option value="${esc(id)}"${id === getAI().getSelectedModel() ? " selected" : ""}>${esc(label)} (${esc(tag)})</option>`;
    }).join("")}</select>`;
}

registerChatProvider({
    kind: "coach",
    capabilities: { streaming: true, clear: true, copy: true },
    listTargets() {
        const m = mentor();
        return [{ kind: "coach", id: null, name: "Coach", emoji: m.emoji, color: m.color }];
    },
    resolve() {
        const m = mentor();
        return { kind: "coach", id: null, name: m.name, emoji: m.emoji, color: m.color };
    },
    getStatus(_target, ctx) {
        if (ctx.online === null) { return { label: "Checking...", state: "pending" }; }
        return ctx.online ? { label: "Online · AI", state: "on" } : { label: "Offline · Local backup", state: "pending" };
    },
    getStarters: () => COACH_STARTERS,
    getEmptyCopy() {
        const m = mentor();
        return { title: `Ask ${m.name}`, subtitle: getPrivacyNote() };
    },
    getHistory: (_target, ctx) => ctx.history,
    getPlaceholder(target, ctx) {
        return ctx.online === false ? `Ask ${target.name} (offline backup)...` : `Message ${target.name}...`;
    },
    getSendLabel: () => "Send",
    renderHeaderActions: (_target, ctx) => renderModelControl(ctx),
    bindEvents(dlg) {
        const modelSel = dlg.querySelector("#cchatModel");
        if (modelSel) {
            modelSel.addEventListener("change", () => getAI().setSelectedModel(modelSel.value));
        }
    },
    onClear(_target, ctx) {
        ctx.history = [];
        ctx.renderDialog();
    },
    async onOpen(_target, ctx) {
        ctx.online = null;
        ctx.renderDialog();
        ctx.online = await getAI().checkLocalAI();
        if (ctx.online && String(getAI().getAIMode() || "").toLowerCase() === "local") {
            ctx.models = await getAI().getAvailableModels();
            if (ctx.models.length && !ctx.models.includes(getAI().getSelectedModel())) {
                getAI().setSelectedModel(ctx.models[0]);
            }
        } else {
            ctx.models = [];
        }
        if (ctx.open && !ctx.streaming) { ctx.renderDialog(); }
    },
    async send(_target, prompt, ctx) {
        if (!prompt || ctx.streaming) { return; }
        ctx.history.push({ role: "user", content: prompt });
        const ms = normalizeMentorState(state.mentorState || {});
        if (ctx.online === false) {
            const reply = offlineCoachReply(prompt, {
                tone: ms.tone,
                habits: state.habits,
                tasks: state.tasks,
                knowledgeBank: state.knowledgeBank,
                garden: state.garden,
            });
            ctx.history.push({ role: "assistant", content: reply });
            ctx.renderDialog();
            return;
        }
        ctx.history.push({ role: "assistant", content: "" });
        ctx.streaming = true;
        ctx.abort = new AbortController();
        ctx.renderDialog();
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

        const windowHistory = ctx.history.slice(-7, -1).map(m => ({ role: m.role, content: m.content }));
        const messages = [{ role: "system", content: systemPrompt }, ...windowHistory];

        try {
            const started = Date.now();
            let gotToken = false;
            const thinkTimer = setInterval(() => {
                if (gotToken || !ctx.streaming) { return; }
                const sec = Math.floor((Date.now() - started) / 1000);
                if (sec >= 2) {
                    const last = ctx.getDialog()?.querySelector(".cchat-msg.ai.streaming .cchat-bubble");
                    if (last) { last.innerHTML = `<span class="cchat-dots" aria-label="Thinking"><i></i><i></i><i></i></span> <span class="note">Thinking (${sec}s)…</span>`; }
                }
            }, 1000);

            const reply = await getAI().streamCoachChat(messages, {
                signal: ctx.abort.signal,
                onToken: (_delta, full) => {
                    gotToken = true;
                    clearInterval(thinkTimer);
                    ctx.history[ctx.history.length - 1].content = full;
                    ctx.updateStreamingBubble(full);
                }
            });
            clearInterval(thinkTimer);
            ctx.online = true;
            ctx.history[ctx.history.length - 1].content = reply || "I didn't get a response. Try asking again.";
        } catch (err) {
            if (err?.name === "AbortError") {
                const cur = ctx.history[ctx.history.length - 1].content;
                if (!cur) { ctx.history.pop(); }
            } else {
                ctx.online = false;
                ctx.models = [];
                ctx.history[ctx.history.length - 1].content = offlineCoachReply(prompt, {
                    tone: ms.tone,
                    habits: state.habits,
                    tasks: state.tasks,
                    knowledgeBank: state.knowledgeBank,
                    garden: state.garden,
                });
            }
        } finally {
            ctx.streaming = false;
            ctx.abort = null;
            ctx.renderDialog();
        }
    }
});

/* ---- pet provider */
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
    const safeMood = esc(mood || "resting");
    const src = `assets/pets/${petType}/${safeMood}.svg`;
    return `<img class="cchat-pet-reply-svg" src="${src}" alt="" width="${size}" height="${size}" data-fallback="${petEmoji}" onerror="this.replaceWith(document.createTextNode(this.dataset.fallback))" />`;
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
        if (fig) { fig.innerHTML = petSvgImg(petType, petMood, petEmoji, 56); }
        const span = stage.querySelector(".cchat-pet-meta span");
        if (span) { span.textContent = `${petMood} · ${pet.bond} · All pets: ${petBondPoints}`; }
    }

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

/* ---- friend provider (authored offline companions) */
const FRIEND_STARTERS = [
    "I want a quiet evening",
    "I learned something interesting today",
    "Tell me something light",
    "How is the garden doing?"
];

registerChatProvider({
    kind: "friend",
    capabilities: { streaming: false, clear: false, copy: true },
    listTargets() {
        return (state.friends || []).filter(Boolean).map(f => ({
            kind: "friend",
            id: f.id,
            name: f.name,
            emoji: f.emoji,
            color: mentor().color
        }));
    },
    resolve(id) {
        const list = state.friends || [];
        const f = list.find(x => x && x.id === id) || list[0] || null;
        if (!f) { return null; }
        return { kind: "friend", id: f.id, name: f.name, emoji: f.emoji, color: safeColor(mentor().color), meta: f };
    },
    getStatus: target => ({ label: `${target.meta.style} · Offline-ready`, state: "on" }),
    getStarters: () => FRIEND_STARTERS,
    getEmptyCopy: target => ({
        title: `Chat with ${target.name}`,
        subtitle: FRIEND_STYLE_TIPS[target.meta.style] || target.meta.line || "No agenda. Say whatever feels natural."
    }),
    getHistory(target) {
        return (state.friendMessages || [])
            .filter(msg => msg.friendId === target.id)
            .map(msg => ({ role: msg.from === "user" ? "user" : "assistant", content: msg.text }));
    },
    getPlaceholder: target => `Message ${target.name}...`,
    getSendLabel: () => "Send",
    renderHeaderActions: target => `<button type="button" class="cchat-iconbtn" data-cc-suggest="${esc(target.id)}">Idea</button>`,
    bindEvents(dlg) {
        dlg.querySelectorAll("[data-cc-suggest]").forEach(b => b.addEventListener("click", () => {
            const res = dispatch("friends/recommend", { id: b.dataset.ccSuggest });
            if (res?.ok && res.ideas?.length) {
                toast(`${res.friend.name} (${res.style}): ${res.ideas[0]}`);
            }
        }));
    },
    onSelect(target) {
        dispatch("friends/select", { id: target.id });
    },
    send(target, prompt, ctx) {
        if (!prompt) { return; }
        const res = dispatch("friends/chat", { id: target.id, text: prompt });
        if (res?.ok) {
            ctx.renderDialog();
            ctx.redrawApp();
        }
    }
});

/* ---- developer / support provider (local-first inbox; ready for future remote transport) */
const SUPPORT_KEY = "habit-tracker-v1-support";
const SUPPORT_STARTERS = [
    "Report a bug",
    "Suggest a feature",
    "Ask how something works"
];

function readSupportLog() {
    try {
        const raw = localStorage.getItem(SUPPORT_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function writeSupportLog(items) {
    try {
        localStorage.setItem(SUPPORT_KEY, JSON.stringify(items.slice(-50)));
    } catch { }
}

registerChatProvider({
    kind: "support",
    capabilities: { streaming: false, clear: true, copy: true },
    listTargets() {
        return [{ kind: "support", id: "dev", name: "Developer", emoji: "🛠️", color: mentor().color }];
    },
    resolve() {
        return { kind: "support", id: "dev", name: "Developer", emoji: "🛠️", color: safeColor(mentor().color) };
    },
    getStatus: () => ({ label: "Local inbox · Ready to send", state: "pending" }),
    getStarters: () => SUPPORT_STARTERS,
    getEmptyCopy: () => ({
        title: "Message the Developer",
        subtitle: "Messages stay saved on this device until remote support is connected. Use Copy report to paste into an email or issue."
    }),
    getHistory: () => readSupportLog(),
    getPlaceholder: () => "Describe a bug, idea, or question...",
    getSendLabel: () => "Save note",
    renderHeaderActions() {
        return readSupportLog().length
            ? `<button type="button" class="cchat-iconbtn" data-cc-copy-report="1" title="Copy saved feedback report">Copy report</button>`
            : "";
    },
    bindEvents(dlg) {
        dlg.querySelectorAll("[data-cc-copy-report]").forEach(b => b.addEventListener("click", () => {
            const notes = readSupportLog()
                .filter(m => m.role === "user")
                .map(m => `- ${m.content}`)
                .join("\n");
            const report = `Life OS Feedback\n${notes}`;
            navigator.clipboard?.writeText(report).then(() => toast("Copied feedback report."));
        }));
    },
    onClear(_target, ctx) {
        writeSupportLog([]);
        ctx.renderDialog();
    },
    send(_target, prompt, ctx) {
        if (!prompt) { return; }
        const log = readSupportLog();
        log.push({ role: "user", content: prompt });
        log.push({
            role: "assistant",
            content: "Saved locally on this device. No data was sent yet — use **Copy report** above whenever you're ready to share it."
        });
        writeSupportLog(log);
        ctx.renderDialog();
    }
});
