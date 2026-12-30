/* garden-ecology.js: Garden feature facade re-exporting the canonical ecology kernel.
   Cross-feature callers (such as domain/intelligence/*) import from ./contracts/ecology-kernel.js. */
export {
    ECOLOGY_STAGES,
    computeCanopyVigor,
    computeEcologySnapshot,
    computePillarHarmony,
    computeRootDepth,
    getZoneEvidence,
    marginalDailyYield,
    normalizeGarden,
    recordEcologyEvidence,
    resolveBotanicalStage,
    resolveGardenSeason,
} from "./contracts/ecology-kernel.js";
