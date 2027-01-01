/* ports.js: application-layer dependency-injection ports for infrastructure adapters.
 * Keeps application and UI modules decoupled from concrete #infrastructure/* modules.
 * Wired once at startup in js/ui/main.js via registerInfra(). */

let _store = {
    KEY: "habit-tracker-v1",
    kvGet: async () => null,
    kvPut: async () => { },
    askPersistent: () => { },
    flushStore: async () => { },
    getStoreRev: () => 0,
    hasPendingWrites: () => false,
    idbReadChangedSlices: async () => ({ rev: 0, slices: {} }),
    loadStored: async () => null,
    onExternalStoreWrite: () => () => { },
    onStoreConflict: () => () => { },
    persistState: () => { },
    getStoreMode: () => "idb",
    getStoreErr: () => "",
    getStoreStatus: () => ({ storeMode: "idb", storeErr: "" }),
    storeErr: "",
    storeMode: "idb",
};

/** @type {any} */
let _vault = {
    armIdle: () => { },
    fieldGet: (obj, field) => (obj && typeof obj[field] === "string" ? obj[field] : ""),
    fieldLocked: () => false,
    fieldSet: async (obj, field, _key, value) => {
        if (!obj || typeof obj !== "object") { return false; }
        obj[field] = value === null || value === undefined ? "" : String(value);
        return true;
    },
    fmtRec: s => String(s || ""),
    friendMsgKey: m => `fmsg|${m?.id || ""}|text`,
    getVaultDecryptErrors: () => 0,
    getVaultKey: () => null,
    idleMins: () => 0,
    isVaultUnlocked: () => false,
    kbNoteKey: k => `kb|${k?.id || ""}|notes`,
    moodNoteKey: m => `mood|${m?.date || ""}|note`,
    noteGet: () => "",
    noteLocked: () => false,
    noteSet: () => { },
    onLocked: () => { },
    periodReflFieldKey: (r, f) => `prefl|${r?.id || ""}|${f}`,
    reflGet: () => "",
    reflSet: () => { },
    rehydratePlain: async () => ({ ok: false, locked: false, decryptErrors: 0 }),
    vaultClearPlain: () => { },
    vaultLock: () => { },
    vaultLocked: () => false,
    vaultNewRecovery: async () => "",
    vaultOff: async () => { },
    vaultOffAsync: async () => ({ ok: false, media: null }),
    vaultOn: () => false,
    vaultRekey: async () => { },
    vaultSetup: async () => { },
    vaultUnlock: async () => false,
    vaultUnlockRecovery: async () => false,
};

let _sync = {
    SYNC: {},
    DEVICE: {},
    HEX: {},
    deviceGuess: () => "",
    deviceList: () => [],
    ensureAccount: () => { },
};

let _ai = {
    checkLocalAI: async () => ({ ok: false }),
    describeModel: () => "",
    generateSubtasks: async () => [],
    getAIApiKey: () => "",
    getAIBaseUrl: () => "",
    getAIMode: () => "off",
    getAISettings: () => ({}),
    getAvailableModels: async () => [],
    getSelectedModel: () => "",
    getShowModelInChat: () => false,
    hasProxyUrl: () => false,
    parseHabitPrompt: async () => null,
    setAIApiKey: () => { },
    setAIBaseUrl: () => { },
    setAIMode: () => { },
    setSelectedModel: () => { },
    setShowModelInChat: () => { },
    streamCoachChat: async () => { },
    updateAISettings: () => { },
    detectOnDeviceCapabilities: () => ({
        summarizer: false,
        languageModel: false,
        webgpu: false,
        hasCustom: false,
        any: false,
        provider: "none",
    }),
    summarizeOnDevice: async () => ({
        ok: false,
        text: "",
        source: "none",
        error: "On-device summarization is unavailable in this browser.",
    }),
};

let _peerDiscovery = {
    buildAnonymousToken: async () => "",
    discoverPeers: async () => [],
    isPeerOptedIn: () => false,
    setPeerOptIn: () => { },
};

/** @type {any} */
let _media = {
    acquireMediaUrl: async () => null,
    deleteMedia: async () => { },
    estimateMediaQuota: async () => ({ usage: 0, quota: 0 }),
    getMediaBlob: async () => null,
    getMediaMeta: async () => null,
    getRawMediaBlob: async () => null,
    listAllMediaMeta: async () => [],
    listMediaByOwner: async () => [],
    putMedia: async () => null,
    putRawEncryptedMedia: async () => null,
    releaseMediaOwner: async () => ({ deleted: false, remainingOwners: 0 }),
    releaseMediaUrl: () => { },
    revokeAllMediaUrls: () => { },
    sealAllPrivateMedia: async () => ({ sealed: 0, failed: 0, errors: [] }),
    unsealAllPrivateMedia: async () => ({ unsealed: 0, failed: 0, errors: [] }),
    exportMediaArchive: async () => ({ ok: false, error: "Media archive unavailable." }),
    importMediaArchive: async () => ({ ok: false, error: "Media archive unavailable." }),
    listCachedPackUrls: async () => [],
    deletePack: async () => false,
    clearAllPacks: async () => false,
    loadPackCatalog: async () => ({ ok: false, offline: true, error: "Pack catalog unavailable." }),
    loadPackById: async () => ({ ok: false, offline: true, error: "Pack loader unavailable." }),
    loadBestPack: async () => ({ ok: false, offline: true, error: "Pack loader unavailable." }),
    loadJsonPack: async () => ({ ok: false, offline: true, error: "Pack loader unavailable." }),
};

let _admin = {
    canAccessAdmin: () => false,
    setAdminDevMode: () => false,
};

/** @type {any} */
let _discover = {
    getDiscoverAdapter: () => ({ id: "offline-sample", isConfigured: () => false }),
    registerDiscoverAdapter: () => null,
    resetDiscoverAdapter: () => null,
    searchDiscoverRemote: async () => ({ ok: true, offline: true, source: "sample", items: [] }),
    syncDiscoverAdapterFromSettings: () => null,
    extractYouTubeVideoId: () => "",
    fetchYouTubeOEmbed: async () => ({ ok: false, error: "YouTube preview unavailable." }),
    fetchOpenGraphPreview: async () => ({ ok: false, error: "Metadata proxy unavailable." }),
    extractImdbId: () => "",
    fetchImdbShowPreview: async () => ({ ok: false, error: "IMDb lookup unavailable." }),
    extractGoodreadsTitle: () => "",
    fetchGoodreadsBookPreview: async () => ({ ok: false, error: "Goodreads lookup unavailable." }),
    getDiscoverHealth: () => ({ adapterId: "offline-sample", networkEnabled: false, cacheEntries: 0, stats: {}, providers: {} }),
    clearDiscoverCache: () => ({ ok: true }),
};

/** @type {any} */
let _easterEggs = {
    loadEasterEggs: () => ({ unlocked: {}, comboBest: 0 }),
    saveEasterEggs: () => { },
};

/** @type {any} */
let _platform = {
    id: "web",
    isNative: false,
    os: "web",
    capabilities: Object.freeze({
        fs: false,
        keychain: false,
        notify: false,
        hotkey: false,
        biometric: false,
        download: false,
        shareTarget: false,
        haptics: false,
        asr: false,
    }),
    checkForUpdate: async () => ({ available: false, version: null, url: null }),
    openExternal: () => false,
    haptic: () => { },
    getKeychainSecret: async () => null,
    setKeychainSecret: async () => false,
    deleteKeychainSecret: async () => false,
    authenticateBiometric: async () => ({ ok: false, reason: "unavailable" }),
    scheduleNotification: async () => ({ ok: false, reason: "unavailable" }),
    cancelNotification: async () => false,
};

/** Register infrastructure adapters at app startup (composition root).
 * @param {any} [adapters]
 */
export function registerInfra({ store, vault, sync, ai, peerDiscovery, media, admin, discover, easterEggs, platform } = {}) {
    if (store) { _store = { ..._store, ...store }; }
    if (vault) { _vault = { ..._vault, ...vault }; }
    if (sync) { _sync = { ..._sync, ...sync }; }
    if (ai) { _ai = { ..._ai, ...ai }; }
    if (peerDiscovery) { _peerDiscovery = { ..._peerDiscovery, ...peerDiscovery }; }
    if (media) { _media = { ..._media, ...media }; }
    if (admin) { _admin = { ..._admin, ...admin }; }
    if (discover) { _discover = { ..._discover, ...discover }; }
    if (easterEggs) { _easterEggs = { ..._easterEggs, ...easterEggs }; }
    if (platform) { _platform = { ..._platform, ...platform }; }
}

export const getStore = () => _store;
export const getVault = () => _vault;
export const getSync = () => _sync;
export const getAI = () => _ai;
export const getPeerDiscovery = () => _peerDiscovery;
export const getMedia = () => _media;
export const getAdmin = () => _admin;
export const getDiscover = () => _discover;
export const getEasterEggs = () => _easterEggs;
export const getPlatform = () => _platform;

let cloudPort = null;
export function registerCloud(adapter) { cloudPort = adapter; }
export function getCloud() { return cloudPort; }
