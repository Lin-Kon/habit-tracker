import { state } from "#domain/state.js";
import { norm } from "#domain/core.js";
import { normName } from "#domain/schedule-rules.js";

import { canon, cryptoOk, kidOf, vh } from "./sync-codec.js";
import { KEYRE, PROTO, cleanValue, isObj, str } from "./sync-validate.js";
import { vaultOn } from "./vault.js";

const VAULT_SLICE_FIELDS = Object.freeze({
    moodLogs: { idKey: "date", fields: ["note"] },
    knowledgeBank: { idKey: "id", fields: ["notes"] },
    friendMessages: { idKey: "id", fields: ["text"] },
    periodReflections: { idKey: "id", fields: ["text", "whatMattered", "learned"] },
});

function preserveLocalVaultFields(sliceName, localVal, incomingVal) {
    const spec = VAULT_SLICE_FIELDS[sliceName];
    if (!spec || !Array.isArray(localVal) || !Array.isArray(incomingVal)) { return incomingVal; }
    const vaultActive = typeof vaultOn === "function" && vaultOn();
    const byId = new Map();
    for (const item of localVal) {
        if (isObj(item) && item[spec.idKey]) { byId.set(item[spec.idKey], item); }
    }
    return incomingVal.map(item => {
        if (!isObj(item)) { return item; }
        const prev = byId.get(item[spec.idKey]);
        if (!prev) { return item; }
        let copy = null;
        for (const f of spec.fields) {
            const incomingEmpty = item[f] === "" || item[f] === undefined;
            const prevProtected = isObj(prev[f]) || (vaultActive && Boolean(prev[f]));
            if (incomingEmpty && prevProtected) {
                copy = copy || { ...item };
                copy[f] = prev[f];
            }
        }
        return copy || item;
    });
}

/* sync-merge.js: pure sync planning, summary formatting, name deduplication, and plan application.
   Receives live sync state/helpers via ctx from sync-core.js so the import graph stays acyclic. */

export function buildSyncPlan(p, ctx) {
    if (!isObj(p) || p.app !== "lifeos" || p.v !== 1 || !isObj(p.r)) {
        throw new Error("This is not a Life OS sync code, or it comes from a newer version of the app.");
    }
    const { SYNC, DEVICE, syncFlat, ensureAccount } = ctx;
    const S = SYNC.stamps, F = syncFlat(), maxT = Date.now() + 300000, take = [], sum = { newHabits: [], goneHabits: [], entries: 0, other: 0, same: 0 }, me = ensureAccount();
    for (const ts in p.r) {
        const t = Math.min(+ts, maxT);
        if (!(t >= 0) || !Array.isArray(p.r[ts])) { continue; }
        p.r[ts].forEach(rec => {
            if (!Array.isArray(rec) || typeof rec[0] !== "string") { return; }
            const k = rec[0];
            if (!KEYRE.test(k) || PROTO.test(k)) { return; }
            const tomb = rec.length < 2;
            let v;
            if (!tomb) {
                v = cleanValue(k, rec[1]);
                if (v === undefined) { return; }
            }
            const h = tomb ? 0 : vh(v), l = S[k];
            if (l && (l[0] > t || (l[0] === t && l[1] >= h))) { return; }
            const had = F[k] !== undefined, diff = tomb ? had : (!had || canon(F[k]) !== canon(v));
            take.push({ k, t, tomb, v, diff });
            if (!diff) {
                sum.same++;
                return;
            }
            if (k[0] === "h") {
                if (tomb) { sum.goneHabits.push((state.habits.find(x => x.id === k.slice(2)) || {}).name || "a habit"); }
                else if (!had) { sum.newHabits.push(v.name); }
            } else if ("dkne".includes(k[0])) {
                sum.entries++;
            } else {
                sum.other++;
            }
        });
    }
    const fromId = str(p.dev, 20), au = isObj(p._auth) ? p._auth : null, okId = /^d[a-z0-9]{3,19}$/.test(fromId) && fromId !== DEVICE.id, fname = str(p.dn, 40) || "another device";
    const pairSecret = isObj(p.pair) && typeof p.pair.secret === "string" && /^[\w-]{43}$/.test(p.pair.secret) ? p.pair.secret : null;
    return { take, sum, pairNew: !au && pairSecret && okId && cryptoOk() ? { id: fromId, name: fname, secret: pairSecret } : null, promote: au && au.pending && okId ? { id: fromId, name: fname, secret: au.secret } : null, trusted: au && au.device ? au.device : null, from: { id: fromId, name: fname, at: +p.at || 0 }, acct: { id: str(p.acct, 40), name: str(p.an, 40), mismatch: !!p.acct && p.acct !== me.id }, changes: take.filter(x => x.diff).length };
}

export const planText = pl => {
    const s = pl.sum, b = [];
    if (s.newHabits.length) { b.push("adds " + s.newHabits.length + (s.newHabits.length === 1 ? " habit" : " habits") + " (" + s.newHabits.slice(0, 4).join(", ") + (s.newHabits.length > 4 ? ", …" : "") + ")"); }
    if (s.goneHabits.length) { b.push("removes " + s.goneHabits.length + (s.goneHabits.length === 1 ? " habit" : " habits") + " (" + s.goneHabits.slice(0, 4).join(", ") + (s.goneHabits.length > 4 ? ", …" : "") + ")"); }
    if (s.entries) { b.push("changes " + s.entries + " daily " + (s.entries === 1 ? "record" : "records")); }
    if (s.other) { b.push("updates " + s.other + " " + (s.other === 1 ? "setting or detail" : "settings and details")); }
    return b.length ? "This " + b.join(", ") + "." : "Nothing to change. This device already has everything in the code.";
};

/* Names must be unique. When two devices add different habits with the same name, the habit with the smaller id keeps the name and the
   other becomes "Name (2)". Every device reaches the same result, so the devices settle on the same names after one exchange. */
export function dedupeNames(list) {
    const seen = new Set();
    list.slice().sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).forEach(x => {
        let n = String(x.name), k = 2;
        const base = n.slice(0, 54);
        while (seen.has(normName(n))) { n = base + " (" + k++ + ")"; }
        x.name = n;
        seen.add(normName(n));
    });
}

/* Applies a plan. Call it inside destroy() so the user can undo. Returns the number of records that changed something. */
export function applySyncPlan(plan, ctx) {
    const { SYNC, DEVICE, TOP_LEVEL_SYNC, syncFlat, writeStamps, saveDevice } = ctx;
    const by = {};
    plan.take.forEach(r => { (by[r.k[0]] = by[r.k[0]] || []).push(r); });
    const done = [], H = id => state.habits.find(x => x.id === id), ok = r => done.push(r);
    (by.s || []).forEach(r => {
        const n = r.k.slice(2);
        const target = TOP_LEVEL_SYNC.has(n) ? state : state.settings;
        if (r.tomb) {
            if (n === "profile") { state.profile = null; }
            else { delete target[n]; }
            ok(r);
            return;
        }
        target[n] = preserveLocalVaultFields(n, target[n], r.v);
        ok(r);
    });
    (by.m || []).forEach(r => {
        const [, m, key] = r.k.split("|");
        const target = TOP_LEVEL_SYNC.has(m) ? state : state.settings;
        target[m] = isObj(target[m]) ? target[m] : {};
        if (r.tomb) { delete target[m][key]; }
        else { target[m][key] = r.v; }
        ok(r);
    });
    (by.c || []).forEach(r => {
        const id = r.k.slice(2), c = state.cats.find(x => x.id === id);
        if (r.tomb) {
            if (c && state.cats.length > 1) { state.cats.splice(state.cats.indexOf(c), 1); }
            ok(r);
            return;
        }
        if (c) { Object.assign(c, r.v); }
        else { state.cats.push(Object.assign({}, r.v)); }
        ok(r);
    });
    (by.h || []).forEach(r => {
        const id = r.k.slice(2), h = H(id);
        if (r.tomb) {
            if (h) { state.habits.splice(state.habits.indexOf(h), 1); }
            ok(r);
            return;
        }
        const meta = Object.assign({}, r.v);
        if (h) {
            const keep = { done: h.done, skip: h.skip, notes: h.notes, ent: h.ent };
            Object.keys(h).forEach(x => { delete h[x]; });
            Object.assign(h, meta);
            Object.keys(keep).forEach(x => { if (keep[x] !== undefined) { h[x] = keep[x]; } });
        } else {
            state.habits.push(Object.assign(meta, { done: {}, notes: {} }));
        }
        ok(r);
    });
    state.habits.forEach(h => { if (h.parent && !H(h.parent)) { delete h.parent; } });
    dedupeNames(state.habits);
    dedupeNames(state.cats);
    const kinds = { d: "done", k: "skip", n: "notes", e: "ent" };
    ["d", "k", "n", "e"].forEach(t => (by[t] || []).forEach(r => {
        const [, id, date] = r.k.split("|"), h = H(id);
        if (!h) { return; }
        const f = kinds[t];
        if (r.tomb) {
            if (h[f]) {
                delete h[f][date];
                if (f === "ent" && !Object.keys(h.ent).length) { delete h.ent; }
            }
            ok(r);
            return;
        }
        h[f] = isObj(h[f]) ? h[f] : {};
        h[f][date] = r.v;
        ok(r);
    }));
    (by.o || []).forEach(r => {
        if (r.tomb) { return; }
        const list = r.k === "o|h" ? state.habits : state.cats, pos = {};
        r.v.forEach((id, i) => { pos[id] = i; });
        const ord = list.map((x, i) => ({ x, i, p: pos[x.id] === undefined ? 1e9 + i : pos[x.id] })).sort((a, b) => a.p - b.p).map(o => o.x);
        list.splice(0, list.length, ...ord);
        ok(r);
    });
    (by.a || []).forEach(r => {
        if (r.tomb) { return; }
        const cur = state.settings.syncAccount || state.settings.account;
        if (plan.acct.mismatch || !cur || cur.id === r.v.id) {
            state.settings.syncAccount = Object.assign({}, r.v);
            delete state.settings.account;
            ok(r);
        }
    });
    if (plan.acct.mismatch && plan.acct.id && state.settings.syncAccount) {
        state.settings.syncAccount.id = plan.acct.id;
    }
    norm();
    const F = syncFlat(), S = SYNC.stamps;
    done.forEach(r => {
        if (r.tomb) {
            if (!(r.k in F)) { S[r.k] = [r.t, 0]; }
        } else if (r.k in F && canon(F[r.k]) === canon(r.v)) {
            S[r.k] = [r.t, vh(F[r.k])];
        }
    });
    writeStamps();
    const pn = plan.pairNew || plan.promote;
    if (pn) {
        DEVICE.devices[pn.id] = { id: pn.id, name: pn.name, secret: pn.secret, kid: kidOf(pn.secret), since: Date.now(), last: { at: Date.now(), n: plan.changes } };
        delete DEVICE.pending[kidOf(pn.secret)];
    } else if (plan.trusted && DEVICE.devices[plan.trusted.id]) {
        const d = DEVICE.devices[plan.trusted.id];
        d.name = plan.from.name || d.name;
        d.last = { at: Date.now(), n: plan.changes };
    }
    DEVICE.last = { at: Date.now(), from: plan.from.name, n: plan.changes };
    DEVICE.log.unshift(DEVICE.last);
    DEVICE.log.length = Math.min(DEVICE.log.length, 5);
    saveDevice();
    return plan.changes;
}
