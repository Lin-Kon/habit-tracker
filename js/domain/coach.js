import { state } from "./state.js";
import { CAT_ICON, PAL, act, habitNameTaken, inWin, isDone, isDue, isSmall, isWeekly, logged, longest, setSlots, skipped, streak, vis } from "./habits.js";
import { normName } from "./schedule-rules.js";
import { minsOf, stats } from "./stats.js";
import { TODAY, addDays, dayDiff, hmFmt, parse, pct, span, weekStartOf } from "./time-math.js";
import { AGES, AGETXT, FOCUS, KIDS, MONEYS, MSG, PHASE, RELS, ROLES, STEP, STEPS, TONES, WISDOM } from "./coach-catalog.js";
import { adjustToneForIntensity } from "./intensity.js";
import { selfEchoLine, weekdayPeakDiscovery } from "./discoveries.js";
import { gl } from "./goals-logic.js";
import { isoDateOf } from "./plan-agenda.js";

export { AGES, AGETXT, FOCUS, KIDS, MONEYS, MSG, PHASE, RELS, ROLES, STEP, STEPS, TONES, WISDOM };

/* coach.js: personalisation and guidance rules. Rule-based and offline: no AI service, and nothing leaves your device.
   General well-being suggestions only, not medical, legal or financial advice.
   Static catalogs live in coach-catalog.js. */

export function phaseInfo(p) { const r = ROLES.find(x => x[0] === p.role); return { title: r ? r[1] : "Where you are", text: [PHASE[p.role], AGETXT[p.age]].filter(Boolean).join(" ") || "Tell me a little about your life and I will tailor the suggestions." }; }
export const wisdomToday = () => WISDOM[Math.floor(Number(parse(TODAY())) / 864e5) % WISDOM.length];

export const elig = (s, p) => (!s.a || !p.age || s.a.includes(p.age)) && (!s.r || !p.role || s.r.includes(p.role)) && (!s.k || !p.kids || s.k.includes(p.kids)) && (!s.l || !p.rel || s.l.includes(p.rel));
export function buildPlan(p) {
    const out = [], seen = new Set(), F = (p.focus && p.focus.length ? p.focus : ["move", "sleep", "mind"]);
    F.forEach((a, i) => STEPS.filter(s => s.area === a && elig(s, p)).slice(0, [4, 3, 3, 3, 3][i] || 2).forEach(s => { if (!seen.has(s.id)) {
        seen.add(s.id);
        out.push(s);
    } }));
    return out;
}
export function catByName(name) { let c = state.cats.find(x => normName(x.name) === normName(name)); if (!c) {
    c = { id: "c" + Date.now().toString(36) + Math.floor(Math.random() * 99), name, color: PAL[state.cats.length % PAL.length], icon: CAT_ICON[name] || "📁" };
    state.cats.splice(Math.max(0, state.cats.length - 1), 0, c);
} return c; }
export function stepHabit(s) {
    const c = catByName(s.cat), fr = s.fr === "d" ? { t: "daily" } : s.fr === "wd" ? { t: "weekdays" } : { t: "weekly", n: +s.fr.slice(1) };
    const h = { id: Date.now().toString(36) + Math.floor(Math.random() * 999), name: s.name, type: s.type, cat: c.id, color: PAL[state.habits.length % PAL.length], created: TODAY(), cycles: 1, done: {}, notes: {}, icon: s.icon, desc: s.why, freq: fr, step: s.id };
    if (s.unit)
        {h.unit = s.unit;}
    if (s.target)
        {h.target = s.target;}
    if (s.tiny)
        {h.tiny = s.tiny;}
    if (s.by && fr.t !== "weekly")
        {h.by = s.by;}
    if (s.slots)
        {setSlots(h, s.slots);}
    return h;
}
export function addStep(s) { if (habitNameTaken(s.name))
    {return null;} const h = stepHabit(s); state.habits.push(h); state.plan[s.id] = h.id; return h; }

export const nm = () => (state.profile && state.profile.name) || "";
export const coachOn = () => !!state.profile && state.settings.coachOn !== false;
export function say(kind, v) { const tone = (state.profile && state.profile.tone) || "warm"; let s = (MSG[tone] || MSG.warm)[kind] || ""; s = adjustToneForIntensity(kind, s, state.settings); const N = nm(); s = s.replace(", {n}", N ? ", " + N : "").replace("{n}", N); return s.replace("{k}", (v && v.k) || ""); }
export function lastActive() { const t = TODAY(); for (let i = 1; i <= 30; i++) {
    const d = addDays(t, -i);
    if (act().some(h => h.type !== "group" && inWin(h, d) && logged(h, d)))
        {return d;}
} return null; }
export function coachNote() {
    const t = TODAY(), due = act().filter(h => h.type !== "group" && vis(h, t) && (isWeekly(h) || isDue(h, t))), done = due.filter(h => isDone(h, t)).length;
    if (state.rough[t] === 2)
        {return "Today is a rest day. Nothing counts against you. Look after yourself.";}
    if (state.rough[t])
        {return say("rough");}
    const last = lastActive();
    if (last && dayDiff(last, t) >= 3 && !done)
        {return say("back");}
    if (due.length && done === due.length)
        {return say("all");}
    if (done)
        {return say("progress", { k: done });}
    const hr = new Date().getHours();
    return say(hr < 12 ? "morning" : hr < 18 ? "day" : "evening");
}
/* The encouraging line to show after a habit was logged today, or "" when there is none. */
export function logMessage(h, d, was) {
    if (!coachOn() || d !== TODAY() || was || !isDone(h, d))
        {return "";}
    const t = TODAY(), due = act().filter(x => x.type !== "group" && vis(x, t) && (isWeekly(x) || isDue(x, t))), n = due.filter(x => isDone(x, t)).length;
    return due.length && n === due.length ? say("all") : isSmall(h, d) ? say("small") : n === 1 ? say("first") : "";
}
export function weekLetter() {
    const t = TODAY(), ws = weekStartOf(t), days = span(ws, t), A = act().filter(h => h.type !== "group"), tone = (state.profile && state.profile.tone) || "warm", N = nm();
    const on = days.filter(d => A.some(h => inWin(h, d) && logged(h, d))).length;
    const small = A.reduce((a, h) => a + days.filter(d => inWin(h, d) && isSmall(h, d)).length, 0);
    const best = A.filter(h => !isWeekly(h)).map(h => ({ h, s: streak(h) })).sort((a, b) => b.s - a.s)[0];
    const low = A.map(h => ({ h, s: stats(h, ws, t) })).filter(x => x.s.el >= 2).map(x => ({ h: x.h, p: pct(x.s.dn, x.s.el) })).sort((a, b) => a.p - b.p)[0];
    const out = [];
    if (N)
        {out.push({ warm: "Dear " + N + ",", steady: N + ",", friend: "Hey " + N + "!" }[tone]);}
    out.push({ warm: "Here is how your week looked, and I want you to hear this first: showing up on " + on + " of " + days.length + " days is something to be proud of.", steady: "A quick look at your week. You showed up on " + on + " of " + days.length + " days.", friend: "Week check-in! You showed up on " + on + " of " + days.length + " days." }[tone]);
    if (small)
        {out.push(small + (small === 1 ? " of your wins was" : " of your wins were") + " a small step. Those count, and they are how big habits begin.");}
    if (best && best.s >= 2)
        {out.push("Your steadiest habit is " + best.h.name + ", " + best.s + " days in a row.");}
    const discovery = weekdayPeakDiscovery(A, days);
    if (discovery)
        {out.push(discovery.text);}
    out.push(low && low.p < 50 ? low.h.name + " had a harder week. Try its smaller version, or move it to a different time of day. Hard weeks are part of the journey." : "Nothing needs fixing this week. Keep what is working.");
    out.push({ warm: "Whatever this week held, you are doing better than you think. Rest, and start again when you are ready.", steady: "Keep the pace steady. One small step at a time.", friend: "Proud of you. Same again next week, or even a little gentler!" }[tone]);
    return out;
}
/* ---- attention budgets and gentle prompts. They suggest and never block. Based only on logged data. */
export const dismissKey = k => TODAY() + "|" + k;
export const dismissed = k => !!(state.settings.dismissed && state.settings.dismissed[dismissKey(k)]);
export function pruneDismissed() { const t = TODAY(); Object.keys(state.settings.dismissed || {}).forEach(k => { if (k.slice(0, 10) < t)
    {delete state.settings.dismissed[k];} }); }
export const catMinsOn = (catId, d) => act().filter(h => h.cat === catId && h.type !== "group").reduce((a, h) => a + minsOf(h, d), 0);
export function attentionPrompts() {
    if (state.settings.prompts === false)
        {return [];}
    pruneDismissed();
    const t = TODAY(), y = addDays(t, -1), out = [];
    state.cats.forEach(c => {
        const b = (state.settings.budgets || {})[c.id];
        if (!b)
            {return;}
        const m = catMinsOn(c.id, t);
        if (m >= b && !dismissed("budget:" + c.id))
            {out.push({ k: "budget:" + c.id, text: "You have spent " + hmFmt(m) + " on " + c.name + " today. Your budget is " + hmFmt(b) + ". Nothing is blocked. If it helps, choose what comes next on purpose." });}
    });
    act().filter(h => h.type !== "group" && !isWeekly(h)).forEach(h => {
        if (out.length >= 2)
            {return;}
        if (!dismissed("miss:" + h.id) && isDue(h, y) && !isDone(h, y) && !skipped(h, y) && longest(h) >= 3) {
            const echo = selfEchoLine(h);
            out.push({ k: "miss:" + h.id, text: h.name + " was missed yesterday. Your earlier run still counts. A pause is not a failure: pick the smallest version and begin again." + (echo ? " " + echo : "") });
        }
    });
    return out.slice(0, 2);
}

/* Compact, privacy-safe summary of today's state across Life OS domains for the AI coach. */
export function coachContextSnapshot() {
    const t = TODAY(), p = state.profile || {}, m = state.settings?.mentor || {};
    const d7 = addDays(t, -6), d30 = addDays(t, -29);
    const active = act().filter(h => h.type !== "group");
    const due = active.filter(h => vis(h, t) && (isWeekly(h) || isDue(h, t)));
    const done = due.filter(h => isDone(h, t));
    const left = due.filter(h => !isDone(h, t) && !skipped(h, t)).map(h => h.name);
    const rough = state.rough?.[t];

    const habitLines = active.slice(0, 15).map(h => {
        const s7 = stats(h, d7, t), s30 = stats(h, d30, t);
        const p7 = s7.el ? pct(s7.dn, s7.el) : 0;
        const p30 = s30.el ? pct(s30.dn, s30.el) : 0;
        const cur = streak(h), best = longest(h);
        const goal = h.target ? `goal ${h.target}${h.unit ? " " + h.unit : ""}` : "yes/no";
        const todayVal = h.done?.[t];
        const status = isDone(h, t) ? "done" : skipped(h, t) ? "skipped" : (todayVal ? `partial(${todayVal})` : (isDue(h, t) || isWeekly(h) ? "pending" : "not-due"));
        return `- ${h.name} (${goal}): today=${status}, 7d=${s7.dn}/${s7.el}(${p7}%), 30d=${s30.dn}/${s30.el}(${p30}%), streak=${cur}d, best=${best}d`;
    });

    const openTasks = (Array.isArray(state.tasks) ? state.tasks : []).filter(tk => tk && tk.status === "open");
    const dueOrOverdueTasks = openTasks.filter(tk => {
        const due = isoDateOf(tk.dueAt);
        return Boolean(due && due <= t);
    });
    const activeGoals = gl().filter(g => g && (g.status || "active") === "active");
    const activePromises = (Array.isArray(state.promises) ? state.promises : []).filter(pr => pr && pr.status === "active");
    const moodKeys = Object.keys(state.moods || {}).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
    const latestMoodKey = moodKeys.length ? moodKeys[moodKeys.length - 1] : null;
    const latestMoodRaw = latestMoodKey ? state.moods[latestMoodKey] : null;
    const latestMoodScore = typeof latestMoodRaw === "object" && latestMoodRaw !== null
        ? Number(latestMoodRaw.mood ?? latestMoodRaw.score ?? latestMoodRaw.v)
        : Number(latestMoodRaw);
    const lifePhase = String(state.settings?.lifePhase || "").trim();

    const lines = [
        `Coach name: ${m.name || "Big Bro"}. Tone: ${p.tone || "warm"}.`,
        p.name ? `User: ${p.name}.` : "",
        p.role ? `Life stage: ${p.role}.` : "",
        lifePhase ? `Life phase: ${lifePhase}.` : "",
        Number.isFinite(latestMoodScore) && latestMoodScore > 0 ? `Latest mood (${latestMoodKey}): ${latestMoodScore}/5.` : "",
        rough === 2 ? "Today is marked as a rest day." : rough ? "Today is marked as a rough day." : "",
        `Today (${t}): ${done.length}/${due.length} due habits done.`,
        left.length ? `Remaining today: ${left.slice(0, 6).join(", ")}.` : (due.length ? "All due habits for today are done." : "No habits due today."),
        openTasks.length ? `Open tasks: ${openTasks.length} (${dueOrOverdueTasks.length} due/overdue)${dueOrOverdueTasks.length ? " — " + dueOrOverdueTasks.slice(0, 5).map(tk => tk.title || tk.name || "Untitled").join(", ") : ""}.` : "",
        activeGoals.length ? `Active goals: ${activeGoals.length} — ${activeGoals.slice(0, 4).map(g => g.title || g.name || "Goal").join(", ")}.` : "",
        activePromises.length ? `Active promises: ${activePromises.length} — ${activePromises.slice(0, 4).map(pr => pr.title || pr.name || "Promise").join(", ")}.` : "",
        habitLines.length ? `Habit & goal history:\n${habitLines.join("\n")}` : ""
    ];
    return lines.filter(Boolean).join("\n");
}
