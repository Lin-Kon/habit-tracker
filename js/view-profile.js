import { DEVICE, HEX, deviceGuess, deviceList, ensureAccount } from "./sync-core.js";
import { PAL, avatarSize, fmt } from "./core.js";
import { state } from "./state.js";
import { ds } from "./dates.js";
import { swatches } from "./view-habits.js";
import { mentorEditor } from "./mentor.js";
import { html } from "./template.js";
import { selectBox } from "./ui-kit.js";

/* view-profile.js: the Profile tab (name, avatar, sync, this device) and the avatar used in the header, drawn with html templates. Opened by the avatar button.
   The account (name and avatar) is synced between devices. Device name and sync options belong to this device only. */
export const AVATARS = ["🙂", "😎", "🤓", "🦊", "🐼", "🦁", "🐯", "🐨", "🐸", "🦉", "🐙", "🦄", "🌻", "🌿", "🔥", "⭐", "🚀", "🎧", "📚", "💪", "🧘", "🎯", "☕", "🌙"];
export const initials = n => { const w = String(n || "").trim().split(/\s+/).filter(Boolean); return w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase() : "?"; };
export { avatarSize };
/* The avatar: a photo, or an emoji, or initials. The header sets it as innerHTML, which takes the template result as its markup. */
export function avatarHtml(px = avatarSize("nav")) {
    const a = ensureAccount(), v = a.avatar, colour = HEX.test(v.color) ? v.color : PAL[0];
    if (v.photo && state.settings.avatarImg)
        return html`<span class="avatar" style="--s:${px}px;--c:${colour}"><img alt="" src="${state.settings.avatarImg}"></span>`;
    return html`<span class="avatar" style="--s:${px}px;--c:${colour}">${v.emoji || initials(a.name)}</span>`;
}
export const agoText = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : fmt(ds(new Date(t)), { day: "numeric", month: "short" }); };
const deviceRow = d => html`<div class="devrow"><div class="grow"><div class="name">${d.name}</div><div class="meta">${d.last ? "Last sync " + agoText(d.last.at) : "Paired"} · encrypted</div></div><button class="btn" data-pa="sendto" data-dev="${d.id}">Send</button><button class="link" data-pa="forget" data-dev="${d.id}">Forget</button></div>`;
export function devicesHtml() {
    const L = deviceList();
    return L.length ? html`${L.map(deviceRow)}` : html`<p class="meta">No trusted devices yet. When you send to a new device and it merges, both devices remember each other. After that, codes between them are encrypted and can go by any app: Copy, Share or a file. No camera needed on either side.</p>`;
}

/* ---- the cards of the screen, in the order they appear */
const avatarCard = (a, v) => html`<div class="gcard"><div class="pfhead">${avatarHtml(avatarSize("profile"))}<div class="grow"><label class="note" for="pf-name">Your name</label><input id="pf-name" maxlength="40" value="${a.name}" placeholder="Name or nickname" autocomplete="off"></div></div><label class="note">Avatar</label><div class="ip"><button type="button" data-pa="emoji" data-v="" aria-pressed="${String(!v.emoji && !v.photo)}" aria-label="Use my initials">Aa</button>${AVATARS.map(e => html`<button type="button" data-pa="emoji" data-v="${e}" aria-pressed="${String(!v.photo && v.emoji === e)}">${e}</button>`)}</div><label class="note">Colour</label>${swatches("data-pcol", v.color)}<div class="row wrap" style="margin-top:8px"><label class="btn">${v.photo ? "Change photo" : "Use a photo"}<input id="pf-photo" type="file" accept="image/*" hidden></label>${v.photo ? html`<button class="btn" data-pa="nophoto">Remove photo</button>` : ""}</div><p class="hint">A photo is shrunk to a small square and kept on your devices only.</p></div>`;
const syncCard = L => html`<div class="gcard"><b>Sync with another device</b><p class="meta">Your data lives on this device. To use it on another phone or computer, send it with a QR code. No internet, no account server, and nothing leaves your devices. Both sides are merged, so nothing is overwritten and the newer change wins.</p><div class="row wrap"><button class="add" data-pa="send">Send to a device</button><button class="btn" data-pa="receive">Receive from a device</button></div><p class="meta" style="margin-top:10px">Both devices on the same Wi-Fi? Connect directly and each sends the other its data in one go.</p><div class="row wrap"><button class="btn" data-pa="lanhost">Connect over Wi-Fi</button><button class="btn" data-pa="lanjoin">Join over Wi-Fi</button></div><p class="hint">${L ? "Last merge: " + agoText(L.at) + " from " + L.from + ", " + L.n + (L.n === 1 ? " change" : " changes") + "." : "No merge yet on this device."} To get the same data on both devices, send in one direction, then send back.</p></div>`;
/* The "This device" card starts with a summary outside a details element. It displays as a plain line; it is kept as it was. */
const thisDeviceCard = (v, o) => html`<div class="gcard"><summary>This device</summary><label class="note" for="pf-dev">Device name</label><input id="pf-dev" maxlength="30" value="${DEVICE.name}" placeholder="${deviceGuess()}" autocomplete="off"><div class="cols"><div><label class="note" for="pf-dens">QR size</label>${selectBox("pf-dens", [["s", "Small: easiest to scan"], ["m", "Medium"], ["l", "Large: fewest frames"]], o.density)}</div><div><label class="note" for="pf-speed">QR speed</label>${selectBox("pf-speed", [[2, "Slow: 2 a second"], [4, "Normal: 4 a second"], [6, "Fast: 6 a second"]], o.speed)}</div></div>${v.photo ? html`<label class="chkrow" style="margin-top:8px"><input type="checkbox" id="pf-photosync"${o.photo ? " checked" : ""}> Include my photo when sending (adds frames)</label>` : ""}<p class="hint">These options are saved on this device only.</p></div>`;
const howSyncWorks = () => html`<details><summary>How sync works</summary><ul class="nl"><li>Each device keeps a full copy. Sending shows your data as a short loop of QR codes. The other device scans them in any order.</li><li>Before anything changes you see a summary and choose Merge. You can undo a merge right afterwards.</li><li>Per day and per habit, the newest change wins. Habits that exist on only one device are added. A habit deleted on one device is deleted on the other.</li><li>Both devices need the correct date and time.</li><li>No camera or scanner? Use Copy code, Share or Save file on one device, and Paste or Open file on the other. Only a phone or tablet ever uses its camera; a laptop or desktop just pastes or opens the code.</li><li>Trusted devices share a secret key created at the first send. The first code is not encrypted, so show it only to the device you are pairing. Later codes are encrypted and cannot be changed or read by anyone else. Forget a device here and on the other device to unpair.</li><li>Export JSON in Settings is still the safest full backup.</li></ul></details>`;
export function profileView() {
    const a = ensureAccount(), v = a.avatar, o = DEVICE.opts, L = DEVICE.last;
    return html`${avatarCard(a, v)}${mentorEditor()}${syncCard(L)}<div class="gcard"><b>My devices</b>${devicesHtml()}</div>${thisDeviceCard(v, o)}${howSyncWorks()}`;
}
