/* evidence-seam.js: Single application-layer funnel for recording Living Garden evidence.
   Ensures idempotency, anti-spam saturation, and consistent "garden/grown" event emission
   across habits, tasks, promises, reflections, rest/rough days, and Memory Palace recalls.
   Pure Node-importable; no DOM, no storage, no infrastructure imports. */

import { state } from "#domain/state.js";
import { recordEcologyEvidence } from "#domain/garden-ecology.js";

/**
 * Record structured, deduplicated evidence into `state.garden` and emit `"garden/grown"`
 * when `ctx?.emit` is available (dispatcher commands) or silently skip on duplicates.
 */
export function applyGardenEvidence(ctx, event = {}) {
    const res = recordEcologyEvidence(state.garden, event);
    state.garden = res.garden;
    if (ctx && typeof ctx.dirty === "function") {
        ctx.dirty("garden");
    }
    if (res.applied && ctx && typeof ctx.emit === "function") {
        ctx.emit("garden/grown", res.receipt || state.garden.history[0]);
    }
    return res;
}
