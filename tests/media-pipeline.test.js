import test from "node:test";
import assert from "node:assert/strict";
import {
    createOpfsBackend,
    pickSupportedAudioMime,
    shouldPauseAmbient,
    transcodeImage,
} from "#infrastructure/media-pipeline.js";

test("pickSupportedAudioMime chooses best codec and falls back cleanly", () => {
    assert.equal(pickSupportedAudioMime(null), "");
    assert.equal(pickSupportedAudioMime({ isTypeSupported: m => m === "audio/mp4" }), "audio/mp4");
    assert.equal(pickSupportedAudioMime({ isTypeSupported: m => m.includes("webm") }), "audio/webm;codecs=opus");
    assert.equal(pickSupportedAudioMime({ isTypeSupported: () => false }), "");
});

test("createOpfsBackend returns null without OPFS and supports put/get/remove with NotFoundError handling", async () => {
    const prevNav = globalThis.navigator;
    Object.defineProperty(globalThis, "navigator", { value: {}, configurable: true });
    try {
        assert.equal(createOpfsBackend(), null);

        const files = new Map();
        const dir = {
            async getFileHandle(name, { create }) {
                if (!files.has(name)) {
                    if (!create) {
                        const err = new Error("missing");
                        err.name = "NotFoundError";
                        throw err;
                    }
                    files.set(name, null);
                }
                return {
                    async createWritable() {
                        let buf = null;
                        return {
                            async write(data) { buf = data; },
                            async close() { files.set(name, buf); },
                        };
                    },
                    async getFile() { return files.get(name); },
                };
            },
            async removeEntry(name) {
                if (!files.has(name)) {
                    const err = new Error("missing");
                    err.name = "NotFoundError";
                    throw err;
                }
                files.delete(name);
            },
        };
        const root = { async getDirectoryHandle() { return dir; } };
        Object.defineProperty(globalThis, "navigator", { value: { storage: { async getDirectory() { return root; } } }, configurable: true });

        const opfs = createOpfsBackend();
        await opfs.put("my/id:1", new Uint8Array([1, 2, 3]));
        const got = await opfs.get("my/id:1");
        assert.deepEqual([...got], [1, 2, 3]);
        assert.equal(await opfs.get("missing"), null);
        await opfs.remove("my/id:1");
        await opfs.remove("missing");
        assert.equal(await opfs.get("my/id:1"), null);
    } finally {
        Object.defineProperty(globalThis, "navigator", { value: prevNav, configurable: true });
    }
});

test("transcodeImage validates inputs, resizes via OffscreenCanvas, and closes bitmap", async () => {
    await assert.rejects(() => transcodeImage(null), /requires a Blob/i);

    const prevBitmap = globalThis.createImageBitmap;
    const prevCanvas = globalThis.OffscreenCanvas;
    let closed = false;
    globalThis.createImageBitmap = async () => ({ width: 2560, height: 1280, close() { closed = true; } });
    globalThis.OffscreenCanvas = class {
        constructor(w, h) { this.w = w; this.h = h; }
        getContext() { return { drawImage() {} }; }
        async convertToBlob({ type }) { return new Blob(["img"], { type }); }
    };
    try {
        const res = await transcodeImage(new Blob(["raw"]), { maxEdge: 1280, thumbEdge: 256 });
        assert.equal(res.width, 1280);
        assert.equal(res.height, 640);
        assert.equal(res.mime, "image/webp");
        assert.equal(closed, true);
    } finally {
        globalThis.createImageBitmap = prevBitmap;
        globalThis.OffscreenCanvas = prevCanvas;
    }
});

test("shouldPauseAmbient checks document.hidden and prefers-reduced-motion", () => {
    assert.equal(shouldPauseAmbient(), false);
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    try {
        globalThis.document = { hidden: true };
        assert.equal(shouldPauseAmbient(), true);
        globalThis.document = { hidden: false };
        globalThis.window = { matchMedia: () => ({ matches: true }) };
        assert.equal(shouldPauseAmbient(), true);
    } finally {
        globalThis.document = prevDoc;
        globalThis.window = prevWin;
    }
});
