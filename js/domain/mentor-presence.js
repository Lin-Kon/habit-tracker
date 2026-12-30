/* mentor-presence.js: Gradual mentor visual presence growth tied to bond (MENTOR-008).
   Evolves mentor-specific visual cues from a seed-like starting presence across 5 gentle,
   non-shaming stages. Users can pause or reset the visual expression without erasing bond
   data. Uses semantic stage identifiers only — no raw color literals. Pure domain module. */

export const PRESENCE_STAGES = [
    { id: "seed", level: 1, minCloseness: 1, label: "Seed", description: "A quiet seed-like presence, just beginning to take shape." },
    { id: "sprout", level: 2, minCloseness: 3, label: "Sprout", description: "First shoots emerging from steady, early check-ins." },
    { id: "rooted", level: 3, minCloseness: 5, label: "Rooted", description: "Grounded and calm, shaped by repeated shared moments." },
    { id: "blooming", level: 4, minCloseness: 7, label: "Blooming", description: "Expressive and attentive, reflecting sustained trust." },
    { id: "canopy", level: 5, minCloseness: 9, label: "Canopy", description: "An enduring, spacious presence built over time." },
];

export const PRESENCE_STAGE_IDS = PRESENCE_STAGES.map(s => s.id);

export const MENTOR_VISUAL_MOTIFS = {
    companion: {
        name: "Cooperative Companion",
        glyphs: { seed: "🌱", sprout: "🌿", rooted: "🪴", blooming: "🌻", canopy: "🌳" },
        details: {
            seed: "Small green dot waiting quietly beside your log.",
            sprout: "Two leaves opening toward your daily rhythm.",
            rooted: "Potted steady plant grounding your space.",
            blooming: "Open sunlit bloom reflecting consistent care.",
            canopy: "Wide oak canopy sheltering the pace you built.",
        },
    },
    kael: {
        name: "Kael",
        glyphs: { seed: "✦", sprout: " sparks", rooted: "🔥", blooming: "⚔️", canopy: "🏔️" },
        details: {
            seed: "A faint ember resting on stone.",
            sprout: "A steady spark catching kindling.",
            rooted: "A controlled hearth flame.",
            blooming: "Forged resolve shaped by repetition.",
            canopy: "A quiet ridge line built one climb at a time.",
        },
    },
    aris: {
        name: "Dr. Aris Vane",
        glyphs: { seed: "◌", sprout: "◎", rooted: "🧭", blooming: "🔬", canopy: "🧠" },
        details: {
            seed: "An open circle awaiting baseline observations.",
            sprout: "Concentric rings forming a clear pattern.",
            rooted: "A calibrated compass guiding small tests.",
            blooming: "Fine-grained insight connecting cues and outcomes.",
            canopy: "A clear mental map held effortlessly in view.",
        },
    },
    lila: {
        name: "Lila",
        glyphs: { seed: "·", sprout: "🌙", rooted: "🕯️", blooming: "🪷", canopy: "🌌" },
        details: {
            seed: "A soft point of quiet in the corner.",
            sprout: "A slender crescent watching over gentle starts.",
            rooted: "A warm lantern steady through rough evenings.",
            blooming: "A calm lotus resting on still water.",
            canopy: "An open night sky with room to breathe.",
        },
    },
    silas: {
        name: "Silas",
        glyphs: { seed: "▪", sprout: "🪨", rooted: "🪵", blooming: "🧱", canopy: "🏛️" },
        details: {
            seed: "One small level stone placed on the ground.",
            sprout: "A smooth river rock weighed by hand.",
            rooted: "Seasoned timber cut true to measure.",
            blooming: "Evenly laid brickwork holding steady weight.",
            canopy: "A quiet structure built to outlast hurry.",
        },
    },
};

// Fix Kael sprout glyph cleanly to a single crisp symbol.
MENTOR_VISUAL_MOTIFS.kael.glyphs.sprout = "✨";

export function stageForCloseness(closeness) {
    const val = Math.min(10, Math.max(1, Number(closeness) || 1));
    let matched = PRESENCE_STAGES[0];
    for (const s of PRESENCE_STAGES) {
        if (val >= s.minCloseness) { matched = s; }
    }
    return matched;
}

export function normalizePresenceState(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const pausedAtStage = PRESENCE_STAGE_IDS.includes(src.pausedAtStage) ? src.pausedAtStage : null;
    const resetOffset = Math.max(0, Math.min(9, Number(src.resetOffset) || 0));
    return {
        paused: Boolean(src.paused),
        pausedAtStage,
        resetOffset,
    };
}

export function evaluateMentorPresence(mentorId, closeness, rawPresenceState, options = {}) {
    const bondCloseness = Math.min(10, Math.max(1, Number(closeness) || 1));
    const bondStage = stageForCloseness(bondCloseness);
    const prefs = normalizePresenceState(rawPresenceState);
    const motifSet = MENTOR_VISUAL_MOTIFS[mentorId] || MENTOR_VISUAL_MOTIFS.companion;

    let displayStage = bondStage;
    if (prefs.paused && prefs.pausedAtStage) {
        displayStage = PRESENCE_STAGES.find(s => s.id === prefs.pausedAtStage) || bondStage;
    } else if (prefs.resetOffset > 0) {
        const effectiveCloseness = Math.max(1, bondCloseness - prefs.resetOffset);
        displayStage = stageForCloseness(effectiveCloseness);
    }

    const glyph = motifSet.glyphs[displayStage.id] || "🌱";
    const detail = motifSet.details[displayStage.id] || displayStage.description;
    const progressPct = Math.round(((bondCloseness - 1) / 9) * 100);
    const seasonKey = String(options?.seasonKey || "").trim();
    const regime = String(options?.regime || "").trim();
    const gardenResonance = regime === "burnout_risk" || seasonKey === "solstice_rest"
        ? "Quiet stillness — mirroring your garden's rest season."
        : seasonKey === "spring"
            ? "Fresh energy returning alongside your garden's new shoots."
            : Number(options?.gardenStage) >= 4
                ? "Steady companionship beside an established living tree."
                : "";

    return {
        mentorId: MENTOR_VISUAL_MOTIFS[mentorId] ? mentorId : "companion",
        mentorName: motifSet.name,
        bondCloseness,
        bondStage,
        displayStage,
        glyph,
        detail,
        gardenResonance,
        progressPct,
        paused: prefs.paused,
        hasReset: prefs.resetOffset > 0,
        resetOffset: prefs.resetOffset,
        ariaLabel: `${motifSet.name} visual presence: ${displayStage.label} stage (bond ${bondCloseness.toFixed(1)} of 10)`,
    };
}
