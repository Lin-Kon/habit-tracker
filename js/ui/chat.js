import { safeColor } from "#domain/habits.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, render } from "#ui/kit/ui-kit.js";
import { mentor } from "./mentor.js";
import { esc, formatReply, getChatProvider, listChatTargets } from "./chat-providers.js";

/* chat.js: standalone, provider-driven chat dialog supporting AI Coach, Pets, Friends,
   Developer Support, and any future participant type registered via registerChatProvider(). */

const chat = {
    open: false,
    online: null,
    streaming: false,
    abort: null,
    models: [],
    target: { kind: "coach", id: null },
    history: [] // Session history for providers that keep transient state (e.g., AI coach)
};

let dlgEl = null;

function makeCtx() {
    return {
        get open() { return chat.open; },
        get online() { return chat.online; },
        set online(v) { chat.online = v; },
        get streaming() { return chat.streaming; },
        set streaming(v) { chat.streaming = v; },
        get abort() { return chat.abort; },
        set abort(v) { chat.abort = v; },
        get models() { return chat.models; },
        set models(v) { chat.models = v; },
        get target() { return chat.target; },
        get history() { return chat.history; },
        set history(v) { chat.history = v; },
        getDialog: () => dlgEl,
        renderDialog,
        updateStreamingBubble,
        redrawApp: render
    };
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
        getChatProvider(chat.target.kind)?.onClose?.();
        if (chat.abort) {
            chat.abort.abort();
            chat.abort = null;
        }
        chat.streaming = false;
    });
    document.body.appendChild(dlgEl);
    return dlgEl;
}

function renderTabs() {
    const targets = listChatTargets();
    const tabs = targets.map(t => {
        const on = chat.target.kind === t.kind && (t.id === null || t.id === chat.target.id || (t.kind === "support" && chat.target.kind === "support"));
        const idAttr = t.id ? ` data-cc-fid="${esc(t.id)}"` : "";
        return `<button type="button" class="cchat-tab${on ? " on" : ""}" data-cc-tab="${esc(t.kind)}"${idAttr} aria-pressed="${on ? "true" : "false"}">${esc(t.emoji)} ${esc(t.name)}</button>`;
    });
    return `<nav class="cchat-tabs" aria-label="Switch chat companion">${tabs.join("")}</nav>`;
}

function renderDialogBody({ provider, target, ctx, displayHistory, caps, accentColor }) {
    const customBody = typeof provider.renderCustomBody === "function" ? provider.renderCustomBody(target, ctx) : null;
    if (customBody !== null) { return customBody; }
    if (displayHistory.length) {
        return displayHistory.map((msg, i) => {
            const isUser = msg.role === "user";
            const isLastStreaming = Boolean(caps.streaming) && !isUser && chat.streaming && i === displayHistory.length - 1;
            const bubbleContent = isUser
                ? `<p>${esc(msg.content)}</p>`
                : (msg.content ? formatReply(msg.content) : `<span class="cchat-dots" aria-label="Thinking"><i></i><i></i><i></i></span>`);
            const evidenceHtml = !isUser && !isLastStreaming && msg.content && msg.evidenceSummary
                ? `<div class="cchat-evidence">${esc(msg.evidenceSummary)}</div>`
                : "";
            const copyBtn = caps.copy && !isUser && !isLastStreaming && msg.content
                ? `<button type="button" class="cchat-copy" data-cc-copy="${i}" title="Copy reply">Copy</button>`
                : "";
            return `<div class="cchat-msg ${isUser ? "user" : "ai"}${isLastStreaming ? " streaming" : ""}">
                ${isUser ? "" : `<span class="cchat-av" aria-hidden="true">${esc(target.emoji)}</span>`}
                <div class="cchat-bubble">${bubbleContent}${evidenceHtml}${copyBtn}</div>
            </div>`;
        }).join("");
    }
    const empty = provider.getEmptyCopy(target, ctx);
    const starters = provider.getStarters(target) || [];
    return `<div class="cchat-empty">
            <div class="cchat-hero" style="--m:${accentColor}">
                <span class="cchat-hero-av" aria-hidden="true">${esc(target.emoji)}</span>
                <div>
                    <b>${esc(empty.title)}</b>
                    <p>${esc(empty.subtitle)}</p>
                </div>
            </div>
            <div class="cchat-chips">
                ${starters.map(q => `<button type="button" class="cchat-chip" data-cc-prompt="${esc(q)}">${esc(q)}</button>`).join("")}
            </div>
        </div>`;
}

function bindDialogEvents({ dlg, provider, target, ctx, displayHistory }) {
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

    dlg.querySelectorAll("[data-cc-tab]").forEach(b => b.addEventListener("click", () => {
        if (chat.streaming) { return; }
        const nextKind = b.dataset.ccTab;
        const nextId = b.dataset.ccFid || null;
        if (chat.target.kind !== nextKind) {
            getChatProvider(chat.target.kind)?.onClose?.();
        }
        chat.target = { kind: nextKind, id: nextId };
        const nextProvider = getChatProvider(nextKind);
        const nextTarget = nextProvider?.resolve(nextId);
        renderDialog();
        if (nextTarget) { nextProvider?.onSelect?.(nextTarget, makeCtx()); }
    }));

    dlg.querySelectorAll("[data-cc-close]").forEach(b => b.addEventListener("click", closeChat));
    dlg.querySelectorAll("[data-cc-clear]").forEach(b => b.addEventListener("click", () => {
        provider.onClear?.(target, makeCtx());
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

    provider.bindEvents?.(dlg, target, ctx);
}

function renderDialog() {
    const dlg = ensureDialog();
    const ctx = makeCtx();
    const provider = getChatProvider(chat.target.kind) || getChatProvider("coach");
    const target = provider.resolve(chat.target.id);
    if (!target) { return; }

    const accentColor = safeColor(target.color || mentor().color);
    const status = provider.getStatus(target, ctx);
    const displayHistory = provider.getHistory(target, ctx) || [];
    const caps = provider.capabilities || {};
    const bodyHtml = renderDialogBody({ provider, target, ctx, displayHistory, caps, accentColor });
    const headerActions = typeof provider.renderHeaderActions === "function" ? provider.renderHeaderActions(target, ctx) : "";
    const actionBar = typeof provider.renderActionBar === "function" ? provider.renderActionBar(target, ctx) : "";
    const showClear = Boolean(caps.clear) && displayHistory.length > 0;
    const isStreaming = Boolean(caps.streaming) && chat.streaming;

    dlg.innerHTML = `
        <div class="cchat-shell">
            <header class="cchat-hd" style="--m:${accentColor}">
                <div class="cchat-hd-top">
                    <div class="cchat-id">
                        <span class="cchat-hd-av" aria-hidden="true">${esc(target.emoji)}</span>
                        <div class="cchat-id-text">
                            <h2 id="cchatTitle">${esc(target.name)}</h2>
                            <span class="cchat-pill ${esc(status.state)}"><i></i>${esc(status.label)}</span>
                        </div>
                    </div>
                    <div class="cchat-hd-acts">
                        ${headerActions}
                        ${showClear ? `<button type="button" class="cchat-iconbtn" data-cc-clear="1" title="Clear chat"${isStreaming ? " disabled" : ""}>Clear</button>` : ""}
                        <button type="button" class="cchat-iconbtn cchat-close" data-cc-close="1" aria-label="Close chat">✕</button>
                    </div>
                </div>
                ${renderTabs()}
            </header>
            <div class="cchat-log" id="cchatLog">${bodyHtml}</div>
            ${actionBar}
            <form class="cchat-foot" id="cchatForm">
                <textarea id="cchatInput" rows="1" placeholder="${esc(provider.getPlaceholder(target, ctx))}"${isStreaming ? " disabled" : ""}></textarea>
                ${isStreaming
        ? `<button type="button" class="cchat-send stop" data-cc-stop="1">Stop</button>`
        : `<button type="submit" class="cchat-send">${esc(provider.getSendLabel(target))}</button>`}
            </form>
        </div>`;

    bindDialogEvents({ dlg, provider, target, ctx, displayHistory });
}

function updateStreamingBubble(text) {
    const log = dlgEl?.querySelector("#cchatLog");
    const last = log?.querySelector(".cchat-msg.ai.streaming .cchat-bubble");
    if (!last) { return; }
    // html-safe: formatReply() escapes input with esc() before adding safe tags
    last.innerHTML = formatReply(text);
    log.scrollTop = log.scrollHeight;
}

async function sendPrompt(raw) {
    const prompt = String(raw || "").trim();
    const provider = getChatProvider(chat.target.kind) || getChatProvider("coach");
    const target = provider?.resolve(chat.target.id);
    if (!provider || !target) { return; }
    await provider.send(target, prompt, makeCtx());
}

export async function openChat(kind = "coach", id = null) {
    const provider = getChatProvider(kind) || getChatProvider("coach");
    const target = provider?.resolve(id);
    if (!provider || !target) { return; }
    chat.target = { kind: target.kind, id: target.id };
    const dlg = ensureDialog();
    chat.open = true;
    renderDialog();
    if (!dlg.open) { dlg.showModal(); }
    await provider.onOpen?.(target, makeCtx());
}

export const openCoachChat = () => openChat("coach", null);
export const openFriendChat = friendId => openChat("friend", friendId);
export const openPetChat = () => openChat("pet", null);
export const openSupportChat = () => openChat("support", "dev");

export function closeChat() {
    if (dlgEl?.open) { dlgEl.close(); }
}

onAction("data-coach-chat", () => {
    openCoachChat();
});

onAction("data-open-chat", el => {
    openChat(el.dataset.chatKind || "coach", el.dataset.chatId || null);
});
