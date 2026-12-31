/* simple-guide.js: Temporary beginner-friendly Coach screen.
   One clean prompt card with short starter chips; full questionnaire and
   settings panels remain one tap away in Full view. */

import { state } from "#domain/state.js";
import { shouldSuggestFullView } from "#domain/ui-mode.js";
import { setScreenMode } from "#application/ui-mode-commands.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction } from "#ui/kit/ui-kit.js";

export function simpleGuideView() {
    const readyForFull = shouldSuggestFullView("guide", state);
    return html`
      <div class="los-section-header">
        <section class="los-card" aria-label="Simple Coach">
          <div class="mh" style="gap:8px;flex-wrap:wrap;margin-bottom:6px">
            <h2 class="los-sh-title" style="margin:0">Coach</h2>
            <button type="button" class="btn-ghost" data-sg-full="1">Full view</button>
          </div>
          <p class="meta" style="margin:0 0 12px">Ask one short question or check in when you feel stuck.</p>
          <div class="row wrap" style="gap:8px">
            <button type="button" class="add" data-chat-coach>Open chat</button>
            <button type="button" class="btn-ghost" data-obstart>Quick setup</button>
          </div>
          ${readyForFull ? html`<p class="hint" style="margin:10px 0 0">Ready for coaching notes and settings? <button type="button" class="btn-ghost" data-sg-full="1" style="padding:0 4px">Open Full view →</button></p>` : ""}
        </section>
      </div>`;
}

onAction("data-sg-full", () => {
    setScreenMode("guide", "full");
    toast("Full Coach view enabled.", false, { tone: "ok", duration: 1600 });
});
