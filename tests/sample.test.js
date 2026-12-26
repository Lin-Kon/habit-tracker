import { test } from "node:test";
import assert from "node:assert/strict";
import { reset } from "./helpers.js";
import { DOMAIN_SLICES, FEATURE_SLICES, state } from "#domain/state.js";
import { buildSampleState, makeSampleGoals, SAMPLE_BUILDERS, SAMPLE_OMITTED_SLICES } from "#domain/sample.js";
import { loadSampleData } from "#application/data-commands.js";
import { getNotificationFeed } from "#domain/focus.js";
import { getDueLoci } from "#domain/memory-palace.js";
import { routineToBaseline } from "#domain/routine.js";
import { buildLifeOsViewModel } from "#domain/hub-logic.js";
import { DEFAULT_CATS } from "#domain/habits.js";

test("SAMPLE_BUILDERS and SAMPLE_OMITTED_SLICES partition all tracked state slices", () => {
    const tracked = [...DOMAIN_SLICES, ...FEATURE_SLICES];
    for (const key of tracked) {
        const inBuilders = Object.hasOwn(SAMPLE_BUILDERS, key);
        const inOmitted = SAMPLE_OMITTED_SLICES.has(key);
        assert.ok(inBuilders || inOmitted, `Slice "${key}" must be in SAMPLE_BUILDERS or SAMPLE_OMITTED_SLICES`);
        assert.ok(!(inBuilders && inOmitted), `Slice "${key}" cannot be in both SAMPLE_BUILDERS and SAMPLE_OMITTED_SLICES`);
    }
});

test("buildSampleState links goals, habits, tasks, reflections, and plans consistently", () => {
    const today = "2026-12-24";
    const sample = buildSampleState(today);
    const goals = makeSampleGoals(today);

    assert.equal(sample.habits.length, 14);
    assert.equal(goals.length, 2);

    const validCatIds = new Set(DEFAULT_CATS.map(c => c.id));
    const habitIds = new Set(sample.habits.map(h => h.id));
    const objIds = new Set(goals.flatMap(g => g.obj.map(o => o.id)));

    for (const h of sample.habits) {
        assert.ok(validCatIds.has(h.cat), `Habit "${h.id}" has unknown category "${h.cat}"`);
        if (h.parent) {
            assert.ok(habitIds.has(h.parent), `Sub-habit "${h.id}" references missing parent "${h.parent}"`);
        }
        if (h.obj) {
            assert.ok(objIds.has(h.obj), `Habit "${h.id}" references missing objective "${h.obj}"`);
        }
    }

    for (const o of goals.flatMap(g => g.obj)) {
        if (o.mode === "time" || o.mode === "days") {
            const linked = sample.habits.filter(h => h.obj === o.id);
            assert.ok(linked.length >= 1, `Objective "${o.id}" (${o.mode}) must have at least 1 linked habit`);
        }
    }

    const taskIds = new Set(sample.tasks.map(t => t.id));
    for (const t of sample.tasks) {
        if (t.habitId) {
            assert.ok(habitIds.has(t.habitId), `Task "${t.id}" references missing habit "${t.habitId}"`);
        }
    }
    assert.ok(taskIds.size >= 3);
});

test("knowledgeBank items reference valid memoryPalaces, rooms, and loci", () => {
    const today = "2026-12-24";
    const sample = buildSampleState(today);

    assert.ok(sample.memoryPalaces.length >= 2);
    const dueLoci = sample.memoryPalaces.flatMap(p => getDueLoci(p, today));
    assert.ok(dueLoci.length >= 3, "Sample palaces should include due loci for immediate recall practice");

    for (const item of sample.knowledgeBank) {
        if (!item.palaceId) { continue; }
        const palace = sample.memoryPalaces.find(p => p.id === item.palaceId);
        assert.ok(palace, `Knowledge item "${item.id}" references missing palace "${item.palaceId}"`);
        const room = palace.rooms.find(r => r.id === item.roomId);
        assert.ok(room, `Knowledge item "${item.id}" references missing room "${item.roomId}"`);
        const locus = room.loci.find(l => l.id === item.locusId);
        assert.ok(locus, `Knowledge item "${item.id}" references missing locus "${item.locusId}"`);
    }
});

test("moodLogs, notifications, friends, routine, and hub view-model invariants hold", async () => {
    reset({});
    await loadSampleData();

    assert.ok(state.moodLogs.length >= 7);
    for (const entry of state.moodLogs) {
        assert.ok(entry.mood >= 1 && entry.mood <= 5);
        assert.ok(entry.energy >= 1 && entry.energy <= 5);
        assert.ok(Array.isArray(entry.checkIns) && entry.checkIns.length >= 1);
    }

    const feed = getNotificationFeed(state.notifications, { filter: "all" });
    assert.equal(feed.totalCount, state.notifications.length);
    assert.ok(feed.unreadCount >= 1);
    const groups = new Set(feed.items.map(i => i.group));
    assert.ok(groups.has("Today"));

    const friendIds = new Set(state.friends.map(f => f.id));
    assert.ok(friendIds.has("mira"));
    for (const msg of state.friendMessages) {
        assert.ok(friendIds.has(msg.friendId), `Message "${msg.id}" references unknown friend "${msg.friendId}"`);
    }

    const baseline = routineToBaseline(state.routine, state.settings.sleep, 1);
    assert.ok(baseline.blocks.length >= 2);

    const vm = buildLifeOsViewModel();
    assert.ok(vm.dueLoci.length >= 1);
    assert.ok(vm.activePromises.length >= 1);
    assert.ok(vm.routineSuggestions.length >= 1);
    assert.equal(vm.base.level, 3);
});
