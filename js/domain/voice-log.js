/* voice-log.js: pure multi-domain transcript parser for one-tap voice-to-structured-log capture.
   Zero DOM/IO dependencies. Turns natural phrases such as:
   - "did 10 mins reading, feeling tired" -> domain: "habit"
   - "task buy groceries" -> domain: "task"
   - "promise to walk every morning" -> domain: "promise"
   - "goal read 12 books this year" -> domain: "goal"
   - "idea build a quiet reading corner" -> domain: "knowledge"
   - "reflect today went calmly" -> domain: "reflection"
   - "feeling tired" -> domain: "mood" */

export const VOICE_LOG_DOMAINS = [
    "habit",
    "task",
    "promise",
    "goal",
    "knowledge",
    "reflection",
    "mood",
];

const MOOD_KEYWORDS = [
    { value: 1, label: "awful", words: ["awful", "terrible", "horrible", "miserable", "exhausted", "burned out", "burnt out", "drained"] },
    { value: 2, label: "tired", words: ["tired", "sleepy", "fatigued", "stressed", "anxious", "worried", "low", "down", "rough", "bad", "overwhelmed", "frustrated", "meh"] },
    { value: 3, label: "okay", words: ["okay", "ok", "fine", "neutral", "alright", "average", "so-so", "steady"] },
    { value: 4, label: "good", words: ["good", "calm", "focused", "happy", "relaxed", "content", "energized", "refreshed", "positive", "well", "motivated"] },
    { value: 5, label: "great", words: ["great", "amazing", "awesome", "fantastic", "wonderful", "excited", "pumped", "energised", "thrilled"] },
];

const DOMAIN_PREFIX_RULES = [
    { domain: "task", re: /^(?:new\s+|add\s+)?(?:task|todo|to-do|reminder|remind me to)\s*[:,-]?\s+(.+)$/i },
    { domain: "promise", re: /^(?:i\s+)?(?:promise(?:\s+to)?|commit(?:\s+to)?|commitment)\s*[:,-]?\s+(.+)$/i },
    { domain: "goal", re: /^(?:new\s+|add\s+)?goal\s*[:,-]?\s+(.+)$/i },
    { domain: "knowledge", re: /^(?:new\s+|save\s+)?(?:idea|brain|note to self|remember that|insight|bookmark)\s*[:,-]?\s+(.+)$/i },
    { domain: "reflection", re: /^(?:reflect(?:ion)?|journal|today i learned|til)\s*[:,-]?\s+(.+)$/i },
];

const DURATION_RE = /\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|minutes?|mins?|min|m|h)\b/i;
const MOOD_CLAUSE_RE = /(?:,|\band\b|\bwith\b)?\s*\b(?:feeling|felt|mood(?:\s+is)?|i(?:'m|\s+am))\s+([a-z][a-z\s-]{1,24})$/i;
const LEADING_VERB_RE = /^(?:i\s+)?(?:just\s+)?(?:did|done|finished|completed|logged|spent|practiced|practised|worked on)\s+/i;

function normalizeText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
}

function parseDurationMinutes(text) {
    const match = DURATION_RE.exec(text);
    if (!match) { return { durationMin: null, matchText: "" }; }
    const amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount <= 0) { return { durationMin: null, matchText: "" }; }
    const unit = match[2].toLowerCase();
    const isHour = unit.startsWith("h");
    const mins = Math.round(isHour ? amount * 60 : amount);
    return {
        durationMin: mins > 0 ? mins : null,
        matchText: match[0],
    };
}

function matchMoodWord(phrase) {
    const lower = phrase.toLowerCase();
    for (const entry of MOOD_KEYWORDS) {
        for (const word of entry.words) {
            if (lower === word || new RegExp(`\\b${word}\\b`, "i").test(lower)) {
                return { value: entry.value, label: entry.label };
            }
        }
    }
    return null;
}

function extractMood(text) {
    const clause = MOOD_CLAUSE_RE.exec(text);
    if (clause) {
        const rawMood = normalizeText(clause[1]);
        const matched = matchMoodWord(rawMood);
        if (matched) {
            return {
                mood: matched,
                stripped: normalizeText(text.slice(0, clause.index)),
            };
        }
    }
    return { mood: null, stripped: text };
}

function scoreNameMatch(query, targetName) {
    const q = query.toLowerCase().trim();
    const name = String(targetName || "").toLowerCase().trim();
    if (!q || !name) { return 0; }
    if (q === name) { return 100; }
    if (name.includes(q)) { return 80 + Math.min(15, q.length); }
    if (q.includes(name)) { return 70 + Math.min(15, name.length); }
    const qTokens = q.split(/[^a-z0-9]+/).filter(t => t.length >= 3);
    const nTokens = new Set(name.split(/[^a-z0-9]+/).filter(t => t.length >= 3));
    let overlap = 0;
    for (const token of qTokens) {
        if (nTokens.has(token)) { overlap += 1; }
    }
    return overlap > 0 ? 40 + overlap * 10 : 0;
}

/**
 * @param {string} query
 * @param {Array<any>} list
 * @param {string} [labelKey]
 * @param {(item: any) => boolean} [skip]
 */
function findBestEntity(query, list, labelKey = "name", skip = () => false) {
    if (!query || !Array.isArray(list) || !list.length) { return null; }
    let best = null;
    let bestScore = 0;
    for (const item of list) {
        if (!item || skip(item)) { continue; }
        const score = scoreNameMatch(query, item[labelKey]);
        if (score > bestScore) {
            bestScore = score;
            best = item;
        }
    }
    return bestScore >= 50 ? best : null;
}

function detectExplicitDomain(text) {
    for (const rule of DOMAIN_PREFIX_RULES) {
        const m = rule.re.exec(text);
        if (m && m[1]) {
            return { domain: rule.domain, body: normalizeText(m[1]) };
        }
    }
    return null;
}

/**
 * Parse a spoken transcript into structured multi-domain log fields.
 * @param {string} transcript
 * @param {Array<any> | { habits?: Array<any>, tasks?: Array<any> }} [context]
 */
export function parseVoiceLogTranscript(transcript, context = []) {
    const raw = normalizeText(transcript);
    const habits = Array.isArray(context) ? context : (context?.habits || []);
    const tasks = Array.isArray(context) ? [] : (context?.tasks || []);

    if (!raw) {
        return {
            domain: "reflection",
            title: "",
            durationMin: null,
            habitQuery: "",
            matchedHabitId: null,
            matchedHabitName: null,
            matchedTaskId: null,
            matchedTaskTitle: null,
            mood: null,
            note: "",
            raw: "",
        };
    }

    const { mood, stripped: withoutMood } = extractMood(raw);
    const explicit = detectExplicitDomain(withoutMood);

    if (explicit) {
        const { durationMin } = parseDurationMinutes(explicit.body);
        return {
            domain: explicit.domain,
            title: explicit.body,
            durationMin,
            habitQuery: "",
            matchedHabitId: null,
            matchedHabitName: null,
            matchedTaskId: null,
            matchedTaskTitle: null,
            mood,
            note: explicit.body,
            raw,
        };
    }

    const { durationMin, matchText: durText } = parseDurationMinutes(withoutMood);
    let habitQuery = withoutMood;
    if (durText) {
        habitQuery = habitQuery.replace(durText, " ");
    }
    habitQuery = normalizeText(habitQuery)
        .replace(LEADING_VERB_RE, "")
        .replace(/^(?:of|on|for)\s+/i, "")
        .replace(/[,.;:]+$/g, "")
        .trim();

    const matchedHabit = findBestEntity(habitQuery, habits, "name", h => h.type === "group" || h.archived);
    const matchedTask = !matchedHabit
        ? findBestEntity(habitQuery, tasks, "title", t => t.done || t.status === "done")
        : null;

    let domain = "habit";
    if (matchedHabit || durationMin) {
        domain = "habit";
    } else if (matchedTask) {
        domain = "task";
    } else if (mood && !habitQuery) {
        domain = "mood";
    } else if (habitQuery) {
        domain = "reflection";
    } else if (mood) {
        domain = "mood";
    }

    return {
        domain,
        title: habitQuery || raw,
        durationMin,
        habitQuery,
        matchedHabitId: matchedHabit ? matchedHabit.id : null,
        matchedHabitName: matchedHabit ? matchedHabit.name : null,
        matchedTaskId: matchedTask ? matchedTask.id : null,
        matchedTaskTitle: matchedTask ? matchedTask.title : null,
        mood,
        note: raw,
        raw,
    };
}
