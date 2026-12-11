import { LocalProvider, ProxyProvider, GoogleBYOKProvider } from "./providers.js";

const VALID_MODES = ["proxy", "byok", "local"];
const DEFAULT_MODE = "proxy";
const DEFAULT_LOCAL_BASE_URL = "http://127.0.0.1:8080";
const DEFAULT_BYOK_MODEL = "gemma-4-31b-it";

/**
 * Creates a decoupled AI client managing mode switching (proxy | byok | local),
 * migrating any legacy local AI settings, and exposing sendMessage(messages, systemPrompt, options).
 */
export function createAIClient({ defaultProxyUrl = "", storagePrefix = "ai_plugin_" } = {}) {
    const memoryStorage = new Map();
    const storage = typeof localStorage !== "undefined" ? localStorage : {
        getItem: (k) => (memoryStorage.has(k) ? memoryStorage.get(k) : null),
        setItem: (k, v) => { memoryStorage.set(k, String(v)); },
        removeItem: (k) => { memoryStorage.delete(k); }
    };
    const key = (name) => `${storagePrefix}${name}`;

    // Migrate legacy local AI settings from js/local-ai.js if not yet migrated
    if (storage && !storage.getItem(key("migrated_v1"))) {
        const legacyBaseUrl = storage.getItem("ai_base_url");
        const legacyApiKey = storage.getItem("ai_api_key");
        const legacyModel = storage.getItem("ai_model");

        if (legacyBaseUrl && !storage.getItem(key("local_base_url"))) {
            storage.setItem(key("local_base_url"), legacyBaseUrl);
        }
        if (legacyApiKey && !storage.getItem(key("local_api_key"))) {
            storage.setItem(key("local_api_key"), legacyApiKey);
        }
        if (legacyModel && !storage.getItem(key("local_model"))) {
            storage.setItem(key("local_model"), legacyModel);
        }
        storage.setItem(key("migrated_v1"), "1");
    }

    const read = (name, fallback = "") => storage?.getItem(key(name)) ?? fallback;
    const write = (name, value) => {
        if (!storage) return;
        const str = String(value ?? "").trim();
        if (str) storage.setItem(key(name), str);
        else storage.removeItem(key(name));
    };

    function getMode() {
        const saved = read("mode", DEFAULT_MODE);
        return VALID_MODES.includes(saved) ? saved : DEFAULT_MODE;
    }

    function setMode(mode) {
        if (!VALID_MODES.includes(mode)) {
            throw new Error(`Invalid AI mode: ${mode}. Expected one of: ${VALID_MODES.join(", ")}`);
        }
        write("mode", mode);
    }

    function getSettings() {
        return {
            mode: getMode(),
            proxyUrl: read("proxy_url", defaultProxyUrl) || defaultProxyUrl,
            byokApiKey: read("byok_api_key", ""),
            byokModel: read("byok_model", DEFAULT_BYOK_MODEL) || DEFAULT_BYOK_MODEL,
            localBaseUrl: read("local_base_url", DEFAULT_LOCAL_BASE_URL) || DEFAULT_LOCAL_BASE_URL,
            localApiKey: read("local_api_key", ""),
            localModel: read("local_model", "")
        };
    }

    function updateSettings(patch = {}) {
        if (patch.mode !== undefined) setMode(patch.mode);
        if (patch.proxyUrl !== undefined) write("proxy_url", patch.proxyUrl);
        if (patch.byokApiKey !== undefined) write("byok_api_key", patch.byokApiKey);
        if (patch.byokModel !== undefined) write("byok_model", patch.byokModel);
        if (patch.localBaseUrl !== undefined) write("local_base_url", patch.localBaseUrl);
        if (patch.localApiKey !== undefined) write("local_api_key", patch.localApiKey);
        if (patch.localModel !== undefined) write("local_model", patch.localModel);
    }

    function getProvider(modeOverride) {
        const settings = getSettings();
        const activeMode = VALID_MODES.includes(modeOverride) ? modeOverride : settings.mode;

        if (activeMode === "byok") {
            return new GoogleBYOKProvider({
                apiKey: settings.byokApiKey,
                model: settings.byokModel
            });
        }

        if (activeMode === "local") {
            return new LocalProvider({
                baseUrl: settings.localBaseUrl,
                apiKey: settings.localApiKey,
                model: settings.localModel
            });
        }

        return new ProxyProvider({
            proxyUrl: settings.proxyUrl
        });
    }

    async function testConnection(modeOverride) {
        return getProvider(modeOverride).testConnection();
    }

    async function sendMessage(messages, systemPrompt = "", options = {}) {
        return getProvider().sendMessage(messages, systemPrompt, options);
    }

    return {
        getMode,
        setMode,
        getSettings,
        updateSettings,
        getProvider,
        testConnection,
        sendMessage
    };
}
