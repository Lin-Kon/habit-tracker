/* chat-shell.js: lean controller & state coordinator for the standalone companion chat shell.
   Views live in chat-view-home.js, chat-view-settings.js, and chat-view-thread.js.
   Zero host-app imports — ready to be published as a standalone GitHub npm package. */

import { buildSmartSuggestions, isConfirmPhrase } from "./chat-actions.js";
import {
    canDictate,
    canRecordAudio,
    canSpeak,
    createSpeechDictation,
    createVoiceRecorder,
    formatDuration,
    playSynthClip,
    queryMicPermission,
    requestMicPermission,
    speakMessage,
    stopSpeaking,
} from "./chat-audio.js";
import { createAudioStore } from "./chat-audio-store.js";
import { ICONS } from "./chat-icons.js";
import { buildLocaleSystemHint } from "./chat-locale.js";
import { createChatMemory } from "./chat-memory.js";
import { esc, formatReply } from "./chat-markdown.js";
import { defaultRegistry } from "./chat-registry.js";
import { createChatSettings } from "./chat-settings.js";
import {
    buildConversationList,
    parseMs,
    renderConnectView,
    renderHomeView,
} from "./chat-view-home.js";
import { renderSettingsView } from "./chat-view-settings.js";
import {
    renderComposerHtml,
    renderThreadBody,
    renderThreadShell,
} from "./chat-view-thread.js";

const DRAFT_WARN_THRESHOLD = 1200;
const BOTTOM_SNAP_PX = 80;

function prefersReducedMotion() {
    return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

function defaultFormatTime(value) {
    if (!value) { return ""; }
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) { return ""; }
    try {
        return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(d);
    } catch {
        return "";
    }
}

function targetKey(target) {
    return `${target?.kind || "coach"}:${target?.id ?? ""}`;
}

function renderListenBtnHtml(on) {
    return `${on ? ICONS.stop : ICONS.volume}<span>${on ? "Stop" : "Listen"}</span>`;
}

function renderCopyBtnHtml(copied) {
    return `${copied ? ICONS.check : ICONS.copy}<span>${copied ? "Copied" : "Copy"}</span>`;
}

function renderComposerHintHtml(enterToSend) {
    const text = enterToSend
        ? "<span>Enter</span> send · <span>Shift + Enter</span> newline"
        : "<span>Ctrl/Cmd + Enter</span> send";
    return `<div class="cchat-hint" aria-hidden="true">${text}</div>`;
}

function renderConfirmCardHtml({ title, message, cancelLabel, confirmLabel, tone }) {
    return `<div class="cchat-confirm-card">
                <h3>${esc(title)}</h3>
                <p>${esc(message)}</p>
                <div class="cchat-confirm-acts">
                    <button type="button" class="cchat-chip" data-cc-cfm-cancel="1">${esc(cancelLabel)}</button>
                    <button type="button" class="cchat-confirm-ok${tone === "danger" ? " danger" : ""}" data-cc-cfm-ok="1">${esc(confirmLabel)}</button>
                </div>
            </div>`;
}

export function createChatShell(options = {}) {
    const {
        registry = defaultRegistry,
        defaultKind = "coach",
        resolveAccent = color => color || "",
        getDefaultAccent = () => "",
        onNotify = null,
        onRedrawHost = () => {},
        formatTime = defaultFormatTime, confirmClear = null, getConnectActions = () => [], bridge = null,
        getDictationLang = null, createDictationEngine = null, formatDictationError = null, settings = createChatSettings(options.settingsKey),
    } = options;

    const state = {
        open: false,
        view: "home", // "home" | "thread" | "connect" | "settings"
        prevView: "home",
        query: "",
        filter: "all",
        online: null,
        streaming: false,
        abort: null,
        models: [],
        target: { kind: defaultKind, id: null },
        history: [],
    };

    const drafts = new Map();
    const lastSeenCounts = new Map();
    const renderedCounts = new Map();
    const extraAudioByTarget = new Map();
    const loadedAudioKeys = new Set();
    const audioStore = options.audioStore || createAudioStore();
    const memory = options.memory || createChatMemory(options.memoryKey);

    let activeUnseenIdx = null;
    let scrollToUnseenOnBind = false;
    let dlgEl = null;
    let streamRaf = null;
    let pendingStreamText = null;
    let pinnedToBottom = true;
    let typewriterTimer = null;
    let typewriterTargetKey = null;
    let recordingState = "idle"; // "idle" | "starting" | "recording"
    let recordingSec = 0;
    let activeRecorder = null;
    let activeDictation = null;
    let micPermState = "prompt";
    let playingAudioIdx = null;
    let activeAudioEl = null;
    let speakingIdx = null;
    let lastAutoReadKey = "";
    let chatToastTimer = null;

    function stopTypewriter() {
        if (typewriterTimer !== null) {
            clearInterval(typewriterTimer);
            typewriterTimer = null;
            typewriterTargetKey = null;
        }
    }

    function stopAudioPlayback() {
        if (activeAudioEl) {
            try { activeAudioEl.pause(); } catch { }
            activeAudioEl = null;
        }
        playingAudioIdx = null;
        stopSpeaking();
        speakingIdx = null;
    }

    function syncPlaybackUI() {
        if (!dlgEl) { return; }
        dlgEl.querySelectorAll("[data-cc-audio-play]").forEach(btn => {
            const i = Number(btn.dataset.ccAudioPlay);
            const on = playingAudioIdx === i;
            btn.closest(".cchat-audio")?.classList.toggle("is-playing", on);
            // html-safe: static SVG icon
            btn.innerHTML = on ? ICONS.pause : ICONS.play;
        });
        dlgEl.querySelectorAll("[data-cc-listen]").forEach(btn => {
            const i = Number(btn.dataset.ccListen);
            const on = speakingIdx === i;
            btn.classList.toggle("is-playing", on);
            btn.title = on ? "Stop listening" : "Listen to reply";
            btn.setAttribute("aria-label", btn.title);
            // html-safe: static SVG icon + fixed label
            btn.innerHTML = renderListenBtnHtml(on);
        });
    }

    function getCombinedHistory(provider, target, ctx) {
        const base = provider?.getHistory?.(target, ctx) || [];
        const extras = extraAudioByTarget.get(targetKey(target)) || [];
        if (!extras.length) { return base; }
        return [...base, ...extras].sort((a, b) => parseMs(a.createdAt || a.timestamp) - parseMs(b.createdAt || b.timestamp));
    }

    function markCurrentSeen() {
        const provider = registry.get(state.target.kind);
        const target = provider?.resolve(state.target.id);
        if (!provider || !target) { return; }
        lastSeenCounts.set(targetKey(target), getCombinedHistory(provider, target, makeCtx()).length);
        activeUnseenIdx = null;
        scrollToUnseenOnBind = false;
    }

    function notify(message, opts = {}) {
        const text = String(message || "").trim();
        if (!text) { return; }
        if (dlgEl?.open) {
            let toastEl = dlgEl.querySelector(".cchat-toast");
            if (!toastEl) {
                toastEl = document.createElement("div");
                toastEl.className = "cchat-toast";
                toastEl.setAttribute("role", "status");
                toastEl.setAttribute("aria-live", "assertive");
                dlgEl.appendChild(toastEl);
            }
            toastEl.dataset.tone = opts?.tone || "info";
            toastEl.textContent = text;
            toastEl.hidden = false;
            toastEl.classList.add("is-visible");
            if (chatToastTimer) { clearTimeout(chatToastTimer); }
            chatToastTimer = setTimeout(() => {
                toastEl.classList.remove("is-visible");
                toastEl.hidden = true;
            }, opts?.duration || 3200);
            return;
        }
        onNotify?.(text, opts);
    }

    function showInChatConfirm(message, { title = "Confirm", confirmLabel = "Confirm", cancelLabel = "Cancel", tone = "danger" } = {}) {
        if (!dlgEl?.open) {
            return Promise.resolve(typeof confirmClear === "function" ? confirmClear(message, { title, confirmLabel, cancelLabel, tone }) : true);
        }
        return new Promise(resolve => {
            const backdrop = document.createElement("div");
            backdrop.className = "cchat-confirm-backdrop";
            backdrop.setAttribute("role", "alertdialog");
            backdrop.setAttribute("aria-modal", "true");
            // html-safe: all interpolated fields escaped via esc()
            backdrop.innerHTML = renderConfirmCardHtml({ title, message, cancelLabel, confirmLabel, tone });
            const finish = ok => { backdrop.remove(); resolve(ok); };
            backdrop.addEventListener("click", e => { if (e.target === backdrop) { finish(false); } });
            backdrop.querySelector("[data-cc-cfm-cancel]")?.addEventListener("click", () => finish(false));
            backdrop.querySelector("[data-cc-cfm-ok]")?.addEventListener("click", () => finish(true));
            dlgEl.appendChild(backdrop);
        });
    }

    function makeCtx() {
        return {
            get open() { return state.open; },
            get view() { return state.view; },
            get online() { return state.online; },
            set online(v) { state.online = v; },
            get streaming() { return state.streaming; },
            set streaming(v) { state.streaming = v; },
            get abort() { return state.abort; },
            set abort(v) { state.abort = v; },
            get models() { return state.models; },
            set models(v) { state.models = v; },
            get target() { return state.target; },
            get history() { return state.history; },
            set history(v) { state.history = v; },
            getDialog: () => dlgEl,
            renderDialog,
            updateStreamingBubble,
            redrawApp: onRedrawHost,
            bridge,
            memory,
            get localeHint() { return buildLocaleSystemHint(settings.read()); },
            notify,
            openHome,
            openThread,
        };
    }

    function ensureDialog() {
        if (dlgEl) { return dlgEl; }
        dlgEl = document.createElement("dialog");
        dlgEl.className = "cchat-dlg";
        dlgEl.setAttribute("aria-labelledby", "cchatTitle");
        dlgEl.addEventListener("click", e => { if (e.target === dlgEl) { close(); } });
        dlgEl.addEventListener("close", () => {
            state.open = false;
            stopTypewriter();
            stopAudioPlayback();
            if (activeRecorder?.active) { activeRecorder.cancel(); }
            activeRecorder = null;
            recordingState = "idle";
            recordingSec = 0;
            registry.get(state.target.kind)?.onClose?.();
            if (state.abort) { state.abort.abort(); state.abort = null; }
            if (streamRaf !== null) { cancelAnimationFrame(streamRaf); streamRaf = null; pendingStreamText = null; }
            state.streaming = false;
        });
        document.body.appendChild(dlgEl);
        return dlgEl;
    }

    function syncScrollPill(log, jumpBtn) {
        if (!log || !jumpBtn) { return; }
        pinnedToBottom = log.scrollHeight - log.scrollTop - log.clientHeight < BOTTOM_SNAP_PX;
        jumpBtn.hidden = pinnedToBottom;
    }

    function syncComposerState(inp, sendBtn, countEl) {
        if (!inp) { return; }
        if (sendBtn && !state.streaming) { sendBtn.disabled = !inp.value.trim(); }
        if (countEl) {
            const len = inp.value.length;
            countEl.hidden = len < DRAFT_WARN_THRESHOLD;
            if (!countEl.hidden) { countEl.textContent = `${len}`; }
        }
    }

    function runTypewriter(log, msgIdx, fullText) {
        stopTypewriter();
        const slot = log?.querySelector(`[data-msg-idx="${msgIdx}"] .cchat-bubble [data-cc-tw]`);
        if (!slot || !fullText) { return; }
        typewriterTargetKey = targetKey(state.target);
        let cursor = 0;
        const step = fullText.length > 500 ? 6 : (fullText.length > 220 ? 3 : 2);
        const intervalMs = fullText.length > 500 ? 14 : 18;
        typewriterTimer = setInterval(() => {
            if (!state.open || typewriterTargetKey !== targetKey(state.target)) { stopTypewriter(); return; }
            cursor = Math.min(fullText.length, cursor + step);
            // html-safe: formatReply() escapes input with esc() before adding safe tags
            slot.innerHTML = formatReply(fullText.slice(0, cursor));
            if (pinnedToBottom && log) { log.scrollTop = log.scrollHeight; }
            if (cursor >= fullText.length) { stopTypewriter(); renderDialog(); }
        }, intervalMs);
    }

    function deliverRecordedAudio(clip) {
        const provider = registry.get(state.target.kind) || registry.get(defaultKind);
        const target = provider?.resolve(state.target.id);
        if (!provider || !target) { return; }
        if (typeof provider.sendAudio === "function") { provider.sendAudio(target, clip, makeCtx()); return; }
        const key = targetKey(target);
        const list = extraAudioByTarget.get(key) || [];
        const createdAt = new Date().toISOString();
        list.push({ role: "user", content: "", audio: { url: clip.url, durationSec: clip.durationSec, label: "Voice message" }, createdAt });
        extraAudioByTarget.set(key, list);
        audioStore.saveClip(key, { ...clip, createdAt, label: "Voice message" });
        pinnedToBottom = true;
        renderDialog();
    }

    function bindCommonNav(dlg, ctx) {
        dlg.querySelectorAll("[data-cc-close]").forEach(b => b.addEventListener("click", close));
        dlg.querySelectorAll("[data-cc-home]").forEach(b => b.addEventListener("click", () => { if (!state.streaming) { openHome(); } }));
        dlg.querySelectorAll("[data-cc-new]").forEach(b => b.addEventListener("click", () => { state.view = "connect"; renderDialog(); }));
        dlg.querySelectorAll("[data-cc-settings]").forEach(b => b.addEventListener("click", async () => {
            if (state.streaming) { return; }
            state.prevView = state.view === "settings" ? "home" : state.view;
            state.view = "settings";
            renderDialog();
            const perm = await queryMicPermission();
            if (perm !== micPermState && state.open && state.view === "settings") { micPermState = perm; renderDialog(); }
        }));
        dlg.querySelectorAll("[data-cc-set-back]").forEach(b => b.addEventListener("click", () => {
            state.view = state.prevView === "thread" ? "thread" : "home";
            renderDialog();
        }));
        dlg.querySelectorAll("[data-cc-filter]").forEach(b => b.addEventListener("click", () => {
            state.filter = b.dataset.ccFilter || "all";
            renderDialog();
        }));
        dlg.querySelectorAll("[data-cc-open]").forEach(b => b.addEventListener("click", () => {
            openThread(b.dataset.ccOpen, b.dataset.ccFid || null);
        }));
        dlg.querySelectorAll("[data-cc-clear-search]").forEach(b => b.addEventListener("click", () => {
            state.query = "";
            state.filter = "all";
            renderDialog();
        }));
        const actions = typeof getConnectActions === "function" ? getConnectActions(ctx) : [];
        dlg.querySelectorAll("[data-cc-connect-idx]").forEach(b => b.addEventListener("click", () => actions[Number(b.dataset.ccConnectIdx)]?.onSelect?.(ctx)));
        const search = dlg.querySelector("#cchatSearch");
        if (search) {
            search.addEventListener("input", () => {
                state.query = search.value;
                renderDialog();
                const next = dlgEl?.querySelector("#cchatSearch");
                if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
            });
        }
    }

    function bindComposerControls(scope, { provider, target, ctx, key }) {
        const inpEl = scope.querySelector("#cchatInput");
        const sendEl = scope.querySelector(".cchat-send:not(.stop):not([data-cc-rec-send])");
        const cntEl = scope.querySelector("#cchatCount");
        if (inpEl) {
            const savedDraft = drafts.get(key) || "";
            if (savedDraft) {
                inpEl.value = savedDraft;
                inpEl.style.height = "auto";
                inpEl.style.height = `${Math.min(110, inpEl.scrollHeight)}px`;
            }
            syncComposerState(inpEl, sendEl, cntEl);
            inpEl.addEventListener("input", () => {
                drafts.set(key, inpEl.value);
                inpEl.style.height = "auto";
                inpEl.style.height = `${Math.min(110, inpEl.scrollHeight)}px`;
                syncComposerState(inpEl, sendEl, cntEl);
            });
            inpEl.addEventListener("keydown", e => {
                const enterToSend = settings.read().enterToSend;
                const trigger = enterToSend ? (e.key === "Enter" && !e.shiftKey) : (e.key === "Enter" && (e.ctrlKey || e.metaKey));
                if (trigger) { e.preventDefault(); if (inpEl.value.trim()) { scope.requestSubmit(); } }
            });
        }

        const refreshComposer = () => {
            const formEl = dlgEl?.querySelector("#cchatForm");
            if (!formEl) { renderDialog(); return; }
            const isStreaming = Boolean(provider.capabilities?.streaming) && state.streaming;
            // html-safe: renderComposerHtml escapes all provider strings via esc()
            formEl.innerHTML = `${renderComposerHtml({ provider, target, ctx, isStreaming, recordingState, recordingSec, hasDictationEngine: typeof createDictationEngine === "function" })}${renderComposerHintHtml(settings.read().enterToSend)}`;
            bindComposerControls(formEl, { provider, target, ctx, key });
        };

        scope.querySelectorAll("[data-cc-dictate]").forEach(b => b.addEventListener("click", () => {
            if (recordingState !== "idle" || state.streaming) { return; }
            if (b.dataset.listening === "1") {
                activeDictation?.stop();
                return;
            }
            const hasCustomEngine = typeof createDictationEngine === "function";
            if (!hasCustomEngine && !canDictate()) { notify("Voice dictation isn't supported in this browser.", { tone: "info" }); return; }
            if (!hasCustomEngine && typeof navigator !== "undefined" && navigator.onLine === false) {
                notify("Voice dictation isn't available offline. Type your message instead.", { tone: "info" });
                return;
            }
            activeDictation?.stop();
            const resetBtn = () => {
                b.dataset.listening = "0";
                b.setAttribute("aria-pressed", "false");
                b.classList.remove("is-listening");
                b.innerHTML = "⌨️";
            };
            const dict = createSpeechDictation({
                lang: typeof getDictationLang === "function" ? getDictationLang() : "", engine: hasCustomEngine ? createDictationEngine : null,
                onResult: transcript => {
                    const input = dlgEl?.querySelector("#cchatInput");
                    if (!input) { return; }
                    const base = input.value || "";
                    const sep = !base.trim() ? "" : (/\s$/.test(base) ? "" : " ");
                    input.value = `${base}${sep}${String(transcript).trim()}`;
                    input.dispatchEvent(new Event("input", { bubbles: true }));
                    input.focus?.();
                },
                onError: code => {
                    const msg = typeof formatDictationError === "function"
                        ? formatDictationError(code)
                        : ((code === "not-allowed" || code === "service-not-allowed" || code === "mic-denied")
                            ? "Microphone permission was blocked."
                            : (code === "network"
                                ? "Voice dictation needs a connection on this browser."
                                : (code === "no-speech" ? "Didn't catch any speech." : "Voice dictation stopped.")));
                    notify(msg, { tone: code === "no-speech" ? "info" : "warn" });
                },
                onEnd: () => {
                    if (activeDictation === dict) { activeDictation = null; }
                    resetBtn();
                },
            });
            if (!dict) { return; }
            activeDictation = dict;
            b.dataset.listening = "1";
            b.setAttribute("aria-pressed", "true");
            b.classList.add("is-listening");
            // html-safe: static SVG icon from chat-icons.js
            b.innerHTML = ICONS.stop;
            try {
                dict.start();
            } catch {
                activeDictation = null;
                resetBtn();
                notify("Couldn't start voice dictation.", { tone: "warn" });
            }
        }));
        scope.querySelectorAll("[data-cc-mic]").forEach(b => b.addEventListener("click", async () => {
            if (recordingState !== "idle" || state.streaming) { return; }
            if (!canRecordAudio()) { notify("Voice recording requires a supported browser on HTTPS or localhost.", { tone: "warn" }); return; }
            recordingState = "starting";
            recordingSec = 0;
            refreshComposer();
            activeRecorder = createVoiceRecorder({
                onTick: sec => {
                    recordingSec = sec;
                    const tEl = dlgEl?.querySelector("#cchatRecTime");
                    if (tEl) { tEl.textContent = formatDuration(sec); }
                },
                onDone: clip => {
                    recordingState = "idle";
                    recordingSec = 0;
                    if (!clip?.blob || clip.blob.size === 0) { refreshComposer(); notify("Recording was too short. Try again.", { tone: "warn" }); return; }
                    deliverRecordedAudio(clip);
                },
                onError: err => {
                    recordingState = "idle";
                    recordingSec = 0;
                    refreshComposer();
                    const name = err?.name || "";
                    const msg = (name === "NotAllowedError" || name === "PermissionDeniedError")
                        ? "Microphone permission was denied."
                        : (name === "NotFoundError" ? "No microphone was found on this device." : "Could not access microphone.");
                    notify(msg, { tone: "warn" });
                },
            });
            const started = await activeRecorder.start();
            if (recordingState !== "starting") { if (started) { activeRecorder?.cancel(); } return; }
            if (started) { recordingState = "recording"; recordingSec = 0; refreshComposer(); }
        }));
        scope.querySelectorAll("[data-cc-rec-cancel]").forEach(b => b.addEventListener("click", () => {
            activeRecorder?.cancel(); activeRecorder = null; recordingState = "idle"; recordingSec = 0; refreshComposer();
        }));
        scope.querySelectorAll("[data-cc-rec-send]").forEach(b => b.addEventListener("click", () => activeRecorder?.stop()));
        scope.querySelectorAll("[data-cc-stop]").forEach(b => b.addEventListener("click", () => { stopTypewriter(); state.abort?.abort(); }));
    }

    function bindThreadEvents({ dlg, provider, target, ctx, displayHistory, typewriterIdx, typewriterText }) {
        const log = dlg.querySelector("#cchatLog");
        const jumpBtn = dlg.querySelector("#cchatJump");
        if (log) {
            const unseenEl = scrollToUnseenOnBind ? log.querySelector("#cchatUnseen") : null;
            if (unseenEl) { log.scrollTop = Math.max(0, unseenEl.offsetTop - 24); scrollToUnseenOnBind = false; pinnedToBottom = false; }
            else { log.scrollTop = log.scrollHeight; pinnedToBottom = true; }
            if (jumpBtn) {
                syncScrollPill(log, jumpBtn);
                log.addEventListener("scroll", () => syncScrollPill(log, jumpBtn), { passive: true });
                jumpBtn.addEventListener("click", () => { log.scrollTo({ top: log.scrollHeight, behavior: "smooth" }); pinnedToBottom = true; jumpBtn.hidden = true; });
            }
            if (typewriterIdx >= 0 && typewriterText) { runTypewriter(log, typewriterIdx, typewriterText); }
        }

        const key = targetKey(target);
        const form = dlg.querySelector("#cchatForm");
        if (form) {
            form.addEventListener("submit", e => {
                e.preventDefault();
                const inp = form.querySelector("#cchatInput");
                const text = inp?.value || "";
                if (!text.trim()) { return; }
                drafts.delete(key);
                if (inp) { inp.value = ""; inp.style.height = "auto"; }
                sendPrompt(text);
            });
            bindComposerControls(form, { provider, target, ctx, key });
            const isTouch = typeof window !== "undefined" && window.matchMedia?.("(max-width: 600px)").matches;
            if (!state.streaming && !isTouch) { form.querySelector("#cchatInput")?.focus(); }
        }

        dlg.querySelectorAll("[data-cc-autoread-keep]").forEach(b => b.addEventListener("click", () => {
            settings.update({ autoRead: true, autoReadPrompted: true });
            b.closest(".cchat-autoread-bar")?.remove();
        }));
        dlg.querySelectorAll("[data-cc-autoread-off]").forEach(b => b.addEventListener("click", () => {
            stopSpeaking();
            speakingIdx = null;
            syncPlaybackUI();
            settings.update({ autoRead: false, autoReadPrompted: true });
            b.closest(".cchat-autoread-bar")?.remove();
        }));

        dlg.querySelectorAll("[data-cc-audio-play]").forEach(b => b.addEventListener("click", () => {
            const idx = Number(b.dataset.ccAudioPlay);
            const audio = displayHistory[idx]?.audio;
            if (!audio) { return; }
            if (playingAudioIdx === idx) { stopAudioPlayback(); syncPlaybackUI(); return; }
            stopAudioPlayback();
            playingAudioIdx = idx;
            syncPlaybackUI();
            if (audio.url) {
                activeAudioEl = new Audio(audio.url);
                activeAudioEl.addEventListener("ended", () => { stopAudioPlayback(); syncPlaybackUI(); });
                activeAudioEl.addEventListener("error", () => { stopAudioPlayback(); syncPlaybackUI(); notify("Could not play audio.", { tone: "warn" }); });
                activeAudioEl.play().catch(() => { stopAudioPlayback(); syncPlaybackUI(); });
            } else if (audio.synthKind) {
                playSynthClip(audio.synthKind);
                setTimeout(() => { if (playingAudioIdx === idx) { playingAudioIdx = null; syncPlaybackUI(); } }, Math.max(450, (audio.durationSec || 1) * 600));
            }
        }));
        dlg.querySelectorAll("[data-cc-listen]").forEach(b => b.addEventListener("click", () => {
            const idx = Number(b.dataset.ccListen);
            const text = displayHistory[idx]?.content || "";
            if (!text) { return; }
            if (speakingIdx === idx || b.classList.contains("is-playing")) {
                stopSpeaking();
                speakingIdx = null;
                syncPlaybackUI();
                return;
            }
            stopAudioPlayback();
            speakingIdx = idx;
            const prefs = settings.read();
            syncPlaybackUI();
            speakMessage(text, {
                voiceURI: prefs.voiceURI,
                rate: prefs.speechRate,
                gender: target.gender || "",
                onEnd: () => { if (speakingIdx === idx) { speakingIdx = null; syncPlaybackUI(); } },
            });
        }));
        dlg.querySelectorAll("[data-cc-regen]").forEach(b => b.addEventListener("click", () => {
            if (state.streaming) { return; }
            stopTypewriter(); stopAudioPlayback(); provider.onRegenerate?.(target, makeCtx());
        }));
        dlg.querySelectorAll("[data-cc-prompt]").forEach(b => b.addEventListener("click", () => sendPrompt(b.dataset.ccPrompt)));
        dlg.querySelectorAll("[data-cc-copy]").forEach(b => b.addEventListener("click", () => {
            const text = displayHistory[Number(b.dataset.ccCopy)]?.content || "";
            if (!text) { return; }
            navigator.clipboard?.writeText(text).then(() => {
                // html-safe: static SVG icon + fixed label
                b.innerHTML = renderCopyBtnHtml(true);
                b.classList.add("copied");
                setTimeout(() => {
                    // html-safe: static SVG icon + fixed label
                    b.innerHTML = renderCopyBtnHtml(false);
                    b.classList.remove("copied");
                }, 1400);
                notify("Copied reply.");
            }).catch(() => notify("Could not copy reply.", { tone: "warn" }));
        }));
        dlg.querySelectorAll("[data-cc-card-confirm]").forEach(b => b.addEventListener("click", async () => {
            const msg = displayHistory[Number(b.dataset.ccCardConfirm)];
            if (!msg?.card || msg.card.status !== "pending" || !bridge) { return; }
            const res = await bridge.executeProposal(msg.card);
            if (res?.ok) {
                msg.card.status = "confirmed";
                memory.recordConfirmedAction(msg.card);
                notify(`${msg.card.title} confirmed.`);
                onRedrawHost();
                renderDialog();
            } else {
                notify(res?.error || "Could not complete action.", { tone: "warn" });
            }
        }));
        dlg.querySelectorAll("[data-cc-card-cancel]").forEach(b => b.addEventListener("click", () => {
            const msg = displayHistory[Number(b.dataset.ccCardCancel)];
            if (!msg?.card || msg.card.status !== "pending") { return; }
            msg.card.status = "cancelled";
            notify("Dismissed.");
            renderDialog();
        }));
        provider.bindEvents?.(dlg, target, ctx);
    }

    function bindSettingsEvents(dlg) {
        dlg.querySelector("#cchatVoiceSelect")?.addEventListener("change", e => settings.update({ voiceURI: e.target.value }));
        dlg.querySelectorAll("[data-cc-rate]").forEach(b => b.addEventListener("click", () => { settings.update({ speechRate: Number(b.dataset.ccRate) || 1.0 }); renderDialog(); }));
        dlg.querySelector("#cchatAutoRead")?.addEventListener("change", e => settings.update({ autoRead: Boolean(e.target.checked) }));
        dlg.querySelector("#cchatLocaleSelect")?.addEventListener("change", e => { settings.update({ locale: e.target.value, addressStyle: "" }); renderDialog(); });
        dlg.querySelectorAll("[data-cc-address]").forEach(b => b.addEventListener("click", () => { settings.update({ addressStyle: b.dataset.ccAddress }); renderDialog(); }));
        dlg.querySelector("#cchatSmartSuggest")?.addEventListener("change", e => settings.update({ smartSuggestions: Boolean(e.target.checked) }));
        dlg.querySelector("#cchatTypingEffect")?.addEventListener("change", e => settings.update({ typingEffect: Boolean(e.target.checked) }));
        dlg.querySelector("#cchatEnterSend")?.addEventListener("change", e => settings.update({ enterToSend: Boolean(e.target.checked) }));
        dlg.querySelector("#cchatShowTimes")?.addEventListener("change", e => settings.update({ showTimestamps: Boolean(e.target.checked) }));
        dlg.querySelectorAll("[data-cc-density]").forEach(b => b.addEventListener("click", () => { settings.update({ density: b.dataset.ccDensity === "compact" ? "compact" : "comfortable" }); renderDialog(); }));
        dlg.querySelectorAll("[data-cc-preview-voice]").forEach(b => b.addEventListener("click", () => {
            const prefs = settings.read();
            speakMessage("Hi! This is how your chat replies will sound.", { voiceURI: prefs.voiceURI, rate: prefs.speechRate });
        }));
        dlg.querySelectorAll("[data-cc-mic-perm]").forEach(b => b.addEventListener("click", async () => {
            const res = await requestMicPermission();
            micPermState = res.state;
            renderDialog();
            if (res.state === "granted") { notify("Microphone permission allowed."); }
            else if (res.error) { notify(res.error, { tone: "warn" }); }
        }));
        dlg.querySelectorAll("[data-cc-clear-conv]").forEach(b => b.addEventListener("click", async () => {
            const provider = registry.get(state.target.kind) || registry.get(defaultKind);
            const target = provider?.resolve(state.target.id);
            if (!provider || !target) { return; }
            const ok = await showInChatConfirm(`Clear this conversation with ${target.name}?`, { title: "Clear conversation", confirmLabel: "Clear", cancelLabel: "Keep", tone: "danger" });
            if (!ok) { return; }
            stopTypewriter(); stopAudioPlayback(); drafts.delete(targetKey(target)); extraAudioByTarget.delete(targetKey(target));
            audioStore.clearTarget(targetKey(target));
            provider.onClear?.(target, makeCtx());
            notify("Conversation cleared.");
        }));
        dlg.querySelectorAll("[data-cc-reset-settings]").forEach(b => b.addEventListener("click", () => { settings.reset(); notify("Chat settings reset to defaults."); renderDialog(); }));
        if (canSpeak() && typeof window.speechSynthesis.addEventListener === "function") {
            window.speechSynthesis.addEventListener("voiceschanged", () => { if (state.open && state.view === "settings") { renderDialog(); } }, { once: true });
        }
    }

    function renderDialog() {
        const dlg = ensureDialog();
        const ctx = makeCtx();
        const prefs = settings.read();

        if (state.view === "home") {
            const allRows = buildConversationList({ registry, ctx, getCombinedHistory, drafts, targetKey, query: state.query });
            // html-safe: all interpolated fields escaped via esc()
            dlg.innerHTML = renderHomeView({ allRows, state, prefs, resolveAccent, getDefaultAccent, formatTime });
            bindCommonNav(dlg, ctx);
            return;
        }
        if (state.view === "settings") {
            const isThread = state.prevView === "thread";
            const provider = isThread ? (registry.get(state.target.kind) || registry.get(defaultKind)) : null;
            const target = isThread ? provider?.resolve(state.target.id) : null;
            const histCount = target ? getCombinedHistory(provider, target, ctx).length : 0;
            const canClear = Boolean(target && provider?.capabilities?.clear && histCount > 0);
            // html-safe: all interpolated fields escaped via esc()
            dlg.innerHTML = renderSettingsView({ prefs, micPermState, target, histCount, canClear });
            bindCommonNav(dlg, ctx);
            bindSettingsEvents(dlg);
            return;
        }
        if (state.view === "connect") {
            const actions = typeof getConnectActions === "function" ? getConnectActions(ctx) : [];
            // html-safe: all interpolated fields escaped via esc()
            dlg.innerHTML = renderConnectView({ targets: registry.listTargets(), actions, resolveAccent, getDefaultAccent });
            bindCommonNav(dlg, ctx);
            return;
        }

        const provider = registry.get(state.target.kind) || registry.get(defaultKind);
        const target = provider?.resolve(state.target.id);
        if (!provider || !target) {
            state.view = "home";
            renderDialog();
            return;
        }
        const accentColor = resolveAccent(target.color || getDefaultAccent());
        const status = provider.getStatus(target, ctx);
        const displayHistory = getCombinedHistory(provider, target, ctx);
        const caps = provider.capabilities || {};
        const key = targetKey(target);
        const prevCount = renderedCounts.has(key) ? renderedCounts.get(key) : displayHistory.length;
        renderedCounts.set(key, displayHistory.length);
        const body = renderThreadBody({
            provider,
            target,
            ctx,
            displayHistory,
            caps,
            accentColor,
            prefs,
            isStreamingState: state.streaming,
            reducedMotion: prefersReducedMotion(),
            prevCount,
            activeUnseenIdx,
            speakingIdx,
            formatTime,
        });
        const bannerHtml = typeof provider.renderBanner === "function" ? provider.renderBanner(target, ctx) : "";
        const headerActions = typeof provider.renderHeaderActions === "function" ? provider.renderHeaderActions(target, ctx) : "";
        const actionBar = typeof provider.renderActionBar === "function" ? provider.renderActionBar(target, ctx) : "";
        const isStreaming = Boolean(caps.streaming) && state.streaming;
        const lastIdx = displayHistory.length - 1;
        const lastMsg = lastIdx >= 0 ? displayHistory[lastIdx] : null;
        const suggestions = prefs.smartSuggestions && !isStreaming && displayHistory.length > 0
            ? buildSmartSuggestions({ lastMessage: lastMsg, provider, target, history: displayHistory, ctx })
            : [];
        // html-safe: all interpolated fields escaped via esc() or formatReply()
        dlg.innerHTML = renderThreadShell({ provider, target, ctx, accentColor, status, prefs, isStreaming, bannerHtml, bodyHtml: body.html, headerActions, actionBar, recordingState, recordingSec, hasDictationEngine: typeof createDictationEngine === "function", suggestions });
        bindCommonNav(dlg, ctx);
        bindThreadEvents({ dlg, provider, target, ctx, displayHistory, typewriterIdx: body.typewriterIdx, typewriterText: body.typewriterText });

        if (prefs.autoRead && canSpeak() && !isStreaming && lastMsg?.role === "assistant" && lastMsg.content && lastIdx >= prevCount) {
            const readKey = `${key}:${displayHistory.length}:${String(lastMsg.content).slice(0, 32)}`;
            if (readKey !== lastAutoReadKey) {
                lastAutoReadKey = readKey;
                speakingIdx = lastIdx;
                syncPlaybackUI();
                speakMessage(lastMsg.content, {
                    voiceURI: prefs.voiceURI,
                    rate: prefs.speechRate,
                    gender: target.gender || "",
                    onEnd: () => {
                        if (speakingIdx === lastIdx) {
                            speakingIdx = null;
                            syncPlaybackUI();
                        }
                    },
                });
            }
        }
    }

    function updateStreamingBubble(text) {
        pendingStreamText = text;
        if (streamRaf !== null) { return; }
        streamRaf = requestAnimationFrame(() => {
            streamRaf = null;
            const nextText = pendingStreamText;
            pendingStreamText = null;
            if (nextText === null) { return; }
            const log = dlgEl?.querySelector("#cchatLog");
            const last = log?.querySelector(".cchat-msg.ai.streaming .cchat-bubble");
            if (!last) { return; }
            // html-safe: formatReply() escapes input with esc() before adding safe tags
            last.innerHTML = formatReply(nextText);
            if (pinnedToBottom) { log.scrollTop = log.scrollHeight; }
            else { syncScrollPill(log, dlgEl?.querySelector("#cchatJump")); }
        });
    }

    async function sendPrompt(raw) {
        const prompt = String(raw || "").trim();
        const provider = registry.get(state.target.kind) || registry.get(defaultKind);
        const target = provider?.resolve(state.target.id);
        if (!provider || !target) { return; }
        if (bridge && isConfirmPhrase(prompt)) {
            const history = getCombinedHistory(provider, target, makeCtx());
            const pending = [...history].reverse().find(m => m?.card?.kind === "action" && m.card.status === "pending");
            if (pending) {
                const res = await bridge.executeProposal(pending.card);
                if (res?.ok) {
                    pending.card.status = "confirmed";
                    notify(`${pending.card.title} confirmed.`);
                    onRedrawHost();
                } else {
                    notify(res?.error || "Could not complete action.", { tone: "warn" });
                }
                renderDialog();
                return;
            }
        }
        stopTypewriter(); stopAudioPlayback(); pinnedToBottom = true;
        await provider.send(target, prompt, makeCtx());
    }

    function openHome() {
        if (state.streaming) { return; }
        stopTypewriter(); stopAudioPlayback(); markCurrentSeen();
        registry.get(state.target.kind)?.onClose?.();
        state.view = "home";
        const dlg = ensureDialog();
        state.open = true;
        renderDialog();
        if (!dlg.open) { dlg.showModal(); }
    }

    async function openThread(kind = defaultKind, id = null) {
        const provider = registry.get(kind) || registry.get(defaultKind);
        const target = provider?.resolve(id);
        if (!provider || !target) { return; }
        stopTypewriter(); stopAudioPlayback();
        if (state.view === "thread") { markCurrentSeen(); }
        if (state.target.kind !== target.kind) { registry.get(state.target.kind)?.onClose?.(); }
        state.target = { kind: target.kind, id: target.id };
        state.view = "thread";
        const key = targetKey(target);
        const initialHistory = getCombinedHistory(provider, target, makeCtx());
        const seen = lastSeenCounts.has(key) ? lastSeenCounts.get(key) : initialHistory.length;
        if (seen > 0 && seen < initialHistory.length) { activeUnseenIdx = seen; scrollToUnseenOnBind = true; }
        else { activeUnseenIdx = null; scrollToUnseenOnBind = false; }
        renderedCounts.set(key, initialHistory.length);
        const dlg = ensureDialog();
        state.open = true;
        pinnedToBottom = !scrollToUnseenOnBind;
        renderDialog();
        if (!dlg.open) { dlg.showModal(); }
        if (!loadedAudioKeys.has(key)) {
            loadedAudioKeys.add(key);
            audioStore.loadClips(key).then(clips => {
                if (!clips.length) { return; }
                const existing = extraAudioByTarget.get(key) || [];
                const hydrated = clips.map(c => ({
                    role: "user",
                    content: "",
                    audio: {
                        url: typeof URL !== "undefined" && URL.createObjectURL ? URL.createObjectURL(c.blob) : "",
                        durationSec: c.durationSec,
                        label: c.label || "Voice message",
                    },
                    createdAt: c.createdAt,
                }));
                extraAudioByTarget.set(key, [...hydrated, ...existing]);
                if (state.open && state.view === "thread" && targetKey(state.target) === key) {
                    renderDialog();
                }
            });
        }
        await provider.onOpen?.(target, makeCtx());
        provider.onSelect?.(target, makeCtx());
    }

    function close() {
        markCurrentSeen(); stopTypewriter(); stopAudioPlayback();
        if (dlgEl?.open) { dlgEl.close(); }
    }

    return { open: openThread, openHome, openThread, close, renderDialog, updateStreamingBubble, getState: () => ({ ...state }), registry };
}
