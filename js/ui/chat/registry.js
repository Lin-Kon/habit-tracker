/* registry.js: compatibility barrel re-exporting the standalone chat core registry and markdown utilities. */
export {
    createChatRegistry,
    defaultRegistry,
    esc,
    formatReply,
    getChatProvider,
    listChatTargets,
    playSynthClip,
    registerChatProvider,
    unregisterChatProvider,
} from "./core/chat-core.js";
