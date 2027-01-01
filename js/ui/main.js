/* main.js: entry point. Imports every module in the order the app has always loaded them, so listeners register in the same sequence. */

// 1. Core runtime, dates, state & UI primitives
import "#ui/kit/toast.js";
import "#infrastructure/local-ai.js";
import "#domain/dates.js";
import "#application/commit.js";
import "#infrastructure/store.js";
import "#domain/core.js";
import "./kit/ui-kit.js";

// 2. Domain logic, AI coaching & storage
import "#domain/today-logic.js";
import "#domain/badges.js";
import "#domain/coach.js";
import "./mentor.js";
import "#domain/holidays.js";
import "#domain/templates.js";
import "./timers.js";
import "#infrastructure/cloud-adapter.js";
import "#infrastructure/vault.js";
import "#infrastructure/sync-core.js";

// 3. Screens (views)
import "#ui/views/view-badges.js";
import "#ui/views/view-calendar.js";
import "#ui/views/view-day.js";
import "#ui/views/view-goals.js";
import "#ui/views/view-guide.js";
import "#ui/views/view-habits.js";
import "#ui/views/view-today.js";
import "#ui/views/view-home.js";
import "#ui/views/view-profile.js";
import "#ui/views/view-settings.js";
import "#ui/views/view-plan.js";

// 4. Insights, shell, actions & boot
import "./insights.js";
import "#ui/kit/nav.js";
import "./ui.js";
import "./actions.js";
import "./goals.js";
import "#ui/views/view-lock.js";
import "./app.js";


/**
 * Plugins
 */

// 5. Plugin imports & app bindings
import "qr-data-share/qr";
import { initSyncUI } from "qr-data-share";
import { initLanSync } from "qr-data-share/lan-sync";

import { onAction, onInput, onOverlayClose, render, runOverlayClosers, selectBox } from "./kit/ui-kit.js";
import * as syncCore from "#infrastructure/sync-core.js";
import * as store from "#infrastructure/store.js";
import * as vault from "#infrastructure/vault.js";
import * as localAI from "#infrastructure/local-ai.js";
import * as onDeviceAI from "#infrastructure/on-device-ai.js";
import * as peerDiscovery from "#infrastructure/peer-discovery.js";
import * as mediaStore from "#infrastructure/media-store.js";
import * as mediaArchive from "#infrastructure/media-archive.js";
import * as packLoader from "#infrastructure/pack-loader.js";
import * as adminAccess from "#infrastructure/admin-access.js";
import * as discoverApi from "#infrastructure/discover-api.js";
import * as easterEggs from "#infrastructure/easter-egg-store.js";
import { createPlatform } from "#infrastructure/platform.js";
import { createOpfsBackend } from "#infrastructure/media-pipeline.js";
import { registerServiceWorker } from "./register-sw.js";
import { orchestrateStartup } from "#application/start.js";
import { scheduleIdleMediaGc } from "#application/media-commands.js";
import { commit } from "#application/commit.js";
import { registerFeatureAction, registerFeatureSlot } from "#ui/kit/feature-slots.js";
import { knowledgeGraphCard } from "#ui/views/knowledge-graph-card.js";
import { openDiscoverTab } from "#ui/views/view-discover.js";
import { boot } from "./app.js";
import { toast } from "#ui/kit/toast.js";
import { destroy } from "./actions.js";
import { TODAY } from "#domain/time-math.js";
import { state } from "#domain/state.js";
import { normalizeVoiceSettings } from "#domain/voice-prefs.js";
import { setVoicePref } from "#application/settings-commands.js";
import { configureVoiceInput } from "#ui/kit/voice-input.js";

configureVoiceInput({
    getLang: () => normalizeVoiceSettings(state.settings?.voice, {
        settings: state.settings,
        browserLang: typeof navigator !== "undefined" ? navigator.language : "",
    }).lang,
    getEnabledLangs: () => normalizeVoiceSettings(state.settings?.voice, {
        settings: state.settings,
        browserLang: typeof navigator !== "undefined" ? navigator.language : "",
    }).enabledLangs,
    getEngine: () => normalizeVoiceSettings(state.settings?.voice, {
        settings: state.settings,
        browserLang: typeof navigator !== "undefined" ? navigator.language : "",
    }).engine,
    onLangToggle: nextLang => {
        setVoicePref("lang", nextLang);
    },
});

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

const opfsBackend = createOpfsBackend();
if (opfsBackend) {
    mediaStore.registerOpfsBackend(opfsBackend);
}
vault.onLocked(() => {
    mediaStore.revokeAllMediaUrls();
});
vault.registerMediaMigrator({
    seal: dk => mediaStore.sealAllPrivateMedia(dk),
    unseal: dk => mediaStore.unsealAllPrivateMedia(dk),
});

const mediaPort = {
    ...mediaStore,
    exportMediaArchive: opts => mediaArchive.exportMediaArchive(mediaStore, opts),
    importMediaArchive: (blob, opts) => mediaArchive.importMediaArchive(blob, mediaStore, opts),
    listCachedPackUrls: () => packLoader.listCachedPackUrls(),
    deletePack: url => packLoader.deletePack(url),
    clearAllPacks: () => packLoader.clearAllPacks(),
    loadPackCatalog: (url, opts) => packLoader.loadPackCatalog(url, opts),
    loadPackById: (id, opts) => packLoader.loadPackById(id, opts),
    loadBestPack: (category, locale, opts) => packLoader.loadBestPack(category, locale, opts),
    loadJsonPack: (manifest, opts) => packLoader.loadJsonPack(manifest, opts),
};

const aiPort = {
    ...localAI,
    detectOnDeviceCapabilities: onDeviceAI.detectOnDeviceCapabilities,
    summarizeOnDevice: onDeviceAI.summarizeOnDevice,
};

registerFeatureSlot("knowledge-graph-card", knowledgeGraphCard);
registerFeatureAction("discover:openTab", tab => openDiscoverTab(tab));

const platform = createPlatform();
orchestrateStartup({
    infra: { store, vault, sync: syncCore, ai: aiPort, peerDiscovery, media: mediaPort, admin: adminAccess, discover: discoverApi, easterEggs, platform },
    boot,
    initPlugins,
});
registerServiceWorker({ isNative: platform.isNative });
scheduleIdleMediaGc();