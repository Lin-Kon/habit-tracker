import { DOMAIN_SLICES, FEATURE_SLICES, state } from "#domain/state.js";
import { persist } from "#domain/core.js";
import { PAL } from "#domain/habits.js";

import { KEY } from "./store.js";
import { vaultOn } from "./vault.js";
import {
    CODE_PREFIX,
    aesKey,
    b64u,
    canon,
    cryptoOk,
    cyrb53,
    frameAssembler,
    keyCache,
    kidOf,
    newSecret,
    pipeBytes,
    rid,
    syncEncrypt,
    syncFrames,
    syncPack,
    unb64u,
    unpackSyncPayload,
    vh,
} from "./sync-codec.js";
import {
    DATE,
    HEX,
    KEYRE,
    PROTO,
    SAFE,
    TIME,
    cleanHabit,
    cleanValue,
    isObj,
    num,
    str,
} from "./sync-validate.js";
import { applySyncPlan, buildSyncPlan, dedupeNames, planText } from "./sync-merge.js";

export {
    CODE_PREFIX,
    DATE,
    HEX,
    KEYRE,
    PROTO,
    SAFE,
    TIME,
    aesKey,
    b64u,
    canon,
    cleanHabit,
    cleanValue,
    cryptoOk,
    cyrb53,
    dedupeNames,
    frameAssembler,
    isObj,
    keyCache,
    kidOf,
    newSecret,
    num,
    pipeBytes,
    planText,
    rid,
    str,
    syncEncrypt,
    syncFrames,
    syncPack,
    unb64u,
    vh,
};

/* sync-core.js: account, change stamps, merge and the sync packet format. No DOM access. Loaded after core.js and badges.js.

   HOW SYNC WORKS
   Every piece of data is a record with a key: one habit's settings (h|id), one day's value (d|id|date), a skip (k|), a note (n|),
   timer entries (e|), a category (c|), the order of habits and categories (o|h, o|c), some settings (s|name, m|map|key) and the profile (a|me).
   persist() calls syncStamp(), which compares each record with the last stamp and gives every changed record the time of the change.
   Deleted records leave a tombstone (a stamp with no value) so a deletion also travels. Nothing else in the app has to know about this.
   Merging two devices keeps, for each record, the newer stamp. Records that exist on only one device are added. Nothing is lost by syncing.
   Both devices must have the right time. Records stamped more than 5 minutes in the future are treated as "now".

   Sync account (settings.syncAccount, formerly settings.account in v7; wire key stays "a|me"): {id, name, avatar:{emoji,color,photo}, created}. The photo itself is settings.avatarImg.
   Device (its own localStorage key, never synced or exported): {id, name, opts, last, log, devices, pending}.
   devices = trusted devices {id:{id,name,secret,kid,since,last}}. A shared 256-bit secret is created on the first send to a "new" device and travels inside that first
   (plain) code. The other side saves it when you merge; its reply, encrypted with the secret, makes the first device save the pairing too. Later codes between
   the two are AES-GCM encrypted, so they can go through any app (messages, email, share sheet, file) without exposing your data.
   Change stamps live in their own key too: KEY+"-sync" = {v:1, stamps:{recordKey:[time,hash]}} (hash 0 = deleted).

   Everything that arrives is checked and rebuilt field by field (cleanHabit, cleanValue in sync-validate.js). If you add a field to a habit, add it to cleanHabit,
   or it will not travel. Habit and category names are unique: see dedupeNames(). */
export const SYNC_KEY = KEY + "-sync", DEV_KEY = KEY + "-device", BASE_T = 1, TOMB_DAYS = 180;
export const SYNC_FEATURES = [
    "moodLogs", "likings", "promises", "cooldowns", "memoryPalaces", "reviews", "mentorState", "baseProgression", "garden",
    "tasks", "knowledgeBank", "experiments", "friends", "friendMessages", "periodReflections", "periodPlans",
    "focusMode", "routine", "cosmetics", "timeLogs",
];
export const SYNC_SETTINGS_EXT = ["discoverCatalog", "discoverShelves", "observationPrefs", "intelligence"];
const TOP_LEVEL_SYNC = new Set([...DOMAIN_SLICES, ...FEATURE_SLICES]);
export const SYNC_SET = ["profile", "periods", "weekStart", "weekend", "rollover", "keepDays", "coachOn", "avatarImg", ...SYNC_SETTINGS_EXT, ...SYNC_FEATURES];
export const SYNC_MAP = ["plan", "reflections", "rough", "rest", "badges"];

/* ---- stored state */
export const SYNC = { stamps: {}, fresh: true };
export let DEVICE = null;
try {
    const s = JSON.parse(localStorage.getItem(SYNC_KEY));
    if (s && isObj(s.stamps)) {
        SYNC.stamps = s.stamps;
        SYNC.fresh = false;
    }
} catch (e) { }
export const deviceGuess = () => {
    const u = (typeof navigator !== "undefined" && navigator.userAgent) || "";
    return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android phone" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows PC" : /Linux/.test(u) ? "Linux computer" : "This device";
};
try {
    DEVICE = JSON.parse(localStorage.getItem(DEV_KEY));
} catch (e) {
    DEVICE = null;
}
if (!isObj(DEVICE) || !DEVICE.id) { DEVICE = { id: "d" + rid(10), name: "", opts: {}, last: null, log: [] }; }
DEVICE.opts = Object.assign({ density: "m", speed: 4, photo: false }, isObj(DEVICE.opts) ? DEVICE.opts : {});
if (!Array.isArray(DEVICE.log)) { DEVICE.log = []; }
if (!isObj(DEVICE.devices)) { DEVICE.devices = {}; }
if (!isObj(DEVICE.pending)) { DEVICE.pending = {}; }
export const saveDevice = () => { try { localStorage.setItem(DEV_KEY, JSON.stringify(DEVICE)); } catch (e) { } };
export const writeStamps = () => { try { localStorage.setItem(SYNC_KEY, JSON.stringify({ v: 1, stamps: SYNC.stamps })); } catch (e) { } };
export function ensureAccount() {
    let a = state.settings.syncAccount;
    if (!isObj(a) && isObj(state.settings.account)) {
        a = state.settings.account;
        state.settings.syncAccount = a;
        delete state.settings.account;
    }
    if (!isObj(a) || !a.id) {
        a = { id: "a" + rid(12), name: (state.profile && state.profile.name) || "", created: Date.now() };
        state.settings.syncAccount = a;
    }
    if (!isObj(a.avatar)) { a.avatar = { emoji: "🙂", color: PAL[0] }; }
    return a;
}

/* ---- records */
export function syncFlat() {
    const F = {};
    state.habits.forEach(h => {
        const meta = {};
        Object.keys(h).forEach(k => { if (k !== "done" && k !== "skip" && k !== "notes" && k !== "ent") { meta[k] = h[k]; } });
        F["h|" + h.id] = meta;
        Object.keys(h.done || {}).forEach(d => { F["d|" + h.id + "|" + d] = h.done[d]; });
        Object.keys(h.skip || {}).forEach(d => { F["k|" + h.id + "|" + d] = 1; });
        Object.keys(h.notes || {}).forEach(d => { F["n|" + h.id + "|" + d] = h.notes[d]; });
        Object.keys(h.ent || {}).forEach(d => { F["e|" + h.id + "|" + d] = h.ent[d]; });
    });
    state.cats.forEach(c => { F["c|" + c.id] = c; });
    F["o|h"] = state.habits.map(h => h.id);
    F["o|c"] = state.cats.map(c => c.id);
    const sliceOf = k => TOP_LEVEL_SYNC.has(k) ? state : state.settings;
    SYNC_SET.forEach(k => {
        const src = sliceOf(k);
        if (src[k] === undefined || src[k] === null) { return; }
        // Never emit protected plaintext or Vault blobs in peer sync packets when Vault is enabled.
        if (vaultOn() && Array.isArray(src[k])) {
            if (k === "moodLogs") {
                F["s|moodLogs"] = src[k].map(e => (e && typeof e === "object" ? { ...e, note: "" } : e));
                return;
            }
            if (k === "knowledgeBank") {
                F["s|knowledgeBank"] = src[k].map(e => (e && typeof e === "object" ? { ...e, notes: "" } : e));
                return;
            }
            if (k === "friendMessages") {
                F["s|friendMessages"] = src[k].map(e => (e && typeof e === "object" ? { ...e, text: "" } : e));
                return;
            }
            if (k === "periodReflections") {
                F["s|periodReflections"] = src[k].map(e => (e && typeof e === "object" ? { ...e, text: "", whatMattered: "", learned: "" } : e));
                return;
            }
        }
        F["s|" + k] = src[k];
    });
    SYNC_MAP.forEach(m => { const o = sliceOf(m)[m]; if (isObj(o)) { Object.keys(o).forEach(k => { F["m|" + m + "|" + k] = o[k]; }); } });
    const syncAcct = state.settings.syncAccount || state.settings.account;
    if (syncAcct) { F["a|me"] = syncAcct; }
    return F;
}

/* Called by persist() before every save. The first run on a device stamps everything as old (BASE_T), so existing data never beats a real later edit. */
export function syncStamp() {
    ensureAccount();
    const F = syncFlat(), S = SYNC.stamps, now = SYNC.fresh ? BASE_T : Date.now(), lim = Date.now() - TOMB_DAYS * 864e5;
    let dirty = SYNC.fresh;
    for (const k in F) {
        const h = vh(F[k]), s = S[k];
        if (!s || s[1] !== h) {
            S[k] = [now, h];
            dirty = true;
        }
    }
    for (const k in S) {
        if (k in F) { continue; }
        const s = S[k];
        if (s[1] !== 0) {
            S[k] = [now, 0];
            dirty = true;
        } else if (s[0] > BASE_T && s[0] < lim) {
            delete S[k];
            dirty = true;
        }
    }
    SYNC.fresh = false;
    if (dirty) { writeStamps(); }
}

/* ---- packets */
export function syncPacket(o) {
    o = Object.assign({}, DEVICE.opts, o || {});
    syncStamp();
    const F = syncFlat(), S = SYNC.stamps, g = {};
    let n = 0;
    for (const k in S) {
        if (!o.photo && k === "s|avatarImg") { continue; }
        const s = S[k];
        (g[s[0]] = g[s[0]] || []).push(s[1] === 0 ? [k] : [k, F[k]]);
        n++;
    }
    const a = ensureAccount();
    const pkt = { app: "lifeos", v: 1, acct: a.id, an: a.name, dev: DEVICE.id, dn: DEVICE.name || deviceGuess(), at: Date.now(), n, r: g };
    if (o.pairSecret) { pkt.pair = { secret: o.pairSecret }; }
    return pkt;
}

export const syncUnpack = text => unpackSyncPayload(text, DEVICE);

/* Builds the text for a send. target: null = plain, "new" = plain and offers to be remembered, or a trusted device id = encrypted for that device. */
export async function syncPayloadFor(target) {
    if (target && target !== "new") {
        const d = DEVICE.devices[target];
        if (!d) { throw new Error("That device is no longer in your list."); }
        if (!cryptoOk()) { throw new Error("Encryption needs a secure page (https or localhost). Use a plain send instead."); }
        return syncEncrypt(syncPacket(), d.secret);
    }
    if (target === "new" && cryptoOk()) {
        const secret = newSecret(), kid = kidOf(secret), old = Date.now() - 7 * 864e5;
        DEVICE.pending[kid] = { secret, at: Date.now() };
        Object.keys(DEVICE.pending).sort((a, b) => DEVICE.pending[b].at - DEVICE.pending[a].at).forEach((k, i) => {
            if (i >= 5 || DEVICE.pending[k].at < old) { delete DEVICE.pending[k]; }
        });
        saveDevice();
        return syncPack(syncPacket({ pairSecret: secret }));
    }
    return syncPack(syncPacket());
}

export const forgetDevice = id => {
    const dev = DEVICE.devices[id];
    if (dev && dev.secret) { delete keyCache[dev.secret]; }
    delete DEVICE.devices[id];
    saveDevice();
};
export const deviceList = () => Object.values(DEVICE.devices).sort((a, b) => ((b.last && b.last.at) || 0) - ((a.last && a.last.at) || 0));

/* ---- merging (implemented in sync-merge.js) */
const syncCtx = () => ({ SYNC, DEVICE, TOP_LEVEL_SYNC, syncFlat, ensureAccount, writeStamps, saveDevice });
export const syncPlan = p => buildSyncPlan(p, syncCtx());
export const syncApply = plan => applySyncPlan(plan, syncCtx());
syncStamp();
persist();
