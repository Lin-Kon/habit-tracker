/* main.js: entry point. Imports every module in the order the app has always loaded them, so listeners register in the same sequence. */

// 1. Core runtime, dates, state & UI primitives
import "./toast.js";
import "./local-ai.js";
import "./dates.js";
import "./commit.js";
import "./store.js";
import "./core.js";
import "./ui-kit.js";

// 2. Domain logic, AI coaching & storage
import "./today-logic.js";
import "./badges.js";
import "./coach.js";
import "./mentor.js";
import "./coach-chat.js";
import "./holidays.js";
import "./sample.js";
import "./templates.js";
import "./timers.js";
import "./vault.js";
import "./sync-core.js";

// 3. Screens (views)
import "./view-badges.js";
import "./view-calendar.js";
import "./view-day.js";
import "./view-goals.js";
import "./view-guide.js";
import "./view-habits.js";
import "./view-today.js";
import "./view-home.js";
import "./view-profile.js";
import "./view-settings.js";
import "./view-reports.js";
import "./view-plan.js";

// 4. Insights, shell, actions & boot
import "./insights.js";
import "./nav.js";
import "./ui.js";
import "./actions.js";
import "./goals.js";
import "./view-lock.js";
import "./app.js";


/**
 * Plugins
 */

// 5. Plugin imports & app bindings
import "qr-data-share/qr";
import { initSyncUI } from "qr-data-share";
import { initLanSync } from "qr-data-share/lan-sync";

import { onAction, onInput, onOverlayClose, render, runOverlayClosers, selectBox } from "./ui-kit.js";
import * as syncCore from "./sync-core.js";
import { commit } from "./commit.js";
import { toast } from "./toast.js";
import { destroy } from "./actions.js";
import { TODAY } from "./core.js";
import { state } from "./state.js";

function initPlugins() {
initSyncUI({
    core: syncCore,
    commit,
    toast,
    destroy,
    today: TODAY,
    setAvatarImg: (img) => { state.settings.avatarImg = img; },
    clearAvatarImg: () => { delete state.settings.avatarImg; },
    onAction,
    onInput,
    render,
    runOverlayClosers,
    selectBox,
});
initLanSync({
    core: syncCore,
    toast,
    onAction,
    onOverlayClose,
});
}
initPlugins();