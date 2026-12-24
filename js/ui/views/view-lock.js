import { ui } from "#domain/state.js";
import { setIdleMinutes } from "#application/settings-commands.js";
import { getVault } from "#application/ports.js";

import { html } from "#ui/kit/template.js";
import { confirmDialog } from "#ui/kit/confirm.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onInput, render } from "#ui/kit/ui-kit.js";

/* view-lock.js: the reflections lock. Set a passphrase, unlock, lock, change the passphrase, use the recovery key, and print it.
   The encryption itself is in vault.js; these actions only read the forms and draw the result. */
onAction("data-von", () => {
    const p = document.getElementById("vp").value, p2 = document.getElementById("vp2").value;
    if (p.length < 8) {
        toast("Use at least 8 characters.");
        return;
    }
    if (p !== p2) {
        toast("The two passphrases do not match.");
        return;
    }
    getVault().vaultSetup(p)
        .then(() => { render(); toast("Reflections are now locked with your passphrase."); })
        .catch(() => toast("This browser cannot encrypt here. Open the app over https or localhost."));
});
onAction("data-vunlock", () => {
    getVault().vaultUnlock(document.getElementById("vp").value)
        .then(ok => {
            if (ok) {
                render();
                toast("Unlocked for this session.");
            }
            else { toast("That passphrase is not right."); }
        })
        .catch(() => toast("This browser cannot decrypt here. Open the app over https or localhost."));
});
onAction("data-vlock", () => { getVault().vaultLock(); render(); });
onAction("data-voff", async () => {
    const ok = await confirmDialog(
        "Turn off the lock? Your reflections will be stored unencrypted on this device.",
        { title: "Turn off lock?", confirmLabel: "Turn off", tone: "danger" }
    );
    if (ok && getVault().vaultOff()) { render(); }
});
onAction("data-vchange", () => {
    const p = document.getElementById("vn").value, p2 = document.getElementById("vn2").value;
    if (p.length < 8) {
        toast("Use at least 8 characters.");
        return;
    }
    if (p !== p2) {
        toast("The two passphrases do not match.");
        return;
    }
    getVault().vaultRekey(p)
        .then(() => { render(); toast("Passphrase changed. Keep the new one safe."); })
        .catch(() => toast("Could not change the passphrase here."));
});
onAction("data-vunlockrec", () => {
    getVault().vaultUnlockRecovery(document.getElementById("vr").value)
        .then(ok => {
            if (ok) {
                render();
                toast("Unlocked with your recovery key. You can set a new passphrase in Settings.");
            }
            else { toast("That recovery key is not right."); }
        })
        .catch(() => toast("This browser cannot decrypt here. Open the app over https or localhost."));
});
onAction("data-vnewrec", async () => {
    const ok = await confirmDialog(
        "Create a new recovery key? The old one will stop working.",
        { title: "Replace recovery key?", confirmLabel: "Create new key", tone: "warn" }
    );
    if (!ok) { return; }
    getVault().vaultNewRecovery().then(() => { render(); toast("New recovery key created. Write it down now.", false, { tone: "ok" }); });
});
onAction("data-vrecack", () => { ui.vaultRecovery = ""; render(); });
onAction("data-vprint", () => {
    let p = document.getElementById("vprint");
    if (!p) {
        p = document.createElement("div");
        p.id = "vprint";
        p.className = "vprint";
        document.body.appendChild(p);
    }
    p.innerHTML = html`
        <h1>Life OS recovery key</h1>
        <p>Keep this somewhere safe. It opens your private reflections and notes if you forget your passphrase.</p>
        <p class="rkey">${getVault().fmtRec(ui.vaultRecovery)}</p>`;
    window.print();
});
getVault().onLocked(() => { render(); toast("Locked. Private notes are hidden until you unlock."); });   /* the idle timer and the Lock now button both end here */

/* The lock panel shown in Settings: the state of the lock and the forms that change it, drawn with html templates. */
const recoveryBox = () => ui.vaultRecovery ? html`
    <div class="cycbox">
        <b>Your recovery key</b>
        <p class="note">Print it or write it down and keep it somewhere safe. It is shown only now. 
            Anyone with this key can read your private text, and the app cannot recover it for you.</p>
        <p class="rkey">${getVault().fmtRec(ui.vaultRecovery)}</p>
        <div class="row wrap">
            <button class="btn" data-vprint>Print</button>
            <button class="btn" data-vrecack>I have written it down</button>
        </div>
    </div>` : "";
const IDLE_CHOICES = [[1, "1 minute"], [5, "5 minutes"], [15, "15 minutes"], [30, "30 minutes"]];
const lockOffPanel = () => html`
    <p class="note">Protect your weekly reflections and daily habit notes with a passphrase. Everything is encrypted on this device. 
    The passphrase is never stored. You will also get a recovery key to keep on paper, so you can still read your notes if you forget the passphrase.</p>
    <input id="vp" type="password" autocomplete="new-password" placeholder="Choose a passphrase (at least 8 characters)" aria-label="New passphrase">
    <input id="vp2" type="password" autocomplete="new-password" placeholder="Repeat passphrase" aria-label="Repeat passphrase" style="margin-top:8px">
    <div class="row wrap" style="margin-top:8px">
        <button class="btn" data-von>Turn on lock</button>
    </div>`;
const lockedPanel = () => html`${recoveryBox()}
    <p class="note">Locked. Enter your passphrase, or your recovery key, to read and write private text.</p>
    <input id="vp" type="password" autocomplete="current-password" placeholder="Passphrase" aria-label="Passphrase">
    <div class="row wrap" style="margin-top:8px">
        <button class="btn" data-vunlock>Unlock</button>
    </div>
    <input id="vr" autocomplete="off" placeholder="Recovery key (32 characters)" aria-label="Recovery key" style="margin-top:8px">
    <div class="row wrap" style="margin-top:8px">
        <button class="btn" data-vunlockrec>Unlock with recovery key</button>
    </div>`;
const unlockedPanel = () => html`${recoveryBox()}
    <p class="note">Unlocked for this session. The app locks after no activity for the time below, and whenever you return after being away that long.</p>
    <label class="note" for="lidle">Lock after no activity</label>
    <select id="lidle">
        ${IDLE_CHOICES.map(([v, l]) => html`
        <option value="${v}"${getVault().idleMins() === v ? " selected" : ""}>${l}</option>`)}
    </select>
    <div class="row wrap" style="margin-top:8px">
        <button class="btn" data-vlock>Lock now</button>
        <button class="btn" data-voff>Turn off lock</button>
    </div>
    <p class="note">Change your passphrase. Your recovery key still works.</p>
    <input id="vn" type="password" autocomplete="new-password" placeholder="New passphrase (at least 8 characters)" aria-label="New passphrase">
    <input id="vn2" type="password" autocomplete="new-password" placeholder="Repeat new passphrase" aria-label="Repeat new passphrase" style="margin-top:8px">
    <div class="row wrap" style="margin-top:8px">
        <button class="btn" data-vchange>Change passphrase</button>
        <button class="btn" data-vnewrec>New recovery key</button>
    </div>`;
export function lockPanelHtml() {
    if (!getVault().vaultOn()) { return lockOffPanel(); }
    if (getVault().vaultLocked()) { return lockedPanel(); }
    return unlockedPanel();
}
/* the idle lock: minutes before the reflections lock again (delegated to settings-commands.js)
   TODO: if more lock settings are added, group them into a dedicated lock-settings command helper. */
onInput("lidle", el => setIdleMinutes(+el.value));
