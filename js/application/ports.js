/* ports.js: application-layer dependency-injection ports for infrastructure adapters.
 * Keeps application and UI modules decoupled from concrete #infrastructure/* modules.
 * Wired once at startup in js/ui/main.js via registerInfra(). */

let _store = {
    KEY: "habit-tracker-v1",
    kvGet: async () => null,
    kvPut: async () => {},
    askPersistent: () => {},
    loadStored: async () => null,
    persistState: () => {},
    getStoreMode: () => "idb",
    getStoreErr: () => "",
    getStoreStatus: () => ({ storeMode: "idb", storeErr: "" }),
    storeErr: "",
    storeMode: "idb",
};

let _vault = {
    armIdle: () => {},
    fmtRec: s => String(s || ""),
    idleMins: () => 0,
    noteGet: () => "",
    noteLocked: () => false,
    noteSet: () => {},
    onLocked: () => {},
    reflGet: () => "",
    reflSet: () => {},
    vaultClearPlain: () => {},
    vaultKey: () => null,
    vaultLock: () => {},
    vaultLocked: () => false,
    vaultNewRecovery: async () => "",
    vaultOff: async () => {},
    vaultOn: () => false,
    vaultRekey: async () => {},
    vaultSetup: async () => {},
    vaultUnlock: async () => false,
    vaultUnlockRecovery: async () => false,
};

let _sync = {
    SYNC: {},
    DEVICE: {},
    HEX: {},
    deviceGuess: () => "",
    deviceList: () => [],
    ensureAccount: () => {},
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
    setAIApiKey: () => {},
    setAIBaseUrl: () => {},
    setAIMode: () => {},
    setSelectedModel: () => {},
    setShowModelInChat: () => {},
    streamCoachChat: async () => {},
    updateAISettings: () => {},
};

let _peerDiscovery = {
    buildAnonymousToken: async () => "",
    discoverPeers: async () => [],
    isPeerOptedIn: () => false,
    setPeerOptIn: () => {},
};

/** Register infrastructure adapters at app startup (composition root). */
export function registerInfra({ store, vault, sync, ai, peerDiscovery } = {}) {
    if (store) { _store = { ..._store, ...store }; }
    if (vault) { _vault = { ..._vault, ...vault }; }
    if (sync) { _sync = { ..._sync, ...sync }; }
    if (ai) { _ai = { ..._ai, ...ai }; }
    if (peerDiscovery) { _peerDiscovery = { ..._peerDiscovery, ...peerDiscovery }; }
}

export const getStore = () => _store;
export const getVault = () => _vault;
export const getSync = () => _sync;
export const getAI = () => _ai;
export const getPeerDiscovery = () => _peerDiscovery;

let cloudPort = null;
export function registerCloud(adapter) { cloudPort = adapter; }
export function getCloud() { return cloudPort; }
