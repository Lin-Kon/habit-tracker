import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    addExperimentObservation,
    createExperiment,
    deleteExperiment,
    derivePatternObservations,
    setExperimentLearning,
} from "../js/domain/self-discovery.js";

describe("self-discovery & observations (DISC-001, DISC-002)", () => {
    it("creates experiments, logs observations, saves learnings, and removes without requiring a goal", () => {
        const created = createExperiment([], { question: "Do morning walks clear my head?", idea: "10 min outside" });
        assert.equal(created.ok, true);
        assert.equal(created.list.length, 1);

        const expId = created.experiment.id;
        const obsRes = addExperimentObservation(created.list, expId, {
            text: "Felt calmer before starting desk work",
            energy: "steady",
            date: "2026-12-20",
        });
        assert.equal(obsRes.ok, true);
        assert.equal(obsRes.list[0].observations.length, 1);

        const learned = setExperimentLearning(obsRes.list, expId, {
            learning: "Short walks help most before noon.",
            status: "completed",
        });
        assert.equal(learned.ok, true);
        assert.equal(learned.list[0].status, "completed");
        assert.ok(learned.list[0].learning.includes("before noon"));

        const afterDelete = deleteExperiment(learned.list, expId);
        assert.equal(afterDelete.length, 0);
    });

    it("derives pattern observations phrased as hypotheses with supporting records", () => {
        const res = derivePatternObservations({
            habits: [
                {
                    id: "h1",
                    name: "Sketch",
                    log: {
                        "2026-12-07": true, // Monday
                        "2026-12-14": true, // Monday
                        "2026-12-21": true, // Monday
                    },
                },
            ],
            moods: {
                "2026-12-19": 4,
                "2026-12-20": 3,
                "2026-12-21": 5,
            },
            experiments: [
                {
                    id: "e1",
                    question: "Tea vs coffee?",
                    observations: [
                        { id: "o1", text: "Steadier focus with tea", energy: "steady", date: "2026-12-20" },
                        { id: "o2", text: "Less afternoon crash", energy: "steady", date: "2026-12-21" },
                    ],
                },
            ],
        });
        assert.equal(res.observations.length, 3);
        for (const o of res.observations) {
            assert.ok(o.hypothesis.startsWith("Hypothesis:"));
            assert.ok(o.evidenceRecords.length > 0);
        }
    });

    it("supports dismissing and attaching user corrections to observations", () => {
        const res = derivePatternObservations(
            {
                moods: { "2026-12-19": 4, "2026-12-20": 3, "2026-12-21": 5 },
                habits: [{ id: "h1", name: "Walk", log: { "2026-12-07": true, "2026-12-14": true, "2026-12-21": true } }],
            },
            {
                dismissedIds: ["pat-mood-baseline"],
                corrections: { "pat-weekday-peak": "Mondays just happen to be my lighter meeting day." },
            }
        );
        assert.equal(res.dismissedCount, 1);
        assert.ok(!res.observations.some(o => o.id === "pat-mood-baseline"));
        const peak = res.observations.find(o => o.id === "pat-weekday-peak");
        assert.equal(peak.userCorrection, "Mondays just happen to be my lighter meeting day.");
    });
});
