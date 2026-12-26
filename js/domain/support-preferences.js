/* support-preferences.js: Correctable local support-preference model (COACH-003).
   Learns tentative, user-inspectable support preferences from stated choices, optional
   calibration questions, explicit corrections, and response feedback — never assigning
   fixed personality types. Pure, browser-free domain module. */

export const SUPPORT_AXES = [
    {
        id: "directness",
        label: "Feedback directness",
        lowLabel: "Gentle",
        midLabel: "Balanced",
        highLabel: "Direct",
        lowChoice: "gentle",
        midChoice: "balanced",
        highChoice: "direct",
    },
    {
        id: "structure",
        label: "Guidance structure",
        lowLabel: "Open-ended",
        midLabel: "Balanced",
        highLabel: "Step-by-step",
        lowChoice: "open_ended",
        midChoice: "balanced",
        highChoice: "step_by_step",
    },
    {
        id: "pace",
        label: "Suggested pace",
        lowLabel: "Light",
        midLabel: "Steady",
        highLabel: "Ambitious",
        lowChoice: "light",
        midChoice: "steady",
        highChoice: "ambitious",
    },
    {
        id: "checkinStyle",
        label: "Check-in depth",
        lowLabel: "Minimal",
        midLabel: "Balanced",
        highLabel: "Reflective",
        lowChoice: "minimal",
        midChoice: "balanced",
        highChoice: "reflective",
    },
];

export const CALIBRATION_QUESTIONS = [
    {
        id: "cal-directness",
        axis: "directness",
        prompt: "When you miss a habit, what usually helps most?",
        options: [
            { label: "Gentle reassurance", choice: "gentle", delta: -0.6 },
            { label: "Neutral reset", choice: "balanced", delta: 0 },
            { label: "Direct accountability", choice: "direct", delta: 0.6 },
        ],
    },
    {
        id: "cal-structure",
        axis: "structure",
        prompt: "How should suggestions be laid out?",
        options: [
            { label: "Open options", choice: "open_ended", delta: -0.6 },
            { label: "Mix of both", choice: "balanced", delta: 0 },
            { label: "Clear step-by-step", choice: "step_by_step", delta: 0.6 },
        ],
    },
    {
        id: "cal-pace",
        axis: "pace",
        prompt: "What pace feels most sustainable right now?",
        options: [
            { label: "Light & tiny", choice: "light", delta: -0.6 },
            { label: "Steady", choice: "steady", delta: 0 },
            { label: "Stretch slightly", choice: "ambitious", delta: 0.6 },
        ],
    },
    {
        id: "cal-checkin",
        axis: "checkinStyle",
        prompt: "How much reflection do you want during check-ins?",
        options: [
            { label: "Quick tap only", choice: "minimal", delta: -0.6 },
            { label: "Occasional note", choice: "balanced", delta: 0 },
            { label: "Deeper reflection", choice: "reflective", delta: 0.6 },
        ],
    },
];

const AXIS_BY_ID = Object.fromEntries(SUPPORT_AXES.map(a => [a.id, a]));

function clampScore(v) {
    return Number(Math.max(-1, Math.min(1, Number(v) || 0)).toFixed(2));
}

function defaultAxisState() {
    return { score: 0, evidenceCount: 0, confirmedByUser: false, lastSource: "default" };
}

export function normalizeSupportModel(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const rawAxes = src.axes && typeof src.axes === "object" ? src.axes : {};
    const axes = {};
    for (const axis of SUPPORT_AXES) {
        const a = rawAxes[axis.id];
        axes[axis.id] = a && typeof a === "object"
            ? {
                score: clampScore(a.score),
                evidenceCount: Math.max(0, Math.round(Number(a.evidenceCount) || 0)),
                confirmedByUser: Boolean(a.confirmedByUser),
                lastSource: String(a.lastSource || "default"),
            }
            : defaultAxisState();
    }
    const calibrationAnswers = src.calibrationAnswers && typeof src.calibrationAnswers === "object"
        ? { ...src.calibrationAnswers }
        : {};
    const recentFeedback = Array.isArray(src.recentFeedback)
        ? src.recentFeedback.slice(-12)
        : [];
    return { axes, calibrationAnswers, recentFeedback };
}

export function resetSupportModel() {
    return normalizeSupportModel({});
}

/** @param {any} rawModel @param {{ axis?: string, delta?: number, source?: string, note?: string }} [opts] */
export function applySupportFeedback(rawModel, { axis, delta = 0, source = "feedback", note = "" } = {}) {
    const model = normalizeSupportModel(rawModel);
    if (!AXIS_BY_ID[axis]) { return model; }
    const cur = model.axes[axis];
    const weight = source === "calibration" ? 0.5 : 0.35;
    const nextScore = source === "calibration" && Number(delta) === 0
        ? 0
        : clampScore(cur.score + (Number(delta) || 0) * weight);

    model.axes[axis] = {
        score: nextScore,
        evidenceCount: cur.evidenceCount + 1,
        confirmedByUser: source === "correction" ? true : cur.confirmedByUser,
        lastSource: source,
    };
    model.recentFeedback.push({
        axis,
        delta: Number(delta) || 0,
        source,
        note: String(note || "").trim().slice(0, 80),
        at: new Date().toISOString(),
    });
    if (model.recentFeedback.length > 12) {
        model.recentFeedback = model.recentFeedback.slice(-12);
    }
    return model;
}

export function overrideSupportAxis(rawModel, axis, choice) {
    const model = normalizeSupportModel(rawModel);
    const meta = AXIS_BY_ID[axis];
    if (!meta) { return model; }
    let score;
    if (choice === meta.lowChoice) { score = -0.8; }
    else if (choice === meta.highChoice) { score = 0.8; }
    else if (choice === meta.midChoice) { score = 0; }
    else { return model; }

    model.axes[axis] = {
        score,
        evidenceCount: model.axes[axis].evidenceCount + 1,
        confirmedByUser: true,
        lastSource: "user_correction",
    };
    return model;
}

export function summarizeSupportHypotheses(rawModel) {
    const model = normalizeSupportModel(rawModel);
    const hypotheses = SUPPORT_AXES.map(meta => {
        const st = model.axes[meta.id];
        const choice = st.score <= -0.3 ? meta.lowChoice : st.score >= 0.3 ? meta.highChoice : meta.midChoice;
        const leaningLabel = st.score <= -0.3 ? meta.lowLabel : st.score >= 0.3 ? meta.highLabel : meta.midLabel;
        const confidence = st.confirmedByUser
            ? "Confirmed by you"
            : st.evidenceCount >= 3
                ? "Emerging"
                : st.evidenceCount >= 1
                    ? "Tentative"
                    : "Neutral default";
        return {
            id: meta.id,
            label: meta.label,
            choice,
            leaningLabel,
            score: st.score,
            evidenceCount: st.evidenceCount,
            confirmedByUser: st.confirmedByUser,
            confidence,
            lastSource: st.lastSource,
            meta,
        };
    });

    const active = hypotheses.filter(h => h.evidenceCount > 0 || h.confirmedByUser);
    const promptHint = active.length
        ? `Tentative user-correctable support preferences (never personality types): ${active.map(h => `${h.label}=${h.leaningLabel} [${h.confidence}]`).join(", ")}.`
        : "No strong support-preference hypotheses yet; keep framing balanced and easy to correct.";

    return {
        hypotheses,
        calibrationCount: Object.keys(model.calibrationAnswers).length,
        totalCalibrationQuestions: CALIBRATION_QUESTIONS.length,
        promptHint,
        model,
    };
}
