// Pure date, clock, and formatting helpers.
import { state } from "./state.js";
import { ds } from "./dates.js";

export const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const parse = s => { const [a, b, c] = s.split("-").map(Number); return new Date(a, b - 1, c); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ds(d); };
export const TODAY = () => ds(new Date());
export const dayDiff = (a, b) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const fmt = (s, o) => parse(s).toLocaleDateString(undefined, o);
export const span = (a, b) => { const r = []; for (let d = a; d <= b; d = addDays(d, 1)) { r.push(d); } return r; };

export const r1 = n => Math.round(n * 10) / 10;
export const r2 = n => Math.round(n * 100) / 100;
export const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
export const pad2 = n => String(n).padStart(2, "0");

export const hm2m = s => { const [a, b] = s.split(":").map(Number); return a * 60 + b; };
export const nowMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };

/* Times before the "new day starts at" hour (default 04:00) count as late night of the SAME log day, i.e. after 24:00.
   So a 01:30 bedtime logged on Monday is later than 23:00 on Monday; Tuesday's 22:00 is logged on Tuesday. */
export const tmin = v => { if (typeof v !== "string" || !v.includes(":")) { return NaN; } const [a, b] = v.split(":").map(Number), m = a * 60 + b; return m < state.settings.rollover * 60 ? m + 1440 : m; };
export const tstr = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };

export const wdOrder = () => [0, 1, 2, 3, 4, 5, 6].map(i => (i + state.settings.weekStart) % 7);
export const weekStartOf = d => addDays(d, -((parse(d).getDay() - state.settings.weekStart + 7) % 7));
export const weekOf = d => { const s = weekStartOf(d); return span(s, addDays(s, 6)); };
export const monthShift = (ym, k) => { const [y, m] = ym.split("-").map(Number); return ds(new Date(y, m - 1 + k, 1)).slice(0, 7); };

export function fmtClock(s) {
    s = Math.max(0, Math.floor(s));
    return Math.floor(s / 3600) + ":" + pad2(Math.floor(s % 3600 / 60)) + ":" + pad2(s % 60);
}

/* Minutes as text: "2 h" or "45 min". Used by the reports and by the coach. */
export const hmFmt = m => m >= 60 ? r1(m / 60) + " h" : Math.round(m) + " min";

/* Format an "HH:MM" clock string according to the user's 12h/24h preference. */
export function formatTime(hhmm, mode = state.settings?.timeFormat || "12h", { compact = false, lowercase = false } = {}) {
    if (typeof hhmm !== "string") { return ""; }
    const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) { return hhmm; }
    const h = Number(m[1]), min = m[2];
    if (h < 0 || h > 23 || Number(min) > 59) { return hhmm; }
    if (mode === "24h") { return `${pad2(h)}:${min}`; }
    let suffix = h >= 12 ? "PM" : "AM";
    if (lowercase) { suffix = suffix.toLowerCase(); }
    const h12 = h % 12 || 12;
    return compact && min === "00" ? `${h12} ${suffix}` : `${h12}:${min} ${suffix}`;
}

/* Format a "from–to" time range using lowercase am/pm in 12h mode for readability. */
export function formatTimeRange(start, end, mode = state.settings?.timeFormat || "12h", { compact = false } = {}) {
    return `${formatTime(start, mode, { compact, lowercase: true })}–${formatTime(end, mode, { compact, lowercase: true })}`;
}

/* Format a "YYYY-MM-DD" or ISO timestamp string using the user's short/long preference (e.g. "May 5"). */
export function formatDate(iso, style = state.settings?.dateFormat || "short") {
    if (typeof iso !== "string") { return iso || ""; }
    const m = iso.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    if (!m) { return iso || ""; }
    /** @type {Intl.DateTimeFormatOptions} */
    const opts = style === "long"
        ? { weekday: "long", year: "numeric", month: "long", day: "numeric" }
        : { month: "short", day: "numeric" };
    return parse(m[1]).toLocaleDateString(undefined, opts);
}
