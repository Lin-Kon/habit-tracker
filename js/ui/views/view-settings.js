import { mentorToneCard } from "./mentor-cards.js";
import { guidanceCirclesCard, communityFeedCard, peerDiscoveryCard } from "./social-cards.js";
import { state } from "#domain/state.js";
import { setAccessibility, setAvatarSize, setKeepDays, setNotifications, setPresencePaused, setQuietHours, setRollover, setSleep, setWeekStart, setWeekend } from "#application/settings-commands.js";
import { getAI, getVault } from "#application/ports.js";
import { pomodoroSection } from "#ui/insights.js";

import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, onInput, openSec, render } from "#ui/kit/ui-kit.js";
import { lockPanelHtml } from "./view-lock.js";

/* view-settings.js: the Settings tab (app preferences, accessibility, notifications, privacy lock, backup, testing, rules) grouped into clear sections. */
const sec = (id, title, badge, body) => html`<details data-sec="${id}"${openSec[id] ? " open" : ""}><summary><span class="set-sum"><span>${title}</span>${badge ? html`<span class="set-badge">${badge}</span>` : ""}</span></summary><div class="set-body">${body}</div></details>`;
const opts = (list, cur) => list.map(([v, l]) => html`<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${l}</option>`);

const WEEK_NAMES = { 6: "Sat", 0: "Sun", 1: "Mon" };
const prefsSection = () => {
    const S = state.settings.sleep || { start: "01:00", end: "09:00", on: true };
    return html`<label class="note" for="ws">First day of the week</label><select id="ws">${opts([[6, "Saturday"], [0, "Sunday"], [1, "Monday"]], state.settings.weekStart)}</select><label class="note" for="wk">Weekend days (used by Weekdays and Weekends habits)</label><select id="wk">${opts([["5,6", "Friday and Saturday"], ["6,0", "Saturday and Sunday"], ["5", "Friday only"]], state.settings.weekend.join(","))}</select><label class="note" for="ro">A new day starts at (times before this count as late night of the previous log day)</label><select id="ro">${opts([0, 1, 2, 3, 4, 5, 6].map(h => [h, String(h).padStart(2, "0") + ":00" + (h === 0 ? " (midnight)" : "")]), state.settings.rollover)}</select><div class="cols"><div><label class="note" for="slpStart">Default bedtime</label><input type="time" id="slpStart" value="${S.start || "01:00"}"></div><div><label class="note" for="slpEnd">Default wake time</label><input type="time" id="slpEnd" value="${S.end || "09:00"}"></div></div><label class="chkrow"><input type="checkbox" id="slpOn"${S.on !== false ? " checked" : ""}> Show sleep window on Log timeline</label>`;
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
    <select id="a11yav" aria-label="Avatar size">${opts([["small", "Small"], ["medium", "Medium"], ["large", "Large"]], state.settings.avatarSize || "medium")}</select><label class="chkrow"><input type="checkbox" id="a11yp"${A.patterns ? " checked" : ""}> Patterns on habit colours</label><p class="hint">Adds a pattern and border style to each habit, so done and not done are clear without relying on colour.</p><label class="chkrow"><input type="checkbox" id="a11yd"${A.dyslexic ? " checked" : ""}> Dyslexia-friendly font</label><p class="hint">Uses Atkinson Hyperlegible with wider spacing.</p>`;
};

const remindersSection = () => {
    const qh = Object.assign({ enabled: false, start: "22:00", end: "07:00" }, state.settings.quietHours);
    return html`
    <p class="note">Behind-schedule alerts always show at the top of the Log tab. You can also turn on browser notifications. They only fire while this app is open in a tab or window, because a browser-only app cannot run in the background.</p>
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
  `;
};

const backupSection = () => html`<p class="note">Data is stored in this browser only. Export regularly. To restore or move to another device, paste an export below and choose Import. Import, sample data and clear all act at once and can be undone right after.</p><textarea id="out" aria-label="Export or import data" placeholder="Export appears here. Paste an export here to import."></textarea><div class="row wrap"><button type="button" class="btn" data-exp="json">Export JSON</button><button type="button" class="btn" data-exp="csv">Export CSV</button><button type="button" class="btn" data-imp>Import JSON</button><button type="button" class="btn" data-dl>Download JSON file</button><button type="button" class="btn" data-restore>Restore last backup</button></div>`;

const testingSection = () => html`<p class="note">Load sample data to explore the app, or clear everything to start fresh. Both keep a backup you can undo right after.</p><div class="row wrap"><button type="button" class="btn" data-sample>Load sample data</button><button type="button" class="btn btn-danger" data-clear>Clear all data</button></div>`;

const aiState = { status: "Not checked", busy: false, result: [], error: "" };

const aiSection = () => {
    const { getAIApiKey, getAIBaseUrl, getAIMode, getAISettings, getShowModelInChat, hasProxyUrl } = getAI();
    const mode = getAIMode();
    const s = getAISettings();
    const proxyReady = hasProxyUrl();
    const proxyOptionLabel = proxyReady ? "Free Cloud (Ready)" : "Cloud Proxy (Needs URL)";
    const proxyStatusNote = proxyReady
        ? "Free Cloud (Ready) — requests go through your configured proxy."
        : "No default cloud proxy URL is configured. Enter a proxy URL below, or switch to Google BYOK or Local server.";
    return html`
    <label class="note" for="aiMode">AI Provider</label>
    <select id="aiMode" aria-label="AI Provider">
        ${opts([
        ["proxy", proxyOptionLabel],
        ["byok", "Google API Key (BYOK)"],
        ["local", "Local AI Server"]
    ], mode)}
    </select>
    <div class="set-row" style="margin-top:8px;">
        <button type="button" class="btn" data-ai-check="1">Check connection</button>
        <span class="set-note" id="aiStatusText">${aiState.status}</span>
    </div>
    <label class="set-row" style="margin-top:8px;display:flex;align-items:center;gap:8px;cursor:pointer;">
        <input type="checkbox" data-ai-show-model="1"${getShowModelInChat() ? " checked" : ""} />
        <span class="set-note">Show model in coach chat</span>
    </label>
    ${mode === "byok" ? html`
        <div class="set-row" style="margin-top:8px;display:grid;gap:6px;">
            <input type="password" id="aiByokKey" class="inp" value="${s.byokApiKey}" placeholder="Google AI Studio API key" aria-label="Google API Key" />
            <input type="text" id="aiByokModel" class="inp" value="${s.byokModel}" placeholder="gemma-4-31b-it" aria-label="Google Model" />
            <button type="button" class="btn" data-ai-save="1">Save &amp; Check</button>
        </div>
    ` : mode === "local" ? html`
        <div class="set-row" style="margin-top:8px;display:grid;gap:6px;">
            <input type="url" id="aiUrl" class="inp" value="${getAIBaseUrl()}" placeholder="http://127.0.0.1:8080" aria-label="AI Endpoint URL" />
            <input type="password" id="aiKey" class="inp" value="${getAIApiKey()}" placeholder="API key (optional, stored locally)" aria-label="API Key" />
            <button type="button" class="btn" data-ai-save="1">Save &amp; Check</button>
        </div>
    ` : html`<p class="set-note" style="margin-top:6px;">${proxyStatusNote}</p>`}
    <div class="set-row" style="margin-top:8px;display:flex;gap:8px;align-items:center;">
        <input type="text" id="aiTestInput" class="inp" placeholder="e.g. Morning workout" value="Morning workout" style="flex:1;min-width:0;" />
        <button type="button" class="btn" data-ai-test="1"${aiState.busy ? " disabled" : ""}>${aiState.busy ? "Generating..." : "Test AI"}</button>
    </div>
    ${aiState.error ? html`<p class="err">${aiState.error}</p>` : ""}
    ${aiState.result.length ? html`<ul class="nl" style="margin-top:8px;">${aiState.result.map(item => html`<li>${item}</li>`)}</ul>` : ""}
`;
};

const rulesSection = () => html`<ul class="nl"><li>A habit has a start date and appears for 66 days. You can add another 66 days at any time. Nothing is shown or counted before the start date or after the window ends.</li><li>The start date is chosen once when a habit is added, from 7 days before to 7 days after today, and can’t be changed afterwards.</li><li>The calendar and Log browse up to 3 months ahead and back to one month before your earliest record.</li><li>You cannot log future days.</li><li>Skipped days are not counted for or against you and do not break streaks.</li><li>Sub-habits belong to one group and one level only. A group never counts twice in totals.</li><li>Several sessions a day work for yes/no and number habits, not for time-of-day habits.</li><li>Reminders only fire while the app is open.</li><li>Guidance is general and rule-based. It is not medical, legal or financial advice.</li><li>Only one timer runs at a time; starting another pauses the first. A timer keeps counting while the app is closed, so pause or fix the entry if you forgot.</li><li>Timer entries keep their start times for 30 days by default (7 to 90 on Today). Older ones are merged into daily totals.</li><li>Data lives in this browser. Export to keep a copy.</li></ul>`;

export function settingsView() {
    const A = state.settings.a11y || {};
    const ACCENT_NAMES = { ocean: "Ocean", plum: "Plum", terracotta: "Terracotta", slate: "Slate" };
    const a11yBadge = [A.theme === "light" ? "Light" : A.theme === "dark" ? "Dark" : "", ACCENT_NAMES[A.accent], A.contrast && "High contrast", (A.text && +A.text !== 100) && (A.text + "%"), A.dyslexic && "Dyslexic font"].filter(Boolean).join(" · ") || "Standard";
    const { vaultLocked, vaultOn } = getVault();
    const lockBadge = !vaultOn() ? "Off" : vaultLocked() ? "Locked" : "Unlocked";
    const prefBadge = (WEEK_NAMES[state.settings.weekStart] || "Sat") + " · " + String(state.settings.rollover).padStart(2, "0") + ":00";
    return html`<div class="set-page">
        <h2 class="set-group">App &amp; Display</h2>
        ${sec("pref", "Week & day rollover", prefBadge, prefsSection())}
        ${pomodoroSection()}
        ${sec("a11y", "Accessibility & display", a11yBadge, a11ySection())}
        ${sec("rem", "Notifications", state.settings.notify ? "On" : "Off", remindersSection())}
        ${sec("ai", "Local AI", aiState.status, aiSection())}
        <h2 class="set-group">Mentor &amp; Community</h2>
        ${mentorToneCard()}
        ${peerDiscoveryCard()}
        ${communityFeedCard()}
        ${guidanceCirclesCard()}
        <h2 class="set-group">Privacy &amp; Data</h2>
        ${sec("lock", "Private reflections lock", lockBadge, lockPanelHtml())}
        ${sec("acct", "Cloud account & data sharing", state.account?.enabled ? "Opted In" : "Offline Root", cloudAccountSection())}
        ${sec("bak", "Backup & restore", "JSON / CSV", backupSection())}
        ${sec("test", "Testing & reset", "", testingSection())}
        <h2 class="set-group">About</h2>
        ${sec("rules", "Rules & limits", "", rulesSection())}
    </div>`;
}

function cloudAccountSection() {
    const acct = state.account || {
        enabled: false,
        userId: null,
        handle: null,
        backupEnabled: false,
        lastSyncAt: null,
        shareSlices: { habits: true, goals: false, mood: false, reflections: false }
    };
    const signedIn = Boolean(acct.enabled && acct.userId);
    const lastSync = acct.lastSyncAt ? new Date(acct.lastSyncAt).toLocaleString() : "Never";
    const slices = [
        ["habits", "Habits & streaks"],
        ["goals", "Goals & milestones"],
        ["mood", "Daily mood logs"],
        ["reflections", "Reflections (excluded while Vault is locked)"]
    ];

    return html`
    <p class="note">
      Your local persona profile works 100% offline with zero server. Enable an optional account only if you want encrypted cloud backup, public habit feeds, or free-will family/friend circles.
    </p>
    <label class="chkrow">
      <input type="checkbox" data-acct-optin="1"${acct.enabled ? " checked" : ""} />
      <span>Enable optional cloud account features</span>
    </label>

    ${acct.enabled ? html`
      <div class="gcard" style="margin-top:10px">
        ${signedIn ? html`
          <div class="row wrap" style="justify-content:space-between;align-items:center">
            <span>Signed in as <strong>@${acct.handle || acct.userId}</strong></span>
            <button type="button" class="btn" data-acct-signout="1">Sign out (keep local data)</button>
          </div>
          <label class="chkrow" style="margin-top:10px">
            <input type="checkbox" data-acct-backup="1"${acct.backupEnabled ? " checked" : ""} />
            <span>Enable end-to-end encrypted cloud backup</span>
          </label>
          ${acct.backupEnabled ? html`
            <label class="note" for="acct-bak-pass">Backup encryption passphrase (min 8 chars, never sent to server)</label>
            <input id="acct-bak-pass" type="password" autocomplete="new-password" placeholder="Enter encryption passphrase" />
            <div class="row wrap" style="margin-top:8px">
              <button type="button" class="add" data-acct-backup-now="1">Back up now</button>
              <button type="button" class="btn" data-acct-restore-now="1">Restore latest snapshot</button>
            </div>
            <p class="hint">Last encrypted sync: ${lastSync}</p>
          ` : ""}
        ` : html`
          <p class="note"><strong>Sign in or create an optional cloud account:</strong></p>
          <div class="cols">
            <div>
              <label class="note" for="acct-handle">Handle or email</label>
              <input id="acct-handle" maxlength="64" placeholder="e.g. monirul" autocomplete="username" />
            </div>
            <div>
              <label class="note" for="acct-pass">Account password</label>
              <input id="acct-pass" type="password" placeholder="Password" autocomplete="current-password" />
            </div>
          </div>
          <div class="row wrap" style="margin-top:8px">
            <button type="button" class="add" data-acct-signin="1">Sign in</button>
            <button type="button" class="btn" data-acct-signup="1">Create account</button>
          </div>
        `}
      </div>
    ` : ""}

    <div class="slrows" style="margin-top:10px">
      <p class="note"><strong>Data slices allowed for cloud AI &amp; account sync:</strong></p>
      ${slices.map(([key, label]) => html`
        <label class="chkrow">
          <input type="checkbox" data-acct-slice="${key}"${acct.shareSlices?.[key] ? " checked" : ""} />
          <span>${label}</span>
        </label>
      `)}
    </div>
  `;
}

/* ---- Optional cloud account & slice sharing */
onChange("data-acct-optin", async el => {
    const { dispatch } = await import("#application/dispatcher.js");
    const enabled = Boolean(el.checked);
    dispatch("account/setOptIn", { enabled });
    toast(enabled ? "Optional cloud account features enabled." : "Cloud account features turned off (local data kept).");
    render();
});

onChange("data-acct-slice", async el => {
    const { dispatch } = await import("#application/dispatcher.js");
    const slice = el.dataset.acctSlice;
    const allowed = Boolean(el.checked);
    dispatch("account/setShareSlice", { slice, allowed });
    toast(`Updated ${slice} sharing preference.`);
    render();
});

onChange("data-acct-backup", async el => {
    const { dispatch } = await import("#application/dispatcher.js");
    const enabled = Boolean(el.checked);
    const out = await dispatch("account/setBackupEnabled", { enabled });
    const res = out?.result || out;
    toast(res?.ok ? (enabled ? "Encrypted cloud backup enabled." : "Encrypted cloud backup paused.") : (res?.error || "Could not update backup setting."));
    render();
});

onAction("data-acct-signin", async () => {
    const { dispatch } = await import("#application/dispatcher.js");
    const handle = document.getElementById("acct-handle")?.value?.trim() || "";
    const password = document.getElementById("acct-pass")?.value || "";
    if (!handle || !password) { toast("Enter both handle/email and password."); return; }
    const out = await dispatch("account/signIn", { handle, password });
    const res = out?.result || out;
    toast(res?.ok ? `Signed in as @${res.account?.handle || handle}.` : (res?.error || "Sign-in unavailable offline."));
    render();
});

onAction("data-acct-signup", async () => {
    const { dispatch } = await import("#application/dispatcher.js");
    const handle = document.getElementById("acct-handle")?.value?.trim() || "";
    const password = document.getElementById("acct-pass")?.value || "";
    if (!handle || password.length < 8) { toast("Enter a handle and a password of at least 8 characters."); return; }
    const out = await dispatch("account/signUp", { handle, password });
    const res = out?.result || out;
    toast(res?.ok ? `Account created for @${res.account?.handle || handle}.` : (res?.error || "Sign-up unavailable offline."));
    render();
});

onAction("data-acct-signout", async () => {
    const { dispatch } = await import("#application/dispatcher.js");
    await dispatch("account/signOut");
    toast("Signed out. All local data remains on this device.");
    render();
});

onAction("data-acct-backup-now", async () => {
    const { dispatch } = await import("#application/dispatcher.js");
    const passphrase = document.getElementById("acct-bak-pass")?.value || "";
    const out = await dispatch("account/uploadBackup", { passphrase });
    const res = out?.result || out;
    toast(res?.ok ? `Encrypted snapshot uploaded (${res.sliceCount} slices).` : (res?.error || "Backup failed."));
    render();
});

onAction("data-acct-restore-now", async () => {
    const { dispatch } = await import("#application/dispatcher.js");
    const passphrase = document.getElementById("acct-bak-pass")?.value || "";
    const out = await dispatch("account/restoreBackup", { passphrase });
    const res = out?.result || out;
    toast(res?.ok ? "Encrypted cloud snapshot restored." : (res?.error || "Restore failed."), Boolean(res?.ok));
    render();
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
onAction("data-notifyoff", () => setNotifications(false));

/* ---- Local AI: connection check and subtask test */
onAction("data-ai-check", async () => {
    aiState.status = "Checking...";
    aiState.error = "";
    const ok = await getAI().checkLocalAI();
    aiState.status = ok ? "Online" : "Offline";
    toast(ok ? "Local AI is online." : "Local AI is offline. Start your local AI server on port 8080.");
    document.getElementById("aiStatusText")?.replaceWith(Object.assign(document.createElement("span"), { id: "aiStatusText", className: "set-note", textContent: aiState.status }));
});

onInput("aiMode", el => {
    getAI().setAIMode(el.value);
    aiState.status = "Not checked";
    render();
});

onChange("data-ai-show-model", el => getAI().setShowModelInChat(el.checked));

onAction("data-ai-save", async () => {
    const { getAIMode, setAIApiKey, setAIBaseUrl, updateAISettings } = getAI();
    const mode = getAIMode();
    if (mode === "byok") {
        updateAISettings({
            byokApiKey: document.getElementById("aiByokKey")?.value ?? "",
            byokModel: document.getElementById("aiByokModel")?.value ?? "gemma-4-31b-it"
        });
    } else if (mode === "local") {
        setAIBaseUrl(document.getElementById("aiUrl")?.value);
        setAIApiKey(document.getElementById("aiKey")?.value);
    }
    const ok = await getAI().checkLocalAI();
    aiState.status = ok ? "Online" : "Offline";
    toast(ok ? "Saved! AI is online." : "Saved, but AI is offline.");
    render();
});
onAction("data-ai-test", async () => {
    if (aiState.busy) { return; }
    const input = document.getElementById("aiTestInput");
    const prompt = input?.value?.trim() || "Morning workout";
    aiState.busy = true;
    aiState.error = "";
    aiState.result = [];
    const btn = document.querySelector("[data-ai-test]");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "Generating...";
    }
    try {
        aiState.result = await getAI().generateSubtasks(prompt);
        aiState.status = "Online";
    } catch (err) {
        aiState.status = "Offline";
        aiState.error = err?.message || "Failed to reach local AI.";
    } finally {
        aiState.busy = false;
    }
    const { render } = await import("#ui/kit/ui-kit.js");
    render();
});

/* ---- Settings: preferences and accessibility */
onInput("ws", el => setWeekStart(el.value));
onInput("wk", el => setWeekend(el.value));
onInput("ro", el => setRollover(el.value));
onInput("slpStart", el => setSleep("start", el.value));
onInput("slpEnd", el => setSleep("end", el.value));
onInput("slpOn", el => setSleep("on", el.checked));
onInput("a11yav", el => setAvatarSize(el.value));
onInput("kd", el => {
    const r = setKeepDays(el.value);
    toast(r.shrunk ? "Timer entries older than " + el.value + " days were merged into daily totals." : "Detailed timer entries are now kept for " + el.value + " days.");
});
onChange("qh-on", el => setQuietHours("enabled", el.checked));
onChange("qh-start", el => setQuietHours("start", el.value));
onChange("qh-end", el => setQuietHours("end", el.value));
onChange("pres-pause", el => setPresencePaused(el.checked));

const A11Y = {
    a11yth: ["theme", false],
    a11ysf: ["surface", false],
    a11yac: ["accent", false],
    a11yc: ["contrast", true],
    a11ym: ["motion", false],
    a11yt: ["text", false],
    a11yp: ["patterns", true],
    a11yd: ["dyslexic", true]
};
Object.entries(A11Y).forEach(([id, [field, isBox]]) => onInput(id, el => setAccessibility(field, isBox ? el.checked : el.value)));
