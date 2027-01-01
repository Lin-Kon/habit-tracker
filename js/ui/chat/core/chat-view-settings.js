/* chat-view-settings.js: pure view renderer for global and per-conversation chat settings. */

import { canSpeak, listVoices, requestMicPermission, speakMessage } from "./chat-audio.js";
import { ICONS } from "./chat-icons.js";
import { getLocalePack, listLocalePacks } from "./chat-locale.js";
import { esc } from "./chat-markdown.js";

const RATE_PRESETS = [0.8, 1.0, 1.15, 1.3, 1.5];

const MIC_COPY = {
    granted: "Reported allowed — use Test mic to verify",
    webview: "Embedded browser (like VS Code) may block microphone — open in Chrome or Edge",
    denied: "Blocked in browser settings — allow Microphone for this site and reload",
    "no-mic": "No active microphone detected — check device or OS sound settings",
    unsupported: "Requires HTTPS or localhost in a supported browser",
};

function renderConvSection({ target, histCount, canClear }) {
    if (!target) { return ""; }
    const countLabel = `${histCount} ${histCount === 1 ? "message" : "messages"} in thread`;
    const clearBtn = canClear ? `<button type="button" class="cchat-chip cchat-danger-btn" data-cc-clear-conv="1">${ICONS.trash} Clear</button>` : "";
    return `<div class="cchat-section-lbl">This conversation</div>
                <div class="cchat-set-group">
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>${esc(target.emoji)} ${esc(target.name)}</b><small>${countLabel}</small></span>
                        ${clearBtn}
                    </div>
                </div>`;
}

function renderMicRow(micPermState) {
    const micCopy = MIC_COPY[micPermState] || "Allow microphone to record voice notes";
    const micLabel = micPermState === "granted" ? "Test mic" : (micPermState === "denied" || micPermState === "webview" || micPermState === "no-mic" ? "Retry" : "Allow mic");
    const micActionHtml = micPermState === "unsupported"
        ? `<span class="cchat-row-role">Unavailable</span>`
        : `<button type="button" class="cchat-chip" data-cc-mic-perm="1">${ICONS.mic} ${micLabel}</button>`;
    return `<div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>Microphone permission</b><small>${esc(micCopy)}</small></span>
                        ${micActionHtml}
                    </div>`;
}

function renderVoiceSection({ prefs, micPermState }) {
    const speakOk = canSpeak();
    const disabledAttr = speakOk ? "" : " disabled";
    const voiceOptions = [
        `<option value=""${!prefs.voiceURI ? " selected" : ""}>System default</option>`,
        ...listVoices().map(v => `<option value="${esc(v.voiceURI)}"${prefs.voiceURI === v.voiceURI ? " selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`),
    ].join("");
    const rateButtons = RATE_PRESETS.map(r => `<button type="button" class="cchat-seg-btn${Number(prefs.speechRate) === r ? " on" : ""}" data-cc-rate="${r}">${r}×</button>`).join("");
    const autoReadChecked = prefs.autoRead ? " checked" : "";
    const previewNote = speakOk ? "Hear a quick sample" : "Speech not supported in this browser";

    return `<div class="cchat-section-lbl">Voice &amp; audio</div>
                <div class="cchat-set-group">
                    ${renderMicRow(micPermState)}
                    <label class="cchat-set-row is-col">
                        <span class="cchat-set-title">Reply voice</span>
                        <select class="cchat-select" id="cchatVoiceSelect" aria-label="Select chat voice"${disabledAttr}>${voiceOptions}</select>
                    </label>
                    <div class="cchat-set-row is-col">
                        <span class="cchat-set-title">Speaking speed</span>
                        <div class="cchat-seg" role="group" aria-label="Speaking speed">${rateButtons}</div>
                    </div>
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>Auto-read replies</b><small>Speak new replies automatically</small></span>
                        <input type="checkbox" class="cchat-toggle" id="cchatAutoRead"${autoReadChecked} />
                    </div>
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>Test selected voice</b><small>${previewNote}</small></span>
                        <button type="button" class="cchat-chip" data-cc-preview-voice="1"${disabledAttr}>${ICONS.volume} Preview</button>
                    </div>
                </div>`;
}

function renderLocaleSection(prefs) {
    const pack = getLocalePack(prefs.locale);
    const curAddress = pack.addressOptions.some(o => o.value === prefs.addressStyle) ? prefs.addressStyle : pack.defaultAddress;
    const localeOptions = listLocalePacks().map(p => `<option value="${esc(p.code)}"${prefs.locale === p.code ? " selected" : ""}>${esc(p.label)}</option>`).join("");
    const addressButtons = pack.addressOptions.map(o => `<button type="button" class="cchat-seg-btn${curAddress === o.value ? " on" : ""}" data-cc-address="${esc(o.value)}">${esc(o.label)}</button>`).join("");

    return `<div class="cchat-section-lbl">Language &amp; local tone</div>
                <div class="cchat-set-group">
                    <label class="cchat-set-row is-col">
                        <span class="cchat-set-title">Language</span>
                        <select class="cchat-select" id="cchatLocaleSelect" aria-label="Select chat language">
                            <option value=""${!prefs.locale ? " selected" : ""}>Follow browser / app</option>
                            ${localeOptions}
                        </select>
                    </label>
                    <div class="cchat-set-row is-col">
                        <span class="cchat-set-title">How to address you</span>
                        <div class="cchat-seg" role="group" aria-label="Address style">${addressButtons}</div>
                    </div>
                </div>`;
}

function renderMessagesSection(prefs) {
    const toggles = [
        ["cchatTypingEffect", "Typing effect", "Reveal new replies letter by letter", prefs.typingEffect],
        ["cchatSmartSuggest", "Smart suggestions", "Show follow-up prompt ideas after replies", prefs.smartSuggestions],
        ["cchatEnterSend", "Enter to send", "When off, use Ctrl/Cmd + Enter", prefs.enterToSend],
        ["cchatShowTimes", "Show timestamps", "Display time below messages", prefs.showTimestamps],
    ].map(([id, label, desc, on]) => `<div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>${label}</b><small>${desc}</small></span>
                        <input type="checkbox" class="cchat-toggle" id="${id}"${on ? " checked" : ""} />
                    </div>`).join("");
    const densityBtns = ["comfortable", "compact"].map(d => `<button type="button" class="cchat-seg-btn${prefs.density === d ? " on" : ""}" data-cc-density="${d}">${d === "comfortable" ? "Comfortable" : "Compact"}</button>`).join("");

    return `<div class="cchat-section-lbl">Messages</div>
                <div class="cchat-set-group">
                    ${toggles}
                    <div class="cchat-set-row is-col">
                        <span class="cchat-set-title">Message density</span>
                        <div class="cchat-seg" role="group" aria-label="Message density">${densityBtns}</div>
                    </div>
                </div>`;
}

export function renderSettingsView({
    prefs,
    micPermState,
    target = null,
    histCount = 0,
    canClear = false,
}) {
    const title = target ? `${esc(target.name)} settings` : "Chat settings";
    return `
        <div class="cchat-shell" data-density="${esc(prefs.density)}">
            <header class="cchat-hd">
                <div class="cchat-hd-top">
                    <div class="cchat-id">
                        <button type="button" class="cchat-iconbtn cchat-back" data-cc-set-back="1" aria-label="Back">${ICONS.back}</button>
                        <div class="cchat-id-text">
                            <h2 id="cchatTitle">${title}</h2>
                            <span class="cchat-pill">Applies only to chat</span>
                        </div>
                    </div>
                    <div class="cchat-hd-acts">
                        <button type="button" class="cchat-iconbtn cchat-close" data-cc-close="1" aria-label="Close chat">${ICONS.close}</button>
                    </div>
                </div>
            </header>
            <div class="cchat-inbox cchat-settings">
                ${renderConvSection({ target, histCount, canClear })}
                ${renderVoiceSection({ prefs, micPermState })}
                ${renderLocaleSection(prefs)}
                ${renderMessagesSection(prefs)}
                <div class="cchat-set-foot">
                    <button type="button" class="cchat-chip" data-cc-reset-settings="1">Reset chat defaults</button>
                </div>
            </div>
        </div>`;
}

export function bindSettingsEvents(dlg, {
    settings,
    renderDialog,
    notify,
    showInChatConfirm,
    registry,
    defaultKind,
    state,
    makeCtx,
    stopTypewriter,
    stopAudioPlayback,
    drafts,
    extraAudioByTarget,
    audioStore,
    targetKey,
    onMicPermChange,
}) {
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
        onMicPermChange(res.state);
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
