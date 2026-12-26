/* crypto-util.js: shared zero-dependency Web Crypto & base64 helpers.
 * No state or UI imports so both vault.js and cloud-backup-crypto.js can reuse them. */

/** Encode an ArrayBuffer or Uint8Array to base64 using chunked conversion
 * to avoid call-stack overflows on large snapshots or binary blobs. */
export const toB64 = buf => {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
};

/** Decode a base64 string into a Uint8Array. */
export const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** Derive an AES-GCM 256-bit key from a passphrase using PBKDF2-SHA-256. */
export async function derivePbkdf2AesKey(passphrase, salt, iterations) {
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
