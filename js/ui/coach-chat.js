import { state } from "#domain/state.js";
import { safeColor } from "#domain/habits.js";
import { coachContextSnapshot } from "#domain/coach.js";
import { normalizeMentorState } from "#domain/mentor-engine.js";
import { recommendTechniques } from "#domain/techniques.js";

import { checkLocalAI, describeModel, getAIBaseUrl, getAIMode, getAvailableModels, getSelectedModel, getShowModelInChat, setSelectedModel, streamCoachChat, hasProxyUrl } from "#infrastructure/local-ai.js";

import { toast } from "#ui/kit/toast.js";
import { onAction } from "#ui/kit/ui-kit.js";
import { mentor } from "./mentor.js";

/* coach-chat.js: modern streaming AI coach dialog grounded in live habit data. */

const STARTERS = [
    "Plan my remaining day",
    "Which habit needs focus?",
    "I'm low on energy today",
    "Suggest a focus technique",
    "Review my streaks"
];

const chat = {
    open: false,
    online: null,
    streaming: false,
    abort: null,
    models: [],
    history: [] // { role: "user" | "assistant", content: string }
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
    if (dlgEl) {return dlgEl;}
    dlgEl = document.createElement("dialog");
    dlgEl.className = "cchat-dlg";
    dlgEl.setAttribute("aria-labelledby", "cchatTitle");
    dlgEl.addEventListener("click", e => {
        if (e.target === dlgEl) {closeChat();}
    });
    dlgEl.addEventListener("close", () => {
        chat.open = false;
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
    if (!url) {return false;}
    try {
        const { hostname } = new URL(url, window.location.href);
        return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname.endsWith(".local");
    } catch {
        return false;
    }
}

function isLocalMode() {
    return String(getAIMode() || "").toLowerCase() === "local" && isLocalEndpoint(getAIBaseUrl());
}

function getPrivacyNote() {
    const mode = String(getAIMode() || "").toLowerCase();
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
    const mode = String(getAIMode() || "").toLowerCase();
    if (isLocalMode()) {
        return "Local AI is offline. Start your local AI server and try again.";
    }
    if (mode === "proxy" && !hasProxyUrl()) {
        return "No cloud proxy URL is configured yet. Add one in AI settings or switch to Google or Local mode.";
    }
    return "Configured AI provider is unreachable. Check your AI settings and try again.";
}

function renderModelControl() {
    if (!getShowModelInChat() || !chat.online || !chat.models.length) {return "";}
    if (chat.models.length === 1) {
        const id = chat.models[0];
        return `<span class="cchat-model-name" title="${esc(describeModel(id))}">${esc(formatModelName(id))}</span>`;
    }
    return `<select class="cchat-model" id="cchatModel" aria-label="AI model"${chat.streaming ? " disabled" : ""}>${chat.models.map(id => {
        const label = formatModelName(id);
        const tag = describeModel(id);
        return `<option value="${esc(id)}"${id === getSelectedModel() ? " selected" : ""}>${esc(label)} (${esc(tag)})</option>`;
    }).join("")}</select>`;
}

function renderDialog() {
    const dlg = ensureDialog();
    const m = mentor();
    const statusLabel = chat.online === null ? "Checking..." : chat.online ? "Online" : "Offline";
    const statusClass = chat.online === null ? "pending" : chat.online ? "on" : "off";

    const bodyHtml = chat.history.length
        ? chat.history.map((msg, i) => {
            const isUser = msg.role === "user";
            const isLastStreaming = !isUser && chat.streaming && i === chat.history.length - 1;
            return `<div class="cchat-msg ${isUser ? "user" : "ai"}${isLastStreaming ? " streaming" : ""}">
                ${isUser ? "" : `<span class="cchat-av" aria-hidden="true">${esc(m.emoji)}</span>`}
                <div class="cchat-bubble">
                    ${isUser ? `<p>${esc(msg.content)}</p>` : (msg.content ? formatReply(msg.content) : `<span class="cchat-dots" aria-label="Thinking"><i></i><i></i><i></i></span>`)}
                    ${!isUser && !isLastStreaming && msg.content ? `<button type="button" class="cchat-copy" data-cc-copy="${i}" title="Copy reply">Copy</button>` : ""}
                </div>
            </div>`;
        }).join("")
        // Empty-state hero copy
        : `<div class="cchat-empty">
            <div class="cchat-hero" style="--m:${safeColor(m.color)}">
                <span class="cchat-hero-av" aria-hidden="true">${esc(m.emoji)}</span>
                <div>
                    <b>Ask ${esc(m.name)}</b>
                    <p>${esc(getPrivacyNote())}</p>
                </div>
            </div>
            <div class="cchat-chips">
                ${STARTERS.map(q => `<button type="button" class="cchat-chip" data-cc-prompt="${esc(q)}">${esc(q)}</button>`).join("")}
            </div>
        </div>`;

    dlg.innerHTML = `
        <div class="cchat-shell">
            <header class="cchat-hd" style="--m:${safeColor(m.color)}">
                <div class="cchat-id">
                    <span class="cchat-hd-av" aria-hidden="true">${esc(m.emoji)}</span>
                    <div>
                        <h2 id="cchatTitle">${esc(m.name)}</h2>
                        <span class="cchat-pill ${statusClass}"><i></i>${statusLabel}</span>
                    </div>
                </div>
                <div class="cchat-hd-acts">
                    ${renderModelControl()}
                    ${chat.history.length ? `<button type="button" class="cchat-iconbtn" data-cc-clear="1" title="Clear chat"${chat.streaming ? " disabled" : ""}>Clear</button>` : ""}
                    <button type="button" class="cchat-iconbtn" data-cc-close="1" aria-label="Close chat">✕</button>
                </div>
            </header>
            <div class="cchat-log" id="cchatLog">${bodyHtml}</div>
            <form class="cchat-foot" id="cchatForm">
                <textarea id="cchatInput" rows="1" placeholder="${chat.online === false ? esc(getOfflineMessage()) : `Message ${esc(m.name)}...`}"${chat.streaming ? " disabled" : ""}></textarea>
                ${chat.streaming
                    ? `<button type="button" class="cchat-send stop" data-cc-stop="1">Stop</button>`
                    : `<button type="submit" class="cchat-send">Send</button>`}
            </form>
        </div>`;

    const log = dlg.querySelector("#cchatLog");
    if (log) {log.scrollTop = log.scrollHeight;}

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
        if (!chat.streaming) {inp.focus();}
    }

    const modelSel = dlg.querySelector("#cchatModel");
    if (modelSel) {
        modelSel.addEventListener("change", () => setSelectedModel(modelSel.value));
    }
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
        const text = chat.history[idx]?.content || "";
        navigator.clipboard?.writeText(text).then(() => toast("Copied reply."));
    }));
}

function updateStreamingBubble(text) {
    const log = dlgEl?.querySelector("#cchatLog");
    const last = log?.querySelector(".cchat-msg.ai.streaming .cchat-bubble");
    if (!last) {return;}
    last.innerHTML = formatReply(text);
    log.scrollTop = log.scrollHeight;
}

async function sendPrompt(raw) {
    const prompt = String(raw || "").trim();
    if (!prompt || chat.streaming) {return;}

    chat.history.push({ role: "user", content: prompt });
    chat.history.push({ role: "assistant", content: "" });
    chat.streaming = true;
    chat.abort = new AbortController();
    renderDialog();

    const ms = normalizeMentorState(state.mentorState || {});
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
            if (gotToken || !chat.streaming) {return;}
            const sec = Math.floor((Date.now() - started) / 1000);
            if (sec >= 2) {
                const last = dlgEl?.querySelector(".cchat-msg.ai.streaming .cchat-bubble");
                if (last) {last.innerHTML = `<span class="cchat-dots" aria-label="Thinking"><i></i><i></i><i></i></span> <span class="note">Thinking (${sec}s)…</span>`;}
            }
        }, 1000);

        const reply = await streamCoachChat(messages, {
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
            if (!cur) {chat.history.pop();}
        } else {
            chat.online = false;
            chat.models = [];
            chat.history[chat.history.length - 1].content = getOfflineMessage();
        }
    } finally {
        chat.streaming = false;
        chat.abort = null;
        renderDialog();
    }
}

export async function openCoachChat() {
    const dlg = ensureDialog();
    chat.open = true;
    chat.online = null;
    renderDialog();
    if (!dlg.open) {dlg.showModal();}
    chat.online = await checkLocalAI();

    // Model discovery inside openCoachChat()
    if (chat.online && String(getAIMode() || "").toLowerCase() === "local") {
        chat.models = await getAvailableModels();
        if (chat.models.length && !chat.models.includes(getSelectedModel())) {setSelectedModel(chat.models[0]);}
    } else {
        chat.models = [];
    }
    if (chat.open && !chat.streaming) {renderDialog();}
}

export function closeChat() {
    if (dlgEl?.open) {dlgEl.close();}
}

onAction("data-coach-chat", () => {
    openCoachChat();
});
