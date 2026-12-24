/* coach-offline.js: Deterministic, context-aware offline fallback for Coach chat.
   Grounded in live local state (habits, tasks, garden, Knowledge Bank, techniques).
   AI enhances replies when online; this module keeps Coach useful offline.
   Pure, browser-free domain module. */

import { recommendTechniques } from "./techniques.js";
import { findRelevantKnowledge } from "./knowledge-retrieval.js";
import { gardenProgress, gardenSeason } from "./garden.js";
import { detectNarrativeScenario, narrativeScenarioReply } from "./narrative-mentors.js";
import { buildMomentGuidance } from "./moment-coach.js";

function toneWrap(tone, body) {
    if (tone === "strict") {
        return `${body}\n\nPick one concrete step and start now.`;
    }
    if (tone === "dark_humor") {
        return `${body}\n\nNo dramatic montage required—just poke one tiny dragon.`;
    }
    if (tone === "neutral") {
        return body;
    }
    return `${body}\n\nGo at the pace of a real day—returning counts.`;
}

export function offlineCoachReply(prompt = "", snapshot = {}) {
    const q = String(prompt || "").trim().toLowerCase();
    const tone = snapshot.tone || "compassionate";
    const habits = Array.isArray(snapshot.habits) ? snapshot.habits.filter(h => h && !h.archived && !h.arch) : [];
    const tasks = Array.isArray(snapshot.tasks) ? snapshot.tasks.filter(t => t && t.status === "open") : [];
    const knowledge = Array.isArray(snapshot.knowledgeBank) ? snapshot.knowledgeBank : [];
    const garden = snapshot.garden || {};

    const lines = [];
    const scenario = detectNarrativeScenario(prompt);
    const narrative = snapshot.narrativeMode !== false
        ? narrativeScenarioReply(snapshot.narrativePersona || "companion", scenario, { enabled: true })
        : null;
    if (narrative) {
        lines.push(`**${narrative.emoji} ${narrative.name}** — ${narrative.text}`);
    }

    if (/(plan|today|remaining|focus|next|priority)/.test(q)) {
        const topHabits = habits.slice(0, 3).map(h => h.name);
        const topTasks = tasks.slice(0, 2).map(t => t.title);
        lines.push("**Offline plan snapshot**");
        if (topHabits.length) {
            lines.push(`- Active habits to consider: ${topHabits.join(", ")}`);
        }
        if (topTasks.length) {
            lines.push(`- Open tasks: ${topTasks.join(", ")}`);
        }
        if (!topHabits.length && !topTasks.length) {
            lines.push("- Nothing urgent queued. You can add one tiny task or rest deliberately.");
        }
    } else if (/(low|tired|energy|exhaust|rough|hard|stress|anxious|sad|rest)/.test(q)) {
        lines.push("**Low-energy mode (offline backup)**");
        lines.push("- Shrink today to one 2-minute anchor or choose a deliberate rest day.");
        lines.push("- Resting adds roots to your garden; your progress stays safe.");
    } else if (/(garden|tree|root|pet|season)/.test(q)) {
        const prog = gardenProgress(garden);
        const season = gardenSeason(garden);
        lines.push(`**Garden status:** ${prog.label} (${season.label})`);
        lines.push(`- Total care: ${prog.totalCare} (${prog.progressIntoStage}/5 to next stage)`);
        lines.push(`- ${prog.rootsNote}`);
    } else if (/(learn|idea|knowledge|remember|note|book|read|study)/.test(q)) {
        const matches = findRelevantKnowledge(knowledge, prompt, 3);
        lines.push("**From your Knowledge Bank**");
        if (matches.length) {
            for (const m of matches) {
                lines.push(`- **${m.item.title}**: ${m.item.summary || m.reason}`);
            }
        } else {
            lines.push("- No matching saved ideas yet. Save one in Knowledge Bank and I can recall it here offline.");
        }
    } else {
        lines.push("**Offline Coach (local backup)**");
        lines.push(`- Tracking ${habits.length} active habit(s) and ${tasks.length} open task(s).`);
        const matches = findRelevantKnowledge(knowledge, prompt, 2);
        if (matches.length) {
            lines.push(`- Related saved idea: **${matches[0].item.title}**`);
        }
    }

    const moment = buildMomentGuidance({
        prompt,
        dateKey: snapshot.dateKey || "",
        habits,
        tasks,
        goals: snapshot.goals || [],
        promises: snapshot.promises || [],
        moods: snapshot.moods || {},
        knowledgeBank: knowledge,
        settings: snapshot.settings || {},
    });
    if (moment.inQuietHours || moment.timeBucket === "late_night") {
        lines.push(`- ${moment.summaryLine}`);
    } else if (moment.uncertainties.length) {
        lines.push(`- Check-in: ${moment.uncertainties[0]}`);
    }

    const techs = recommendTechniques({ struggle: prompt, limit: 2 });
    if (techs.length) {
        lines.push(`- Suggested technique: **${techs[0].name}** — ${techs[0].summary}`);
    }

    return toneWrap(tone, lines.join("\n"));
}
