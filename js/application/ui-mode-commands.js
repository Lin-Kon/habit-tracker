/* ui-mode-commands.js: Application commands for switching between beginner-friendly
   "simple" screens and the full screens without altering user data. */

import { state } from "#domain/state.js";
import { withScreenMode, withUiMode } from "#domain/ui-mode.js";
import { commit } from "./commit.js";

/** Set global UI mode ("simple" | "full") and persist. */
export function setUiMode(mode) {
    state.settings = withUiMode(state.settings, mode);
    commit();
    return { ok: true, uiMode: state.settings.uiMode };
}

/** Switch one primary screen ("home" | "plan" | "discover" | "palace" | "guide") between "simple" and "full". */
export function setScreenMode(screen, mode) {
    state.settings = withScreenMode(state.settings, screen, mode);
    commit();
    return { ok: true, screen, mode };
}
