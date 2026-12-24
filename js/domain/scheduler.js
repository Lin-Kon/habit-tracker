/* scheduler.js: Adaptive daily schedule & micro-effort scaling (pure domain module).
   Uses optional routineBaseline (sleep, work/school blocks) plus daily mood, energy,
   availableMinutes, and life-shock context (rush, free_day, breakup, grief, illness).
   Never erases streaks or history; scales effort down gracefully when capacity is low. */

export const LIFE_SHOCKS = ["none", "rush", "free_day", "breakup", "grief", "illness"];

const SHOCK_CONFIG = {
    none: { scale: 1, maxMinutesFactor: 1, mode: "normal", gentle: false },
    rush: { scale: 0.35, maxMinutesFactor: 0.35, mode: "sprint", gentle: false },
    free_day: { scale: 1.15, maxMinutesFactor: 1.25, mode: "expansive", gentle: false },
    breakup: { scale: 0.25, maxMinutesFactor: 0.3, mode: "stabilize", gentle: true },
    grief: { scale: 0.2, maxMinutesFactor: 0.25, mode: "care", gentle: true },
    illness: { scale: 0.2, maxMinutesFactor: 0.25, mode: "recovery", gentle: true },
};

const toMinutes = hhmm => {
    if (typeof hhmm !== "string") { return null; }
    const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) { return null; }
    const h = Number(m[1]), min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) { return null; }
    return h * 60 + min;
};

const fromMinutes = total => {
    const wrapped = ((Math.round(total) % 1440) + 1440) % 1440;
    const h = String(Math.floor(wrapped / 60)).padStart(2, "0");
    const m = String(wrapped % 60).padStart(2, "0");
    return `${h}:${m}`;
};

/**
 * Compute effort scaling factor from mood (1..5), energy (1..5), and shock context.
 * @returns {{ factor: number, mode: string, gentle: boolean, reason: string }}
 */
export function computeEffortScale({ mood = 3, energy = 3, shock = "none" } = {}) {
    const clampedMood = Math.min(5, Math.max(1, Number(mood) || 3));
    const clampedEnergy = Math.min(5, Math.max(1, Number(energy) || 3));
    const shockKey = SHOCK_CONFIG[shock] ? shock : "none";
    const shockInfo = SHOCK_CONFIG[shockKey];

    // Base multiplier maps average mood/energy (1..5) to 0.35..1.15
    const avg = (clampedMood + clampedEnergy) / 2;
    const baseFactor = avg <= 1.5 ? 0.3 : avg <= 2.5 ? 0.55 : avg <= 3.5 ? 0.85 : avg <= 4.2 ? 1.0 : 1.15;
    const factor = Number(Math.max(0.15, Math.min(1.25, Math.min(baseFactor, shockInfo.scale))).toFixed(2));
    const gentle = shockInfo.gentle || clampedMood <= 2 || clampedEnergy <= 2;

    let reason = "Steady day — regular targets apply.";
    if (shockKey === "grief" || shockKey === "breakup") {
        reason = `Heavy day (${shockKey}) — micro-efforts keep continuity without pressure.`;
    } else if (shockKey === "illness") {
        reason = "Recovery mode — only gentle minimum efforts today.";
    } else if (shockKey === "rush") {
        reason = "Short on time — scaled to quick essentials.";
    } else if (shockKey === "free_day") {
        reason = "Open day — optional stretch capacity available.";
    } else if (gentle) {
        reason = "Low mood or energy — scaled down to protect your rhythm.";
    }

    return {
        factor,
        mode: shockKey !== "none" ? shockInfo.mode : gentle ? "micro" : "normal",
        gentle,
        reason,
    };
}

/**
 * Scale a single habit's target into a micro-effort without losing its base target.
 */
export function scaleHabitTarget(habit, scaleFactor = 1) {
    if (!habit || typeof habit !== "object") { return null; }
    const baseTarget = typeof habit.target === "number" && habit.target > 0 ? habit.target : 1;
    const explicitTiny = typeof habit.tiny === "number" && habit.tiny > 0 ? habit.tiny : null;

    if (habit.type === "yes" || habit.type === "time") {
        return {
            id: habit.id,
            name: habit.name,
            baseTarget,
            scaledTarget: baseTarget,
            isMicro: scaleFactor < 0.6,
            hint: scaleFactor < 0.6 ? "Just show up for 1–2 minutes." : null,
        };
    }

    let scaled = Math.max(1, Math.round(baseTarget * scaleFactor));
    if (explicitTiny !== null && scaleFactor < 0.6) {
        scaled = Math.min(scaled, explicitTiny);
    }
    // Keep micro-efforts realistically tiny (e.g. 1–2 push-ups instead of 0)
    if (scaleFactor <= 0.25 && scaled > 2 && baseTarget >= 5) {
        scaled = Math.max(1, Math.min(2, explicitTiny ?? 2));
    }

    return {
        id: habit.id,
        name: habit.name,
        baseTarget,
        scaledTarget: scaled,
        unit: habit.unit || "",
        isMicro: scaled < baseTarget,
        hint: scaled < baseTarget ? `Scaled from ${baseTarget} to ${scaled}${habit.unit ? " " + habit.unit : ""}.` : null,
    };
}

/**
 * Compute open waking time windows from an optional routineBaseline.
 * @param {{ wake?: string, sleep?: string, blocks?: Array<{ start: string, end: string, label?: string }> }} [baseline]
 */
export function computeFreeWindows(baseline = {}) {
    const wakeMin = toMinutes(baseline.wake) ?? 8 * 60;
    let sleepMin = toMinutes(baseline.sleep) ?? 23 * 60;
    if (sleepMin <= wakeMin) { sleepMin += 1440; }

    const busy = (Array.isArray(baseline.blocks) ? baseline.blocks : [])
        .map(b => {
            const s = toMinutes(b && b.start);
            let e = toMinutes(b && b.end);
            if (s === null || e === null) { return null; }
            if (e <= s) { e += 1440; }
            return [Math.max(wakeMin, s), Math.min(sleepMin, e)];
        })
        .filter(r => r && r[1] > r[0])
        .sort((a, b) => a[0] - b[0]);

    const merged = [];
    for (const [s, e] of busy) {
        const last = merged[merged.length - 1];
        if (!last || s > last[1]) { merged.push([s, e]); }
        else if (e > last[1]) { last[1] = e; }
    }

    const free = [];
    let cursor = wakeMin;
    for (const [s, e] of merged) {
        if (s > cursor) {
            free.push({ start: fromMinutes(cursor), end: fromMinutes(s), minutes: s - cursor });
        }
        cursor = Math.max(cursor, e);
    }
    if (cursor < sleepMin) {
        free.push({ start: fromMinutes(cursor), end: fromMinutes(sleepMin), minutes: sleepMin - cursor });
    }
    return free;
}

/**
 * Build an adaptive daily schedule from habits and daily context.
 */
export function buildAdaptiveSchedule({
    habits = [],
    tasks = [],
    routineBaseline = null,
    mood = 3,
    energy = 3,
    availableMinutes = null,
    shock = "none",
} = {}) {
    const scale = computeEffortScale({ mood, energy, shock });
    const windows = routineBaseline ? computeFreeWindows(routineBaseline) : [];
    const totalWindowMinutes = windows.reduce((sum, w) => sum + w.minutes, 0);
    const bufferPct = Number.isFinite(Number(routineBaseline?.bufferPct))
        ? Math.min(40, Math.max(0, Number(routineBaseline.bufferPct)))
        : 0;
    const usableWindowMinutes = Math.round(totalWindowMinutes * (1 - bufferPct / 100));
    const budget = typeof availableMinutes === "number" && availableMinutes >= 0
        ? availableMinutes
        : routineBaseline ? usableWindowMinutes : null;

    const slots = [];
    let usedMinutes = 0;
    const deferred = [];

    for (const h of habits) {
        if (!h || h.type === "group") { continue; }
        const scaled = scaleHabitTarget(h, scale.factor);
        const estMinutes = typeof h.estMinutes === "number" && h.estMinutes > 0
            ? Math.max(1, Math.round(h.estMinutes * scale.factor))
            : scale.gentle ? 2 : 10;

        if (budget !== null && usedMinutes + estMinutes > budget) {
            deferred.push({ id: h.id, name: h.name, kind: "habit", reason: "Over daily time budget" });
            continue;
        }
        usedMinutes += estMinutes;
        slots.push({
            ...scaled,
            kind: "habit",
            estMinutes,
            period: h.by || null,
        });
    }

    for (const t of (Array.isArray(tasks) ? tasks : [])) {
        if (!t || t.status !== "open") { continue; }
        const estMinutes = typeof t.estMinutes === "number" && t.estMinutes > 0
            ? Math.round(t.estMinutes)
            : scale.gentle ? 5 : 15;
        if (budget !== null && usedMinutes + estMinutes > budget) {
            deferred.push({ id: t.id, name: t.title, kind: "task", reason: "Over daily time budget" });
            continue;
        }
        usedMinutes += estMinutes;
        slots.push({
            id: t.id,
            name: t.title,
            kind: "task",
            baseTarget: 1,
            scaledTarget: 1,
            isMicro: false,
            estMinutes,
            period: null,
            dueAt: t.dueAt || null,
        });
    }

    return {
        mode: scale.mode,
        factor: scale.factor,
        gentle: scale.gentle,
        reason: scale.reason,
        windows,
        usedMinutes,
        availableMinutes: budget,
        slots,
        deferred,
    };
}
