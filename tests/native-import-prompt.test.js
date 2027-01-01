import test from "node:test";
import assert from "node:assert/strict";
import { hasAnyUserData, shouldOfferNativeImport } from "#ui/native-import-prompt.js";

test("hasAnyUserData detects empty vs populated state objects", () => {
    assert.equal(hasAnyUserData(null), false);
    assert.equal(hasAnyUserData({}), false);
    assert.equal(hasAnyUserData({ habits: [], tasks: [] }), false);
    assert.equal(hasAnyUserData({ habits: [{ id: "h1" }] }), true);
    assert.equal(hasAnyUserData({ reflections: [{ id: "r1" }] }), true);
});

test("shouldOfferNativeImport shows only on empty, non-dismissed native launches", () => {
    assert.equal(shouldOfferNativeImport({ isNative: false, data: {}, dismissed: false }), false);
    assert.equal(shouldOfferNativeImport({ isNative: true, data: {}, dismissed: true }), false);
    assert.equal(shouldOfferNativeImport({ isNative: true, data: { habits: [{ id: "h1" }] }, dismissed: false }), false);
    assert.equal(shouldOfferNativeImport({ isNative: true, data: { habits: [], tasks: [] }, dismissed: false }), true);
});
