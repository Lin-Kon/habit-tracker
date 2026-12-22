import { DOMAIN_SLICES, LIFE_OS_SLICES, STATE_VERSION, state } from "#domain/state.js";
import { migrateState } from "#domain/core.js";
import { CAT_ICON, DEFAULT_CATS, PAL, dayVal, guessIcon, isDone, skipped } from "#domain/habits.js";
import { makeSample, makeSampleGoals, makeSampleNotifications } from "#domain/sample.js";
import { TEMPLATES } from "#domain/templates.js";
import { TODAY, addDays } from "#domain/time-math.js";
import { getCloud } from "./ports.js";

/* data-commands.js: pure data commands and serialization (application layer).
 * No DOM, toast, IndexedDB, or vault imports belong here. */

// Prefix formula-triggering cells with an apostrophe before RFC-4180 quoting.
const FORMULA_PREFIX = /^[\t\r ]*[=+\-@\t\r]/;

/** Escape a value for RFC-4180 CSV output and neutralize spreadsheet formulas. */
export const csvq = s => {
    const raw = String(s ?? "");
    const safe = FORMULA_PREFIX.test(raw) ? "'" + raw : raw;
    return '"' + safe.replace(/"/g, '""') + '"';
};

/** Build the canonical export payload. */
export const exportObj = () => ({
    v: STATE_VERSION,
    exported: new Date().toISOString(),
    settings: state.settings,
    cats: state.cats,
    habits: state.habits,
    badges: state.badges,
    plan: state.plan,
    reflections: state.reflections,
    rough: state.rough,
    rest: state.rest,
    adjLog: state.adjLog,
    periods: state.periods,
    profile: state.profile,
    moodLogs: state.moodLogs,
    likings: state.likings,
    promises: state.promises,
    cooldowns: state.cooldowns,
    memoryPalaces: state.memoryPalaces,
    reviews: state.reviews,
    notifications: state.notifications,
    focusMode: state.focusMode,
    mentorState: state.mentorState,
    baseProgression: state.baseProgression,
    account: state.account,
    circles: state.circles,
});

/** Serialize the full app state as formatted JSON. */
export function exportJson() {
    return JSON.stringify(exportObj(), null, 2);
}

/**
 * Serialize habit history as CSV.
 * @param {(habit: object, date: string) => string} [getNote] Injected note lookup (keeps vault out of application layer).
 */
export function exportCsv(getNote = () => "") {
    const rows = ["date,habit,category,type,value,done,skipped,note"];
    state.habits.forEach(h => {
        const category = (state.cats.find(c => c.id === h.cat) || {}).name || "";
        new Set([...Object.keys(h.done), ...Object.keys(h.notes), ...Object.keys(h.skip || {})]).forEach(d => {
            rows.push([
                csvq(d),
                csvq(h.name),
                csvq(category),
                csvq(h.type),
                csvq(dayVal(h, d) || ""),
                isDone(h, d) ? "yes" : "no",
                skipped(h, d) ? "yes" : "",
                csvq(getNote(h, d) || ""),
            ].join(","));
        });
    });
    return rows.join("\n");
}

/**
 * Add habits (and optional group/categories) from a starter template, skipping existing names.
 * TODO: Accept an optional `now` / ID generator if deterministic IDs are needed in tests.
 */
export function applyTemplate(id) {
    const T = TEMPLATES.find(x => x.id === id);
    if (!T) { return { added: 0, name: "" }; }
    let n = 0, grp = null;
    const catFor = name => {
        let c = state.cats.find(x => x.name.toLowerCase() === name.toLowerCase());
        if (!c) {
            c = { id: "c" + Date.now().toString(36) + n, name, color: PAL[state.cats.length % PAL.length], icon: CAT_ICON[name] || "📁" };
            state.cats.splice(Math.max(0, state.cats.length - 1), 0, c);
        }
        return c;
    };
    if (T.group) {
        grp = state.habits.find(h => h.type === "group" && h.name.toLowerCase() === T.group.toLowerCase());
        if (!grp) {
            const c = catFor(T.habits[0].cat);
            grp = { id: "g" + Date.now().toString(36), name: T.group, type: "group", cat: c.id, color: PAL[state.habits.length % PAL.length], created: TODAY(), cycles: 1, done: {}, notes: {}, icon: T.groupIcon || "📁" };
            state.habits.push(grp);
        }
    }
    T.habits.forEach(d => {
        if (state.habits.some(h => h.name.toLowerCase() === d.name.toLowerCase())) { return; }
        const c = grp ? state.cats.find(x => x.id === grp.cat) : catFor(d.cat);
        const h = { id: Date.now().toString(36) + n, name: d.name, type: d.type, cat: c.id, color: PAL[state.habits.length % PAL.length], created: TODAY(), cycles: 1, done: {}, notes: {} };
        const i = guessIcon(d.name);
        if (i) { h.icon = i; }
        if (d.freq) { h.freq = d.freq; }
        if (d.by) { h.by = d.by; }
        if (d.unit) { h.unit = d.unit; }
        if (d.mpu) { h.mpu = d.mpu; }
        if (d.target) { h.target = d.target; }
        if (grp) { h.parent = grp.id; }
        state.habits.push(h);
        n++;
    });
    return { added: n, name: T.name };
}

// Plain-object and non-blank string guards (typeof null === "object" and arrays pass typeof checks).
const isRecord = v => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const isNonEmptyStr = v => typeof v === "string" && v.trim().length > 0;

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   done: Record<string, unknown>,
 *   notes?: Record<string, unknown>
 * }} ImportedHabit
 */

/**
 * @typedef {{
 *   habits: ImportedHabit[],
 *   cats?: Array<{ id: string, name: string }>,
 *   settings?: Record<string, unknown>
 * }} HabitExportEnvelope
 */

/**
 * Validate and apply a parsed habit export without touching UI or persistence.
 * Accepts either a raw habit array or an export envelope object. Mutates live
 * state only after all sections pass validation.
 * @param {ImportedHabit[] | HabitExportEnvelope | unknown} parsed Parsed JSON export array or envelope.
 * @returns {{ ok: boolean, error: string | null, count: number }}
 */
export function importHabits(parsed) {
    const fail = error => ({ ok: false, error, count: 0 });
    if (!Array.isArray(parsed) && !isRecord(parsed)) {
        return fail("Import failed: this does not look like a habit export.");
    }
    const list = Array.isArray(parsed) ? parsed : parsed.habits;
    // Reject non-record habits, null/array done maps, and non-object notes before mutating state.
    if (!Array.isArray(list) || list.some(h =>
        !isRecord(h) ||
        !isNonEmptyStr(h.id) ||
        !isNonEmptyStr(h.name) ||
        !isRecord(h.done) ||
        (h.notes !== undefined && !isRecord(h.notes))
    )) {
        return fail("Import failed: this does not look like a habit export.");
    }
    const isEnvelope = !Array.isArray(parsed);
    let nextCats = null;
    // Validate optional category entries upfront so norm() never crashes on null or incomplete records.
    if (isEnvelope && parsed.cats !== undefined) {
        if (!Array.isArray(parsed.cats) || parsed.cats.some(c => !isRecord(c) || !isNonEmptyStr(c.id) || !isNonEmptyStr(c.name))) {
            return fail("Import failed: categories are invalid.");
        }
        if (parsed.cats.length) {
            nextCats = parsed.cats;
        }
    }
    let nextSettings = null;
    // Require settings to be a plain object so Object.assign cannot merge arrays or primitives.
    if (isEnvelope && parsed.settings !== undefined) {
        if (!isRecord(parsed.settings)) {
            return fail("Import failed: settings are invalid.");
        }
        nextSettings = parsed.settings;
    }

    // Mutate live state only after every section passes validation.
    state.habits = list;
    if (nextCats) {
        state.cats = nextCats;
    }
    const migrated = isEnvelope ? migrateState({ ...parsed, settings: nextSettings ?? {} }) : null;
    if (migrated) {
        if (nextSettings) {
            Object.assign(state.settings, migrated.settings);
        }
        for (const key of [...DOMAIN_SLICES, ...LIFE_OS_SLICES]) {
            if (migrated[key] !== undefined) {
                state[key] = migrated[key];
            }
        }
        state.v = STATE_VERSION;
    }
    return { ok: true, error: null, count: list.length };
}

/** Reset transient UI/session settings shared by sample and clear commands. */
function resetTransientSettings() {
    state.badges = {};
    state.plan = {};
    state.reflections = {};
    state.rough = {};
    state.rest = {};
    state.adjLog = [];
    state.settings.collapsed = {};
    state.settings.hcollapsed = {};
}

/** Replace current data with starter sample habits, goals, and default categories. */
/** Replace current data with starter sample habits, goals, and default categories. */
export function loadSampleData() {
    const today = TODAY();
    state.habits = makeSample();
    state.cats = DEFAULT_CATS.map(c => ({ ...c }));
    state.settings.goals = makeSampleGoals();
    state.notifications = makeSampleNotifications();
    resetTransientSettings();
    state.memoryPalaces = [
        {
            id: "mp_sample_home",
            name: "Childhood Home",
            theme: "home",
            createdAt: addDays(today, -14),
            rooms: [
                {
                    id: "rm_sample_door",
                    name: "Front Porch & Door",
                    loci: [
                        {
                            id: "loc_sample_1",
                            anchor: "Brass Doorknob",
                            cue: "👁️ A glowing neon key spinning mid-air and shooting sparks when touched",
                            fact: "SM-2 spaced repetition: quality < 3 resets reps to 0 and interval to 1 day; quality >= 3 scales interval by ease factor.",
                            intervalDays: 1,
                            ease: 2.5,
                            reps: 0,
                            nextReview: today,
                            lastReview: null,
                            attempts: 0,
                        },
                        {
                            id: "loc_sample_2",
                            anchor: "Coir Welcome Mat",
                            cue: "✋ Warm golden sand pouring upward from the bristles into your shoes",
                            fact: "Minimum Viable Floor: logging even 1–2 reps or 2 minutes on rough days preserves habit identity without breaking continuity.",
                            intervalDays: 1,
                            ease: 2.36,
                            reps: 1,
                            nextReview: addDays(today, -1),
                            lastReview: addDays(today, -2),
                            attempts: 2,
                        },
                    ],
                },
                {
                    id: "rm_sample_study",
                    name: "Study Desk",
                    loci: [
                        {
                            id: "loc_sample_3",
                            anchor: "Green Banker's Lamp",
                            cue: "🔊 Vibrating and humming like a giant brass tuning fork on the oak desk",
                            fact: "Dependency rule: domain -> application -> infrastructure -> ui (domain stays pure JS with zero DOM or browser APIs).",
                            intervalDays: 3,
                            ease: 2.6,
                            reps: 2,
                            nextReview: today,
                            lastReview: addDays(today, -3),
                            attempts: 2,
                        },
                        {
                            id: "loc_sample_4",
                            anchor: "Wall Bookshelf",
                            cue: "📚 Leather-bound books flapping like birds and dropping bookmarks like feathers",
                            fact: "Active Recall + Spacing: closing notes to retrieve an answer strengthens memory traces far more than passive re-reading.",
                            intervalDays: 8,
                            ease: 2.7,
                            reps: 3,
                            nextReview: addDays(today, 4),
                            lastReview: addDays(today, -4),
                            attempts: 3,
                        },
                    ],
                },
                {
                    id: "rm_sample_kitchen",
                    name: "Kitchen Counter",
                    loci: [
                        {
                            id: "loc_sample_5",
                            anchor: "Whistling Kettle",
                            cue: "👃 Sharp smell of roasted coffee beans erupting from the spout in purple steam",
                            fact: "If-Then Implementation Intention: 'After [existing daily anchor], I will do [tiny 2-minute step].'",
                            intervalDays: 14,
                            ease: 2.8,
                            reps: 4,
                            nextReview: addDays(today, 10),
                            lastReview: addDays(today, -4),
                            attempts: 4,
                        },
                    ],
                },
            ],
        },
        {
            id: "mp_sample_library",
            name: "Grand Reading Hall",
            theme: "library",
            createdAt: addDays(today, -7),
            rooms: [
                {
                    id: "rm_sample_foyer",
                    name: "Marble Entrance",
                    loci: [
                        {
                            id: "loc_sample_6",
                            anchor: "Stone Lion Statue",
                            cue: "🦁 Roaring Shakespearean sonnets while juggling flaming fountain pens",
                            fact: "Subjunctive mood: use 'were' instead of 'was' for hypothetical or contrary-to-fact wishes (e.g., 'If I were you').",
                            intervalDays: 1,
                            ease: 2.5,
                            reps: 0,
                            nextReview: today,
                            lastReview: null,
                            attempts: 0,
                        },
                        {
                            id: "loc_sample_7",
                            anchor: "Grandfather Clock",
                            cue: "⏰ Pendulum swinging a giant silver semicolon back and forth",
                            fact: "Semicolon usage: joins two closely related independent clauses without a coordinating conjunction.",
                            intervalDays: 3,
                            ease: 2.5,
                            reps: 2,
                            nextReview: today,
                            lastReview: addDays(today, -3),
                            attempts: 2,
                        },
                    ],
                },
            ],
        },
    ];
    state.tasks = [
        { id: "task_sample_read", title: "Read one chapter", notes: "Capture one useful idea afterward.", dueAt: `${today}T19:00:00`, goalId: "g1", lifeArea: "learning", status: "open", createdAt: addDays(today, -2), updatedAt: addDays(today, -2), completedAt: null },
        { id: "task_sample_review", title: "Review weekly direction", notes: "Choose one sustainable adjustment.", dueAt: null, goalId: "g1", lifeArea: "planning", status: "completed", createdAt: addDays(today, -4), updatedAt: addDays(today, -1), completedAt: addDays(today, -1) },
    ];
    state.knowledgeBank = [
        { id: "kb_sample_active_recall", title: "Active recall", summary: "Close the notes and retrieve the answer before checking.", notes: "Use for study sessions.", source: "Sample learning note", tags: ["learning", "memory"], origin: "user", goalId: "g1", taskId: "task_sample_read", createdAt: addDays(today, -5), updatedAt: addDays(today, -1), recallCount: 2, appliedAt: addDays(today, -1), applicationNote: "Used during the chapter review.", palaceLink: { palaceId: "mp_sample_home", roomId: "rm_sample_study", locusId: "loc_sample_4" } },
        { id: "kb_sample_if_then", title: "If-Then intention", summary: "After an existing anchor, take one tiny next step.", notes: "Keep the step easy to start.", source: "Sample technique", tags: ["habits", "planning"], origin: "coach", goalId: "g1", taskId: null, createdAt: addDays(today, -3), updatedAt: addDays(today, -3), recallCount: 0, appliedAt: null, palaceLink: null },
    ];
    state.friends = [
        { id: "mira", name: "Mira", emoji: "🪴", style: "curious", line: "No agenda today. We can just look around.", visits: 3, lastSeenAt: addDays(today, -1) },
        { id: "orin", name: "Orin", emoji: "🦊", style: "playful", line: "I found a small detail worth noticing.", visits: 1, lastSeenAt: addDays(today, -4) },
        { id: "sana", name: "Sana", emoji: "🕯️", style: "quiet", line: "You can sit here for a while. Nothing needs fixing.", visits: 2, lastSeenAt: addDays(today, -2) },
    ];
    state.friendMessages = [
        { id: "msg_sample_1", friendId: "mira", from: "user", text: "I want a quiet evening.", at: `${today}T18:30:00` },
        { id: "msg_sample_2", friendId: "mira", from: "friend", text: "That is worth noticing. What part feels most interesting to you?", at: `${today}T18:30:02` },
    ];
    state.periodReflections = [
        { id: "reflection_sample_week", period: "weekly", periodKey: today, text: "I returned to reading after a difficult week.", whatMattered: "Returning gently mattered.", learned: "Small starts reduce resistance.", next: "Keep one short reading session.", goalId: "g1", taskId: "task_sample_read", habitId: "r", createdAt: addDays(today, -1), updatedAt: addDays(today, -1) },
    ];
    state.periodPlans = [
        { id: "plan_sample_week", period: "weekly", periodKey: today, title: "A steady reading week", priorities: ["One chapter"], notes: "Protect recovery time and keep the first step small.", goalIds: ["g1"], taskIds: ["task_sample_read"], habitIds: ["r"], knowledgeIds: ["kb_sample_active_recall"], status: "draft", createdAt: addDays(today, -1), updatedAt: addDays(today, -1) },
    ];
    state.garden = { species: "cherry", stage: 9, water: 8, sunlight: 4, nutrients: 5, roots: 7, lastReason: "A week of steady care and learning", lastCareAt: `${today}T08:00:00`, history: [{ kind: "roots", amount: 1, reason: "Recorded a weekly reflection", at: `${today}T08:00:00` }, { kind: "nutrients", amount: 1, reason: "Applied idea: Active recall", at: addDays(today, -1) + "T18:00:00" }], pet: { type: "cat", name: "Tom", emoji: "😾", line: "Tom is plotting against the curtains.", mood: "content", careCount: 4 } };
    state.settings.selectedFriendId = "mira";
    state.reviews = [{
        id: `rev_weekly_${today}`,
        period: "weekly",
        label: "Sample Week",
        headline: "18 logged check-ins led by \"Deep Work\".",
        totalCompletions: 18,
        roughDays: 1,
        avgMood: 4.1,
        wins: [{ id: "h_s1", name: "Deep Work", doneCount: 6, rate: 0.86, target: 1 }],
        blindSpots: [{ id: "h_s2", name: "Evening Stretch", doneCount: 1, rate: 0.14, target: 4 }],
        proposals: [{
            id: "rev_scale_h_s2",
            kind: "scale_down_target",
            habitId: "h_s2",
            title: "Lower target for \"Evening Stretch\"",
            reason: "Completed at 14% this week; a smaller baseline builds momentum.",
            suggestedTarget: 3,
            status: "pending",
        }],
        createdAt: new Date().toISOString(),
    }];
    if (!state.profile) { state.profile = { name: "Sam", age: "23-29", role: "grad", focus: ["career", "skills", "move", "body", "fun"], rel: "", kids: "", money: "", tone: "warm", at: today }; }
}

/** Clear all user habits, goals, profile, and transient settings. */
export function clearAllData() {
    state.habits = [];
    state.cats = DEFAULT_CATS.map(c => ({ ...c }));
    state.settings.goals = [];
    state.memoryPalaces = [];
    state.reviews = [];
    resetTransientSettings();
    state.periods = null;
    state.profile = null;
    state.account = null;
    state.circles = null;
    const adapter = getCloud();
    adapter?.auth?.signOut?.();
    adapter?.auth?.setSession?.(null);
}
