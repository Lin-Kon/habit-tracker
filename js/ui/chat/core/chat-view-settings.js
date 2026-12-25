/* chat-view-settings.js: pure view renderer for global and per-conversation chat settings. */

import { canSpeak, listVoices } from "./chat-audio.js";
import { ICONS } from "./chat-icons.js";
import { getLocalePack, listLocalePacks } from "./chat-locale.js";
import { esc } from "./chat-markdown.js";

const RATE_PRESETS = [0.8, 1.0, 1.15, 1.3, 1.5];

export function renderSettingsView({
    prefs,
    micPermState,
    target = null,
    histCount = 0,
    canClear = false,
}) {
    const voices = listVoices();
    const voiceOptions = [
        `<option value=""${!prefs.voiceURI ? " selected" : ""}>System default</option>`,
        ...voices.map(v => `<option value="${esc(v.voiceURI)}"${prefs.voiceURI === v.voiceURI ? " selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`),
    ].join("");

    const convSectionHtml = target
        ? `<div class="cchat-section-lbl">This conversation</div>
                <div class="cchat-set-group">
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>${esc(target.emoji)} ${esc(target.name)}</b><small>${histCount} ${histCount === 1 ? "message" : "messages"} in thread</small></span>
                        ${canClear ? `<button type="button" class="cchat-chip cchat-danger-btn" data-cc-clear-conv="1">${ICONS.trash} Clear</button>` : ""}
                    </div>
                </div>`
        : "";

    const micCopy = micPermState === "granted"
        ? "Reported allowed — use Test mic to verify"
        : micPermState === "webview"
            ? "Embedded browser (like VS Code) may block microphone — open in Chrome or Edge"
            : micPermState === "denied"
                ? "Blocked in browser settings — allow Microphone for this site and reload"
                : micPermState === "unsupported"
                    ? "Requires HTTPS or localhost in a supported browser"
                    : "Allow microphone to record voice notes";
    const micActionHtml = micPermState === "unsupported"
        ? `<span class="cchat-row-role">Unavailable</span>`
        : `<button type="button" class="cchat-chip" data-cc-mic-perm="1">${ICONS.mic} ${micPermState === "granted" ? "Test mic" : (micPermState === "denied" || micPermState === "webview" ? "Retry" : "Allow mic")}</button>`;

    return `
        <div class="cchat-shell" data-density="${esc(prefs.density)}">
            <header class="cchat-hd">
                <div class="cchat-hd-top">
                    <div class="cchat-id">
                        <button type="button" class="cchat-iconbtn cchat-back" data-cc-set-back="1" aria-label="Back">${ICONS.back}</button>
                        <div class="cchat-id-text">
                            <h2 id="cchatTitle">${target ? `${esc(target.name)} settings` : "Chat settings"}</h2>
                            <span class="cchat-pill">Applies only to chat</span>
                        </div>
                    </div>
                    <div class="cchat-hd-acts">
                        <button type="button" class="cchat-iconbtn cchat-close" data-cc-close="1" aria-label="Close chat">${ICONS.close}</button>
                    </div>
                </div>
            </header>
            <div class="cchat-inbox cchat-settings">
                ${convSectionHtml}
                <div class="cchat-section-lbl">Voice &amp; audio</div>
                <div class="cchat-set-group">
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>Microphone permission</b><small>${esc(micCopy)}</small></span>
                        ${micActionHtml}
                    </div>
                    <label class="cchat-set-row is-col">
                        <span class="cchat-set-title">Reply voice</span>
                        <select class="cchat-select" id="cchatVoiceSelect" aria-label="Select chat voice"${!canSpeak() ? " disabled" : ""}>${voiceOptions}</select>
                    </label>
                    <div class="cchat-set-row is-col">
                        <span class="cchat-set-title">Speaking speed</span>
                        <div class="cchat-seg" role="group" aria-label="Speaking speed">
                            ${RATE_PRESETS.map(r => `<button type="button" class="cchat-seg-btn${Number(prefs.speechRate) === r ? " on" : ""}" data-cc-rate="${r}">${r}×</button>`).join("")}
                        </div>
                    </div>
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>Auto-read replies</b><small>Speak new replies automatically</small></span>
                        <input type="checkbox" class="cchat-toggle" id="cchatAutoRead"${prefs.autoRead ? " checked" : ""} />
                    </div>
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>Test selected voice</b><small>${canSpeak() ? "Hear a quick sample" : "Speech not supported in this browser"}</small></span>
                        <button type="button" class="cchat-chip" data-cc-preview-voice="1"${!canSpeak() ? " disabled" : ""}>${ICONS.volume} Preview</button>
                    </div>
                </div>

                <div class="cchat-section-lbl">Language &amp; local tone</div>
                <div class="cchat-set-group">
                    <label class="cchat-set-row is-col">
                        <span class="cchat-set-title">Language</span>
                        <select class="cchat-select" id="cchatLocaleSelect" aria-label="Select chat language">
                            <option value=""${!prefs.locale ? " selected" : ""}>Follow browser / app</option>
                            ${listLocalePacks().map(p => `<option value="${esc(p.code)}"${prefs.locale === p.code ? " selected" : ""}>${esc(p.label)}</option>`).join("")}
                        </select>
                    </label>
                    <div class="cchat-set-row is-col">
                        <span class="cchat-set-title">How to address you</span>
                        <div class="cchat-seg" role="group" aria-label="Address style">
                            ${(() => {
                                const pack = getLocalePack(prefs.locale);
                                const cur = pack.addressOptions.some(o => o.value === prefs.addressStyle) ? prefs.addressStyle : pack.defaultAddress;
                                return pack.addressOptions.map(o => `<button type="button" class="cchat-seg-btn${cur === o.value ? " on" : ""}" data-cc-address="${esc(o.value)}">${esc(o.label)}</button>`).join("");
                            })()}
                        </div>
                    </div>
                </div>

                <div class="cchat-section-lbl">Messages</div>
                <div class="cchat-set-group">
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>Typing effect</b><small>Reveal new replies letter by letter</small></span>
                        <input type="checkbox" class="cchat-toggle" id="cchatTypingEffect"${prefs.typingEffect ? " checked" : ""} />
                    </div>
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>Smart suggestions</b><small>Show follow-up prompt ideas after replies</small></span>
                        <input type="checkbox" class="cchat-toggle" id="cchatSmartSuggest"${prefs.smartSuggestions ? " checked" : ""} />
                    </div>
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>Enter to send</b><small>When off, use Ctrl/Cmd + Enter</small></span>
                        <input type="checkbox" class="cchat-toggle" id="cchatEnterSend"${prefs.enterToSend ? " checked" : ""} />
                    </div>
                    <div class="cchat-set-row">
                        <span class="cchat-set-copy"><b>Show timestamps</b><small>Display time below messages</small></span>
                        <input type="checkbox" class="cchat-toggle" id="cchatShowTimes"${prefs.showTimestamps ? " checked" : ""} />
                    </div>
                    <div class="cchat-set-row is-col">
                        <span class="cchat-set-title">Message density</span>
                        <div class="cchat-seg" role="group" aria-label="Message density">
                            <button type="button" class="cchat-seg-btn${prefs.density === "comfortable" ? " on" : ""}" data-cc-density="comfortable">Comfortable</button>
                            <button type="button" class="cchat-seg-btn${prefs.density === "compact" ? " on" : ""}" data-cc-density="compact">Compact</button>
                        </div>
                    </div>
                </div>

                <div class="cchat-set-foot">
                    <button type="button" class="cchat-chip" data-cc-reset-settings="1">Reset chat defaults</button>
                </div>
            </div>
        </div>`;
}
