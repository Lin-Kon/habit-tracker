/* media-pipeline.js: Client-side media transcoding (WebP resize + EXIF stripping),
   audio codec negotiation (Opus/WebM -> MP4/AAC Safari fallback), and OPFS binary backend. */

const DEFAULT_MAX_EDGE = 1280;
const DEFAULT_THUMB_EDGE = 256;
const DEFAULT_QUALITY = 0.82;
const OPFS_DIR_NAME = "lifeos-media-v1";

const AUDIO_MIME_CANDIDATES = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
];

function safeOpfsFileName(mediaId) {
    return String(mediaId || "").replace(/[^a-zA-Z0-9._-]/g, "_") + ".bin";
}

/**
 * Create an OPFS-backed binary driver compatible with media-store.js `registerOpfsBackend()`.
 * Returns null if the Origin Private File System API is unavailable in this environment.
 */
export function createOpfsBackend() {
    if (typeof navigator === "undefined" || typeof navigator.storage?.getDirectory !== "function") {
        return null;
    }
    let dirPromise = null;
    const getDir = () => {
        if (!dirPromise) {
            dirPromise = navigator.storage.getDirectory()
                .then(root => root.getDirectoryHandle(OPFS_DIR_NAME, { create: true }))
                .catch(err => { dirPromise = null; throw err; });
        }
        return dirPromise;
    };

    return {
        async put(id, bytes) {
            const dir = await getDir();
            const handle = await dir.getFileHandle(safeOpfsFileName(id), { create: true });
            const writable = await handle.createWritable();
            const payload = bytes instanceof Blob
                ? bytes
                : bytes instanceof Uint8Array
                    ? bytes
                    : new Uint8Array(bytes);
            await writable.write(payload);
            await writable.close();
        },
        async get(id) {
            try {
                const dir = await getDir();
                const handle = await dir.getFileHandle(safeOpfsFileName(id), { create: false });
                return await handle.getFile();
            } catch (err) {
                if (err?.name === "NotFoundError") { return null; }
                throw err;
            }
        },
        async remove(id) {
            try {
                const dir = await getDir();
                await dir.removeEntry(safeOpfsFileName(id));
            } catch (err) {
                if (err?.name !== "NotFoundError") { throw err; }
            }
        },
    };
}

/**
 * Pick the best supported MediaRecorder audio MIME type for voice notes.
 * Falls back cleanly to MP4/AAC on iOS Safari where WebM/Opus recording is unsupported.
 */
export function pickSupportedAudioMime(recorderCtor = typeof MediaRecorder !== "undefined" ? MediaRecorder : null) {
    if (!recorderCtor || typeof recorderCtor.isTypeSupported !== "function") {
        return "";
    }
    for (const mime of AUDIO_MIME_CANDIDATES) {
        if (recorderCtor.isTypeSupported(mime)) { return mime; }
    }
    return "";
}

function fitDimensions(width, height, maxEdge) {
    const w = Math.max(1, Number(width) || 1);
    const h = Math.max(1, Number(height) || 1);
    const largest = Math.max(w, h);
    if (largest <= maxEdge) {
        return { width: Math.round(w), height: Math.round(h) };
    }
    const scale = maxEdge / largest;
    return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

async function renderScaledCanvas(bitmap, width, height, { mime = "image/webp", quality = DEFAULT_QUALITY } = {}) {
    if (typeof OffscreenCanvas !== "undefined") {
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(bitmap, 0, 0, width, height);
        const blob = await canvas.convertToBlob({ type: mime, quality });
        return blob;
    }
    if (typeof document !== "undefined") {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(bitmap, 0, 0, width, height);
        return await new Promise((res, rej) => {
            canvas.toBlob(b => (b ? res(b) : rej(new Error("Canvas export failed."))), mime, quality);
        });
    }
    throw new Error("No canvas API available for image transcoding.");
}

/**
 * Re-encode an image through Canvas to resize, generate a thumbnail, and automatically
 * strip EXIF/GPS metadata for user privacy.
 */
export async function transcodeImage(fileOrBlob, {
    maxEdge = DEFAULT_MAX_EDGE,
    thumbEdge = DEFAULT_THUMB_EDGE,
    quality = DEFAULT_QUALITY,
    mime = "image/webp",
} = {}) {
    if (!fileOrBlob || typeof createImageBitmap !== "function") {
        throw new Error("Image transcoding requires a Blob and createImageBitmap support.");
    }
    const bitmap = await createImageBitmap(fileOrBlob);
    try {
        const mainSize = fitDimensions(bitmap.width, bitmap.height, maxEdge);
        const thumbSize = fitDimensions(bitmap.width, bitmap.height, thumbEdge);
        const mainBlob = await renderScaledCanvas(bitmap, mainSize.width, mainSize.height, { mime, quality });
        const thumbBlob = await renderScaledCanvas(bitmap, thumbSize.width, thumbSize.height, { mime, quality: 0.72 });
        return {
            mainBlob,
            thumbBlob,
            mime: mainBlob.type || mime,
            width: mainSize.width,
            height: mainSize.height,
        };
    } finally {
        bitmap.close?.();
    }
}

/** Check whether ambient animations/loops should pause right now (hidden tab or reduced motion). */
export function shouldPauseAmbient() {
    if (typeof document !== "undefined" && document.hidden) { return true; }
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        return true;
    }
    return false;
}
