import { PAL } from "#domain/habits.js";
import { TODAY } from "#domain/time-math.js";
import { SYNC_FEATURE_SANITIZERS } from "./sync-feature-validate.js";
import { vaultOn } from "./vault.js";

/* sync-validate.js: field-by-field sanitizers and key regexes for incoming sync records. */
export const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
export const SAFE = /^[\w.:-]{1,40}$/;
export const DATE = /^\d{4}-\d\d-\d\d$/;
export const HEX = /^#[0-9a-fA-F]{6}$/;
export const TIME = /^\d\d:\d\d$/;
export const PROTO = /__proto__|constructor|prototype/;
const SYNC_SETTING_KEYS = [
    "profile", "periods", "weekStart", "weekend", "rollover", "keepDays", "coachOn", "avatarImg",
    "discoverCatalog", "discoverShelves", "observationPrefs", "intelligence",
    "moodLogs", "likings", "promises", "cooldowns", "memoryPalaces", "reviews", "mentorState",
    "baseProgression", "garden", "tasks", "knowledgeBank", "experiments", "friends",
    "friendMessages", "periodReflections", "periodPlans", "focusMode", "routine", "cosmetics", "timeLogs",
];
export const KEYRE = new RegExp(
    `^(?:[hc]\\|[\\w.:-]{1,40}|[dken]\\|[\\w.:-]{1,40}\\|\\d{4}-\\d\\d-\\d\\d|s\\|(?:${SYNC_SETTING_KEYS.join("|")})|m\\|(?:plan|reflections|rough|rest|badges)\\|[\\w.:-]{1,40}|o\\|[hc]|a\\|me)$`
);
export const num = (v, lo, hi) => typeof v === "number" && isFinite(v) && v >= lo && v <= hi;
export const str = (v, n) => typeof v === "string" ? v.slice(0, n) : "";

const isVaultActive = () => typeof vaultOn === "function" && vaultOn();
const isSafeIdList = (v, max) => Array.isArray(v) && v.length <= max && v.every(x => typeof x === "string" && SAFE.test(x));
const isIntIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

export function cleanHabit(v, id) {
    if (!isObj(v) || typeof v.name !== "string" || !["yes", "num", "time", "group"].includes(v.type) || !DATE.test(v.created || "")) {
        return;
    }
    const h = { id, name: v.name.trim().slice(0, 60) || "Habit", type: v.type, created: v.created, color: HEX.test(v.color) ? v.color : PAL[0], cat: SAFE.test(v.cat || "") ? v.cat : "other", cycles: num(v.cycles, 1, 60) ? Math.floor(v.cycles) : 1 };
    if (typeof v.desc === "string" && v.desc) { h.desc = v.desc.slice(0, 300); }
    if (typeof v.icon === "string" && v.icon) { h.icon = v.icon.slice(0, 8); }
    if (SAFE.test(v.parent || "")) { h.parent = v.parent; }
    if (typeof v.unit === "string") { h.unit = v.unit.slice(0, 14); }
    if (num(v.mpu, 0, 1440) && v.mpu > 0) { h.mpu = v.mpu; }
    if (h.type === "time") {
        if (TIME.test(v.target || "")) { h.target = v.target; }
    } else if (num(v.target, 0, 1e6) && v.target > 0) {
        h.target = v.target;
    }
    if (num(v.tiny, 0, 1e6) && v.tiny > 0) { h.tiny = v.tiny; }
    if (isObj(v.freq) && ["daily", "weekdays", "weekends", "days", "weekly"].includes(v.freq.t)) {
        const f = { t: v.freq.t };
        if (f.t === "days") { f.days = (Array.isArray(v.freq.days) ? v.freq.days : []).filter(x => isIntIn(x, 0, 6)); }
        if (f.t === "weekly") { f.n = Math.min(7, Math.max(1, Math.floor(v.freq.n) || 1)); }
        h.freq = f;
    }
    if (SAFE.test(v.by || "")) { h.by = v.by; }
    if (Array.isArray(v.slots) && v.slots.length > 1 && v.slots.length <= 12 && v.slots.every(s => isObj(s) && SAFE.test(s.id || "") && typeof s.name === "string")) {
        h.slots = v.slots.map(s => ({ id: s.id, name: s.name.slice(0, 30), by: SAFE.test(s.by || "") ? s.by : "" }));
        if (num(v.need, 1, 12)) { h.need = Math.floor(v.need); }
    }
    if (v.archived) { h.archived = true; }
    if (v.timer) { h.timer = true; }
    if (SAFE.test(v.step || "")) { h.step = v.step; }
    if (["private", "partners", "public"].includes(v.visibility)) {
        h.visibility = v.visibility;
    }
    return h;
}

function cleanCategory(v, k) {
    if (!isObj(v) || typeof v.name !== "string" || !v.name.trim() || !HEX.test(v.color)) { return; }
    return { id: k.slice(2), name: v.name.trim().slice(0, 30), color: v.color, icon: str(v.icon, 8) };
}

function cleanDayValue(v) {
    if (num(v, 0, 1e7)) { return v; }
    if (typeof v === "string") { return TIME.test(v) ? v : undefined; }
    if (!isObj(v)) { return; }
    const out = {};
    for (const s in v) {
        if (!SAFE.test(s) || !num(v[s], 0, 1e7)) { return; }
        out[s] = v[s];
    }
    return Object.keys(out).length ? out : undefined;
}

function cleanTimerEntries(v) {
    if (!Array.isArray(v) || !v.length || v.length > 200) { return; }
    const out = [];
    for (const e of v) {
        if (!isObj(e) || !num(e.d, 1, 86400 * 2) || (e.t && !TIME.test(e.t))) { return; }
        const entry = { t: e.t || "", d: e.d };
        if (e.man) { entry.man = 1; }
        if (e.c) { entry.c = 1; }
        out.push(entry);
    }
    return out;
}

function cleanAccountValue(v) {
    if (!isObj(v) || !SAFE.test(v.id || "") || !isObj(v.avatar)) { return; }
    const a = v.avatar;
    return {
        id: v.id,
        name: str(v.name, 40),
        created: num(v.created, 0, 4e12) ? v.created : Date.now(),
        avatar: { emoji: str(a.emoji, 8), color: HEX.test(a.color) ? a.color : PAL[0], photo: !!a.photo },
    };
}

function cleanProfileSetting(v) {
    if (!isObj(v)) { return; }
    return {
        name: str(v.name, 30),
        age: str(v.age, 10),
        role: str(v.role, 12),
        focus: (Array.isArray(v.focus) ? v.focus : []).filter(x => typeof x === "string" && SAFE.test(x)).slice(0, 5),
        rel: str(v.rel, 12),
        kids: str(v.kids, 12),
        money: str(v.money, 12),
        tone: str(v.tone, 12),
        at: DATE.test(v.at || "") ? v.at : TODAY(),
    };
}

function cleanPeriodsSetting(v) {
    if (!Array.isArray(v) || v.length < 2 || v.length > 12) { return; }
    const out = [];
    for (const p of v) {
        if (!isObj(p) || !SAFE.test(p.id || "") || typeof p.name !== "string" || !TIME.test(p.from || "") || !TIME.test(p.to || "")) { return; }
        out.push({ id: p.id, name: p.name.slice(0, 20), from: p.from, to: p.to });
    }
    return out;
}

const META_SANITIZERS = Object.freeze({
    plan: v => (typeof v === "string" && SAFE.test(v) ? v : undefined),
    reflections: v => (typeof v === "string" && v && v.length <= 600 ? v : undefined),
    rough: v => (v === 1 || v === 2 ? v : undefined),
    rest: v => (isSafeIdList(v, 200) ? v : undefined),
    badges: v => (typeof v === "string" && DATE.test(v) ? v : undefined),
});

const SETTING_SANITIZERS = Object.freeze({
    avatarImg: v => (typeof v === "string" && v.length < 80000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : undefined),
    profile: cleanProfileSetting,
    periods: cleanPeriodsSetting,
    weekend: v => (Array.isArray(v) && v.length <= 7 && v.every(x => isIntIn(x, 0, 6)) ? v : undefined),
    coachOn: v => (typeof v === "boolean" ? v : undefined),
    weekStart: v => (isIntIn(v, 0, 6) ? v : undefined),
    rollover: v => (isIntIn(v, 0, 6) ? v : undefined),
    keepDays: v => (isIntIn(v, 1, 365) ? v : undefined),
});

function cleanSettingValue(v, k) {
    const n = k.slice(2);
    if (Object.hasOwn(SETTING_SANITIZERS, n)) { return SETTING_SANITIZERS[n](v); }
    if (Object.hasOwn(SYNC_FEATURE_SANITIZERS, n)) {
        return SYNC_FEATURE_SANITIZERS[n](v, { vaultActive: isVaultActive() });
    }
}

const PREFIX_SANITIZERS = Object.freeze({
    h: (v, k) => cleanHabit(v, k.slice(2)),
    c: cleanCategory,
    d: cleanDayValue,
    k: v => (v === 1 ? 1 : undefined),
    n: v => (typeof v === "string" && v && v.length <= 400 ? v : undefined),
    e: cleanTimerEntries,
    o: v => (isSafeIdList(v, 500) ? v : undefined),
    a: cleanAccountValue,
    m: (v, k) => {
        const sub = k.split("|")[1];
        return Object.hasOwn(META_SANITIZERS, sub) ? META_SANITIZERS[sub](v) : undefined;
    },
    s: cleanSettingValue,
});

/* Returns the cleaned value, or undefined when the record is not acceptable. */
export function cleanValue(k, v) {
    const t = k[0];
    if (isVaultActive() && (t === "n" || (t === "m" && k.split("|")[1] === "reflections"))) {
        return;
    }
    return Object.hasOwn(PREFIX_SANITIZERS, t) ? PREFIX_SANITIZERS[t](v, k) : undefined;
}
