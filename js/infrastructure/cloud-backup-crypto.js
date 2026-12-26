const ITER = 210000;
const MIN_ITER = 100000;
const MAX_ITER = 2000000;
// Avoids RangeError: Maximum call stack size exceeded on multi-year snapshots when spreading large Uint8Array buffers into String.fromCharCode(...).
const toB64 = buf => {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
};
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function deriveBackupKey(passphrase, salt, iterations = ITER) {
    const base = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(passphrase),
        "PBKDF2",
        false,
        ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
        { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
        base,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
    );
}

export async function encryptSnapshot(payloadObj, passphrase) {
    if (!passphrase || String(passphrase).length < 8) {
        throw new Error("Backup passphrase must be at least 8 characters.");
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveBackupKey(String(passphrase), salt, ITER);
    const plain = new TextEncoder().encode(JSON.stringify(payloadObj));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
    return { v: 1, iter: ITER, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) };
}

export async function decryptSnapshot(envelope, passphrase) {
    if (!envelope || envelope.v !== 1 || !envelope.salt || !envelope.iv || !envelope.ct) {
        throw new Error("Corrupt encrypted snapshot envelope.");
    }
    const rawIter = envelope.iter === undefined ? ITER : Number(envelope.iter);
    if (!Number.isInteger(rawIter) || rawIter < MIN_ITER || rawIter > MAX_ITER) {
        throw new Error("Unsupported snapshot KDF iteration count.");
    }
    const key = await deriveBackupKey(String(passphrase || ""), fromB64(envelope.salt), rawIter);
    const plain = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: fromB64(envelope.iv) },
        key,
        fromB64(envelope.ct)
    );
    return JSON.parse(new TextDecoder().decode(plain));
}
