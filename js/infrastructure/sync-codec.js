import { isObj } from "./sync-validate.js";

/* sync-codec.js: hashing, base64url, gzip compression, AES-GCM encryption, and QR frame codec for sync packets. */
export const CODE_PREFIX = "LOSYNC1:";

export const rid = n => {
    let s = "";
    try {
        const a = new Uint8Array(n);
        crypto.getRandomValues(a);
        a.forEach(x => { s += (x % 36).toString(36); });
    } catch (e) {
        while (s.length < n) { s += Math.random().toString(36).slice(2); }
    }
    return s.slice(0, n);
};

export function cyrb53(s) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        a = Math.imul(a ^ c, 2654435761);
        b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return 4294967296 * (2097151 & b) + (a >>> 0);
}

export const canon = v => typeof v !== "object" || v === null
    ? JSON.stringify(v)
    : JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x)
        ? Object.keys(x).sort().reduce((o, y) => (o[y] = x[y], o), {})
        : x);

export const vh = v => cyrb53(canon(v)) || 1;

export const b64u = bytes => {
    let s = "";
    for (let i = 0; i < bytes.length; i += 8192) {
        s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export const unb64u = s => {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) { s += "="; }
    const b = atob(s), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) { u[i] = b.charCodeAt(i); }
    return u;
};

export const MAX_UNPACK_BYTES = 2_000_000;

export async function pipeBytes(bytes, T, maxBytes = MAX_UNPACK_BYTES) {
    const stream = new Blob([bytes]).stream().pipeThrough(new T("gzip"));
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) { break; }
            total += value.byteLength;
            if (maxBytes && total > maxBytes) {
                await reader.cancel();
                throw new Error("The sync code expands beyond the allowed size limit.");
            }
            chunks.push(value);
        }
    } finally {
        reader.releaseLock();
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return out;
}

/* Text form of a packet: "z" + compressed (or "r" + raw when the browser cannot compress) + base64url. */
export async function syncPack(pkt) {
    const raw = new TextEncoder().encode(JSON.stringify(pkt));
    return typeof CompressionStream === "function" ? "z" + b64u(await pipeBytes(raw, CompressionStream)) : "r" + b64u(raw);
}

export const cryptoOk = () => typeof crypto !== "undefined" && !!crypto.subtle;
export const kidOf = secret => cyrb53(secret).toString(36).padStart(11, "0").slice(0, 11);
export const newSecret = () => b64u(crypto.getRandomValues(new Uint8Array(32)));
export const keyCache = {};
export const aesKey = async (secret) =>
    keyCache[secret] || (keyCache[secret] = await crypto.subtle.importKey("raw", unb64u(secret), "AES-GCM", false, ["encrypt", "decrypt"]));

/* Encrypted text form: "e" + key id (11) + iv (16) + ciphertext. AES-GCM, so a changed or forged code is rejected. */
export async function syncEncrypt(pkt, secret) {
    const raw = new TextEncoder().encode(JSON.stringify(pkt));
    const z = typeof CompressionStream === "function";
    const body = z ? await pipeBytes(raw, CompressionStream) : raw;
    const pt = new Uint8Array(body.length + 1);
    pt[0] = z ? 1 : 0;
    pt.set(body, 1);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), pt));
    return "e" + kidOf(secret) + b64u(iv) + b64u(ct);
}

export async function unpackSyncPayload(text, device) {
    text = String(text || "").trim();
    if (text.startsWith(CODE_PREFIX)) { text = text.slice(CODE_PREFIX.length); }
    if (!/^[zre][\w-]+$/.test(text)) { throw new Error("This is not a Life OS sync code."); }
    let raw, auth = null;
    if (text[0] === "e") {
        if (!cryptoOk()) { throw new Error("Encrypted codes need a secure page (https or localhost)."); }
        const kid = text.slice(1, 12);
        const rec = Object.values(device.devices).find(d => d.kid === kid);
        const pend = device.pending[kid];
        const secret = rec ? rec.secret : pend ? pend.secret : null;
        if (!secret) {
            throw new Error("This code is encrypted for a pairing this device does not have. Send from the other device to a new device first, or forget the old pairing there.");
        }
        let pt;
        try {
            pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64u(text.slice(12, 28)) }, await aesKey(secret), unb64u(text.slice(28))));
        } catch (e) {
            throw new Error("The code could not be decrypted. It may be damaged, cut short or from an old pairing.", { cause: e });
        }
        if (pt[0] === 1) {
            if (typeof DecompressionStream !== "function") {
                throw new Error("This browser cannot open compressed sync codes. Use a newer browser.");
            }
            raw = await pipeBytes(pt.subarray(1), DecompressionStream);
        } else {
            raw = pt.subarray(1);
        }
        auth = { kid, secret, device: rec || null, pending: !rec };
    } else {
        const b = unb64u(text.slice(1));
        if (text[0] === "z") {
            if (typeof DecompressionStream !== "function") {
                throw new Error("This browser cannot open compressed sync codes. Use a newer browser.");
            }
            raw = await pipeBytes(b, DecompressionStream);
        } else {
            raw = b;
        }
    }
    let p;
    try {
        p = JSON.parse(new TextDecoder().decode(raw));
    } catch (e) {
        throw new Error("The sync code is damaged. Try again.", { cause: e });
    }
    if (isObj(p)) {
        delete p._auth;
        if (auth) { p._auth = auth; }
    }
    return p;
}

/* ---- QR frames: LOS1|session|index|count|checksum|data. Frames can be scanned in any order and repeats are ignored. */
export function syncFrames(payload, size) {
    const n = Math.ceil(payload.length / size), sid = rid(4), chk = cyrb53(payload).toString(36), out = [];
    for (let i = 0; i < n; i++) {
        out.push("LOS1|" + sid + "|" + i + "|" + n + "|" + chk + "|" + payload.slice(i * size, (i + 1) * size));
    }
    return out;
}

export function frameAssembler() {
    let cur = null;
    return {
        reset() { cur = null; },
        add(t) {
            const m = /^LOS1\|(\w+)\|(\d+)\|(\d+)\|(\w+)\|([\w-]*)$/.exec(String(t).trim());
            if (!m) { return { bad: "notframe" }; }
            const sid = m[1], i = +m[2], n = +m[3], chk = m[4];
            if (!n || n > 2000 || i >= n) { return { bad: "notframe" }; }
            if (!cur || cur.sid !== sid) { cur = { sid, n, chk, parts: {}, got: 0 }; }
            if (n !== cur.n || chk !== cur.chk) { return { bad: "notframe" }; }
            let fresh = false;
            if (cur.parts[i] === undefined) {
                cur.parts[i] = m[5];
                cur.got++;
                fresh = true;
            }
            const st = { got: cur.got, n: cur.n, fresh, have: Object.keys(cur.parts).map(Number) };
            if (cur.got === cur.n) {
                let p = "";
                for (let k = 0; k < cur.n; k++) { p += cur.parts[k]; }
                if (cyrb53(p).toString(36) !== cur.chk) {
                    cur = null;
                    return { bad: "checksum" };
                }
                st.done = p;
            }
            return st;
        }
    };
}
