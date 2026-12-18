import { test } from "node:test";
import assert from "node:assert/strict";
import { reset } from "./helpers.js";
import { state } from "#domain/state.js";
import { onCommit } from "#application/commit.js";
import { MENTOR_AVATARS, MENTOR_COLOURS, mentor, saveMentor } from "#application/mentor-commands.js";

let commits = 0;
onCommit(() => commits++);

test("mentor() initializes default persona when unset", () => {
    reset({ habits: [] });
    delete state.settings.mentor;
    const m = mentor();
    assert.deepEqual(m, {
        name: "Big Bro",
        emoji: MENTOR_AVATARS[0],
        color: MENTOR_COLOURS[0]
    });
});

test("saveMentor trims and caps name at 30 chars and commits", () => {
    reset({ habits: [] });
    delete state.settings.mentor;
    commits = 0;
    const res = saveMentor({ name: "   " + "A".repeat(35) + "   " });
    assert.deepEqual(res, { ok: true });
    assert.equal(mentor().name, "A".repeat(30));
    assert.equal(commits, 1);
});

test("saveMentor rejects empty/whitespace name and returns restore without committing", () => {
    reset({ habits: [] });
    state.settings.mentor = { name: "Guide", emoji: MENTOR_AVATARS[0], color: MENTOR_COLOURS[0] };
    commits = 0;
    const res = saveMentor({ name: "   " });
    assert.deepEqual(res, {
        ok: false,
        error: "Your mentor needs a name.",
        restore: "Guide"
    });
    assert.equal(mentor().name, "Guide");
    assert.equal(commits, 0);
});

test("saveMentor updates emoji and color and commits", () => {
    reset({ habits: [] });
    delete state.settings.mentor;
    commits = 0;
    assert.deepEqual(saveMentor({ emoji: MENTOR_AVATARS[2] }), { ok: true });
    assert.deepEqual(saveMentor({ color: MENTOR_COLOURS[3] }), { ok: true });
    assert.equal(mentor().emoji, MENTOR_AVATARS[2]);
    assert.equal(mentor().color, MENTOR_COLOURS[3]);
    assert.equal(commits, 2);
});
