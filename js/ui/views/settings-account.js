import { state } from "#domain/state.js";
import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onChange, render, runBusy } from "#ui/kit/ui-kit.js";

/* settings-account.js: optional cloud account sign-in, encrypted backup, and slice-sharing controls for Settings. */
export function cloudAccountSection() {
    const acct = state.account || {
        enabled: false,
        userId: null,
        handle: null,
        backupEnabled: false,
        lastSyncAt: null,
        shareSlices: { habits: true, goals: false, mood: false, reflections: false }
    };
    const signedIn = Boolean(acct.enabled && acct.userId);
    const lastSync = acct.lastSyncAt ? new Date(acct.lastSyncAt).toLocaleString() : "Never";
    const slices = [
        ["habits", "Habits & streaks"],
        ["goals", "Goals & milestones"],
        ["mood", "Daily mood logs"],
        ["reflections", "Reflections (excluded while Vault is locked)"]
    ];

    return html`
    <p class="note">
      Your local persona profile works 100% offline with zero server. Enable an optional account only if you want encrypted cloud backup, public habit feeds, or free-will family/friend circles.
    </p>
    <label class="chkrow">
      <input type="checkbox" data-acct-optin="1"${acct.enabled ? " checked" : ""} />
      <span>Enable optional cloud account features</span>
    </label>

    ${acct.enabled ? html`
      <div class="gcard" style="margin-top:10px">
        ${signedIn ? html`
          <div class="row wrap" style="justify-content:space-between;align-items:center">
            <span>Signed in as <strong>@${acct.handle || acct.userId}</strong></span>
            <button type="button" class="btn" data-acct-signout="1">Sign out (keep local data)</button>
          </div>
          <label class="chkrow" style="margin-top:10px">
            <input type="checkbox" data-acct-backup="1"${acct.backupEnabled ? " checked" : ""} />
            <span>Enable end-to-end encrypted cloud backup</span>
          </label>
          ${acct.backupEnabled ? html`
            <label class="note" for="acct-bak-pass">Backup encryption passphrase (min 8 chars, never sent to server)</label>
            <input id="acct-bak-pass" type="password" autocomplete="new-password" placeholder="Enter encryption passphrase" />
            <div class="row wrap" style="margin-top:8px">
              <button type="button" class="add" data-acct-backup-now="1">Back up now</button>
              <button type="button" class="btn" data-acct-restore-now="1">Restore latest snapshot</button>
            </div>
            <p class="hint">Last encrypted sync: ${lastSync}</p>
          ` : ""}
        ` : html`
          <p class="note"><strong>Sign in or create an optional cloud account:</strong></p>
          <div class="cols">
            <div>
              <label class="note" for="acct-handle">Handle or email</label>
              <input id="acct-handle" maxlength="64" placeholder="e.g. monirul" autocomplete="username" />
            </div>
            <div>
              <label class="note" for="acct-pass">Account password</label>
              <input id="acct-pass" type="password" placeholder="Password" autocomplete="current-password" />
            </div>
          </div>
          <div class="row wrap" style="margin-top:8px">
            <button type="button" class="add" data-acct-signin="1">Sign in</button>
            <button type="button" class="btn" data-acct-signup="1">Create account</button>
          </div>
        `}
      </div>
    ` : ""}

    <div class="slrows" style="margin-top:10px">
      <p class="note"><strong>Data slices allowed for cloud AI &amp; account sync:</strong></p>
      ${slices.map(([key, label]) => html`
        <label class="chkrow">
          <input type="checkbox" data-acct-slice="${key}"${acct.shareSlices?.[key] ? " checked" : ""} />
          <span>${label}</span>
        </label>
      `)}
    </div>
  `;
}

/* ---- Optional cloud account & slice sharing */
onChange("data-acct-optin", async el => {
    const { dispatch } = await import("#application/dispatcher.js");
    const enabled = Boolean(el.checked);
    dispatch("account/setOptIn", { enabled });
    toast(enabled ? "Optional cloud account features enabled." : "Cloud account features turned off (local data kept).");
    render();
});

onChange("data-acct-slice", async el => {
    const { dispatch } = await import("#application/dispatcher.js");
    const slice = el.dataset.acctSlice;
    const allowed = Boolean(el.checked);
    dispatch("account/setShareSlice", { slice, allowed });
    toast(`Updated ${slice} sharing preference.`);
    render();
});

onChange("data-acct-backup", async el => {
    const { dispatch } = await import("#application/dispatcher.js");
    const enabled = Boolean(el.checked);
    const out = await dispatch("account/setBackupEnabled", { enabled });
    const res = out?.result || out;
    toast(res?.ok ? (enabled ? "Encrypted cloud backup enabled." : "Encrypted cloud backup paused.") : (res?.error || "Could not update backup setting."));
    render();
});

onAction("data-acct-signin", el => runBusy(el, async () => {
    const { dispatch } = await import("#application/dispatcher.js");
    const handle = document.getElementById("acct-handle")?.value?.trim() || "";
    const password = document.getElementById("acct-pass")?.value || "";
    if (!handle || !password) { toast("Enter both handle/email and password.", false, { tone: "warn" }); return; }
    const out = await dispatch("account/signIn", { handle, password });
    const res = out?.result || out;
    toast(res?.ok ? `Signed in as @${res.account?.handle || handle}.` : (res?.error || "Sign-in unavailable offline."), false, { tone: res?.ok ? "ok" : "err" });
    render();
}));

onAction("data-acct-signup", el => runBusy(el, async () => {
    const { dispatch } = await import("#application/dispatcher.js");
    const handle = document.getElementById("acct-handle")?.value?.trim() || "";
    const password = document.getElementById("acct-pass")?.value || "";
    if (!handle || password.length < 8) { toast("Enter a handle and a password of at least 8 characters.", false, { tone: "warn" }); return; }
    const out = await dispatch("account/signUp", { handle, password });
    const res = out?.result || out;
    toast(res?.ok ? `Account created for @${res.account?.handle || handle}.` : (res?.error || "Sign-up unavailable offline."), false, { tone: res?.ok ? "ok" : "err" });
    render();
}));

onAction("data-acct-signout", el => runBusy(el, async () => {
    const { dispatch } = await import("#application/dispatcher.js");
    await dispatch("account/signOut");
    toast("Signed out. All local data remains on this device.", false, { tone: "ok" });
    render();
}));

onAction("data-acct-backup-now", el => runBusy(el, async () => {
    const { dispatch } = await import("#application/dispatcher.js");
    const passphrase = document.getElementById("acct-bak-pass")?.value || "";
    const out = await dispatch("account/uploadBackup", { passphrase });
    const res = out?.result || out;
    toast(res?.ok ? `Encrypted snapshot uploaded (${res.sliceCount} slices).` : (res?.error || "Backup failed."), false, { tone: res?.ok ? "ok" : "err" });
    render();
}));

onAction("data-acct-restore-now", el => runBusy(el, async () => {
    const { dispatch } = await import("#application/dispatcher.js");
    const passphrase = document.getElementById("acct-bak-pass")?.value || "";
    const out = await dispatch("account/restoreBackup", { passphrase });
    const res = out?.result || out;
    toast(res?.ok ? "Encrypted cloud snapshot restored." : (res?.error || "Restore failed."), Boolean(res?.ok), { tone: res?.ok ? "ok" : "err" });
    render();
}));
