import test from "node:test";
import assert from "node:assert/strict";
import { createPlatform, createTauriPlatform, createWebPlatform, isTauriHost } from "#infrastructure/platform.js";
import { getPlatform, registerInfra } from "#application/ports.js";

test("isTauriHost detects Tauri internals only when invoke is a function", () => {
    assert.equal(isTauriHost(null), false);
    assert.equal(isTauriHost({}), false);
    assert.equal(isTauriHost({ __TAURI_INTERNALS__: {} }), false);
    assert.equal(isTauriHost({ __TAURI_INTERNALS__: { invoke: () => {} } }), true);
});

test("createWebPlatform returns non-native defaults with safe fallbacks", async () => {
    const p = createWebPlatform();
    assert.equal(p.id, "web");
    assert.equal(p.isNative, false);
    assert.equal(p.capabilities.keychain, false);
    assert.equal(await p.getKeychainSecret("vault"), null);
    assert.equal(await p.setKeychainSecret("vault", "abc"), false);
    assert.equal(await p.deleteKeychainSecret("vault"), false);
    assert.deepEqual(await p.authenticateBiometric(), { ok: false, reason: "unavailable" });
    assert.deepEqual(await p.checkForUpdate(), { available: false, version: null, url: null });
    assert.equal(p.openExternal("https://example.com"), false);
});

test("createTauriPlatform routes v1 primitive commands through invoke", async () => {
    const calls = [];
    const fakeWin = {
        __TAURI_INTERNALS__: {
            invoke: async (cmd, args) => {
                calls.push({ cmd, args });
                if (cmd === "v1_keychain_get") { return "secret-123"; }
                if (cmd === "v1_biometric_auth") { return { ok: true }; }
                if (cmd === "v1_updater_check") { return { available: true, version: "1.1.0", url: "https://example.com/app" }; }
                if (cmd === "v1_notify_schedule") { return { ok: true, id: "n1" }; }
                return true;
            },
        },
    };
    const p = createTauriPlatform(fakeWin);
    assert.equal(p.id, "tauri");
    assert.equal(p.isNative, true);
    assert.equal(p.capabilities.keychain, true);
    assert.equal(await p.getKeychainSecret("vault"), "secret-123");
    assert.equal(await p.setKeychainSecret("vault", "new"), true);
    assert.equal(await p.deleteKeychainSecret("vault"), true);
    assert.deepEqual(await p.authenticateBiometric("Unlock"), { ok: true });
    assert.deepEqual(await p.scheduleNotification({ title: "Hi" }), { ok: true, id: "n1" });
    assert.equal(await p.cancelNotification("n1"), true);
    assert.deepEqual(await p.checkForUpdate(), { available: true, version: "1.1.0", url: "https://example.com/app" });
    assert.ok(calls.some(c => c.cmd === "v1_keychain_get" && c.args.key === "vault"));
    assert.ok(calls.some(c => c.cmd === "v1_biometric_auth" && c.args.reason === "Unlock"));
});

test("createTauriPlatform handles failing IPC calls gracefully", async () => {
    const fakeWin = {
        __TAURI_INTERNALS__: {
            invoke: async () => { throw new Error("not implemented"); },
        },
    };
    const p = createTauriPlatform(fakeWin);
    assert.equal(await p.getKeychainSecret("vault"), null);
    assert.equal(await p.setKeychainSecret("vault", "x"), false);
    assert.equal((await p.authenticateBiometric()).ok, false);
    assert.deepEqual(await p.checkForUpdate(), { available: false, version: null, url: null });
});

test("createPlatform selects adapter and registers via ports.js", () => {
    const web = createPlatform({});
    assert.equal(web.isNative, false);
    const native = createPlatform({ __TAURI_INTERNALS__: { invoke: async () => null } });
    assert.equal(native.isNative, true);
    registerInfra({ platform: native });
    assert.equal(getPlatform().isNative, true);
    registerInfra({ platform: web });
    assert.equal(getPlatform().isNative, false);
});
