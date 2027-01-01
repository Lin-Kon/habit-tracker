/* chat-view-thread.js: pure view renderers for active conversation threads, bubbles, audio, and composer. */

import { canDictate, canSpeak, formatDuration } from "./chat-audio.js";
import { ICONS } from "./chat-icons.js";
import { esc, formatReply } from "./chat-markdown.js";

const DEFAULT_WAVE = [32, 58, 42, 78, 52, 92, 60, 44, 72, 38, 64, 48];

function getGroupPosition(messages, index) {
    const cur = messages[index]?.role;
    const prev = messages[index - 1]?.role;
    const next = messages[index + 1]?.role;
    const samePrev = prev === cur;
    const sameNext = next === cur;
    if (samePrev && sameNext) { return "mid"; }
    if (samePrev) { return "end"; }
    if (sameNext) { return "start"; }
    return "solo";
}

export function renderAudioBubble(audio, index) {
    const dur = formatDuration(audio?.durationSec || 1);
    const label = esc(audio?.label || "Voice message");
    const bars = (Array.isArray(audio?.waveform) && audio.waveform.length ? audio.waveform : DEFAULT_WAVE)
        .map(h => `<i style="height:${Math.max(18, Math.min(100, Number(h) || 40))}%"></i>`)
        .join("");
    return `<div class="cchat-audio" data-cc-audio-idx="${index}">
        <button type="button" class="cchat-audio-play" data-cc-audio-play="${index}" aria-label="Play ${label}">${ICONS.play}</button>
        <div class="cchat-audio-track" aria-hidden="true">
            <div class="cchat-wave">${bars}</div>
            <span class="cchat-audio-meta">${label} · ${dur}</span>
        </div>
    </div>`;
}

export function renderActionCard(card, msgIndex) {
    if (!card || typeof card !== "object") { return ""; }
    const items = Array.isArray(card.items) && card.items.length
        ? `<ul class="cchat-card-list">${card.items.map(it => `<li>${esc(it)}</li>`).join("")}</ul>`
        : "";
    const status = card.status || "pending";
    const footer = card.kind === "action"
        ? (status === "confirmed"
            ? `<div class="cchat-card-foot"><span class="cchat-card-badge ok">Created ✓</span></div>`
            : status === "cancelled"
                ? `<div class="cchat-card-foot"><span class="cchat-card-badge">Dismissed</span></div>`
                : `<div class="cchat-card-foot">
                    <button type="button" class="cchat-card-cancel" data-cc-card-cancel="${msgIndex}">Dismiss</button>
                    <button type="button" class="cchat-card-ok" data-cc-card-confirm="${msgIndex}">Confirm</button>
                </div>`)
        : "";
    return `<div class="cchat-card" data-card-status="${esc(status)}">
        <div class="cchat-card-hd">
            <b>${esc(card.title || "Action")}</b>
            ${card.subtitle ? `<small>${esc(card.subtitle)}</small>` : ""}
        </div>
        ${items}
        ${footer}
    </div>`;
}

export function renderMessageActions({ msg, index, isUser, isLast, isLastStreaming, caps, speakingIdx }) {
    if (isUser || isLastStreaming || !msg.content) { return ""; }
    const buttons = [];
    if (canSpeak()) {
        const isSpeaking = speakingIdx === index;
        buttons.push(`<button type="button" class="cchat-act-btn cchat-listen${isSpeaking ? " is-playing" : ""}" data-cc-listen="${index}" title="${isSpeaking ? "Stop listening" : "Listen to reply"}" aria-label="${isSpeaking ? "Stop listening" : "Listen to reply"}">${isSpeaking ? ICONS.stop : ICONS.volume}<span>${isSpeaking ? "Stop" : "Listen"}</span></button>`);
    }
    if (caps.copy) {
        buttons.push(`<button type="button" class="cchat-act-btn cchat-copy" data-cc-copy="${index}" title="Copy reply" aria-label="Copy reply">${ICONS.copy}<span>Copy</span></button>`);
    }
    if (caps.regenerate && isLast) {
        buttons.push(`<button type="button" class="cchat-act-btn cchat-regen" data-cc-regen="1" title="Regenerate reply" aria-label="Regenerate reply">${ICONS.regen}<span>Retry</span></button>`);
    }
    if (!buttons.length) { return ""; }
    return `<div class="cchat-msg-acts">${buttons.join("")}</div>`;
}

export function renderComposerHtml({ provider, target, ctx, isStreaming, recordingState, recordingSec, hasDictationEngine = false }) {
    if (recordingState === "starting") {
        return `<div class="cchat-composer is-recording is-starting" role="status" aria-live="polite">
            <span class="cchat-rec-dot starting" aria-hidden="true"></span>
            <span class="cchat-rec-lbl">Starting microphone...</span>
            <button type="button" class="cchat-iconbtn cchat-rec-cancel" data-cc-rec-cancel="1" aria-label="Cancel recording" title="Cancel">${ICONS.close}</button>
        </div>`;
    }

    if (recordingState === "recording") {
        return `<div class="cchat-composer is-recording" role="status" aria-live="polite">
            <span class="cchat-rec-dot" aria-hidden="true"></span>
            <span class="cchat-rec-time" id="cchatRecTime">${formatDuration(recordingSec)}</span>
            <div class="cchat-rec-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
            <button type="button" class="cchat-iconbtn cchat-rec-cancel" data-cc-rec-cancel="1" aria-label="Cancel recording" title="Cancel">${ICONS.close}</button>
            <button type="button" class="cchat-send stop" data-cc-rec-send="1" aria-label="Stop and send voice note" title="Stop & send">${ICONS.stop}</button>
        </div>`;
    }

    const sendLabel = esc(provider.getSendLabel(target));
    const showMic = !isStreaming;
    const showDictate = !isStreaming && (hasDictationEngine || canDictate());
    return `<div class="cchat-composer">
        <textarea id="cchatInput" rows="1" aria-label="Message input" placeholder="${esc(provider.getPlaceholder(target, ctx))}"${isStreaming ? " disabled" : ""}></textarea>
        <span class="cchat-count" id="cchatCount" hidden></span>
        ${showDictate ? `<button type="button" class="cchat-mic cchat-dictate" data-cc-dictate="1" aria-label="Dictate message" aria-pressed="false" title="Dictate to text">⌨️</button>` : ""}
        ${showMic ? `<button type="button" class="cchat-mic" data-cc-mic="1" aria-label="Record voice message" title="Voice message">${ICONS.mic}</button>` : ""}
        ${isStreaming
        ? `<button type="button" class="cchat-send stop" data-cc-stop="1" aria-label="Stop generating" title="Stop">${ICONS.stop}</button>`
        : `<button type="submit" class="cchat-send" aria-label="${sendLabel}" title="${sendLabel}" disabled>${ICONS.send}</button>`}
    </div>`;
}

function renderMessageText(msg, { isUser, isTyping }) {
    if (isTyping) { return `<span class="cchat-tw" data-cc-tw="1"></span>`; }
    if (isUser) { return msg.content ? `<p>${esc(msg.content)}</p>` : ""; }
    if (msg.content) { return formatReply(msg.content); }
    return (msg.audio || msg.card) ? "" : `<span class="cchat-dots" aria-label="Thinking"><i></i><i></i><i></i></span>`;
}

function renderThreadMessage(msg, i, state) {
    const { displayHistory, lastIdx, caps, target, prefs, isStreamingState, prevCount, activeUnseenIdx, speakingIdx, formatTime, typewriterIdx } = state;
    const isUser = msg.role === "user";
    const isLast = i === lastIdx;
    const isLastStreaming = Boolean(caps.streaming) && !isUser && isStreamingState && isLast;
    const isTyping = i === typewriterIdx;
    const isNew = !isLastStreaming && !isTyping && i >= prevCount;
    const group = getGroupPosition(displayHistory, i);
    const showAvatar = !isUser && (group === "solo" || group === "end");
    const showMeta = !isLastStreaming && !isTyping;
    const rawTime = msg.createdAt || msg.timestamp;
    const timeLabel = prefs.showTimestamps && showMeta && rawTime ? formatTime(rawTime) : "";

    const mediaHtml = msg.mediaHtml ? `<div class="cchat-media">${msg.mediaHtml}</div>` : "";
    const audioHtml = msg.audio ? renderAudioBubble(msg.audio, i) : "";
    const cardHtml = msg.card ? renderActionCard(msg.card, i) : "";
    const textHtml = renderMessageText(msg, { isUser, isTyping });
    const evidenceHtml = !isUser && showMeta && msg.content && msg.evidenceSummary
        ? `<div class="cchat-evidence">${esc(msg.evidenceSummary)}</div>`
        : "";
    const actsHtml = renderMessageActions({ msg, index: i, isUser, isLast, isLastStreaming: !showMeta, caps, speakingIdx });
    const metaHtml = (actsHtml || timeLabel)
        ? `<div class="cchat-msg-meta">${actsHtml}${timeLabel ? `<time class="cchat-time">${esc(timeLabel)}</time>` : ""}</div>`
        : "";
    const unseenDivider = activeUnseenIdx !== null && i === activeUnseenIdx
        ? `<div class="cchat-unseen" id="cchatUnseen" role="separator" aria-label="Unread messages"><span>Unread messages</span></div>`
        : "";
    const bubbleClass = msg.audio && !msg.content ? "cchat-bubble is-audio" : "cchat-bubble";
    const avHtml = isUser ? "" : `<span class="cchat-av${showAvatar ? "" : " ghost"}" aria-hidden="true">${showAvatar ? esc(target.emoji) : ""}</span>`;
    const cls = `cchat-msg ${isUser ? "user" : "ai"}${!showMeta ? " streaming" : ""}${isNew ? " is-new" : ""}`;

    return `${unseenDivider}<div class="${cls}" data-group="${group}" data-msg-idx="${i}">
                <div class="cchat-msg-row">
                    ${avHtml}
                    <div class="${bubbleClass}">${mediaHtml}${audioHtml}${textHtml}${cardHtml}${evidenceHtml}</div>
                </div>
                ${metaHtml}
            </div>`;
}

function renderEmptyThread({ provider, target, ctx, accentColor }) {
    const empty = provider.getEmptyCopy(target, ctx);
    const starters = provider.getStarters(target) || [];
    const startersHtml = starters.length
        ? `<div class="cchat-chips" role="list" aria-label="Suggested prompts">${starters.map(q => `<button type="button" class="cchat-chip" data-cc-prompt="${esc(q)}">${esc(q)}</button>`).join("")}</div>`
        : "";
    return {
        typewriterIdx: -1,
        typewriterText: "",
        html: `<div class="cchat-empty">
            <div class="cchat-hero" style="--m:${accentColor}">
                <span class="cchat-hero-av" aria-hidden="true">${esc(target.emoji)}</span>
                <div class="cchat-hero-text">
                    <b>${esc(empty.title)}</b>
                    <p>${esc(empty.subtitle)}</p>
                </div>
            </div>
            ${startersHtml}
        </div>`,
    };
}

export function renderThreadBody(params) {
    const {
        provider,
        target,
        ctx,
        displayHistory,
        accentColor,
        prefs,
        isStreamingState,
        reducedMotion,
        prevCount,
    } = params;
    const customBody = typeof provider.renderCustomBody === "function"
        ? provider.renderCustomBody(target, ctx)
        : null;
    if (customBody !== null) { return { html: customBody, typewriterIdx: -1, typewriterText: "" }; }

    if (!displayHistory.length) {
        return renderEmptyThread({ provider, target, ctx, accentColor });
    }

    const lastIdx = displayHistory.length - 1;
    const lastMsg = displayHistory[lastIdx];
    const shouldTypewrite = prefs.typingEffect
        && !reducedMotion
        && !isStreamingState
        && lastIdx >= prevCount
        && lastMsg?.role === "assistant"
        && Boolean(lastMsg.content);
    const typewriterIdx = shouldTypewrite ? lastIdx : -1;
    const typewriterText = shouldTypewrite ? lastMsg.content : "";
    const msgState = { ...params, lastIdx, typewriterIdx };
    const html = displayHistory.map((msg, i) => renderThreadMessage(msg, i, msgState)).join("");
    return { html, typewriterIdx, typewriterText };
}

export function renderThreadShell({
    provider,
    target,
    ctx,
    accentColor,
    status,
    prefs,
    isStreaming,
    bannerHtml,
    bodyHtml,
    headerActions,
    actionBar,
    recordingState,
    recordingSec,
    hasDictationEngine = false,
    suggestions = [],
}) {
    const hintHtml = prefs.enterToSend
        ? `<span>Enter</span> send · <span>Shift + Enter</span> newline`
        : `<span>Ctrl/Cmd + Enter</span> send`;

    const suggestBarHtml = suggestions.length && !isStreaming
        ? `<div class="cchat-suggest-bar" role="list" aria-label="Smart suggestions">${suggestions.map(q => `<button type="button" class="cchat-suggest-chip" data-cc-prompt="${esc(q)}">${esc(q)}</button>`).join("")}</div>`
        : "";

    const autoReadPromptHtml = canSpeak() && prefs.autoRead && !prefs.autoReadPrompted
        ? `<div class="cchat-autoread-bar" role="status" aria-live="polite">
            <span>${ICONS.volume} Auto-listen is on for replies.</span>
            <div class="cchat-autoread-acts">
                <button type="button" class="cchat-act-btn on" data-cc-autoread-keep="1">Keep on</button>
                <button type="button" class="cchat-act-btn" data-cc-autoread-off="1">Turn off</button>
            </div>
        </div>`
        : "";

    return `
        <div class="cchat-shell" style="--m:${accentColor}" data-density="${esc(prefs.density)}">
            <header class="cchat-hd">
                <div class="cchat-hd-top">
                    <div class="cchat-id">
                        <button type="button" class="cchat-iconbtn cchat-back" data-cc-home="1" aria-label="Back to chats"${isStreaming ? " disabled" : ""}>${ICONS.back}</button>
                        <span class="cchat-hd-av" aria-hidden="true">${esc(target.emoji)}</span>
                        <div class="cchat-id-text">
                            <h2 id="cchatTitle">${esc(target.name)}</h2>
                            <span class="cchat-pill ${esc(status.state)}"><i></i>${esc(status.label)}</span>
                        </div>
                    </div>
                    <div class="cchat-hd-acts">
                        ${headerActions}
                        <button type="button" class="cchat-iconbtn cchat-gear-btn" data-cc-settings="1" title="Conversation settings" aria-label="Conversation settings"${isStreaming ? " disabled" : ""}>${ICONS.gear}</button>
                        <button type="button" class="cchat-iconbtn cchat-close" data-cc-close="1" aria-label="Close chat">${ICONS.close}</button>
                    </div>
                </div>
            </header>
            ${autoReadPromptHtml}
            ${bannerHtml ? `<div class="cchat-banner">${bannerHtml}</div>` : ""}
            <div class="cchat-stage">
                <div class="cchat-log" id="cchatLog" role="log" aria-live="polite" aria-relevant="additions">${bodyHtml}</div>
                <button type="button" class="cchat-jump" id="cchatJump" aria-label="Jump to latest messages" hidden>${ICONS.down}<span>Latest</span></button>
            </div>
            ${actionBar}
            ${suggestBarHtml}
            <form class="cchat-foot" id="cchatForm">
                ${renderComposerHtml({ provider, target, ctx, isStreaming, recordingState, recordingSec, hasDictationEngine })}
                <div class="cchat-hint" aria-hidden="true">${hintHtml}</div>
            </form>
        </div>`;
}
