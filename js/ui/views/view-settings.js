import { mentorToneCard } from "./mentor-cards.js";
import { routineSettingsCard } from "./routine-card.js";
import { cloudAccountSection } from "./settings-account.js";
import { aiSection, aiStatus } from "./settings-ai.js";
import { state } from "#domain/state.js";
import { INTENSITY_META, INTENSITY_TIERS, getIntensityMeta, normalizeIntensity } from "#domain/intensity.js";
import { formatTime } from "#domain/time-math.js";
import { resetGuidanceIntensity, setAccessibility, setAvatarSize, setGuidanceIntensity, setGuidanceIntensityLocked, setKeepDays, setNotifications, setPresencePaused, setQuietHours, setRollover, setSleep, setTimeFormat, setWeekStart, setWeekend, setDateFormat } from "#application/settings-commands.js";
import { getVault } from "#application/ports.js";
import { pomodoroSection } from "#ui/insights.js";

import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onInput, openSec, render } from "#ui/kit/ui-kit.js";
import { lockPanelHtml } from "./view-lock.js";

/* Lazy-load social/community cards so Settings opens fast without upfront community code. */
let socialMod = null;
let socialLoading = false;
function loadSocialCards() {
    if (socialMod) {
        return html`${socialMod.peerDiscoveryCard()}${socialMod.communityFeedCard()}${socialMod.guidanceCirclesCard()}`;
    }
    if (!socialLoading) {
        socialLoading = true;
        import("./social-cards.js").then(m => {
            socialMod = m;
            render();
        }).catch(() => {
            socialLoading = false;
        });
    }
    return html`<p class="meta">Loading community &amp; circles…</p>`;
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
    <label class="note" for="tfmt">Time format</label>
    <select id="tfmt">${opts([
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
    </label>`;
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
    <label class="chkrow">
    <input type="checkbox" id="pres-pause"${state.settings.presencePaused ? " checked" : ""}>
        Pause welcome-back prompts
    </label>
    <p class="hint">Hides return-after-absence banners on Home while keeping all garden, pet, and reflection history intact.</p>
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
    </div>`;
};

const backupSection = () => html`
    <p class="note">Data is stored in this browser only. Export regularly. To restore or move to another device, paste an export below and choose Import. 
    Import, sample data and clear all act at once and can be undone right after.</p>
    <textarea id="out" aria-label="Export or import data" placeholder="Export appears here. Paste an export here to import."></textarea>
    <div class="row wrap">
        <button type="button" class="btn" data-exp="json">Export JSON</button>
        <button type="button" class="btn" data-exp="csv">Export CSV</button>
        <button type="button" class="btn" data-imp>Import JSON</button>
        <button type="button" class="btn" data-dl>Download JSON file</button>
        <button type="button" class="btn" data-restore>Restore last backup</button>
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
    <div class="row wrap">
        <button type="button" class="btn" data-gi-reset>Reset to Balanced</button>
    </div>`;
};

const testingSection = () => html`
    <p class="note">Load sample data to explore the app, or clear everything to start fresh. Both keep a backup you can undo right after.</p>
    <div class="row wrap">
        <button type="button" class="btn" data-sample>Load sample data</button>
        <button type="button" class="btn btn-danger" data-clear>Clear all data</button>
    </div>`;

const rulesSection = () => html`
    <ul class="nl">
        <li>A habit has a start date and appears for 66 days. You can add another 66 days at any time. 
            Nothing is shown or counted before the start date or after the window ends.</li>
        <li>The start date is chosen once when a habit is added, from 7 days before to 7 days after today, and can’t be changed afterwards.</li>
        <li>The calendar and Log browse up to 3 months ahead and back to one month before your earliest record.</li>
        <li>You cannot log future days.</li>
        <li>Skipped days are not counted for or against you and do not break streaks.</li>
        <li>Sub-habits belong to one group and one level only. A group never counts twice in totals.</li>
        <li>Several sessions a day work for yes/no and number habits, not for time-of-day habits.</li>
        <li>Reminders only fire while the app is open.</li>
        <li>Guidance is general and rule-based. It is not medical, legal or financial advice.</li>
        <li>Only one timer runs at a time; starting another pauses the first. A timer keeps counting while the app is closed, 
            so pause or fix the entry if you forgot.</li>
        <li>Timer entries keep their start times for 30 days by default (7 to 90 on Today). Older ones are merged into daily totals.</li>
        <li>Data lives in this browser. Export to keep a copy.</li>
    </ul>`;

export function settingsView() {
    const A = state.settings.a11y || {};
    const ACCENT_NAMES = { ocean: "Ocean", plum: "Plum", terracotta: "Terracotta", slate: "Slate" };
    const a11yBadge = [
        A.theme === "light" ? "Light" :
            A.theme === "dark" ? "Dark" : "",
        ACCENT_NAMES[A.accent], A.contrast
        && "High contrast", (A.text && +A.text !== 100)
        && (A.text + "%"), A.dyslexic
        && "Dyslexic font"].filter(Boolean).join(" · ") || "Standard";
    const { vaultLocked, vaultOn } = getVault();
    const lockBadge = !vaultOn() ? "Off" : vaultLocked() ? "Locked" : "Unlocked";
    const prefBadge = (WEEK_NAMES[state.settings.weekStart] || "Sat") + " · " + formatTime(String(state.settings.rollover).padStart(2, "0") + ":00");
    const routineCount = Array.isArray(state.routine?.blocks) ? state.routine.blocks.length : 0;
    const routineBadge = routineCount ? `${routineCount} block${routineCount === 1 ? "" : "s"}` : "Not set";
    const gi = normalizeIntensity(state.settings);
    const giBadge = getIntensityMeta(gi.tier).label + (gi.locked ? " · Locked" : "");
    return html`<div class="set-page">
        <h2 class="set-group">App &amp; Display</h2>
        ${sec("pref", "Week & day rollover", prefBadge, prefsSection())}
        ${sec("routine", "Daily routine", routineBadge, routineSettingsCard())}
        ${pomodoroSection()}
        ${sec("a11y", "Accessibility & display", a11yBadge, a11ySection())}
        ${sec("rem", "Notifications", state.settings.notify ? "On" : "Off", remindersSection())}
        ${sec("ai", "Local AI", aiStatus(), aiSection())}
        <h2 class="set-group">Mentor &amp; Community</h2>
        ${sec("intensity", "Guidance intensity", giBadge, guidanceIntensitySection())}
        ${mentorToneCard()}
        ${loadSocialCards()}
        <h2 class="set-group">Privacy &amp; Data</h2>
        ${sec("lock", "Private reflections lock", lockBadge, lockPanelHtml())}
        ${sec("acct", "Cloud account & data sharing", state.account?.enabled ? "Opted In" : "Offline Root", cloudAccountSection())}
        ${sec("bak", "Backup & restore", "JSON / CSV", backupSection())}
        ${sec("test", "Testing & reset", "", testingSection())}
        <h2 class="set-group">About</h2>
        ${sec("rules", "Rules & limits", "", rulesSection())}
    </div>`;
}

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
onInput("ws", el => { setWeekStart(el.value); savedPref("Week start updated."); });
onInput("wk", el => { setWeekend(el.value); savedPref("Weekend updated."); });
onInput("ro", el => { setRollover(el.value); savedPref("Day rollover updated."); });
onInput("tfmt", el => { setTimeFormat(el.value); savedPref("Time format updated."); });
onInput("dfmt", el => { setDateFormat(el.value); savedPref("Date format updated."); });
onInput("slpStart", el => { setSleep("start", el.value); savedPref("Sleep schedule saved."); });
onInput("slpEnd", el => { setSleep("end", el.value); savedPref("Sleep schedule saved."); });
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
onAction("data-gi-reset", () => {
    resetGuidanceIntensity();
    savedPref("Guidance intensity reset to Balanced. History preserved.");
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
