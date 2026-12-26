import { tmValue } from "../stats.js";
import { PAL, WINDOW, guessIcon, isDue, isWeekly, unitMins } from "../habits.js";
import { guessPeriod } from "../schedule-rules.js";
import { TODAY, addDays, pad2, parse, tstr } from "../time-math.js";

export function makeSample() {
    let s = 20260107;
    const rnd = () => {
        s |= 0;
        s = (s + 0x6D2B79F5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const t = TODAY();
    const notes = [
        "Felt great",
        "Low energy but did it",
        "Short session",
        "Good focus",
        "Interrupted",
        "Best one this week",
        "Hard to start",
        "Easy today",
        "Hit minimum floor on a busy afternoon",
        "Clear momentum after morning coffee",
    ];

    // 14 habits: s0..s13 (kept at 14 to match tests/actions.test.js)
    const defs = [
        { name: "BCS English", cat: "study", type: "group", start: 90 },
        {
            name: "English grammar",
            cat: "study",
            type: "num",
            unit: "minutes",
            target: 45,
            parent: "BCS English",
            by: "morning",
            obj: "so_grammar",
            desc: "Finish one grammar chapter or 25 questions before noon.",
            freq: { t: "weekdays" },
            start: 90,
            base: 0.7,
            gain: 0.15,
            we: 0,
            lo: 30,
            hi: 70,
        },
        {
            name: "English literature",
            cat: "study",
            type: "num",
            unit: "minutes",
            target: 30,
            tiny: 10,
            parent: "BCS English",
            by: "afternoon",
            obj: "so_grammar",
            desc: "Read literary history notes or poetry summaries.",
            freq: { t: "weekdays" },
            start: 90,
            base: 0.65,
            gain: 0.15,
            we: 0,
            lo: 20,
            hi: 60,
        },
        { name: "Wake up", cat: "self", type: "time", target: "06:30", obj: "so_wake", start: 150, mean: 405, sd: 50, gain: 30 },
        { name: "Bedtime", cat: "self", type: "time", target: "23:00", start: 150, mean: 1410, sd: 50, gain: 25 },
        {
            name: "Dinner",
            cat: "health",
            type: "time",
            target: "21:00",
            desc: "Log the time you ate. Use Skip this day when you fast or diet.",
            skipP: 0.12,
            start: 120,
            mean: 1245,
            sd: 40,
            gain: 10,
        },
        {
            name: "Morning run",
            cat: "health",
            type: "num",
            unit: "minutes",
            target: 30,
            tiny: 10,
            obj: "so_run",
            freq: { t: "weekly", n: 4 },
            start: 180,
            base: 0.45,
            gain: 0.15,
            we: 0.1,
            lo: 20,
            hi: 55,
        },
        {
            name: "Drink water",
            cat: "health",
            type: "num",
            unit: "glasses",
            target: 8,
            slots: ["Morning", "Afternoon", "Night"],
            start: 180,
            base: 0.85,
            gain: 0.05,
            we: -0.05,
            lo: 2,
            hi: 4,
        },
        {
            name: "Read",
            cat: "study",
            type: "num",
            unit: "pages",
            mpu: 2,
            target: 20,
            tiny: 5,
            timer: true,
            obj: "so_read_time",
            hrs: [13, 14, 20, 21, 22],
            start: 170,
            base: 0.6,
            gain: 0.2,
            we: 0.2,
            lo: 8,
            hi: 40,
        },
        {
            name: "Deep work",
            cat: "work",
            type: "num",
            unit: "minutes",
            target: 90,
            tiny: 20,
            timer: true,
            bg: true,
            hrs: [9, 10, 11, 14, 15, 16, 20],
            freq: { t: "weekdays" },
            start: 150,
            base: 0.7,
            gain: 0.15,
            we: 0,
            lo: 40,
            hi: 150,
        },
        {
            name: "Meditate",
            cat: "self",
            type: "yes",
            mpu: 10,
            timer: true,
            obj: "so_meditate",
            hrs: [6, 7],
            start: 60,
            base: 0.45,
            gain: 0.4,
            we: 0.1,
        },
        {
            name: "Journal",
            cat: "self",
            type: "yes",
            mpu: 10,
            by: "evening",
            freq: { t: "days", days: [0, 2, 4] },
            start: 100,
            base: 0.6,
            gain: 0.3,
            we: 0,
        },
        { name: "TV episodes", cat: "fun", type: "num", unit: "episodes", mpu: 40, start: 160, base: 0.6, gain: 0, we: 0.25, lo: 1, hi: 5 },
        { name: "Movies watched", cat: "fun", type: "num", unit: "movies", mpu: 110, freq: { t: "weekends" }, start: 160, base: 0.35, gain: 0, we: 0, lo: 1, hi: 1 },
    ];

    const idOf = {};
    defs.forEach((d, i) => {
        idOf[d.name] = "s" + i;
    });

    const mkEnt = (total, hrs) => {
        const n = total > 45 && rnd() < 0.6 ? (total > 90 && rnd() < 0.5 ? 3 : 2) : 1;
        let left = total;
        const out = [];
        for (let i = 0; i < n; i++) {
            const m = i === n - 1 ? left : Math.max(5, Math.round(left * (0.3 + rnd() * 0.3)));
            left = Math.max(5, left - m);
            const hh = hrs[Math.floor(rnd() * hrs.length)];
            out.push({ t: pad2(hh) + ":" + pad2(Math.floor(rnd() * 4) * 15), d: Math.max(60, Math.round(m * 60)) });
        }
        return out.sort((a, b) => a.t.localeCompare(b.t));
    };

    return defs.map((d, i) => {
        const h = {
            id: "s" + i,
            name: d.name,
            cat: d.cat,
            type: d.type,
            color: PAL[i % PAL.length],
            created: addDays(t, -d.start),
            cycles: Math.max(1, Math.ceil((d.start + 1) / WINDOW)),
            done: {},
            notes: {},
        };
        const ic = d.type === "group" ? "🎓" : guessIcon(d.name);
        if (ic) { h.icon = ic; }
        if (d.freq) { h.freq = d.freq; }
        if (d.unit) { h.unit = d.unit; }
        if (d.mpu) { h.mpu = d.mpu; }
        if (d.tiny) { h.tiny = d.tiny; }
        if (d.by) { h.by = d.by; }
        if (d.desc) { h.desc = d.desc; }
        if (d.obj) { h.obj = d.obj; }
        if (d.bg) { h.bg = true; }
        if (d.target) { h.target = d.target; }
        if (d.parent) { h.parent = idOf[d.parent]; }
        if (d.slots) { h.slots = d.slots.map((n, j) => ({ id: "s" + j, name: n, by: guessPeriod(n) })); }
        if (d.type === "group") { return h; }

        for (let k = d.start; k >= 0; k--) {
            const date = addDays(t, -k);
            const w = parse(date).getDay();
            const we = w === 0 || w === 6;
            if (!isWeekly(h) && !isDue(h, date)) { continue; }
            if (d.type === "time") {
                if (d.skipP && rnd() < d.skipP) {
                    h.skip = h.skip || {};
                    h.skip[date] = 1;
                    continue;
                }
                if (rnd() < 0.92) {
                    h.done[date] = tstr(d.mean - d.gain * (1 - k / d.start) + (rnd() - 0.5) * 2 * d.sd + (we ? 25 : 0));
                }
                continue;
            }
            const p = Math.min(0.97, Math.max(0.05, d.base + d.gain * (1 - k / d.start) + (we ? d.we : 0)));
            if (d.slots) {
                const o = {};
                h.slots.forEach(sl => {
                    if (rnd() < p) { o[sl.id] = Math.round(d.lo + rnd() * (d.hi - d.lo)); }
                });
                if (Object.keys(o).length) { h.done[date] = o; }
            } else if (rnd() < p) {
                h.done[date] = d.type === "num" ? Math.round(d.lo + rnd() * (d.hi - d.lo)) : 1;
            } else if (d.type === "num" && d.target && rnd() < 0.3) {
                h.done[date] = Math.max(1, Math.round(Number(d.target) * (0.2 + rnd() * 0.5)));
            }
            if (h.done[date] && rnd() < 0.07) {
                h.notes[date] = notes[Math.floor(rnd() * notes.length)];
            }
        }

        if (d.timer) {
            h.timer = true;
            h.ent = {};
            Object.keys(h.done).forEach(date => {
                const v = h.done[date];
                let mins;
                if (tmValue(h)) {
                    mins = Math.round(v * unitMins(h));
                    delete h.done[date];
                } else if (h.type === "yes") {
                    mins = 10 + Math.floor(rnd() * 11);
                } else {
                    mins = Math.max(10, Math.round(v * 1.8));
                }
                h.ent[date] = mkEnt(mins, d.hrs);
            });
        }
        return h;
    });
}

// 2 goals (kept at 2 to match tests/actions.test.js) with rich multi-mode objectives linked to s0..s13
export function makeSampleGoals(t = TODAY()) {
    return [
        {
            id: "sg1",
            name: "Master BCS English & Deep Reading",
            desc: "Build sustained weekday study momentum and finish 2 non-fiction books this quarter.",
            due: addDays(t, 45),
            status: "active",
            created: addDays(t, -30),
            obj: [
                {
                    id: "so_grammar",
                    name: "Log 25 hours of English grammar & literature",
                    mode: "time",
                    target: 25,
                    unit: "h",
                    due: addDays(t, 30),
                    created: addDays(t, -30),
                },
                {
                    id: "so_read_time",
                    name: "Complete 600 timed reading minutes",
                    mode: "time",
                    target: 600,
                    unit: "minutes",
                    due: addDays(t, 40),
                    created: addDays(t, -30),
                },
                {
                    id: "so_chapters",
                    name: "Practice grammar question sets completed",
                    mode: "num",
                    target: 20,
                    cur: 13,
                    unit: "sets",
                    due: addDays(t, 35),
                    created: addDays(t, -30),
                },
                {
                    id: "so_syllabus_audit",
                    name: "Audit past-paper weak topics & build palace cues",
                    mode: "check",
                    done: true,
                    due: addDays(t, -5),
                    created: addDays(t, -30),
                },
            ],
        },
        {
            id: "sg2",
            name: "Improve Morning Energy & Recovery",
            desc: "Anchor wake-up timing, run 4x/week, and keep daily mindfulness steady.",
            due: addDays(t, 30),
            status: "active",
            created: addDays(t, -21),
            obj: [
                {
                    id: "so_run",
                    name: "Complete 16 morning runs",
                    mode: "days",
                    target: 16,
                    due: addDays(t, 30),
                    created: addDays(t, -21),
                },
                {
                    id: "so_meditate",
                    name: "Log 18 mindful morning check-ins",
                    mode: "days",
                    target: 18,
                    due: addDays(t, 28),
                    created: addDays(t, -21),
                },
                {
                    id: "so_wake",
                    name: "Hit 06:30 wake-up target on 15 mornings",
                    mode: "days",
                    target: 15,
                    due: addDays(t, 30),
                    created: addDays(t, -21),
                },
            ],
        },
    ];
}

export function makeSampleNotifications() {
    const now = Date.now();
    const ago = (mins) => new Date(now - mins * 60000).toISOString();
    return [
        {
            id: "sntf_1",
            title: "Behind schedule: English grammar",
            body: "Due by the end of the morning (12:00).",
            priority: "high",
            kind: "reminder",
            actionView: "day",
            at: ago(12),
            status: "queued",
            read: false,
        },
        {
            id: "sntf_2",
            title: "Memory Palace due: 5 loci ready",
            body: "3 loci in Childhood Home and 2 in Grand Reading Hall are due for active recall.",
            priority: "normal",
            kind: "palace",
            actionView: "lifeos",
            at: ago(45),
            status: "queued",
            read: false,
        },
        {
            id: "sntf_3",
            title: "Focus round done",
            body: "Take a 5 minute break before starting your next round.",
            priority: "normal",
            kind: "timer",
            actionView: "home",
            at: ago(95),
            status: "queued",
            read: false,
        },
        {
            id: "sntf_4",
            title: "Weekly review ready",
            body: "24 check-ins logged with 2 gentle schedule proposals waiting.",
            priority: "normal",
            kind: "review",
            actionView: "lifeos",
            at: ago(60 * 3),
            status: "queued",
            read: false,
        },
        {
            id: "sntf_5",
            title: "Badge unlocked!",
            body: "🔥 7-Day Streak",
            priority: "low",
            kind: "badge",
            actionView: "insights",
            at: ago(60 * 5),
            status: "queued",
            read: true,
        },
        {
            id: "sntf_6",
            title: "Wind-down reminder",
            body: "Your default bedtime is in 25 min.",
            priority: "low",
            kind: "sleep",
            actionView: "home",
            at: ago(60 * 27),
            status: "queued",
            read: true,
        },
        {
            id: "sntf_7",
            title: "Promise check-in: Read 20 pages",
            body: "4 of 5 sessions completed — 1 left before the week closes.",
            priority: "normal",
            kind: "promise",
            actionView: "lifeos",
            at: ago(60 * 31),
            status: "queued",
            read: true,
        },
        {
            id: "sntf_8",
            title: "Focus Mode ended",
            body: "1 deferred alert released.",
            priority: "low",
            kind: "focus",
            actionView: "home",
            at: ago(60 * 24 * 3),
            status: "queued",
            read: true,
        },
        {
            id: "sntf_9",
            title: "Kept: Morning run three times",
            body: "Target met 3/3 last week. Promise marked kept!",
            priority: "normal",
            kind: "promise",
            actionView: "lifeos",
            at: ago(60 * 24 * 4),
            status: "queued",
            read: true,
        },
        {
            id: "sntf_10",
            title: "Cycle check-in: BCS English",
            body: "Your 66-day cycle is past the midpoint — momentum is steady.",
            priority: "low",
            kind: "reminder",
            actionView: "plan",
            at: ago(60 * 24 * 6),
            status: "queued",
            read: true,
        },
    ];
}
