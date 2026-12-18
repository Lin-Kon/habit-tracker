import { test } from "node:test";
import assert from "node:assert/strict";
import { reset } from "./helpers.js";
import { state } from "#domain/state.js";
import { avatarSize, norm } from "#domain/core.js";
import { onCommit } from "#application/commit.js";
import { setAvatarSize } from "#application/settings-commands.js";

let commits = 0;
onCommit(() => commits++);

test("avatarSize defaults to medium and norm() falls back to medium for invalid values", () => {
    reset({});
    assert.equal(state.settings.avatarSize, "medium");

    for (const bad of [undefined, null, "", "huge", 123]) {
        state.settings.avatarSize = bad;
        norm();
        assert.equal(state.settings.avatarSize, "medium");
    }

    state.settings.avatarSize = "large";
    norm();
    assert.equal(state.settings.avatarSize, "large");
});

test("setAvatarSize validates presets and commits", () => {
    reset({});
    commits = 0;
    setAvatarSize("small");
    assert.equal(state.settings.avatarSize, "small");
    assert.equal(commits, 1);

    setAvatarSize("large");
    assert.equal(state.settings.avatarSize, "large");
    assert.equal(commits, 2);

    setAvatarSize("invalid");
    assert.equal(state.settings.avatarSize, "medium");
    assert.equal(commits, 3);
});

test("avatarSize(context) returns the expected pixel values for each preset", () => {
    reset({});
    state.settings.avatarSize = "small";
    assert.deepEqual([avatarSize("nav"), avatarSize("profile"), avatarSize("list")], [32, 56, 28]);

    state.settings.avatarSize = "medium";
    assert.deepEqual([avatarSize("nav"), avatarSize("profile"), avatarSize("list")], [36, 72, 32]);

    state.settings.avatarSize = "large";
    assert.deepEqual([avatarSize("nav"), avatarSize("profile"), avatarSize("list")], [44, 88, 40]);

    assert.equal(avatarSize("unknown"), 44);
});
