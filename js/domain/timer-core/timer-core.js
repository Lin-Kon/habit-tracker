/**
 * Public barrel export for the zero-dependency incubating @lin-kon/timer core.
 */

export {
    createCustomTarget,
    normalizeTarget,
    targetKey,
    formatTargetLabel,
} from "./timer-target.js";

export {
    DEFAULT_IV_RETENTION_DAYS,
    intervalKey,
    createInterval,
    pruneIntervals,
    computeOverlap,
} from "./timer-overlap.js";

export {
    DEFAULT_AUTOPAUSE_GRACE_MS,
    DEFAULT_ADJ_WINDOW_MS,
    DEFAULT_ADJ_CAP_MIN,
    DEFAULT_LONGRUN_MS,
    defaultPomoConfig,
    createTimerSnapshot,
    mergeBackgrounds,
    formatMmSs,
    createTimerEngine,
} from "./timer-engine.js";
