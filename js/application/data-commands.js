import { DOMAIN_SLICES, FEATURE_ARRAY_SLICES, FEATURE_SLICES, STATE_VERSION, state } from "#domain/state.js";
import { migrateState, norm, snapshotState } from "#domain/core.js";
import { normalizeInventory } from "#domain/cosmetics.js";
import { CAT_ICON, DEFAULT_CATS, PAL, dayVal, guessIcon, isDone, skipped } from "#domain/habits.js";
import { TEMPLATES } from "#domain/templates.js";
import { TODAY } from "#domain/time-math.js";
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

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function assignSafe(target, source) {
    for (const [k, v] of Object.entries(source)) {
        if (!DANGEROUS_KEYS.has(k)) {
            target[k] = v;
        }
    }
}

/** Build the canonical export payload directly from snapshotState() so no slice is ever dropped. */
export const exportObj = () => ({
    ...snapshotState(),
    exported: new Date().toISOString(),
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
            assignSafe(state.settings, migrated.settings);
        }
        for (const key of [...DOMAIN_SLICES, ...FEATURE_SLICES]) {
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
    for (const k of ["badges", "plan", "reflections", "rough", "rest", "adjLog"]) {
        delete state.settings[k];
    }
}

/** Replace current data with starter sample habits, goals, and default categories (lazy-loaded on demand). */
export async function loadSampleData() {
    const { buildSampleState, makeSampleDiscoverCatalog, makeSampleGoals } = await import("#domain/sample.js");
    const today = TODAY();
    const sample = buildSampleState(today);
    state.cats = DEFAULT_CATS.map(c => ({ ...c }));
    state.settings.goals = makeSampleGoals();
    resetTransientSettings();
    for (const [key, val] of Object.entries(sample)) {
        if (key === "profile" && state.profile) { continue; }
        state[key] = val;
    }
    state.settings.discoverCatalog = makeSampleDiscoverCatalog(state.habits || [], state.settings.goals || [], today);
    const sampleCatalogIds = new Set(state.settings.discoverCatalog.map(it => it.id));
    if (Array.isArray(state.settings.discoverShelves)) {
        state.settings.discoverShelves = state.settings.discoverShelves.map(s => (
            s && Array.isArray(s.itemIds)
                ? { ...s, itemIds: s.itemIds.filter(id => sampleCatalogIds.has(id)) }
                : s
        ));
    }
    if (Array.isArray(state.settings.discoverShelfItemIds)) {
        state.settings.discoverShelfItemIds = state.settings.discoverShelfItemIds.filter(id => sampleCatalogIds.has(id));
    }
    state.settings.selectedFriendId = "mira";
    norm();
}

/** Clear all user habits, goals, profile, Life OS slices, and transient settings. */
export function clearAllData() {
    state.habits = [];
    state.cats = DEFAULT_CATS.map(c => ({ ...c }));
    state.settings.goals = [];
    for (const key of FEATURE_ARRAY_SLICES) {
        state[key] = [];
    }
    state.friends = [
        { id: "mira", name: "Mira", emoji: "🪴", style: "curious", line: "No agenda today. We can just look around." },
        { id: "orin", name: "Orin", emoji: "🦊", style: "playful", line: "I found a small detail worth noticing." },
        { id: "sana", name: "Sana", emoji: "🕯️", style: "quiet", line: "You can sit here for a while. Nothing needs fixing." },
    ];
    state.garden = { species: "oak", stage: 0, water: 0, sunlight: 0, nutrients: 0, roots: 0, lastReason: "A seed waiting for care", history: [], pet: { type: "cat", name: "Tom", mood: "resting", careCount: 0 } };
    state.focusMode = { active: false, until: null, label: "", allowUrgent: true };
    state.mentorState = { persona: "stoic_companion", tone: "compassionate", closeness: 1, honesty: 0.6, sharedSecretsCount: 0, unlockedCompanions: ["default"] };
    state.baseProgression = { xp: 0, level: 1, upgrades: [], unlocks: [] };
    state.routine = { blocks: [], bufferPct: 15, setupDismissed: false };
    state.cosmetics = normalizeInventory();
    resetTransientSettings();
    state.periods = null;
    state.profile = null;
    state.account = null;
    state.circles = null;
    const adapter = getCloud();
    adapter?.auth?.signOut?.();
    adapter?.auth?.setSession?.(null);
}
