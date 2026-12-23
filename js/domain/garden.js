/* Persistent visual care state for the user's living garden. */
export const DEFAULT_GARDEN = { species: "oak", stage: 0, water: 0, sunlight: 0, nutrients: 0, roots: 0, lastReason: "A seed waiting for care", history: [], lastCareAt: null };

export function recordGardenCare(garden = DEFAULT_GARDEN, kind = "water", amount = 1, reason = "") {
    const next = { ...DEFAULT_GARDEN, ...garden, history: Array.isArray(garden.history) ? [...garden.history] : [] };
    const key = { water: "water", sunlight: "sunlight", nutrients: "nutrients", roots: "roots" }[kind] || "water";
    next[key] = Math.max(0, Number(next[key] || 0) + Math.max(1, Number(amount) || 1));
    next.stage = Math.floor((next.water + next.sunlight + next.nutrients + next.roots) / 5);
    next.lastReason = reason || `Garden received ${key}`;
    next.lastCareAt = new Date().toISOString();
    next.history.unshift({ kind: key, amount: Math.max(1, Number(amount) || 1), reason: next.lastReason, at: new Date().toISOString() });
    next.history = next.history.slice(0, 30);
    return next;
}

export const gardenStageLabel = stage => stage < 1 ? "Seed" : stage < 3 ? "Sprout" : stage < 8 ? "Sapling" : stage < 15 ? "Young tree" : "Established tree";

export const PET_PROFILES = {
    cat: {
        name: "Tom",
        emoji: "😾",
        intro: "Tom is plotting against the curtains.",
        care: {
            feed: [
                "Tom accepts the treat as a tribute.",
                "Tom purrs once, strictly on schedule.",
                "Tom inspects the bowl, approves, and pretends not to care.",
                "Crunchy consensus reached—Tom offers a regal slow blink.",
                "Tom finishes every crumb and immediately acts like he wasn't hungry.",
            ],
            play: [
                "Tom leaps after a dust mote with fierce dignity.",
                "Tom bats the ribbon once and declares victory.",
                "Tom zooms across the room for six chaotic seconds.",
                "Tom stalks an imaginary mouse behind the chair leg.",
                "A mighty pounce, followed by a very dignified groom.",
            ],
            rest: [
                "Tom curls into a tight cinnamon roll.",
                "Tom claims the warmest patch of sunlight.",
                "Tom blinks slowly—translation: you are safe here.",
                "Tucked paws, steady purr—official nap hours are underway.",
                "Tom melts onto the cushion like a sleepy loaf.",
            ],
            pet: [
                "Tom leans into your hand with a quiet rumble.",
                "Ears twitch, eyes half-closed—peak contentment.",
                "Tom grants you exactly three gentle chin scratches.",
                "A soft head-bonk against your wrist—high praise.",
                "Tom's whiskers relax forward as the purr engine starts.",
            ],
        },
    },
    dog: {
        name: "Biscuit",
        emoji: "🐶",
        intro: "Biscuit demands a walk, or perhaps a biscuit.",
        care: {
            feed: [
                "Biscuit wags so hard the whole room hears it.",
                "Crunchy approval! Biscuit offers a polite paw.",
                "Biscuit checks the bowl twice, just in case.",
                "Happy tippy-taps accompany every single bite.",
                "Biscuit gives a grateful boop and licks his chops.",
            ],
            play: [
                "Biscuit brings you a slightly soggy favorite toy.",
                "Zoomies initiated! Biscuit grins at full speed.",
                "Biscuit does a happy spin and waits for the throw.",
                "Play-bow deployed! Biscuit's tail is a blur.",
                "Biscuit bounces twice and drops the ball right at your feet.",
            ],
            rest: [
                "Biscuit flops beside you with a contented sigh.",
                "Biscuit tucks his nose under his paw to nap.",
                "Soft ears, quiet breathing—Biscuit is right here.",
                "Biscuit stretches all four paws out and settles in.",
                "Warm, heavy head resting nearby—no rush at all.",
            ],
            pet: [
                "Biscuit melts into a happy belly-rub puddle.",
                "Tail thumping softly—best moment of the day.",
                "Biscuit leans his whole weight against your knee.",
                "One floppy ear leans right into your palm.",
                "Biscuit thumps one back leg in pure appreciation.",
            ],
        },
    },
    snake: {
        name: "Noodle",
        emoji: "🐍",
        intro: "Noodle is judging your posture silently.",
        care: {
            feed: [
                "Noodle approves with a dignified tongue-flick.",
                "Snack accepted. Noodle retires to digest in peace.",
                "Noodle seems marginally less skeptical of your posture.",
                "A polite blelele—the offering meets Noodle's standards.",
                "Noodle coils contentedly after a well-timed meal.",
            ],
            play: [
                "Noodle weaves a graceful figure-eight around your wrist.",
                "Noodle explores the warm mug like a tiny expedition.",
                "Noodle coils into a neat spiral and observes you back.",
                "Noodle periscopes up to inspect your desk from a new angle.",
                "A slow, curious slither through your fingers.",
            ],
            rest: [
                "Noodle becomes a very calm bracelet.",
                "Noodle dozes in a warm cozy corner.",
                "Absolute stillness. A masterclass in unbothered rest.",
                "Noodle tucks his snout neatly beneath a warm loop.",
                "Quiet, steady breathing—Noodle is completely at ease.",
            ],
            pet: [
                "A gentle stroke down smooth scales—surprisingly cozy.",
                "Noodle rests a tiny chin on your thumb.",
                "Calm, warm, and quietly approving.",
                "Noodle relaxes every coil into your warm palm.",
                "Soft, unhurried company—no words required.",
            ],
        },
    },
    bird: {
        name: "Peep",
        emoji: "🐦",
        intro: "Peep has announced the important news: chirp.",
        care: {
            feed: [
                "Peep does a triumphant seed dance.",
                "Tiny crunches, maximum enthusiasm!",
                "Peep whistles a grateful two-note tune.",
                "Peep picks out the best seed first with surgical precision.",
                "Happy beak-clicks! Peep approves of the menu.",
            ],
            play: [
                "Peep hops in a rhythm you almost recognize.",
                "Peep announces a dramatic flutter from shelf to lamp.",
                "Peep tilts his head and chirps right back at you.",
                "Peep does a tiny hop-turn and fluffs his tail feathers.",
                "A cheerful three-note concert just for you.",
            ],
            rest: [
                "Peep fluffs into a tiny round cloud.",
                "One foot tucked, soft eyes closed—nap mode active.",
                "Peep hums a quiet bedtime peep.",
                "Beak tucked into warm feathers—do not disturb.",
                "Peep settles onto the perch like a cozy puffball.",
            ],
            pet: [
                "Peep puffs up happily for a tiny head scritch.",
                "Soft feathers, happy little chirp.",
                "Peep tucks closer and closes one eye.",
                "Peep leans his cheek right into your fingertip.",
                "A gentle preen in return—you are part of the flock.",
            ],
        },
    },
};

const PROACTIVE_PET_LINES = {
    cat: [
        { mood: "resting", line: "Tom spotted you from the windowsill and flicked his tail in greeting." },
        { mood: "playful", line: "Tom just batted a stray paperclip under your desk—available for a quick break?" },
        { mood: "content", line: "Tom is loafing nearby, keeping watch over your workspace." },
    ],
    dog: [
        { mood: "playful", line: "Biscuit trotted over with his ears perked—ready whenever you want a breather!" },
        { mood: "resting", line: "Biscuit rested his chin on his paws by your feet, just happy you're here." },
        { mood: "content", line: "Biscuit gave a soft tail thump to check in on you." },
    ],
    snake: [
        { mood: "resting", line: "Noodle uncoiled slightly from his warm spot to say hello." },
        { mood: "playful", line: "Noodle periscoped up to see what you're working on today." },
        { mood: "content", line: "Noodle is calmly supervising your posture—no rush, take your time." },
    ],
    bird: [
        { mood: "playful", line: "Peep hopped to the front of his perch with a bright hello chirp!" },
        { mood: "resting", line: "Peep fluffed his feathers and offered a soft, reassuring peep." },
        { mood: "content", line: "Peep tilted his head and whistled a tiny check-in tune." },
    ],
};

export function proactivePetMessage(garden = DEFAULT_GARDEN, now = new Date().toISOString()) {
    const base = { ...DEFAULT_GARDEN, ...garden };
    const type = PET_PROFILES[base.pet?.type] ? base.pet.type : "cat";
    const current = getPetState(base, type);
    const pool = PROACTIVE_PET_LINES[type] || PROACTIVE_PET_LINES.cat;
    const idx = Math.abs(current.history.length + current.careCount) % pool.length;
    const pick = pool[idx];
    const entry = {
        action: "proactive",
        mood: pick.mood,
        userLine: "", // Pet initiates—no user bubble above it
        line: pick.line,
        at: now,
    };
    const history = [entry, ...current.history].slice(0, 8);
    const nextPet = {
        ...current,
        mood: pick.mood,
        line: pick.line,
        history,
    };
    const memories = base.petMemories && typeof base.petMemories === "object" ? { ...base.petMemories } : {};
    memories[type] = nextPet;
    return {
        ok: true,
        pet: nextPet,
        entry,
        garden: {
            ...base,
            pet: nextPet,
            petMemories: memories,
        },
    };
}

export function petBondLabel(careCount = 0) {
    const n = Math.max(0, Number(careCount) || 0);
    if (n >= 15) { return "Old friend"; }
    if (n >= 6) { return "Comfortable company"; }
    if (n >= 2) { return "Warming up"; }
    return "Just met";
}

export function describePetCare(type = "cat", action = "rest", careCount = 1) {
    const profile = PET_PROFILES[type] || PET_PROFILES.cat;
    const pool = profile.care[action] || profile.care.rest;
    const line = pool[Math.abs(Math.floor(careCount - 1)) % pool.length];
    const mood = action === "feed" ? "content" : action === "play" ? "playful" : action === "pet" ? "petting" : "sleeping";
    return { name: profile.name, emoji: profile.emoji, mood, line, bond: petBondLabel(careCount) };
}

export function getPetState(garden = DEFAULT_GARDEN, type) {
    const targetType = PET_PROFILES[type] ? type : (PET_PROFILES[garden?.pet?.type] ? garden.pet.type : "cat");
    const profile = PET_PROFILES[targetType];
    const memories = garden?.petMemories && typeof garden.petMemories === "object" ? garden.petMemories : {};
    const saved = memories[targetType];
    if (saved) {
        const careCount = Math.max(0, Number(saved.careCount || 0));
        return {
            type: targetType,
            name: profile.name,
            emoji: profile.emoji,
            mood: saved.mood || "resting",
            line: saved.line || profile.intro,
            careCount,
            bond: petBondLabel(careCount),
            lastCareAt: saved.lastCareAt || null,
            history: Array.isArray(saved.history) ? [...saved.history] : [],
        };
    }
    if (garden?.pet?.type === targetType) {
        const careCount = Math.max(0, Number(garden.pet.careCount || 0));
        return {
            type: targetType,
            name: profile.name,
            emoji: profile.emoji,
            mood: garden.pet.mood || "resting",
            line: garden.pet.line || profile.intro,
            careCount,
            bond: petBondLabel(careCount),
            lastCareAt: garden.pet.lastCareAt || null,
            history: Array.isArray(garden.pet.history) ? [...garden.pet.history] : [],
        };
    }
    return {
        type: targetType,
        name: profile.name,
        emoji: profile.emoji,
        mood: "resting",
        line: profile.intro,
        careCount: 0,
        bond: petBondLabel(0),
        lastCareAt: null,
        history: [],
    };
}

export function selectPet(garden = DEFAULT_GARDEN, type) {
    if (!PET_PROFILES[type]) { return { ok: false, error: "Unknown pet type." }; }
    const base = { ...DEFAULT_GARDEN, ...garden };
    const memories = base.petMemories && typeof base.petMemories === "object" ? { ...base.petMemories } : {};
    const currentType = PET_PROFILES[base.pet?.type] ? base.pet.type : null;
    if (currentType && !memories[currentType]) {
        memories[currentType] = getPetState(base, currentType);
    }
    const nextPet = getPetState({ ...base, petMemories: memories }, type);
    memories[type] = nextPet;
    return {
        ok: true,
        pet: nextPet,
        garden: {
            ...base,
            pet: nextPet,
            petMemories: memories,
            petBondPoints: Math.max(0, Number(base.petBondPoints || 0)),
        },
    };
}

const USER_CARE_LINES = {
    pet: [
        "Initiated mandatory chin-scratch protocol 🤍",
        "Deployed gentle head pats 🤍",
        "Offered premium behind-the-ear scritches 🤍",
    ],
    feed: [
        "Slid a crunchy bribe across the floor 🍪",
        "Delivered emergency snack rations 🍪",
        "Presented a gourmet treat offering 🍪",
    ],
    play: [
        "Wiggled the feather wand at maximum speed 🎾",
        "Launched the sacred squeaky toy 🎾",
        "Started an impromptu zoomie session 🎾",
    ],
    rest: [
        "Tucked in a warm blanket corner 💤",
        "Activated official nap-time quiet hours 💤",
        "Dimmed the lights for cozy loafing 💤",
    ],
};

export function careForPet(garden = DEFAULT_GARDEN, action = "rest", now = new Date().toISOString(), customUserLine = "") {
    const cleanAction = ["feed", "play", "rest", "pet"].includes(action) ? action : "rest";
    const base = { ...DEFAULT_GARDEN, ...garden };
    const type = PET_PROFILES[base.pet?.type] ? base.pet.type : "cat";
    const current = getPetState(base, type);
    const careCount = current.careCount + 1;
    const info = describePetCare(type, cleanAction, careCount);
    const userPool = USER_CARE_LINES[cleanAction] || USER_CARE_LINES.pet;
    const userLine = String(customUserLine || "").trim() || userPool[Math.abs(Math.floor(careCount - 1)) % userPool.length];
    const history = [{ action: cleanAction, mood: info.mood, userLine, line: info.line, at: now }, ...current.history].slice(0, 8);
    const nextPet = {
        ...current,
        type,
        name: info.name,
        emoji: info.emoji,
        mood: info.mood,
        line: info.line,
        bond: info.bond,
        careCount,
        lastCareAt: now,
        history,
    };
    const memories = base.petMemories && typeof base.petMemories === "object" ? { ...base.petMemories } : {};
    memories[type] = nextPet;
    const prevPoints = Math.max(0, Number(base.petBondPoints || 0));
    const petBondPoints = prevPoints + 1;
    return {
        ok: true,
        pet: nextPet,
        garden: {
            ...base,
            pet: nextPet,
            petMemories: memories,
            petBondPoints,
        },
    };
}

export function gardenProgress(garden = DEFAULT_GARDEN) {
    const water = Math.max(0, Number(garden?.water || 0));
    const sunlight = Math.max(0, Number(garden?.sunlight || 0));
    const nutrients = Math.max(0, Number(garden?.nutrients || 0));
    const roots = Math.max(0, Number(garden?.roots || 0));
    const totalCare = water + sunlight + nutrients + roots;
    const stage = Math.floor(totalCare / 5);
    const progressIntoStage = totalCare % 5;
    const pct = Math.min(100, Math.round((progressIntoStage / 5) * 100));
    const rootsNote = roots >= 5
        ? "Deep roots: sustained recovery, reflection, and returning."
        : roots >= 1
            ? "Roots are taking hold through rest and reflection."
            : "Roots grow slowly from recovery, reflection, and returning.";
    return {
        water, sunlight, nutrients, roots,
        totalCare,
        stage,
        progressIntoStage,
        careToNext: 5 - progressIntoStage,
        pct,
        label: gardenStageLabel(stage),
        rootsNote,
    };
}

export function gardenSeason(garden = DEFAULT_GARDEN, nowMs = Date.now()) {
    const last = garden?.lastCareAt ? Date.parse(garden.lastCareAt) : NaN;
    if (!Number.isFinite(last)) {
        return { key: "resting", label: "Resting season", description: "Waiting quietly whenever you are ready." };
    }
    const days = Math.max(0, (nowMs - last) / 86400000);
    if (days >= 7) {
        return { key: "resting", label: "Resting season", description: "Quietly holding everything you grew." };
    }
    return { key: "growing", label: "Growing season", description: "Recently tended with your care." };
}
