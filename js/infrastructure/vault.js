import { state, ui } from "#domain/state.js";
import { save } from "#domain/core.js";

/* vault.js: passphrase lock for private text (weekly reflections and daily habit notes).
   A random data key (AES-GCM 256) encrypts the text. That key is stored twice, each time wrapped:
   1) with a key derived from the passphrase (PBKDF2, SHA-256, 310,000 rounds), and
   2) with a recovery key (16 random bytes) that the user prints and keeps.
   Either one unlocks the text. Nothing is stored in plain form. Needs https or localhost.
   Format 2. Vaults from the first version are upgraded the first time they are unlocked. */
export const VAULT_ITER = 310000, VAULT_TEST = "lifeos-vault-check";
export let vaultKey = null, reflPlain = {}, notePlain = {}, fieldPlain = {};
let vaultWriteEpoch = 0;
let lastDecryptErrors = 0;
let mediaMigrator = null;
/** Register optional binary media encrypt/decrypt migrators for Vault setup/off. */
export function registerMediaMigrator(migrator) {
    mediaMigrator = migrator && typeof migrator === "object" ? migrator : null;
}
const reflVersions = new Map(), noteVersions = new Map(), fieldVersions = new Map();
export const vaultOn = () => !!(state.settings.vault && state.settings.vault.check);
export const vaultLocked = () => vaultOn() && !vaultKey;
export const isVaultUnlocked = () => vaultOn() && !!vaultKey;
export const getVaultKey = () => vaultKey;
export const getVaultDecryptErrors = () => lastDecryptErrors;
export const isEnc = v => !!v && typeof v === "object";
export const nkey = (h, d) => h.id + "|" + d;
export const moodNoteKey = m => `mood|${m.date}|note`;
export const periodReflFieldKey = (r, f) => `prefl|${r.id}|${f}`;
export const friendMsgKey = m => `fmsg|${m.id}|text`;
export const kbNoteKey = k => `kb|${k.id}|notes`;
const PERIOD_REFL_FIELDS = ["text", "whatMattered", "learned"];
export const VAULT_FORMAT_VERSION = 3;

function visitSensitiveFields(fn) {
    for (const m of (state.moodLogs || [])) {
        if (m && typeof m === "object") { fn(m, "note", moodNoteKey(m)); }
    }
    for (const r of (state.periodReflections || [])) {
        if (!r || typeof r !== "object") { continue; }
        for (const f of PERIOD_REFL_FIELDS) {
            fn(r, f, periodReflFieldKey(r, f));
        }
    }
    for (const msg of (state.friendMessages || [])) {
        if (msg && typeof msg === "object") { fn(msg, "text", friendMsgKey(msg)); }
    }
    for (const item of (state.knowledgeBank || [])) {
        if (item && typeof item === "object") { fn(item, "notes", kbNoteKey(item)); }
    }
}
export const toB64 = buf => {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
};
export const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const toHex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
export const fromHex = s => Uint8Array.from(s.match(/../g).map(x => parseInt(x, 16)));
export const fmtRec = h => h.match(/.{1,4}/g).join("-");
/* ---- low-level encryption */
export async function vaultDeriveKey(pass, salt, iter) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function encBytes(key, bytes) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
    return { iv: toB64(iv), ct: toB64(ct) };
}
export async function decBytes(key, o) {
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(o.iv) }, key, fromB64(o.ct)));
}
export const vaultEnc = (key, text) => encBytes(key, new TextEncoder().encode(text));
export async function vaultDec(key, o) { return new TextDecoder().decode(await decBytes(key, o)); }
/* ---- data key and its two wraps */
export const newDataKey = () => crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
export async function wrapDataKey(kek, dk) { return encBytes(kek, new Uint8Array(await crypto.subtle.exportKey("raw", dk))); }
export async function unwrapDataKey(kek, w) { return crypto.subtle.importKey("raw", await decBytes(kek, w), { name: "AES-GCM" }, true, ["encrypt", "decrypt"]); }
export async function passWrap(pass, dk) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), kek = await vaultDeriveKey(pass, salt, VAULT_ITER);
    return { salt: toB64(salt), wrap: await wrapDataKey(kek, dk) };
}
export async function recoveryWrap(dk) {
    const rb = crypto.getRandomValues(new Uint8Array(16));
    const rk = await crypto.subtle.importKey("raw", rb, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    return { code: toHex(rb), wrap: await wrapDataKey(rk, dk) };
}
/* Encrypt every private text under the data key; keep plain copies in memory while unlocked. */
export async function sealAll(dk, pr, pn, pf = null) {
    const r = {};
    for (const k of Object.keys(pr))
        {r[k] = await vaultEnc(dk, pr[k]);}
    state.reflections = r;
    const np = {};
    for (const h of state.habits)
        {for (const d of Object.keys(h.notes || {})) {
            const k = nkey(h, d), txt = isEnc(h.notes[d]) ? pn[k] : h.notes[d];
            if (txt) {
                h.notes[d] = await vaultEnc(dk, txt);
                np[k] = txt;
            }
            else
                {delete h.notes[d];}
        }}
    const fp = {};
    const targets = [];
    visitSensitiveFields((obj, field, key) => targets.push({ obj, field, key }));
    for (const { obj, field, key } of targets) {
        const cur = obj[field];
        const txt = isEnc(cur) ? (pf ? pf[key] : fieldPlain[key]) : cur;
        if (typeof txt === "string" && txt) {
            obj[field] = await vaultEnc(dk, txt);
            fp[key] = txt;
        } else if (!isEnc(cur)) {
            obj[field] = "";
        }
    }
    vaultKey = dk;
    reflPlain = pr;
    notePlain = np;
    fieldPlain = fp;
}
/* Shared decryption hydration helper used by both openWith() and cross-tab rehydratePlain(). */
async function hydratePlainCaches(dk) {
    reflPlain = {};
    notePlain = {};
    fieldPlain = {};
    lastDecryptErrors = 0;
    for (const k of Object.keys(state.reflections || {})) {
        try {
            reflPlain[k] = await vaultDec(dk, state.reflections[k]);
        }
        catch (e) { lastDecryptErrors++; }
    }
    for (const h of state.habits)
        {for (const d of Object.keys(h.notes || {})) {
            if (isEnc(h.notes[d])) {
                try {
                    notePlain[nkey(h, d)] = await vaultDec(dk, h.notes[d]);
                }
                catch (e) { lastDecryptErrors++; }
            }
        }}
    const fieldTargets = [];
    visitSensitiveFields((obj, field, key) => fieldTargets.push({ obj, field, key }));
    let sealedPending = false;
    for (const { obj, field, key } of fieldTargets) {
        const cur = obj[field];
        if (isEnc(cur)) {
            try {
                fieldPlain[key] = await vaultDec(dk, cur);
            }
            catch (e) { lastDecryptErrors++; }
        } else if (typeof cur === "string" && cur) {
            fieldPlain[key] = cur;
            sealedPending = true;
        }
    }
    return { fieldTargets, sealedPending };
}

/* Re-decrypt in-memory plaintext caches after external cross-tab slice reload.
   If the remote vault header no longer matches the active data key, lock fail-closed. */
export async function rehydratePlain() {
    if (!vaultKey) { return { ok: false, locked: true, decryptErrors: 0 }; }
    const dk = vaultKey;
    if (!vaultOn()) {
        vaultLock();
        return { ok: false, locked: true, decryptErrors: 0 };
    }
    let checkOk = false;
    try {
        checkOk = await vaultDec(dk, state.settings.vault.check) === VAULT_TEST;
    } catch { /* key mismatch or tampered header */ }
    if (!checkOk) {
        vaultLock();
        lockListeners.forEach(fn => fn());
        return { ok: false, locked: true, decryptErrors: 1 };
    }
    vaultWriteEpoch++;
    reflVersions.clear();
    noteVersions.clear();
    fieldVersions.clear();
    await hydratePlainCaches(dk);
    return { ok: true, locked: false, decryptErrors: lastDecryptErrors };
}

/* Checks the data key against the test value, then loads plain copies. */
export async function openWith(dk) {
    let ok = false;
    try {
        ok = await vaultDec(dk, state.settings.vault.check) === VAULT_TEST;
    }
    catch (e) { }
    if (!ok)
        {return false;}
    vaultKey = dk;
    const { fieldTargets, sealedPending } = await hydratePlainCaches(dk);
    // Idempotent v2 -> v3 upgrade: seal any plaintext sensitive fields added before v3.
    if (sealedPending || state.settings.vault.v < VAULT_FORMAT_VERSION) {
        for (const { obj, field, key } of fieldTargets) {
            const cur = obj[field];
            if (!isEnc(cur) && typeof cur === "string" && cur) {
                obj[field] = await vaultEnc(dk, cur);
            }
        }
        state.settings.vault.v = VAULT_FORMAT_VERSION;
        save();
    }
    return true;
}
/* ---- setup, unlock, upgrade */
export async function vaultSetup(pass) {
    const dk = await newDataKey(), pw = await passWrap(pass, dk), rc = await recoveryWrap(dk);
    const pr = {};
    Object.keys(state.reflections || {}).forEach(k => { pr[k] = state.reflections[k]; });
    const pn = {};
    state.habits.forEach(h => Object.keys(h.notes || {}).forEach(d => { if (!isEnc(h.notes[d]))
        {pn[nkey(h, d)] = h.notes[d];} }));
    const pf = {};
    visitSensitiveFields((obj, field, key) => {
        if (!isEnc(obj[field]) && typeof obj[field] === "string" && obj[field]) { pf[key] = obj[field]; }
    });
    await sealAll(dk, pr, pn, pf);
    state.settings.vault = { v: VAULT_FORMAT_VERSION, iter: VAULT_ITER, salt: pw.salt, check: await vaultEnc(dk, VAULT_TEST), wrapP: pw.wrap, wrapR: rc.wrap };
    ui.vaultRecovery = rc.code;
    save();
    if (mediaMigrator && typeof mediaMigrator.seal === "function") {
        try { await mediaMigrator.seal(dk); } catch { /* media migration errors must not abort vault setup */ }
    }
    return true;
}
export async function vaultUnlock(pass) {
    if (!vaultOn())
        {return false;}
    const v = state.settings.vault;
    if (v.v !== 2 && v.v !== VAULT_FORMAT_VERSION)
        {return upgradeV1(pass);}
    const kek = await vaultDeriveKey(pass, fromB64(v.salt), v.iter || VAULT_ITER);
    let dk;
    try {
        dk = await unwrapDataKey(kek, v.wrapP);
    }
    catch (e) {
        return false;
    }
    return openWith(dk);
}
export async function vaultUnlockRecovery(code) {
    if (!vaultOn() || (state.settings.vault.v !== 2 && state.settings.vault.v !== VAULT_FORMAT_VERSION))
        {return false;}
    const hex = String(code).toLowerCase().replace(/[^0-9a-f]/g, "");
    if (hex.length !== 32)
        {return false;}
    const rk = await crypto.subtle.importKey("raw", fromHex(hex), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    let dk;
    try {
        dk = await unwrapDataKey(rk, state.settings.vault.wrapR);
    }
    catch (e) {
        return false;
    }
    return openWith(dk);
}
/* First version of the lock: the passphrase key encrypted the data directly. Read with that key, then move to format 2. */
export async function upgradeV1(pass) {
    const v = state.settings.vault, kek = await vaultDeriveKey(pass, fromB64(v.salt), v.iter || VAULT_ITER);
    let ok = false;
    try {
        ok = await vaultDec(kek, v.check) === VAULT_TEST;
    }
    catch (e) { }
    if (!ok)
        {return false;}
    const pr = {}, pn = {};
    for (const k of Object.keys(state.reflections || {})) {
        try {
            pr[k] = await vaultDec(kek, state.reflections[k]);
        }
        catch (e) { }
    }
    for (const h of state.habits)
        {for (const d of Object.keys(h.notes || {})) {
            if (isEnc(h.notes[d])) {
                try {
                    pn[nkey(h, d)] = await vaultDec(kek, h.notes[d]);
                }
                catch (e) { }
            }
        }}
    const pf = {};
    visitSensitiveFields((obj, field, key) => {
        if (!isEnc(obj[field]) && typeof obj[field] === "string" && obj[field]) { pf[key] = obj[field]; }
    });
    const dk = await newDataKey(), pw = await passWrap(pass, dk), rc = await recoveryWrap(dk);
    await sealAll(dk, pr, pn, pf);
    state.settings.vault = { v: VAULT_FORMAT_VERSION, iter: VAULT_ITER, salt: pw.salt, check: await vaultEnc(dk, VAULT_TEST), wrapP: pw.wrap, wrapR: rc.wrap };
    ui.vaultRecovery = rc.code;
    save();
    if (mediaMigrator && typeof mediaMigrator.seal === "function") {
        try { await mediaMigrator.seal(dk); } catch { /* media migration errors must not abort vault setup */ }
    }
    return true;
}
/* ---- changing keys, locking, turning off */
export async function vaultRekey(pass) {
    if (!vaultKey)
        {return false;}
    const pw = await passWrap(pass, vaultKey);
    state.settings.vault.salt = pw.salt;
    state.settings.vault.iter = VAULT_ITER;
    state.settings.vault.wrapP = pw.wrap;
    save();
    return true;
}
export async function vaultNewRecovery() {
    if (!vaultKey)
        {return false;}
    const rc = await recoveryWrap(vaultKey);
    state.settings.vault.wrapR = rc.wrap;
    ui.vaultRecovery = rc.code;
    save();
    return true;
}

/* Drop unlocked plaintext caches and invalidate any in-flight encryption
   writes without closing the active vault session. */
export function vaultClearPlain() {
    vaultWriteEpoch++;
    reflVersions.clear();
    noteVersions.clear();
    fieldVersions.clear();
    reflPlain = {};
    notePlain = {};
    fieldPlain = {};
}
/* Lock the vault by clearing cached plaintext and discarding the data key. */
export function vaultLock() {
    vaultClearPlain();
    lastDecryptErrors = 0;
    vaultKey = null;
}
/* Turns the lock off, storing everything as plain text again. Only possible while unlocked. */
function finalizeVaultOff() {
    if (!vaultKey) { return false; }
    const r = {};
    Object.keys(reflPlain).forEach(k => { r[k] = reflPlain[k]; });
    state.reflections = r;
    for (const h of state.habits)
        {for (const d of Object.keys(h.notes || {})) {
            if (isEnc(h.notes[d])) {
                const t = notePlain[nkey(h, d)];
                if (t)
                    {h.notes[d] = t;}
                else
                    {delete h.notes[d];}
            }
        }}
    visitSensitiveFields((obj, field, key) => {
        if (isEnc(obj[field])) {
            obj[field] = fieldPlain[key] || "";
        }
    });
    delete state.settings.vault;
    ui.vaultRecovery = "";
    vaultLock();
    save();
    return true;
}

export function vaultOff() {
    if (!vaultKey) { return false; }
    const dk = vaultKey;
    const ok = finalizeVaultOff();
    if (ok && mediaMigrator && typeof mediaMigrator.unseal === "function") {
        Promise.resolve(mediaMigrator.unseal(dk)).catch(() => { /* keep vault off even if media unseal warns */ });
    }
    return ok;
}

/** Async variant of vaultOff() that awaits binary media decryption once before returning. */
export async function vaultOffAsync() {
    if (!vaultKey) { return { ok: false, media: null }; }
    const dk = vaultKey;
    let mediaResult = null;
    if (mediaMigrator && typeof mediaMigrator.unseal === "function") {
        mediaResult = await mediaMigrator.unseal(dk);
    }
    const ok = finalizeVaultOff();
    return { ok, media: mediaResult };
}
/* ---- reading and writing private text */
export const reflGet = k => vaultOn() ? (vaultKey ? (reflPlain[k] || "") : "") : ((state.reflections && state.reflections[k]) || "");
export async function reflSet(k, v) {
    if (!vaultOn()) {
        if (v)
            {state.reflections[k] = v;}
        else
            {delete state.reflections[k];}
        save();
        return true;
    }
    if (!vaultKey)
        {return false;}
    const dk = vaultKey, epoch = vaultWriteEpoch, version = (reflVersions.get(k) || 0) + 1;
    reflVersions.set(k, version);
    if (v) {
        reflPlain[k] = v;
        const enc = await vaultEnc(dk, v);
        if (epoch !== vaultWriteEpoch || vaultKey !== dk || reflVersions.get(k) !== version)
            {return true;}
        state.reflections[k] = enc;
    }
    else {
        delete reflPlain[k];
        delete state.reflections[k];
    }
    save();
    return true;
}
/* Daily note: plain text, or '' when locked. Use noteLocked to show the lock. */
export function noteGet(h, d) { const v = h.notes && h.notes[d]; if (!v)
    {return "";} return isEnc(v) ? (notePlain[nkey(h, d)] || "") : v; }
export const noteLocked = (h, d) => isEnc(h.notes && h.notes[d]) && !vaultKey;
export async function noteSet(h, d, v) {
    h.notes = h.notes || {};
    if (!vaultOn()) {
        if (v)
            {h.notes[d] = v;}
        else
            {delete h.notes[d];}
        return true;
    }
    if (!vaultKey)
        {return false;}
    const dk = vaultKey, epoch = vaultWriteEpoch, k = nkey(h, d), version = (noteVersions.get(k) || 0) + 1;
    noteVersions.set(k, version);
    if (v) {
        notePlain[k] = v;
        const enc = await vaultEnc(dk, v);
        if (epoch !== vaultWriteEpoch || vaultKey !== dk || noteVersions.get(k) !== version)
            {return true;}
        h.notes[d] = enc;
    }
    else {
        delete notePlain[k];
        delete h.notes[d];
    }
    return true;
}
export function fieldGet(obj, field, key) {
    if (!obj || typeof obj !== "object") { return ""; }
    const v = obj[field];
    if (!v) { return ""; }
    if (isEnc(v)) { return vaultKey ? (fieldPlain[key] || "") : ""; }
    return typeof v === "string" ? v : "";
}
export const fieldLocked = (obj, field) => isEnc(obj && obj[field]) && !vaultKey;
export async function fieldSet(obj, field, key, value) {
    if (!obj || typeof obj !== "object") { return false; }
    const txt = value === null || value === undefined ? "" : String(value);
    if (!vaultOn()) {
        obj[field] = txt;
        return true;
    }
    if (!vaultKey) { return false; }
    const dk = vaultKey, epoch = vaultWriteEpoch, version = (fieldVersions.get(key) || 0) + 1;
    fieldVersions.set(key, version);
    if (txt) {
        fieldPlain[key] = txt;
        const enc = await vaultEnc(dk, txt);
        if (epoch !== vaultWriteEpoch || vaultKey !== dk || fieldVersions.get(key) !== version) {
            return true;
        }
        obj[field] = enc;
    } else {
        delete fieldPlain[key];
        obj[field] = "";
    }
    save();
    return true;
}
/* ---- Settings panel */
/* ---- idle auto-lock: locks after the chosen minutes with no touch, key press, input or scroll,
   and when the app returns after being away that long. */
export let idleT = null, hiddenAt = 0;
export const idleMins = () => { const m = Number(state.settings.lockMins); return [1, 5, 15, 30].includes(m) ? m : 5; };
/* Whoever shows the user things listens here: it is told whenever the lock closes, by a click or by the idle timer. */
const lockListeners = [];
export const onLocked = fn => lockListeners.push(fn);
export function lockNow() {
    if (!vaultKey)
        {return;}
    vaultLock();
    clearTimeout(idleT);
    idleT = null;
    lockListeners.forEach(fn => fn());
}
export function armIdle() {
    clearTimeout(idleT);
    idleT = null;
    if (vaultKey)
        {idleT = setTimeout(lockNow, idleMins() * 60e3);}
}
if (typeof document !== "undefined") {
    ["pointerdown", "keydown", "scroll", "input"].forEach(ev => document.addEventListener(ev, () => { if (vaultKey)
        {armIdle();} }, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            hiddenAt = Date.now();
            return;
        }
        if (vaultKey && hiddenAt && Date.now() - hiddenAt > idleMins() * 60e3)
            {lockNow();}
        else if (vaultKey)
            {armIdle();}
        hiddenAt = 0;
    });
}
