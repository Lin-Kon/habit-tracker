/* chat-core.js: standalone public entry point for the modular chat engine.
   Zero host-app imports — ready to be published as a standalone GitHub npm package. */

export { esc, formatReply } from "./chat-markdown.js";
export {
    canRecordAudio,
    canSpeak,
    createVoiceRecorder,
    formatDuration,
    listVoices,
    pickBestVoice,
    playSynthClip,
    queryMicPermission,
    requestMicPermission,
    speakMessage,
    stopSpeaking,
    stripForSpeech,
} from "./chat-audio.js";
export {
    buildSmartSuggestions,
    createActionBridge,
    extractActionProposal,
    extractQueryRequest,
    isConfirmPhrase,
    routeLocalIntent,
} from "./chat-actions.js";
export { createAudioStore } from "./chat-audio-store.js";
export {
    buildLocaleSystemHint,
    getLocalePack,
    getLocalePackVersion,
    listLocalePacks,
    loadLocalePack,
    registerLocalePack,
    resolveLocaleCode,
    rollbackLocalePack,
    validateLocalePack,
} from "./chat-locale.js";
export { createChatMemory } from "./chat-memory.js";
export { createChatSettings } from "./chat-settings.js";
export {
    createChatRegistry,
    defaultRegistry,
    getChatProvider,
    listChatTargets,
    registerChatProvider,
    unregisterChatProvider,
} from "./chat-registry.js";
export { createChatShell } from "./chat-shell.js";
