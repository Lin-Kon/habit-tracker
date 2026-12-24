import { state } from "#domain/state.js";
import { openSec } from "#domain/core.js";
import { HOLIDAY_PACKS, presetDate } from "#domain/holidays.js";
import { TODAY, fmt, parse } from "#domain/time-math.js";
import { addOffDays, setGraceMax, setHolidayDate, setHolidayOn, setPlace } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, onInput, onSubmit } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";

/* calendar-setup.js: off days, grace days, and national holiday settings for the Calendar tab. */
const offDayRow = d => html`
    <div class="crow">
        <span class="meta" style="min-width:110px">
            ${fmt(d, { day: "numeric", month: "short", year: "numeric" })}
        </span>
        <span class="grow">${state.settings.days[d].n || "Off day"}</span>
        <button type="button" class="link" data-offdel="${d}">Remove</button>
    </div>`;

function offSection() {
    const L = Object.keys(state.settings.days || {}).sort(), G = state.settings.grace || { max: 6, days: {} };
    return html`
        <div class="set-body">
            <p class="note">Off days are dates you choose. They are left out of your habits, and streaks are kept. Use a range for a trip or a longer leave.</p>
            <form id="offf" class="offform">
                <div class="crow">
                    <input type="date" id="offd" aria-label="Start date">
                    <button type="button" class="link" id="offr" data-offr aria-pressed="false">+ Make it a range</button>
                </div>
                <div class="crow" id="offtowrap" hidden>
                    <label class="note">To</label>
                    <input type="date" id="offd2" aria-label="End date">
                </div>
                <div class="crow">
                    <select id="offk" aria-label="Type">
                        <option value="off">Personal off-day</option>
                        <option value="holiday">Holiday</option>
                    </select>
                    <input id="offn" maxlength="40" placeholder="Name (optional)" aria-label="Name">
                    <button class="add">Add</button>
                </div>
            </form>
            <p class="err" id="offerr" role="alert" hidden></p>
            ${L.length ? L.map(offDayRow) : html`
            <p class="empty">No off days yet.</p>`}
            <label class="note" for="gmax">Grace days per 66 days (for medical, personal or work reasons)</label>
            <select id="gmax">${[3, 4, 5, 6, 7, 8, 9, 10].map(n => html`
                <option value="${n}"${G.max === n ? " selected" : ""}>${n}</option>`)}
            </select>
        </div>`;
}

function holSettings() {
    const P = state.settings.place || {}, Y = parse(TODAY()).getFullYear(), years = [Y, Y + 1], ov = state.settings.holOverride || {}, off = state.settings.holOff || {};
    const countrySel = (id, cur, none, label) => html`
        <label class="note" for="${id}">${label}</label>
        <select id="${id}">
            <option value="">${none}</option>
            ${Object.keys(HOLIDAY_PACKS).map(c => html`
            <option value="${c}"${cur === c ? " selected" : ""}>${HOLIDAY_PACKS[c].name}</option>`)}
        </select>`;
    const dateInputs = (key, h) => html`
        <div class="hdates">
            ${years.map(y => {
        const k = key + "|" + y; return html`
            <label class="note">${y} 
                <input type="date" data-hdate="${k}" value="${ov[k] || ""}" aria-label="${h.name} date ${y}">
            </label>`;
    })}
        </div>`;
    const row = (code, h) => {
        const key = code + "|" + h.id, fixed = h.r.t !== "moon";
        const dates = fixed ? html`
            <small class="meta">
                ${years.map(y => fmt(presetDate(code, h, y), { day: "numeric", month: "short" })).join(" · ")} (set by the app)
            </small>` : dateInputs(key, h);
        return html`
            <div class="hitem">
                <label class="chkrow">
                    <input type="checkbox" data-hon="${key}"${off[key] ? "" : " checked"}> 
                    ${h.name}
                </label>${dates}
            </div>`;
    };
    const block = (code, label) => HOLIDAY_PACKS[code] ? html`<p class="meta"><b>${HOLIDAY_PACKS[code].name} (${label})</b></p>${HOLIDAY_PACKS[code].holidays.map(h => row(code, h))}` : "";
    return html`
        <div class="set-body">
            <p class="note">Holidays are shown on the calendar. They change your habits only if you turn on “Pause on national holidays” in a habit’s edit panel. 
            Moon-based dates are blank until you enter them from the official notice.</p>
            ${countrySel("hcur", P.country || "", "No country set", "Current country")}
            ${countrySel("hhome", P.home || "", "No home country", "Home country (shown dimmed, never pauses habits)")}
            ${block(P.country, "current")}
            ${P.home && P.home !== P.country ? block(P.home, "home") : ""}
        </div>`;
}

export const calSetup = () => {
    const offCount = Object.keys(state.settings.days || {}).length;
    const country = (state.settings.place || {}).country;
    const cName = country && HOLIDAY_PACKS[country] ? HOLIDAY_PACKS[country].name : "None";
    return html`
        <div class="cal-setup">
            <h2 class="set-group">Calendar setup</h2>
            <details data-sec="off"${openSec.off ? " open" : ""}>
                <summary>
                    <span class="set-sum">
                        <span>Off days &amp; grace days</span>
                        <span class="set-badge">${offCount ? offCount + " set" : "None"}</span>
                    </span>
                </summary>
                ${offSection()}
            </details>
            <details data-sec="hol"${openSec.hol ? " open" : ""}>
                <summary>
                    <span class="set-sum">
                        <span>National &amp; other holidays</span>
                        <span class="set-badge">${cName}</span>
                    </span>
                </summary>
                ${holSettings()}
            </details>
        </div>`;
};

onAction("data-offr", el => {
    const wrap = document.getElementById("offtowrap"), on = wrap.hidden;
    wrap.hidden = !on;
    el.textContent = on ? "Single date" : "+ Make it a range";
    el.setAttribute("aria-pressed", String(on));
});
onInput("gmax", el => setGraceMax(el.value));
["hcur", "hhome"].forEach(id => onInput(id, el => setPlace(id === "hcur" ? "country" : "home", el.value)));
onChange("data-hon", el => setHolidayOn(el.dataset.hon, el.checked));
onChange("data-hdate", el => setHolidayDate(el.dataset.hdate, el.value));
onSubmit("offf", () => {
    const d1 = document.getElementById("offd").value;
    const rangeOn = !document.getElementById("offtowrap").hidden;
    const d2 = rangeOn ? document.getElementById("offd2").value : d1;
    const r = addOffDays(d1, d2, document.getElementById("offk").value, document.getElementById("offn").value.trim());
    const er = document.getElementById("offerr");
    er.textContent = r.error || "";
    er.hidden = !r.error;
    if (r.ok) {
        toast(r.count === 1 ? "Off day saved." : r.count + " off days saved.");
    }
});
