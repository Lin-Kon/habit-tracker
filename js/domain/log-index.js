/* log-index.js: Partition multi-year habit completion and entry logs by year/month (TECH-003).
   Pure, browser-free domain module for fast date-range queries and multi-year rollups. */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Partition a single habit's `done` and `ent` records by year and month.
 */
export function buildHabitLogIndex(habit = {}) {
    const byYear = new Map();
    const byMonth = new Map();

    const ensureYear = (y) => {
        if (!byYear.has(y)) {
            byYear.set(y, { year: y, doneDates: [], entryDates: [], entrySeconds: 0 });
        }
        return byYear.get(y);
    };
    const ensureMonth = (m) => {
        if (!byMonth.has(m)) {
            byMonth.set(m, { month: m, doneDates: [], entryDates: [], entrySeconds: 0 });
        }
        return byMonth.get(m);
    };

    const done = habit && typeof habit.done === "object" && habit.done ? habit.done : {};
    for (const date of Object.keys(done)) {
        if (!ISO_DATE.test(date) || !done[date]) { continue; }
        ensureYear(date.slice(0, 4)).doneDates.push(date);
        ensureMonth(date.slice(0, 7)).doneDates.push(date);
    }

    const ent = habit && typeof habit.ent === "object" && habit.ent ? habit.ent : {};
    for (const date of Object.keys(ent)) {
        if (!ISO_DATE.test(date) || !Array.isArray(ent[date])) { continue; }
        const secs = ent[date].reduce((sum, e) => sum + (Number(e && e.d) || 0), 0);
        const yBucket = ensureYear(date.slice(0, 4));
        const mBucket = ensureMonth(date.slice(0, 7));
        yBucket.entryDates.push(date);
        yBucket.entrySeconds += secs;
        mBucket.entryDates.push(date);
        mBucket.entrySeconds += secs;
    }

    for (const b of byYear.values()) {
        b.doneDates.sort();
        b.entryDates.sort();
    }
    for (const b of byMonth.values()) {
        b.doneDates.sort();
        b.entryDates.sort();
    }

    return {
        habitId: habit && habit.id ? String(habit.id) : "",
        byYear,
        byMonth,
        years: [...byYear.keys()].sort(),
    };
}

/**
 * Query done dates in `[from, to]` by scanning only overlapping year partitions.
 */
export function queryLogIndex(index, { from = "", to = "" } = {}) {
    if (!index || !(index.byYear instanceof Map)) { return []; }
    const fromYear = ISO_DATE.test(from) ? from.slice(0, 4) : "";
    const toYear = ISO_DATE.test(to) ? to.slice(0, 4) : "";
    const out = [];
    for (const year of index.years || []) {
        if (fromYear && year < fromYear) { continue; }
        if (toYear && year > toYear) { continue; }
        const bucket = index.byYear.get(year);
        if (!bucket) { continue; }
        for (const d of bucket.doneDates) {
            if (from && d < from) { continue; }
            if (to && d > to) { continue; }
            out.push(d);
        }
    }
    return out;
}

/**
 * Roll up completion counts and entry durations per year from an index.
 */
export function rollupByYear(index) {
    if (!index || !(index.byYear instanceof Map)) { return []; }
    return (index.years || []).map(year => {
        const b = index.byYear.get(year);
        return {
            year,
            doneDays: b ? b.doneDates.length : 0,
            entrySeconds: b ? b.entrySeconds : 0,
        };
    });
}

/**
 * Build a Map<habitId, index> across an array of habits.
 */
export function buildStateLogIndex(habits = []) {
    const map = new Map();
    if (!Array.isArray(habits)) { return map; }
    for (const h of habits) {
        if (h && h.id) {
            map.set(h.id, buildHabitLogIndex(h));
        }
    }
    return map;
}
