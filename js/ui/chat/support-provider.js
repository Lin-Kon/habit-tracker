import { safeColor } from "#domain/habits.js";
import { toast } from "#ui/kit/toast.js";
import { mentor } from "../mentor.js";
import { registerChatProvider } from "./registry.js";

/* support-provider.js: local-first developer feedback inbox chat provider. */
const SUPPORT_KEY = "habit-tracker-v1-support";
const SUPPORT_STARTERS = [
    "Report a bug",
    "Suggest a feature",
    "Ask how something works"
];

function readSupportLog() {
    try {
        const raw = localStorage.getItem(SUPPORT_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function writeSupportLog(items) {
    try {
        localStorage.setItem(SUPPORT_KEY, JSON.stringify(items.slice(-50)));
    } catch { }
}

registerChatProvider({
    kind: "support",
    capabilities: { streaming: false, clear: true, copy: true },
    listTargets() {
        return [{ kind: "support", id: "dev", name: "Developer", emoji: "🛠️", color: mentor().color }];
    },
    resolve() {
        return { kind: "support", id: "dev", name: "Developer", emoji: "🛠️", color: safeColor(mentor().color) };
    },
    getStatus: () => ({ label: "Local inbox · Ready to send", state: "pending" }),
    getStarters: () => SUPPORT_STARTERS,
    getEmptyCopy: () => ({
        title: "Message the Developer",
        subtitle: "Messages stay saved on this device until remote support is connected. Use Copy report to paste into an email or issue."
    }),
    getHistory: () => readSupportLog(),
    getPlaceholder: () => "Describe a bug, idea, or question...",
    getSendLabel: () => "Save note",
    renderHeaderActions() {
        return readSupportLog().length
            ? `<button type="button" class="cchat-iconbtn" data-cc-copy-report="1" title="Copy saved feedback report">Copy report</button>`
            : "";
    },
    bindEvents(dlg) {
        dlg.querySelectorAll("[data-cc-copy-report]").forEach(b => b.addEventListener("click", () => {
            const notes = readSupportLog()
                .filter(m => m.role === "user")
                .map(m => `- ${m.content}`)
                .join("\n");
            const report = `Life OS Feedback\n${notes}`;
            navigator.clipboard?.writeText(report).then(() => toast("Copied feedback report."));
        }));
    },
    onClear(_target, ctx) {
        writeSupportLog([]);
        ctx.renderDialog();
    },
    send(_target, prompt, ctx) {
        if (!prompt) { return; }
        const log = readSupportLog();
        log.push({ role: "user", content: prompt });
        log.push({
            role: "assistant",
            content: "Saved locally on this device. No data was sent yet — use **Copy report** above whenever you're ready to share it."
        });
        writeSupportLog(log);
        ctx.renderDialog();
    }
});
