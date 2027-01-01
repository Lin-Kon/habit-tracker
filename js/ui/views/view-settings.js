import { mentorToneCard } from "./mentor-cards.js";
import { intelligenceSummaryBlock } from "./intelligence-inspector.js";
import { cloudAccountSection } from "./settings-account.js";
import { aiSection, aiStatus } from "./settings-ai.js"; let _vMod = null, _vLoad = null; const _ensureVoice = () => (_vLoad ??= import("./settings-voice.js").then(m => { _vMod = m; return m; }).catch(() => { _vLoad = null; }));
import { storageBadge, storageSection } from "./settings-storage.js";
import { communityFeedCard, guidanceCirclesCard, peerDiscoveryCard } from "./social-cards.js";
import { state } from "#domain/state.js";
import { estimatePersonalState } from "#domain/intelligence/state-estimator.js";
import { INTENSITY_META, INTENSITY_TIERS, getIntensityMeta, normalizeIntensity } from "#domain/intensity.js";
import { TODAY, formatTime } from "#domain/time-math.js";
import { SCIENCE_PAUSE_DURATIONS, areScienceNotesVisible, getScienceNoteSummary } from "#domain/science-notes.js";
import { pauseScienceNotes, resetGuidanceIntensity, resumeAllSingleScienceNotes, resumeScienceNotes, setAccessibility, setAvatarSize, setDiscoverPref, setGuidanceIntensity, setGuidanceIntensityLocked, setKeepDays, setNotifications, setPresencePaused, setQuietHours, setRollover, setSleep, setTimeFormat, setWeekStart, setWeekend, setDateFormat } from "#application/settings-commands.js";
import { getDiscover, getPeerDiscovery, getVault } from "#application/ports.js"; import { setUiMode } from "#application/ui-mode-commands.js"; import { normalizeUiMode } from "#domain/ui-mode.js";
import { pomodoroSection } from "#ui/insights.js";

import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onInput, openSec, render } from "#ui/kit/ui-kit.js";
import { lockPanelHtml } from "./view-lock.js";

function loadSocialCards() {
    const acctOn = Boolean(state.account?.enabled);
    const peerOptedIn = Boolean(getPeerDiscovery().isPeerOptedIn());
    const memberCount = Array.isArray(state.circles?.members) ? state.circles.members.length : 0;
    const circlesBadge = memberCount
        ? `${memberCount} member${memberCount === 1 ? "" : "s"}`
        : acctOn ? "Share · Groups" : "Share";
    return html`
        ${sec("peers", "Peer discovery", peerOptedIn ? "Opted in (local)" : "Local only", peerDiscoveryCard({ embedded: true }))}
        ${sec("feed", "Community feed", acctOn ? "Posts" : "Account required", communityFeedCard({ embedded: true }))}
        ${sec("circles", "Guidance circles", circlesBadge, guidanceCirclesCard({ embedded: true }))}
    `;
}

/* view-settings.js: the Settings tab (app preferences, accessibility, notifications, privacy lock, backup, testing, rules) grouped into clear sections. */
const sec = (id, title, badge, body) => html`<details data-sec="${id}"${openSec[id] ? " open" : ""}><summary><span class="set-sum"><span>${title}</span>${badge ? html`<span class="set-badge">${badge}</span>` : ""}</span></summary><div class="set-body">${body}</div></details>`;
const opts = (list, cur) => list.map(([v, l]) => html`<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${l}</option>`);

const WEEK_NAMES = { 6: "Sat", 0: "Sun", 1: "Mon" };
const prefsSection = () => {
    const S = state.settings.sleep || { start: "01:00", end: "09:00", on: true };
    const tf = state.settings.timeFormat === "24h" ? "24h" : "12h";
    const df = state.settings.dateFormat === "long" ? "long" : "short";
    return html`
    <label class="note" for="uimode">Screen mode</label><select id="uimode">${opts([["full", "Full (all controls)"], ["simple", "Simple (beginner-friendly)"]], normalizeUiMode(state.settings?.uiMode))}</select>
    <label class="note" for="tfmt">Time format</label><select id="tfmt">${opts([
        ["12h", "12-hour (9:00 AM)"],
        ["24h", "24-hour (09:00)"]], tf)}
    </select>
    <label class="note" for="dfmt">Date format</label>
    <select id="dfmt">${opts([
            ["short", "Short (Dec 24)"],
            ["long", "Long (Thursday, December 24, 2026)"]], df)}
    </select>
    <label class="note" for="ws">First day of the week</label>
    <select id="ws">
        ${opts([[6, "Saturday"], [0, "Sunday"], [1, "Monday"]], state.settings.weekStart)}
    </select>
    <label class="note" for="wk">Weekend days (used by Weekdays and Weekends habits)</label>
    <select id="wk">${opts([
                ["5,6", "Friday and Saturday"],
                ["6,0", "Saturday and Sunday"],
                ["5", "Friday only"]], state.settings.weekend.join(","))}
    </select>
    <label class="note" for="ro">A new day starts at (times before this count as late night of the previous log day)</label>
    <select id="ro">
        ${opts([0, 1, 2, 3, 4, 5, 6].map(h => [h, formatTime(String(h).padStart(2, "0") + ":00") + (h === 0 ? " (midnight)" : "")]), state.settings.rollover)}
    </select>
    <div class="cols">
        <div>
            <label class="note" for="slpStart">Default bedtime</label>
            <input type="time" id="slpStart" value="${S.start || "01:00"}">
        </div>
        <div>
            <label class="note" for="slpEnd">Default wake time</label>
            <input type="time" id="slpEnd" value="${S.end || "09:00"}">
        </div>
    </div>
    <label class="chkrow">
        <input type="checkbox" id="slpOn"${S.on !== false ? " checked" : ""}> Show sleep window on Log timeline
    </label>
    <label class="note">Research notes (treasure-hunt progress &amp; pause)</label>
    ${(() => {
        const visible = areScienceNotesVisible(state.settings);
        const until = state.settings.scienceNotesPausedUntil;
        const summary = getScienceNoteSummary(state.settings);
        const anyPaused = !visible || summary.paused > 0;
        return html`
        <div class="note">${summary.explored}/${summary.total} concepts explored${summary.paused ? ` · ${summary.paused} paused individually` : ""}. Tap <b>Got it</b> on any note to snooze just that concept without hiding others.</div>
        ${!visible ? html`<div class="note">All notes are temporarily paused until ${until} (they resume automatically).</div>` : ""}
        <div class="row wrap">
            ${SCIENCE_PAUSE_DURATIONS.map(d => html`<button type="button" class="nb" data-sn-pause="${d.days}">Pause all ${d.label}</button>`)}
            ${anyPaused ? html`<button type="button" class="btn primary" data-sn-resume-all>Resume all</button>` : ""}
        </div>`;
    })()}`;
};

const a11ySection = () => {
    const A = state.settings.a11y || {};
    return html`
    <label class="note" for="a11yth">Theme</label>
    <select id="a11yth">${opts([
        ["auto", "Follow my device setting"],
        ["light", "Light (Botanical Paper)"],
        ["dark", "Dark (Botanical Forest)"],
        ["hud", "Bioluminescent HUD"]
    ], A.theme || "auto")}</select>

    <label class="note" for="a11ysf">Surface style</label>
    <select id="a11ysf">${opts([
        ["bento", "Tactile Bento (default)"],
        ["glass", "2027 Liquid Glass"],
        ["hardware", "Hardware Instrument"]
    ], A.surface || "bento")}</select>

    <label class="note" for="a11yac">Accent colour</label>
    <select id="a11yac">${opts([
        ["moss", "Moss (default)"],
        ["ocean", "Ocean"],
        ["plum", "Plum"],
        ["terracotta", "Terracotta"],
        ["slate", "Slate"]], A.accent || "moss")}
    </select>
    
    <label class="chkrow">
    <input type="checkbox" id="a11yc"${A.contrast ? " checked" : ""}> High contrast</label>
    <label class="note" for="a11ym">Motion</label>
    <select id="a11ym">${opts([
            ["auto", "Follow my device setting"],
            ["reduce", "Reduce motion"],
            ["full", "Allow motion"]
        ], A.motion || "auto")}</select>
    <label class="note" for="a11yt">Text size</label>
    <select id="a11yt">${opts([
            [90, "Smaller"],
            [100, "Standard"],
            [115, "Larger"],
            [130, "Largest"]],
            A.text || 100)}
    </select>
    <label class="note" for="a11yav">Avatar size</label>
    <select id="a11yav" aria-label="Avatar size">
        ${opts([["small", "Small"], ["medium", "Medium"], ["large", "Large"]],
                state.settings.avatarSize || "medium")}
    </select>
    <label class="chkrow">
        <input type="checkbox" id="a11yp"${A.patterns ? " checked" : ""}> Patterns on habit colours
    </label>
    <p class="hint">Adds a pattern and border style to each habit, so done and not done are clear without relying on colour.</p>
    <label class="chkrow">
        <input type="checkbox" id="a11yd"${A.dyslexic ? " checked" : ""}> Dyslexia-friendly font
    </label>
    <p class="hint">Uses Atkinson Hyperlegible with wider spacing.</p>`;
};

const remindersSection = () => {
    const qh = Object.assign({ enabled: false, start: "22:00", end: "07:00" }, state.settings.quietHours);
    return html`
    <p class="note">Behind-schedule alerts always show at the top of the Log tab. You can also turn on browser notifications. 
        They only fire while this app is open in a tab or window, because a browser-only app cannot run in the background.</p>
    ${state.settings.notify
            ? html`<button type="button" class="btn" data-notifyoff>Turn off notifications</button>`
            : html`<button type="button" class="btn" data-notify>Turn on notifications</button>`}
    <label class="chkrow" style="margin-top:12px">
        <input type="checkbox" id="qh-on"${qh.enabled ? " checked" : ""}>
        Quiet hours (defer habit &amp; sleep reminders during rest hours)
    </label>
    <div class="cols">
        <div>
            <label class="note" for="qh-start">Quiet starts</label>
            <input id="qh-start" type="time" value="${qh.start || "22:00"}"${qh.enabled ? "" : " disabled"}>
        </div>
        <div>
            <label class="note" for="qh-end">Quiet ends</label>
            <input id="qh-end" type="time" value="${qh.end || "07:00"}"${qh.enabled ? "" : " disabled"}>
        </div>
    </div>
    <div class="row wrap" style="margin-top:8px">
        <button type="button" class="nb" data-qh-match-sleep>Match sleep schedule</button>
    </div>`;
};

const backupSection = () => html`
    <p class="note">Data is stored in this browser only. JSON exports contain lightweight metadata and media reference IDs; use a <b>.losm</b> archive to back up or restore Palace photos and Voice notes.
    Import acts at once and can be undone right after.</p>
    <textarea id="out" aria-label="Export or import data" placeholder="Export appears here. Paste an export here to import."></textarea>
    <div class="row wrap">
        <button type="button" class="btn" data-exp="json">Export JSON</button>
        <button type="button" class="btn" data-exp="csv">Export CSV</button>
        <button type="button" class="btn" data-imp>Import JSON</button>
        <button type="button" class="btn" data-dl>Download JSON file</button>
        <button type="button" class="btn" data-restore>Restore last backup</button>
    </div>
    <div class="row wrap" style="margin-top:8px">
        <button type="button" class="btn" data-media-exp>Export media archive (.losm)</button>
        <button type="button" class="btn" data-media-imp>Import media archive (.losm)</button>
        <input type="file" id="media-archive-in" accept=".losm,application/octet-stream" hidden>
    </div>`;

const guidanceIntensitySection = () => {
    const gi = normalizeIntensity(state.settings);
    const meta = getIntensityMeta(gi.tier);
    return html`
    <p class="note">Calibrate coaching tone and visual pressure without changing your selected mentor or erasing lifetime history.</p>
    <label class="note" for="gi-tier">Intensity tier</label>
    <select id="gi-tier"${gi.locked ? " disabled" : ""}>${opts(
        INTENSITY_TIERS.map(t => [t, INTENSITY_META[t].label]),
        gi.tier
    )}</select>
    <p class="hint">${meta.summary} Example: “${meta.exampleCopy}” Recommended match: ${meta.recommendedMentor}.</p>
    <label class="chkrow">
        <input type="checkbox" id="gi-lock"${gi.locked ? " checked" : ""}> Lock intensity tier
    </label>
    <label class="chkrow">
        <input type="checkbox" id="pres-pause"${state.settings.presencePaused ? " checked" : ""}>
        Pause welcome-back prompts
    </label>
    <p class="hint">Hides return-after-absence banners on Home while keeping all garden, pet, and reflection history intact.</p>
    <div class="row wrap">
        <button type="button" class="btn" data-gi-reset>Reset to Balanced</button>
    </div>`;
};

const USER_DATA_ARRAY_KEYS = [
    "habits", "tasks", "memoryPalaces", "knowledgeBank",
    "reviews", "promises", "moodLogs", "reflections", "experiments",
];

function formatBytes(bytes) {
    if (!bytes || bytes <= 0) { return "0 KB"; }
    const kb = bytes / 1024;
    if (kb < 1024) { return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`; }
    return `${(kb / 1024).toFixed(1)} MB`;
}

function estimateUserDataStats(s = state) {
    const payload = {};
    let hasData = false;
    for (const key of USER_DATA_ARRAY_KEYS) {
        const arr = s?.[key];
        if (Array.isArray(arr) && arr.length > 0) {
            payload[key] = arr;
            hasData = true;
        }
    }
    const goals = s?.settings?.goals;
    if (Array.isArray(goals) && goals.length > 0) { payload.goals = goals; hasData = true; }
    const blocks = s?.routine?.blocks;
    if (Array.isArray(blocks) && blocks.length > 0) { payload.routineBlocks = blocks; hasData = true; }
    if (s?.profile) { payload.profile = s.profile; hasData = true; }
    if (!hasData) { return { hasData: false, bytes: 0, label: "0 KB" }; }
    const raw = JSON.stringify(payload);
    const bytes = typeof TextEncoder !== "undefined" ? new TextEncoder().encode(raw).length : raw.length;
    return { hasData: true, bytes, label: formatBytes(bytes) };
}

const testingSection = (dataStats = estimateUserDataStats()) => html`
    <p class="note">Stored user data: <b>${dataStats.label}</b>${dataStats.hasData ? " (local to this browser)." : " — no personal data saved right now."}</p>
    <p class="note">Load sample data to explore the app. Keeps a backup you can undo right after.</p>
    <div class="row wrap">
        <button type="button" class="btn" data-sample>Load sample data</button>
    </div>
    <p class="note" style="margin-top:14px;color:var(--danger)"><b>Danger zone</b> — ${dataStats.hasData ? "erases all local habits, logs, and settings (keeps an undo backup)." : "nothing to clear right now."}</p>
    <div class="row wrap">
        <button type="button" class="btn btn-danger" data-clear${dataStats.hasData ? "" : ' disabled aria-disabled="true"'}>Clear all data</button>
    </div>`;

const rulesSection = () => html`
    <ul class="nl">
        <li><b>Habits &amp; 66-day windows:</b> Each habit has a start date (chosen once at creation, from 7 days before to 7 days after today) and runs for 66 days. You can extend by another 66 days at any time; nothing is shown or counted outside the window.</li>
        <li><b>Logging &amp; calendar:</b> Browse up to 3 months ahead and back to one month before your earliest record. Future days cannot be logged, and skipped days do not break streaks.</li>
        <li><b>Groups &amp; sessions:</b> Sub-habits belong to one group and one level only (groups never double-count in totals). Multiple sessions a day work for yes/no and number habits, not time-of-day habits.</li>
        <li><b>Unique names:</b> Names are case-insensitive and trimmed. Duplicates are blocked for habits, routine blocks, goals, objectives (per goal), open tasks, subtasks (per task), and active promises. Personal likings allow duplicates (e.g., movies or songs).</li>
        <li><b>Daily routine:</b> Overlapping routine blocks are allowed but show a warning naming the conflicting block(s). The transition buffer keeps 0%–40% of open time free.</li>
        <li><b>Timers:</b> Only one timer runs at a time; starting another pauses the first. Timers keep counting while the app is closed, so pause or edit if you forgot. Detailed start times are kept for 30 days by default (7 to 90, configurable in Settings → Pomodoro); older entries merge into daily totals.</li>
        <li><b>Notifications &amp; quiet hours:</b> Browser notifications only fire while this app is open. Quiet hours defer habit and sleep reminders during your chosen rest window.</li>
        <li><b>Guidance &amp; AI:</b> Guidance is general and rule-based (with optional Local AI). It is not medical, legal, or financial advice.</li>
        <li><b>Privacy &amp; data:</b> Data lives in this browser by default unless you opt in to cloud sync. Optional private reflections lock stays local. Export regularly to keep a backup.</li>
    </ul>`;

function settingsBadges() {
    const A = state.settings.a11y || {};
    const ACCENT_NAMES = { ocean: "Ocean", plum: "Plum", terracotta: "Terracotta", slate: "Slate" };
    const THEME_NAMES = { light: "Light", dark: "Dark", hud: "HUD" };
    const SURFACE_NAMES = { glass: "Glass", hardware: "Hardware" };
    const TONE_NAMES = { compassionate: "Compassionate", neutral: "Neutral", strict: "Strict", dark_humor: "Dark humor" };
    const a11yBadge = [
        THEME_NAMES[A.theme], SURFACE_NAMES[A.surface], ACCENT_NAMES[A.accent],
        A.contrast && "High contrast", (A.text && +A.text !== 100) && (A.text + "%"), A.dyslexic && "Dyslexic font",
    ].filter(Boolean).join(" · ") || "Standard";
    const { vaultLocked, vaultOn } = getVault();
    const lockBadge = !vaultOn() ? "Off" : vaultLocked() ? "Locked" : "Unlocked";
    const S = state.settings.sleep || { start: "01:00", end: "09:00", on: true };
    const prefBadge = [
        WEEK_NAMES[state.settings.weekStart] || "Sat",
        state.settings.timeFormat === "24h" ? "24h" : "12h",
        formatTime(String(state.settings.rollover).padStart(2, "0") + ":00"),
        S.on === false && "Sleep off",
    ].filter(Boolean).join(" · ");
    const qh = state.settings.quietHours;
    const remBadge = [
        state.settings.notify ? "On" : "Off",
        qh?.enabled && `Quiet ${formatTime(qh.start || "22:00")}–${formatTime(qh.end || "07:00")}`,
    ].filter(Boolean).join(" · ");
    const ms = state.mentorState || {};
    const mentorBadge = [
        TONE_NAMES[ms.tone] || "Compassionate",
        Number.isFinite(ms.honesty) && `${Math.round(ms.honesty * 100)}% honest`,
    ].filter(Boolean).join(" · ");
    const gi = normalizeIntensity(state.settings);
    const giBadge = getIntensityMeta(gi.tier).label + (gi.locked ? " · Locked" : "");
    const acctBadge = state.account?.enabled
        ? (state.account?.token || state.account?.sessionActive ? "Signed In" : "Opted In (offline)")
        : "Offline Root";
    return { a11yBadge, lockBadge, prefBadge, remBadge, mentorBadge, giBadge, acctBadge };
}

function discoverLiveSection() {
    const dp = state.settings?.discoverPrefs || { liveLookupEnabled: false, ogProxyUrl: "" };
    const health = getDiscover().getDiscoverHealth?.() || { cacheEntries: 0 };
    const cachedCount = Number(health.cacheEntries) || 0;
    return html`
        <p class="note">Optional zero-key lookups for Discover → Library using Open Library (books), TVmaze (shows), Wikipedia (summaries), and Wikidata (entities). No API key is needed and no data leaves this device unless you opt in and run a search.</p>
        <label class="chkrow">
            <input type="checkbox" id="disc-live-on"${dp.liveLookupEnabled ? " checked" : ""}>
            Enable live Open Library, TVmaze, Wikipedia &amp; Wikidata lookup
        </label>
        <label class="note" for="disc-og-proxy">Open Graph metadata proxy URL (optional)</label>
        <input id="disc-og-proxy" type="url" value="${dp.ogProxyUrl || ""}" placeholder="https://your-worker.workers.dev">
        <p class="hint">Points to your deployed <code>worker/proxy.js</code> to auto-fill page title and description for pasted links via <code>/og-preview</code>.</p>
        <div class="row wrap" style="align-items:center;justify-content:space-between;gap:8px;margin-top:6px">
            <span class="meta">Local lookup cache: <b>${cachedCount}</b> ${cachedCount === 1 ? "entry" : "entries"}</span>
            <button type="button" class="btn-ghost" data-disc-cache-clear="1"${cachedCount ? "" : " disabled"}>Clear lookup cache</button>
        </div>`;
}

export function settingsView() {
    const b = settingsBadges();
    const dataStats = estimateUserDataStats();
    const discoverLiveBadge = state.settings?.discoverPrefs?.liveLookupEnabled ? "Opted in" : "Offline only";
    const intelBadge = estimatePersonalState(state, { today: TODAY() }).label;
    return html`<div class="set-page">
        <div class="row" style="margin-bottom:10px;gap:8px;align-items:center">
            <input id="set-filter" type="search" placeholder="Filter settings (e.g. sleep, theme, backup, AI)…" aria-label="Filter settings" autocomplete="off" style="flex:1;min-width:0">
            <button type="button" class="nb" data-set-toggle-all style="flex-shrink:0">Expand all</button>
        </div>
        <h2 class="set-group">Schedule &amp; Display</h2>
        ${sec("pref", "Schedule, sleep & formats", b.prefBadge, prefsSection())} ${sec("voice", "Voice dictation", _vMod ? _vMod.voiceBadge() : "Loading…", _vMod ? _vMod.voiceSection() : (_ensureVoice().then(() => { if (_vMod && openSec.voice) { render(); } }), html`<p class="meta">Loading voice dictation settings…</p>`))}
        ${pomodoroSection()}
        ${sec("a11y", "Appearance & accessibility", b.a11yBadge, a11ySection())}
        ${sec("rem", "Notifications & quiet hours", b.remBadge, remindersSection())}
        <h2 class="set-group">Coaching, AI &amp; Community</h2>
        ${sec("intensity", "Guidance intensity", b.giBadge, guidanceIntensitySection())}
        ${sec("intel", "Intelligence summary", intelBadge, intelligenceSummaryBlock({ simOpen: true, showCoachLink: true }))}
        ${sec("ai", "Local AI", aiStatus(), aiSection())}
        ${sec("discover-live", "Discover live lookups", discoverLiveBadge, discoverLiveSection())}
        ${sec("mentor", "Mentor tone & honesty", b.mentorBadge, mentorToneCard())}
        ${loadSocialCards()}
        <h2 class="set-group">Privacy &amp; Data</h2>
        ${sec("lock", "Private reflections lock", b.lockBadge, lockPanelHtml())}
        ${sec("acct", "Cloud account & data sharing", b.acctBadge, cloudAccountSection())}
        ${sec("bak", "Backup & restore", dataStats.label, backupSection())}
        ${sec("storage", "Storage & media", storageBadge(), storageSection())}
        ${sec("test", "Testing & reset", dataStats.hasData ? dataStats.label : "Empty · 0 KB", testingSection(dataStats))}
        <h2 class="set-group">About</h2>
        ${sec("rules", "Rules & limits", "9 rules", rulesSection())}
        <p id="set-filter-empty" class="hint" hidden>No settings match that search.</p>
    </div>`;
}

if (typeof document !== "undefined") {
    document.addEventListener("input", e => {
        const input = e.target;
        if (!input || input.id !== "set-filter") { return; }
        const page = input.closest(".set-page");
        if (!page) { return; }
        const q = input.value.trim().toLowerCase();
        const items = [...page.querySelectorAll(":scope > details[data-sec]")];
        let visibleCount = 0;
        for (const el of items) {
            const match = !q || el.textContent.toLowerCase().includes(q);
            el.hidden = !match;
            if (match) { visibleCount += 1; }
        }
        for (const h of page.querySelectorAll(".set-group")) {
            let hasVisible = false;
            let cur = h.nextElementSibling;
            while (cur && !cur.classList.contains("set-group")) {
                if (cur.matches("details[data-sec]") && !cur.hidden) { hasVisible = true; break; }
                cur = cur.nextElementSibling;
            }
            h.hidden = !hasVisible;
        }
        const empty = page.querySelector("#set-filter-empty");
        if (empty) { empty.hidden = visibleCount > 0; }
    });
}

onAction("data-set-toggle-all", el => {
    const page = el.closest(".set-page");
    if (!page) { return; }
    const sections = [...page.querySelectorAll(":scope > details[data-sec]")].filter(d => !d.hidden);
    const shouldOpen = sections.some(d => !d.open);
    for (const d of sections) {
        d.open = shouldOpen;
        if (d.dataset.sec) { openSec[d.dataset.sec] = shouldOpen; }
    }
    el.textContent = shouldOpen ? "Collapse all" : "Expand all";
});

onAction("data-open-sec", el => {
    const id = el.dataset.openSec;
    if (!id) { return; }
    openSec[id] = true;
    const target = document.querySelector(`details[data-sec="${id}"]`);
    if (target) {
        target.hidden = false;
        target.open = true;
        target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
});

/* ---- notifications: ask for permission, or turn them off */
onAction("data-notify", () => {
    if (typeof Notification === "undefined") {
        toast("Notifications are not available in this browser. Behind-schedule alerts still show on the Log tab.");
        return;
    }
    Notification.requestPermission()
        .then(p => { setNotifications(p === "granted"); toast(p === "granted" ? "Notifications on. They only fire while this app is open." : "Notifications were not allowed."); })
        .catch(() => toast("Notifications are not available here."));
});
onAction("data-notifyoff", () => {
    setNotifications(false);
    toast("Notifications turned off.", false, { duration: 1800 });
});

/* ---- Settings: preferences and accessibility */
const savedPref = (msg = "Setting saved.") => toast(msg, false, { tone: "ok", duration: 1500 });
onInput("uimode", el => { setUiMode(el.value); savedPref(el.value === "simple" ? "Simple mode enabled." : "Full mode enabled."); }); onInput("ws", el => { setWeekStart(el.value); savedPref("Week start updated."); });
onInput("wk", el => { setWeekend(el.value); savedPref("Weekend updated."); });
onInput("ro", el => { setRollover(el.value); savedPref("Day rollover updated."); });
onInput("tfmt", el => { setTimeFormat(el.value); savedPref("Time format updated."); });
onInput("dfmt", el => { setDateFormat(el.value); savedPref("Date format updated."); });
onChange("slpStart", el => { setSleep("start", el.value); savedPref("Sleep schedule saved."); });
onChange("slpEnd", el => { setSleep("end", el.value); savedPref("Sleep schedule saved."); });
onInput("slpOn", el => { setSleep("on", el.checked); savedPref(el.checked ? "Sleep schedule enabled." : "Sleep schedule disabled."); });
onInput("a11yav", el => { setAvatarSize(el.value); savedPref("Avatar size updated."); });
onInput("kd", el => {
    const r = setKeepDays(el.value);
    toast(r.shrunk ? "Timer entries older than " + el.value +
        " days were merged into daily totals." : "Detailed timer entries are now kept for " + el.value +
    " days.", false, { tone: r.shrunk ? "warn" : "ok" });
});
onChange("qh-on", el => { setQuietHours("enabled", el.checked); savedPref(el.checked ? "Quiet hours enabled." : "Quiet hours disabled."); });
onChange("qh-start", el => { setQuietHours("start", el.value); savedPref("Quiet hours saved."); });
onChange("qh-end", el => { setQuietHours("end", el.value); savedPref("Quiet hours saved."); });
onAction("data-qh-match-sleep", () => {
    const S = state.settings.sleep || { start: "01:00", end: "09:00" };
    setQuietHours("start", S.start || "01:00");
    setQuietHours("end", S.end || "09:00");
    setQuietHours("enabled", true);
    savedPref("Quiet hours matched to sleep schedule.");
});
onChange("pres-pause", el => { setPresencePaused(el.checked); savedPref(el.checked ? "Presence paused." : "Presence resumed."); });
onChange("gi-tier", el => {
    const r = setGuidanceIntensity(el.value);
    if (r.ok) { savedPref(`Guidance intensity set to ${getIntensityMeta(r.state.tier).label}.`); }
    else { toast(r.error, false, { tone: "warn" }); }
});
onChange("gi-lock", el => {
    setGuidanceIntensityLocked(el.checked);
    savedPref(el.checked ? "Guidance intensity locked." : "Guidance intensity unlocked.");
});
onChange("disc-live-on", el => {
    setDiscoverPref("liveLookupEnabled", el.checked);
    getDiscover().syncDiscoverAdapterFromSettings(state.settings);
    savedPref(el.checked ? "Live Open Library, TVmaze, Wikipedia & Wikidata lookup enabled." : "Live lookup disabled (offline sample only).");
});
onChange("disc-og-proxy", el => {
    const res = setDiscoverPref("ogProxyUrl", el.value);
    if (res?.ok) {
        savedPref(el.value.trim() ? "Metadata proxy URL saved." : "Metadata proxy URL cleared.");
    } else if (res?.error) {
        toast(res.error, false, { tone: "warn" });
    }
});
onAction("data-disc-cache-clear", () => {
    getDiscover().clearDiscoverCache?.();
    savedPref("Discover lookup cache cleared.");
});
onAction("data-gi-reset", () => {
    resetGuidanceIntensity();
    savedPref("Guidance intensity reset to Balanced. History preserved.");
});
onAction("data-sn-pause", el => {
    const r = pauseScienceNotes(el.dataset.snPause);
    savedPref(`Research notes paused until ${r.until}.`);
});
onAction("data-sn-resume", () => {
    resumeScienceNotes();
    savedPref("Research notes resumed.");
});
onAction("data-sn-resume-all", () => {
    resumeAllSingleScienceNotes();
    savedPref("All research notes resumed.");
});

const A11Y = {
    a11yth: ["theme", false, "Theme"],
    a11ysf: ["surface", false, "Surface style"],
    a11yac: ["accent", false, "Accent colour"],
    a11yc: ["contrast", true, "High contrast"],
    a11ym: ["motion", false, "Motion preference"],
    a11yt: ["text", false, "Text size"],
    a11yp: ["patterns", true, "Card patterns"],
    a11yd: ["dyslexic", true, "Dyslexic font"]
};
Object.entries(A11Y).forEach(([id, [field, isBox, label]]) => onInput(id, el => {
    setAccessibility(field, isBox ? el.checked : el.value);
    savedPref(`${label} updated.`);
}));
