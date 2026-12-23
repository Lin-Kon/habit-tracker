/* chat-providers.js: barrel re-exporting the chat provider registry and registering built-in providers. */
export {
    esc,
    formatReply,
    getChatProvider,
    listChatTargets,
    registerChatProvider,
} from "./chat/registry.js";

import "./chat/coach-provider.js";
import "./chat/pet-provider.js";
import "./chat/friend-provider.js";
import "./chat/support-provider.js";
