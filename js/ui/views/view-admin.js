import { STATE_VERSION, state, ui } from "#domain/state.js";
import { getAdmin } from "#application/ports.js";
import { setPalacePref } from "#application/settings-commands.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, render } from "#ui/kit/ui-kit.js";
import { toast } from "#ui/kit/toast.js";
import { getMaxPalaces } from "./palace-state.js";

/* view-admin.js: Lightweight Admin Console (lazy-loaded).
   Centralizes cross-module limits, feature caps, and diagnostics behind getAdmin().canAccessAdmin().
   Before real auth exists, it runs behind a local dev-mode gate (?admin=1 or toggle). */

let adminBound = false;

export function bindAdminView() {
  if (adminBound) { return; }
  adminBound = true;

  onAction("data-admin-enable", () => {
    getAdmin().setAdminDevMode(true);
    toast("Local dev admin mode enabled.", false, { tone: "ok", duration: 1800 });
    render();
  });

  onAction("data-admin-disable", () => {
    getAdmin().setAdminDevMode(false);
    toast("Local dev admin mode disabled.", false, { tone: "info", duration: 1800 });
    render();
  });

  onAction("data-admin-back-home", () => {
    ui.view = "home";
    render();
  });

  onChange("data-admin-pref", el => {
    if (el.dataset.adminPref === "maxPalaces") {
      setPalacePref("maxPalaces", el.value);
      toast(`Max palaces set to ${el.value}.`, false, { tone: "ok", duration: 1600 });
      render();
    }
  });
}

export function adminView() {
  bindAdminView();
  if (!getAdmin().canAccessAdmin()) {
    return html`
      <section class="los-section-header" aria-label="Admin Console">
        <div class="los-card los-section-header">
          <h2 class="los-sh-title">Admin Console</h2>
          <p class="muted" style="margin:0">Access is restricted. Authentication is not enabled yet — use local dev mode to preview and adjust limits on this device.</p>
          <div class="row wrap" style="gap:8px">
            <button type="button" class="btn primary" data-admin-enable>Enable local dev admin</button>
            <button type="button" class="btn-ghost" data-admin-back-home>Back to Today</button>
          </div>
        </div>
      </section>`;
  }

  const palaces = state.memoryPalaces || [];
  const maxPalaces = getMaxPalaces();
  const habitCount = (state.habits || []).length;

  return html`
    <section class="los-section-header" aria-label="Admin Console">
      <div class="los-card los-section-header">
        <div class="los-sh-top">
          <h2 class="los-sh-title">Admin Console <span class="los-badge">Dev mode</span></h2>
          <div class="los-sh-actions">
            <button type="button" class="btn-ghost" data-admin-back-home>Home</button>
            <button type="button" class="btn-ghost" data-admin-disable>Lock</button>
          </div>
        </div>
        <p class="muted" style="margin:0">App-wide development console — client-side guardrails for local testing. Authentication and server-side enforcement will be added for production.</p>
      </div>

      <div class="los-card">
        <div class="los-pref-copy">
          <b>Memory Studio Limits</b>
          <small>Control creation caps enforced by palace/create and palace/importPack</small>
        </div>
        <div class="los-prefs-panel">
          <label class="los-pref-row">
            <span class="los-pref-copy"><b>Max palaces per user</b><small style="font-variant-numeric:tabular-nums">Current usage: ${palaces.length}/${maxPalaces} palaces.</small></span>
            <select data-admin-pref="maxPalaces" aria-label="Maximum number of palaces">
              <option value="3"${maxPalaces === 3 ? " selected" : ""}>3 palaces (default)</option>
              <option value="5"${maxPalaces === 5 ? " selected" : ""}>5 palaces</option>
              <option value="10"${maxPalaces === 10 ? " selected" : ""}>10 palaces</option>
            </select>
          </label>
        </div>
      </div>

      <div class="los-card">
        <div class="los-pref-copy">
          <b>System Snapshot</b>
          <small>Read-only diagnostics on this device</small>
        </div>
        <div class="los-prefs-panel">
          <div class="los-pref-row">
            <span class="los-pref-copy"><b>State schema version</b><small>Local IndexedDB / fallback storage format</small></span>
            <span style="font-variant-numeric:tabular-nums">v${STATE_VERSION}</span>
          </div>
          <div class="los-pref-row">
            <span class="los-pref-copy"><b>Memory palaces</b><small>Active palaces stored locally</small></span>
            <span style="font-variant-numeric:tabular-nums">${palaces.length} / ${maxPalaces}</span>
          </div>
          <div class="los-pref-row">
            <span class="los-pref-copy"><b>Habits tracked</b><small>Total habits in state.habits</small></span>
            <span style="font-variant-numeric:tabular-nums">${habitCount}</span>
          </div>
        </div>
      </div>
    </section>`;
}
