import { PAL, TODAY, addDays, catNameTaken, compactEntries, dayDiff, fixTo, fmt, keepDays, openSec, parse, periodNameError, periodStartError, save, setOffDay, span } from "./core.js";
import { TEMPLATES } from "./templates.js";
import { state, ui } from "./state.js";
import { iconPicker } from "./view-habits.js";
import { ci } from "./view-day.js";
import { TONES, coachOn } from "./coach.js";
import { lockPanelHtml } from "./view-lock.js";
import { DEVICE } from "./sync-core.js";
import { agoText } from "./view-profile.js";
import { HOLIDAY_PACKS, presetDate } from "./holidays.js";
import { html } from "./template.js";
import { catErr, onAction, onChange, onInput, onSubmit, render } from "./ui-kit.js";
import { applyTpl } from "./actions.js";
import { commit } from "./commit.js";
import { toast } from "./toast.js";

/* view-settings.js: the Settings tab (templates, categories, times of day, preferences, reminders, backup, testing, rules) in collapsible sections, drawn with html templates. */
const sec = (id, title, body) => html`<details data-sec="${id}"${openSec[id] ? " open" : ""}><summary>${title}</summary>${body}</details>`;
const opts = (list, cur) => list.map(([v, l]) => html`<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${l}</option>`);

const templatesSection = () => html`${TEMPLATES.map(t => html`<button class="btn tpl" data-tpl="${t.id}">${t.name}<small>${t.desc}</small></button>`)}<p class="note">A template adds its habits to what you already have and never replaces anything. Targets and frequencies are suggestions, so edit them to suit you.</p>`;

const categoryRow = c => html`<div class="crow"><button class="ico" data-cip="${c.id}" aria-label="Change icon of ${c.name}">${c.icon || "＋"}</button><input type="color" data-cf="color" data-cid="${c.id}" value="${c.color}" aria-label="Colour of ${c.name}"><input data-cf="name" data-cid="${c.id}" value="${c.name}" maxlength="30" aria-label="Category name"><button class="link" data-cdel="${c.id}">${ui.armed === "c" + c.id ? "Tap again" : "Delete"}</button></div>${ui.iconEdit === c.id ? iconPicker(html`data-cic="${c.id}" data-v`, c.icon, false) : ""}`;
const categoriesSection = () => html`${state.cats.map(categoryRow)}<form id="cfm" class="crow"><input id="cn" maxlength="30" placeholder="New category" aria-label="New category name"><button class="add">Add</button></form><p class="err" id="cerr" role="alert" hidden></p><p class="note">To change the order of categories and habits, use Reorder in the Habits tab.</p>`;

const periodRow = (p, i) => html`<div class="prow"><input data-pi="${i}" data-pf="name" value="${p.name}" maxlength="20" aria-label="Period name">${i === 0 ? html`<input type="time" value="00:00" disabled aria-label="Starts at (fixed)">` : html`<input type="time" data-pi="${i}" data-pf="from" value="${p.from}" aria-label="Starts at">`}<span class="meta">until ${p.to}</span></div>`;
const periodsSection = () => html`<p class="note">Used for “finish by” deadlines. The periods follow each other through the day with no gaps or overlaps: changing when one starts also changes when the one before it ends. Each period must last at least 30 minutes. Late night always starts at 00:00 and the last period ends at 23:59.</p>${state.settings.periods.map(periodRow)}`;

const prefsSection = () => html`<label class="note" for="ws">First day of the week</label><select id="ws">${opts([[6, "Saturday"], [0, "Sunday"], [1, "Monday"]], state.settings.weekStart)}</select><label class="note" for="wk">Weekend days (used by Weekdays and Weekends habits)</label><select id="wk">${opts([["5,6", "Friday and Saturday"], ["6,0", "Saturday and Sunday"], ["5", "Friday only"]], state.settings.weekend.join(","))}</select><label class="note" for="ro">A new day starts at (times before this count as late night of the previous log day)</label><select id="ro">${opts([0, 1, 2, 3, 4, 5, 6].map(h => [h, String(h).padStart(2, "0") + ":00" + (h === 0 ? " (midnight)" : "")]), state.settings.rollover)}</select>`;

const a11ySection = () => {
    const A = state.settings.a11y || {};
    return html`<label class="chkrow"><input type="checkbox" id="a11yc"${A.contrast ? " checked" : ""}> High contrast</label><label class="note" for="a11ym">Motion</label><select id="a11ym">${opts([["auto", "Follow my device setting"], ["reduce", "Reduce motion"], ["full", "Allow motion"]], A.motion || "auto")}</select><label class="note" for="a11yt">Text size</label><select id="a11yt">${opts([[90, "Smaller"], [100, "Standard"], [115, "Larger"], [130, "Largest"]], A.text || 100)}</select><label class="chkrow"><input type="checkbox" id="a11yp"${A.patterns ? " checked" : ""}> Patterns on habit colours</label><p class="hint">Adds a pattern and border style to each habit, so done and not done are clear without relying on colour.</p><label class="chkrow"><input type="checkbox" id="a11yd"${A.dyslexic ? " checked" : ""}> Dyslexia-friendly font</label><p class="hint">Uses Atkinson Hyperlegible with wider spacing.</p>`;
};

const budgetRow = c => html`<div class="crow"><span style="flex:1">${ci(c)}${c.name}</span><input type="number" min="0" step="5" data-bud="${c.id}" value="${(state.settings.budgets || {})[c.id] || ""}" placeholder="no limit" aria-label="Daily minutes for ${c.name}" style="width:120px"></div>`;
const budgetsSection = () => html`<p class="note">Set a daily time limit per category, in minutes. This applies to habits that have minutes set (a timer, minutes per check-in, or a minutes unit). Going over shows a gentle note on the Log tab. Nothing is blocked.</p>${state.cats.map(budgetRow)}<label class="chkrow" style="margin-top:8px"><input type="checkbox" id="prm"${state.settings.prompts !== false ? " checked" : ""}> Show gentle prompts on the Log tab</label>`;

/* ---- off days and grace days */
const offDayRow = d => html`<div class="crow"><span class="meta" style="min-width:110px">${fmt(d, { day: "numeric", month: "short", year: "numeric" })}</span><span style="flex:1">${state.settings.days[d].n || "Off day"}</span><button class="link" data-offdel="${d}">Remove</button></div>`;
export function offSection() {
    const L = Object.keys(state.settings.days || {}).sort(), G = state.settings.grace;
    return html`<p class="note">Off days are dates you choose. They are left out of your habits, and streaks are kept. Use a range for a trip or a longer leave.</p><form id="offf" class="offform"><div class="crow"><input type="date" id="offd" aria-label="Start date"><button type="button" class="link" id="offr" data-offr aria-pressed="false">+ Make it a range</button></div><div class="crow" id="offtowrap" hidden><label class="note">To</label><input type="date" id="offd2" aria-label="End date"></div><div class="crow"><select id="offk" aria-label="Type"><option value="off">Personal off-day</option><option value="holiday">Holiday</option></select><input id="offn" maxlength="40" placeholder="Name (optional)" aria-label="Name"><button class="add">Add</button></div></form><p class="err" id="offerr" role="alert" hidden></p>${L.length ? L.map(offDayRow) : html`<p class="empty">No off days yet.</p>`}<label class="note" for="gmax" style="margin-top:12px">Grace days per 66 days (for medical, personal or work reasons)</label><select id="gmax">${[3, 4, 5, 6, 7, 8, 9, 10].map(n => html`<option value="${n}"${G.max === n ? " selected" : ""}>${n}</option>`)}</select>`;
}

/* ---- holidays: the two country pickers, then each holiday of the current (and home) country */
export function holSettings() {
    const P = state.settings.place || {}, Y = parse(TODAY()).getFullYear(), years = [Y, Y + 1], ov = state.settings.holOverride || {}, off = state.settings.holOff || {};
    const countrySel = (id, cur, none, label) => html`<label class="note" for="${id}">${label}</label><select id="${id}"><option value="">${none}</option>${Object.keys(HOLIDAY_PACKS).map(c => html`<option value="${c}"${cur === c ? " selected" : ""}>${HOLIDAY_PACKS[c].name}</option>`)}</select>`;
    const dateInputs = (key, h) => html`<div class="hdates">${years.map(y => { const k = key + "|" + y; return html`<label class="note">${y} <input type="date" data-hdate="${k}" value="${ov[k] || ""}" aria-label="${h.name} date ${y}"></label>`; })}</div>`;
    const row = (code, h) => {
        const key = code + "|" + h.id, fixed = h.r.t !== "moon";
        const dates = fixed ? html`<small class="meta">${years.map(y => fmt(presetDate(code, h, y), { day: "numeric", month: "short" })).join(" · ")} (set by the app)</small>` : dateInputs(key, h);
        return html`<div class="hitem"><label class="chkrow"><input type="checkbox" data-hon="${key}"${off[key] ? "" : " checked"}> ${h.name}</label>${dates}</div>`;
    };
    const block = (code, label) => HOLIDAY_PACKS[code] ? html`<p class="meta"><b>${HOLIDAY_PACKS[code].name} (${label})</b></p>${HOLIDAY_PACKS[code].holidays.map(h => row(code, h))}` : "";
    return html`<p class="note">Holidays are shown on the calendar. They change your habits only if you turn on “Pause on national holidays” in a habit’s edit panel. Moon-based dates (Eid, Buddha Purnima, Janmashtami, Durga Puja) are blank until you enter them from the official notice.</p>${countrySel("hcur", P.country || "", "No country set", "Current country")}${countrySel("hhome", P.home || "", "No home country", "Home country (shown dimmed, never pauses habits)")}${block(P.country, "current")}${P.home && P.home !== P.country ? block(P.home, "home") : ""}`;
}

const remindersSection = () => html`<p class="note">Behind-schedule alerts always show at the top of the Log tab. You can also turn on browser notifications. They only fire while this app is open in a tab or window, because a browser-only app cannot run in the background.</p>${state.settings.notify ? html`<button class="btn" data-notifyoff>Turn off notifications</button>` : html`<button class="btn" data-notify>Turn on notifications</button>`}`;
const coachSection = () => html`<p class="note">Your answers (name, age range, situation, goals) are stored only in this browser, like everything else, and are included in your JSON export. The guidance is written into the app, so nothing is sent anywhere.</p>${state.settings.profile ? html`<label class="note" for="tonesel">How I talk to you</label><select id="tonesel">${opts(TONES.map(t => [t[0], t[1]]), state.settings.profile.tone)}</select><div class="row wrap" style="margin-top:8px"><button class="btn" data-coachtoggle>${coachOn() ? "Turn coach notes off" : "Turn coach notes on"}</button><button class="btn" data-obstart>Update my answers</button><button class="btn" data-profreset>Remove my profile</button></div>` : html`<button class="btn" data-obstart>Take the questionnaire</button>`}`;
const trackingSection = () => html`<p class="note">Turn on “Track time with a timer” in a habit’s edit panel to get Start and Pause buttons and a time log. Detailed entries (with start times) are kept for the number of days below. Older entries are merged into one total per day, so your totals are never lost, but their time of day is.</p><label class="note" for="kd">Keep detailed entries for</label><select id="kd">${opts([[7, "7 days"], [30, "30 days"], [66, "66 days (one cycle)"], [90, "90 days"]], keepDays())}</select>`;
const syncSection = () => html`<p class="note">Move your data to another device with a QR code or directly over Wi-Fi. Nothing is overwritten: both sides are merged and the newer change wins. ${DEVICE.last ? "Last merge: " + agoText(DEVICE.last.at) + " from " + DEVICE.last.from + "." : "No merge yet on this device."}</p><div class="row wrap"><button class="btn" data-pa="send">Send to a device</button><button class="btn" data-pa="receive">Receive from a device</button></div><div class="row wrap" style="margin-top:8px"><button class="btn" data-pa="lanhost">Connect over Wi-Fi</button><button class="btn" data-pa="lanjoin">Join over Wi-Fi</button></div><div class="row wrap" style="margin-top:8px"><button class="btn" data-view="prof">Open profile and sync options</button></div>`;
const backupSection = () => html`<p class="note">Data is stored in this browser only. Export regularly. To restore or move to another device, paste an export below and choose Import. Import, sample data and clear all act at once and can be undone right after.</p><textarea id="out" aria-label="Export or import data" placeholder="Export appears here. Paste an export here to import."></textarea><div class="row wrap" style="margin-top:8px"><button class="btn" data-exp="json">Export JSON</button><button class="btn" data-exp="csv">Export CSV</button><button class="btn" data-imp>Import JSON</button><button class="btn" data-dl>Download JSON file</button><button class="btn" data-restore>Restore last backup</button></div>`;
const testingSection = () => html`<div class="row wrap"><button class="btn" data-sample>Load sample data</button><button class="btn" data-clear>Clear all data</button></div>`;
const rulesSection = () => html`<ul class="nl"><li>A habit has a start date and appears for 66 days. You can add another 66 days at any time. Nothing is shown or counted before the start date or after the window ends.</li><li>The start date is chosen once when a habit is added, from 7 days before to 7 days after today, and can’t be changed afterwards.</li><li>The calendar and Log browse up to 3 months ahead and back to one month before your earliest record.</li><li>You cannot log future days.</li><li>Skipped days are not counted for or against you and do not break streaks.</li><li>Sub-habits belong to one group and one level only. A group never counts twice in totals.</li><li>Several sessions a day work for yes/no and number habits, not for time-of-day habits.</li><li>Reminders only fire while the app is open.</li><li>Guidance is general and rule-based. It is not medical, legal or financial advice.</li><li>Only one timer runs at a time; starting another pauses the first. A timer keeps counting while the app is closed, so pause or fix the entry if you forgot.</li><li>Timer entries keep their start times for 30 days by default (7 to 90 in Settings). Older ones are merged into daily totals.</li><li>Data lives in this browser. Export to keep a copy.</li></ul>`;

export function settingsView() {
    return html`${sec("tpl", "Templates", templatesSection())}${sec("cats", "Categories", categoriesSection())}${sec("tod", "Times of day", periodsSection())}${sec("pref", "Preferences", prefsSection())}${sec("a11y", "Accessibility and display", a11ySection())}${sec("bud", "Attention budgets", budgetsSection())}${sec("off", "Off days", offSection())}${sec("hol", "Advanced: national and other holidays", holSettings())}${sec("rem", "Reminders", remindersSection())}${sec("coach", "Coach and privacy", coachSection())}${sec("lock", "Private reflections and notes", lockPanelHtml())}${sec("trk", "Time tracking", trackingSection())}${sec("sync", "Sync and profile", syncSection())}${sec("bak", "Backup and restore", backupSection())}${sec("test", "Testing", testingSection())}${sec("rules", "Rules and limits", rulesSection())}`;
}
/* ---- Settings: starter templates and the coach's on/off switch */
onAction("data-tpl", el => applyTpl(el.dataset.tpl));
onAction("data-coachtoggle", () => { state.settings.coachOn = state.settings.coachOn === false; commit(); });
/* ---- categories: the icon picker, a new icon, and deleting a category (two taps) */
onAction("data-cip", el => { ui.iconEdit = ui.iconEdit === el.dataset.cip ? null : el.dataset.cip; render(); });
onAction("data-cic", el => {
    const c = state.cats.find(x => x.id === el.dataset.cic);
    if (!c)
        return;
    c.icon = el.dataset.v;
    ui.iconEdit = null;
    commit();
});
onAction("data-cdel", el => {
    const id = el.dataset.cdel;
    if (state.cats.length < 2) {
        toast("Keep at least one category.");
        return;
    }
    if (ui.armed !== "c" + id) {
        ui.armed = "c" + id;
        render();
        return;
    }
    const keep = state.cats.find(c => c.id !== id).id;
    state.habits.forEach(h => { if (h.cat === id)
        h.cat = keep; });
    state.cats = state.cats.filter(c => c.id !== id);
    ui.armed = null;
    commit();
});
/* ---- off days: switch the range on or off in the form */
onAction("data-offr", el => {
    const wrap = document.getElementById("offtowrap"), on = wrap.hidden;
    wrap.hidden = !on;
    el.textContent = on ? "Single date" : "+ Make it a range";
    el.setAttribute("aria-pressed", String(on));
});
/* ---- notifications: ask for permission, or turn them off */
onAction("data-notify", () => {
    if (typeof Notification === "undefined") {
        toast("Notifications are not available in this browser. Behind-schedule alerts still show on the Log tab.");
        return;
    }
    Notification.requestPermission()
        .then(p => { state.settings.notify = p === "granted"; commit(); toast(p === "granted" ? "Notifications on. They only fire while this app is open." : "Notifications were not allowed."); })
        .catch(() => toast("Notifications are not available here."));
});
onAction("data-notifyoff", () => { state.settings.notify = false; commit(); });
/* ---- Settings: preferences, accessibility, the lock and grace, time tracking, holidays and periods */
onInput("ws", el => { state.settings.weekStart = +el.value; commit(); });
onInput("wk", el => { state.settings.weekend = el.value.split(",").map(Number); commit(); });
onInput("ro", el => { state.settings.rollover = +el.value; commit(); });
onInput("gmax", el => { state.settings.grace.max = +el.value; commit(); });
onInput("kd", el => {
    const before = state.settings.keepDays || 30;
    state.settings.keepDays = +el.value;
    compactEntries();
    commit();
    toast(+el.value < before ? "Timer entries older than " + el.value + " days were merged into daily totals." : "Detailed timer entries are now kept for " + el.value + " days.");
});
onInput("tonesel", el => { state.settings.profile.tone = el.value; commit(); });
onInput("prm", el => { state.settings.prompts = el.checked; commit(); });
["a11yc", "a11ym", "a11yt", "a11yp", "a11yd"].forEach(id => onInput(id, el => {
    state.settings.a11y = state.settings.a11y || {};
    const A = state.settings.a11y;
    if (id === "a11yc")
        A.contrast = el.checked;
    else if (id === "a11ym")
        A.motion = el.value;
    else if (id === "a11yt")
        A.text = +el.value;
    else if (id === "a11yp")
        A.patterns = el.checked;
    else
        A.dyslexic = el.checked;
    commit();
}));
["hcur", "hhome"].forEach(id => onInput(id, el => {
    state.settings.place = state.settings.place || {};
    state.settings.place[id === "hcur" ? "country" : "home"] = el.value;
    commit();
}));
onChange("data-hon", el => {
    state.settings.holOff = state.settings.holOff || {};
    if (el.checked)
        delete state.settings.holOff[el.dataset.hon];
    else
        state.settings.holOff[el.dataset.hon] = 1;
    commit();
});
onChange("data-hdate", el => {
    const [code, id, y] = el.dataset.hdate.split("|");
    state.settings.holOverride = state.settings.holOverride || {};
    const k = code + "|" + id + "|" + y;
    if (el.value && el.value.slice(0, 4) === y)
        state.settings.holOverride[k] = el.value;
    else
        delete state.settings.holOverride[k];
    commit();
});
onChange("data-pi", el => {
    const idx = +el.dataset.pi, p = state.settings.periods[idx], field = el.dataset.pf, v = el.value.trim();
    if (!p)
        return;
    if (field === "name") {
        const err = periodNameError(idx, v);
        if (err) {
            el.value = p.name;
            toast(err);
            return;
        }
        p.name = v;
        commit();
        return;
    }
    if (field === "from") {
        const err = periodStartError(idx, v);
        if (err) {
            el.value = p.from;
            toast(err);
            return;
        }
        p.from = v;
        fixTo();
        commit();
    }
});
onChange("data-cf", el => {
    const c = state.cats.find(x => x.id === el.dataset.cid);
    if (!c)
        return;
    if (el.dataset.cf === "name") {
        const v = el.value.trim();
        if (!v) {
            el.value = c.name;
            toast("A category needs a name.");
            return;
        }
        const dup = catNameTaken(v, c.id);
        if (dup) {
            el.value = c.name;
            toast("A category named “" + dup.name + "” already exists. Category names must be different.");
            return;
        }
        c.name = v;
    }
    else
        c.color = el.value;
    save();
});
onChange("data-bud", el => {
    state.settings.budgets = state.settings.budgets || {};
    const v = parseFloat(el.value);
    if (v > 0)
        state.settings.budgets[el.dataset.bud] = v;
    else
        delete state.settings.budgets[el.dataset.bud];
    commit();
});
/* the category form, and the off-day form */
onSubmit("cfm", () => {
    const v = document.getElementById("cn").value.trim();
    if (!v) {
        catErr("Enter a name for the category.");
        return;
    }
    const dup = catNameTaken(v);
    if (dup) {
        catErr("A category named “" + dup.name + "” already exists. Category names must be different.");
        return;
    }
    catErr("");
    state.cats.push({ id: "c" + Date.now().toString(36), name: v, color: PAL[state.cats.length % PAL.length], icon: "📁" });
    commit();
});
onSubmit("offf", () => {
    const d1 = document.getElementById("offd").value;
    const rangeOn = !document.getElementById("offtowrap").hidden;
    const d2 = rangeOn ? document.getElementById("offd2").value : d1;
    const k = document.getElementById("offk").value, n = document.getElementById("offn").value.trim();
    const er = document.getElementById("offerr");
    const problem = !d1 ? "Pick a date." : !d2 ? "Pick an end date." : d2 < d1 ? "The end date must be after the start date." : d2 > addDays(TODAY(), 366) ? "Pick dates within the next year." : dayDiff(d1, d2) + 1 > 31 ? "A range can be up to 31 days." : "";
    er.textContent = problem;
    er.hidden = !problem;
    if (problem)
        return;
    const days = span(d1, d2);
    days.forEach(x => setOffDay(x, k, n));
    commit();
    toast(days.length === 1 ? "Off day saved." : days.length + " off days saved.");
});
