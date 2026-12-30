import test from "node:test";
import assert from "node:assert/strict";
import { cleanHabit, cleanValue, isObj, num, str } from "#infrastructure/sync-validate.js";
import { applySyncPlan, buildSyncPlan, dedupeNames, planText } from "#infrastructure/sync-merge.js";
import { state } from "#domain/state.js";

test("sync-validate primitive helpers handle edge cases", () => {
    assert.equal(isObj({}), true);
    assert.equal(isObj([]), false);
    assert.equal(isObj(null), false);
    assert.equal(num(5, 1, 10), true);
    assert.equal(num(Infinity, 1, 10), false);
    assert.equal(num("5", 1, 10), false);
    assert.equal(str("abcdef", 3), "abc");
    assert.equal(str(42, 3), "");
});

test("cleanHabit validates types, frequencies, slots, visibility, and rejects bad inputs", () => {
    assert.equal(cleanHabit(null, "h1"), undefined);
    assert.equal(cleanHabit({ name: "X", type: "invalid", created: "2026-01-01" }, "h1"), undefined);
    assert.equal(cleanHabit({ name: "X", type: "yes", created: "bad-date" }, "h1"), undefined);

    const timeHabit = cleanHabit({
        name: "  Sleep  ",
        type: "time",
        created: "2026-12-01",
        color: "not-hex",
        cat: "bad cat!",
        cycles: 99,
        desc: "Go to bed early",
        icon: "🌙",
        parent: "grp1",
        unit: "hrs",
        mpu: 15,
        target: "23:00",
        tiny: 1,
        freq: { t: "days", days: [0, 2, 7, -1, "1"] },
        by: "07:00",
        slots: [{ id: "s1", name: "Morning", by: "09:00" }, { id: "s2", name: "Evening", by: "bad!" }],
        need: 2,
        archived: true,
        timer: true,
        step: "st1",
        visibility: "partners",
    }, "h_time");

    assert.equal(timeHabit.name, "Sleep");
    assert.equal(timeHabit.cat, "other");
    assert.equal(timeHabit.cycles, 1);
    assert.equal(timeHabit.target, "23:00");
    assert.deepEqual(timeHabit.freq, { t: "days", days: [0, 2] });
    assert.equal(timeHabit.slots.length, 2);
    assert.equal(timeHabit.slots[1].by, "");
    assert.equal(timeHabit.need, 2);
    assert.equal(timeHabit.archived, true);
    assert.equal(timeHabit.timer, true);
    assert.equal(timeHabit.visibility, "partners");

    const weeklyHabit = cleanHabit({
        name: " ",
        type: "num",
        created: "2026-12-01",
        target: 10,
        freq: { t: "weekly", n: 99 },
        visibility: "everyone",
    }, "h_wk");
    assert.equal(weeklyHabit.name, "Habit");
    assert.equal(weeklyHabit.target, 10);
    assert.deepEqual(weeklyHabit.freq, { t: "weekly", n: 7 });
    assert.equal("visibility" in weeklyHabit, false);
});

test("cleanValue validates all sync record prefixes", () => {
    assert.equal(cleanValue("c|c1", { name: " Health ", color: "#12ab34", icon: "💚" }).name, "Health");
    assert.equal(cleanValue("c|c1", { name: " ", color: "#12ab34" }), undefined);

    assert.equal(cleanValue("d|h1|2026-12-01", 5), 5);
    assert.equal(cleanValue("d|h1|2026-12-01", "08:30"), "08:30");
    assert.equal(cleanValue("d|h1|2026-12-01", "not-time"), undefined);
    assert.deepEqual(cleanValue("d|h1|2026-12-01", { s1: 1, s2: 2 }), { s1: 1, s2: 2 });
    assert.equal(cleanValue("d|h1|2026-12-01", { "bad key": 1 }), undefined);
    assert.equal(cleanValue("d|h1|2026-12-01", {}), undefined);
    assert.equal(cleanValue("d|h1|2026-12-01", true), undefined);

    assert.equal(cleanValue("k|h1|2026-12-01", 1), 1);
    assert.equal(cleanValue("k|h1|2026-12-01", 2), undefined);

    assert.equal(cleanValue("n|h1|2026-12-01", "note"), "note");
    assert.equal(cleanValue("n|h1|2026-12-01", ""), undefined);

    assert.deepEqual(cleanValue("e|h1|2026-12-01", [{ t: "09:00", d: 120, man: true, c: 1 }]), [{ t: "09:00", d: 120, man: 1, c: 1 }]);
    assert.equal(cleanValue("e|h1|2026-12-01", []), undefined);
    assert.equal(cleanValue("e|h1|2026-12-01", [{ t: "bad", d: 10 }]), undefined);

    assert.deepEqual(cleanValue("o|h", ["h1", "h2"]), ["h1", "h2"]);
    assert.equal(cleanValue("o|h", ["bad id!"]), undefined);

    const acc = cleanValue("a|me", { id: "a1", name: "Alex", created: 1000, avatar: { emoji: "🙂", color: "#123456", photo: 1 } });
    assert.equal(acc.id, "a1");
    assert.equal(acc.avatar.photo, true);
    assert.equal(cleanValue("a|me", { id: "bad!" }), undefined);

    assert.equal(cleanValue("m|plan|2026-12-01", "p1"), "p1");
    assert.equal(cleanValue("m|reflections|2026-W50", "good week"), "good week");
    assert.equal(cleanValue("m|rough|2026-12-01", 2), 2);
    assert.equal(cleanValue("m|rough|2026-12-01", 3), undefined);
    assert.deepEqual(cleanValue("m|rest|2026-12-01", ["h1"]), ["h1"]);
    assert.equal(cleanValue("m|badges|b1", "2026-12-01"), "2026-12-01");
    assert.equal(cleanValue("m|unknown|x", "y"), undefined);

    assert.equal(cleanValue("s|avatarImg", "data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
    assert.equal(cleanValue("s|avatarImg", "javascript:alert(1)"), undefined);
    assert.equal(cleanValue("s|profile", { name: "Alex", focus: ["a", "bad id!"], at: "2026-12-01" }).focus.length, 1);
    assert.equal(cleanValue("s|profile", "nope"), undefined);
    assert.equal(cleanValue("s|periods", [{ id: "p1", name: "AM", from: "06:00", to: "12:00" }, { id: "p2", name: "PM", from: "12:00", to: "18:00" }]).length, 2);
    assert.equal(cleanValue("s|periods", [{ id: "p1", name: "Only one", from: "06:00", to: "12:00" }]), undefined);
    assert.deepEqual(cleanValue("s|weekend", [5, 6]), [5, 6]);
    assert.equal(cleanValue("s|coachOn", true), true);
    assert.equal(cleanValue("s|weekStart", 6), 6);
    assert.equal(cleanValue("s|rollover", 4), 4);
    assert.equal(cleanValue("s|keepDays", 90), 90);
    assert.equal(cleanValue("s|keepDays", 0), undefined);

    // Additional boundary rejection & fallback branches
    assert.equal(cleanValue("z|unknown", "x"), undefined);
    assert.equal(cleanValue("m|plan|2026-12-01", "bad!"), undefined);
    assert.equal(cleanValue("m|reflections|2026-W50", ""), undefined);
    assert.equal(cleanValue("m|rest|2026-12-01", ["bad!"]), undefined);
    assert.equal(cleanValue("m|badges|b1", "bad-date"), undefined);
    assert.equal(cleanValue("s|weekend", [9]), undefined);
    assert.equal(cleanValue("s|coachOn", "yes"), undefined);
    assert.equal(cleanValue("s|weekStart", 9), undefined);
    assert.equal(cleanValue("s|rollover", -1), undefined);
    assert.equal(cleanValue("s|periods", [{ id: "p1", name: "AM", from: "06:00", to: "12:00" }, { id: "bad!", name: "PM", from: "12:00", to: "18:00" }]), undefined);
    assert.equal(cleanValue("s|profile", { name: "Alex", focus: "not-array", at: "bad-date" }).focus.length, 0);
    assert.equal(cleanValue("e|h1|2026-12-01", [{ d: 60 }])[0].t, "");
    const accDefault = cleanValue("a|me", { id: "a2", name: "Pat", created: "bad", avatar: { emoji: "🙂", color: "nope" } });
    assert.equal(typeof accDefault.created, "number");
    assert.equal(cleanHabit({ name: "T", type: "time", created: "2026-12-01", target: "bad", freq: { t: "days", days: "nope" } }, "ht").target, undefined);
    assert.deepEqual(cleanHabit({ name: "T", type: "yes", created: "2026-12-01", freq: { t: "days", days: "nope" } }, "hd").freq.days, []);
    assert.equal(cleanHabit({ name: "T", type: "yes", created: "2026-12-01", desc: "d", icon: "x", freq: { t: "weekly", n: 0 } }, "hw").freq.n, 1);
    assert.equal(cleanHabit({ name: "T", type: "yes", created: "2026-12-01", slots: [{ id: "s1", name: "A", by: "08:00" }, { id: "s2", name: "B", by: "09:00" }], need: 2 }, "hs").need, 2);
});

test("dedupeNames and planText produce deterministic summaries", () => {
    const list = [{ id: "b", name: "Read" }, { id: "a", name: "read" }, { id: "c", name: "READ" }];
    dedupeNames(list);
    assert.equal(list.find(x => x.id === "a").name, "read");
    assert.equal(list.find(x => x.id === "b").name, "Read (2)");
    assert.equal(list.find(x => x.id === "c").name, "READ (3)");

    assert.equal(planText({ sum: { newHabits: [], goneHabits: [], entries: 0, other: 0 } }), "Nothing to change. This device already has everything in the code.");
    const txt = planText({ sum: { newHabits: ["A", "B", "C", "D", "E"], goneHabits: ["Old"], entries: 2, other: 1 } });
    assert.match(txt, /adds 5 habits \(A, B, C, D, …\)/);
    assert.match(txt, /removes 1 habit \(Old\)/);
    assert.match(txt, /changes 2 daily records/);
    assert.match(txt, /updates 1 setting or detail/);
});

test("buildSyncPlan and applySyncPlan merge records, tombstones, ordering, and device metadata", () => {
    const prevHabits = state.habits;
    const prevCats = state.cats;
    const prevWeekStart = state.settings.weekStart;
    const prevRough = state.rough;
    try {
        state.habits = [{ id: "h1", name: "Walk", type: "yes", cat: "c1", created: "2026-12-01", color: "#111111", cycles: 1, done: { "2026-12-01": 1 }, notes: { "2026-12-01": "nice" }, ent: { "2026-12-01": [{ t: "08:00", d: 60 }] } }];
        state.cats = [{ id: "c1", name: "Health", color: "#111111", icon: "💚" }, { id: "c2", name: "Work", color: "#222222", icon: "💼" }];
        state.settings.weekStart = 0;
        state.rough = {};

        const SYNC = { stamps: {} };
        const DEVICE = { id: "dself1", devices: {}, pending: {}, log: [] };
        const TOP = new Set(["rough"]);
        const flatFn = () => {
            const out = { "s|weekStart": state.settings.weekStart };
            for (const c of state.cats) { out[`c|${c.id}`] = c; }
            for (const h of state.habits) {
                out[`h|${h.id}`] = h;
                for (const d of Object.keys(h.done || {})) { out[`d|${h.id}|${d}`] = h.done[d]; }
                for (const d of Object.keys(h.notes || {})) { out[`n|${h.id}|${d}`] = h.notes[d]; }
                for (const d of Object.keys(h.ent || {})) { out[`e|${h.id}|${d}`] = h.ent[d]; }
            }
            return out;
        };
        const ctx = { SYNC, DEVICE, TOP_LEVEL_SYNC: TOP, syncFlat: flatFn, ensureAccount: () => ({ id: "me1" }), writeStamps: () => {}, saveDevice: () => {} };

        assert.throws(() => buildSyncPlan({ app: "other", v: 1, r: {} }, ctx), /not a Life OS sync code/i);

        const ts = String(Date.now());
        const plan = buildSyncPlan({
            app: "lifeos",
            v: 1,
            dev: "dpeer1",
            dn: "Phone",
            acct: "me2",
            an: "Peer",
            pair: { secret: "a".repeat(43) },
            r: {
                bad: [],
                [ts]: [
                    ["__proto__", 1],
                    ["s|weekStart", 6],
                    ["m|rough|2026-12-02", 1],
                    ["c|c2"],
                    ["c|c3", { name: "Fun", color: "#333333", icon: "🎮" }],
                    ["h|h2", { name: "Stretch", type: "yes", cat: "c1", created: "2026-12-02", color: "#444444", parent: "missing" }],
                    ["h|h1", { name: "Walk More", type: "yes", cat: "c1", created: "2026-12-01", color: "#111111" }],
                    ["d|h2|2026-12-02", 1],
                    ["e|h1|2026-12-01"],
                    ["o|h", ["h2", "h1"]],
                    ["a|me", { id: "me2", name: "Peer", created: 1000, avatar: { emoji: "😎", color: "#123456", photo: false } }],
                ],
            },
        }, ctx);

        assert.equal(plan.acct.mismatch, true);
        assert.ok(plan.sum.newHabits.includes("Stretch"));
        const changed = applySyncPlan(plan, ctx);
        assert.ok(changed > 0);
        assert.equal(state.settings.weekStart, 6);
        assert.equal(state.rough["2026-12-02"], 1);
        assert.equal(state.cats.some(c => c.id === "c2"), false);
        assert.equal(state.cats.some(c => c.id === "c3"), true);
        assert.equal(state.habits[0].id, "h2");
        assert.equal(state.habits[0].parent, undefined);
        assert.equal(state.habits[1].name, "Walk More");
        assert.equal(state.habits[1].ent, undefined);
        assert.equal(DEVICE.log.length, 1);
    } finally {
        state.habits = prevHabits;
        state.cats = prevCats;
        state.settings.weekStart = prevWeekStart;
        state.rough = prevRough;
    }
});
