import { baseProgressionCard, mentorBoundariesCard, mentorToneCard, narrativeRosterCard } from "./mentor-cards.js";
import { storyLibraryCard } from "./story-library-card.js";
import { onboardingBeatsCard } from "./onboarding-beats-card.js";
import { companionUnlocksCard } from "./companion-unlocks-card.js";
import { mentorPresenceCard } from "./mentor-presence-card.js";
import { mentorRecommendationsCard } from "./mentor-recommendations-card.js";
import { supportPreferencesCard } from "./support-preferences-card.js";
import { mentorOutcomesCard } from "./mentor-outcomes-card.js";
import { discoveryCard } from "./discovery-card.js";
import { lifePhaseCard } from "./life-phase-card.js";
import { getSync } from "#application/ports.js";
import { PAL, avatarSize, fmt } from "#ui/kit/ui-kit.js";
import { state } from "#domain/state.js";
import { ds } from "#domain/dates.js";
import { badgeState, metrics } from "#domain/badges.js";
import { profileTitleForTotal, roleBadgesForHabits } from "#domain/identity.js";
import { swatches } from "./view-habits.js";
import { mentor, mentorEditor } from "../mentor.js";
import { html } from "#ui/kit/template.js";
import { onAction, onChange, render, selectBox } from "#ui/kit/ui-kit.js";
import { setLifePhase } from "#application/settings-commands.js";

/* view-profile.js: the Profile screen (hero header, on-demand profile/mentor editors, Badges, and Sync & devices).
   Uses progressive disclosure so edit forms and device/QR settings stay tucked away until requested.
   The account (name and avatar) is synced between devices; device name and sync options belong to this device only. */

export const AVATARS = ["🙂", "😎", "🤓", "🦊", "🐼", "🦁", "🐯", "🐨", "🐸", "🦉", "🐙", "🦄", "🌻", "🌿", "🔥", "⭐", "🚀", "🎧", "📚", "💪", "🧘", "🎯", "☕", "🌙"];

/* Ephemeral UI state for the Profile screen: active tab and whether inline editors are open. */
let profileTab = "badges";
let editingProfile = false;
let editingMentor = false;

export const initials = n => {
    const w = String(n || "").trim().split(/\s+/).filter(Boolean);
    return w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase() : "?";
};
export { avatarSize };

/* The avatar: a photo, or an emoji, or initials. The header sets it as innerHTML, which takes the template result as its markup. */
export function avatarHtml(px = avatarSize("nav")) {
    const { HEX, ensureAccount } = getSync();
    const a = ensureAccount(), v = a.avatar, colour = HEX.test(v.color) ? v.color : PAL[0];
    if (v.photo && state.settings.avatarImg)
        {return html`<span class="avatar" style="--s:${px}px;--c:${colour}"><img alt="" src="${state.settings.avatarImg}"></span>`;}
    return html`<span class="avatar" aria-hidden="true" style="--s:${px}px;--c:${colour}">${v.emoji || initials(a.name)}</span>`;
}

export const agoText = t => {
    const m = Math.round((Date.now() - t) / 6e4);
    return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : fmt(ds(new Date(t)), { day: "numeric", month: "short" });
};

/* Compute level, identity title, and earned badge count for the profile hero summary. */
function profileStats() {
    const st = badgeState(), m = metrics();
    const earned = st.filter(b => b.ok || state.badges[b.id]).length;
    const xp = m.total * 10 + earned * 50;
    let level = 1;
    while (xp >= 100 * level * level)
        {level++;}
    const idTitle = profileTitleForTotal(m.total);
    return { level, earned, total: st.length, title: idTitle.title, nextTitle: idTitle.nextTitle, nextAt: idTitle.nextAt, totalCheckIns: m.total };
}

function identityBadgesCard() {
    const roles = roleBadgesForHabits(state.habits);
    return html`
        <section class="los-card" aria-label="Identity and Role Badges">
            <div class="los-card-head">
                <div>
                    <h3>Identity &amp; Role Badges</h3>
                    <p class="muted">Unlocked gradually through steady check-ins.</p>
                </div>
                <span class="los-badge">${roles.filter(r => r.earned).length}/${roles.length} earned</span>
            </div>
            <ul class="los-list">
                ${roles.map(r => {
                    const pctVal = Math.min(100, Math.round((r.count / r.threshold) * 100));
                    return html`
                        <li class="los-list-item">
                            <div class="grow">
                                <b>${r.icon} ${r.title}</b>
                                <div class="los-bar"><div class="los-bar-fill" style="width:${pctVal}%"></div></div>
                            </div>
                            <span class="los-badge${r.earned ? " los-badge-active" : ""}">${r.count}/${r.threshold}</span>
                        </li>`;
                })}
            </ul>
        </section>`;
}

/* ---- Profile hero card + on-demand edit drawer */
const profileHero = (a, stats, m) => html`
    <section class="gcard pf-hero">
        <div class="pf-hero-top">
            ${avatarHtml(avatarSize("profile"))}
            <div class="grow">
                <h2 class="pf-name">${a.name || "Your profile"}</h2>
                <p class="meta pf-hero-meta">Level ${stats.level} · ${stats.title} · ${stats.earned} of ${stats.total} badges${state.settings.lifePhase ? ` · ${state.settings.lifePhase}` : ""}</p>
            </div>
            <button type="button" class="btn" data-pftoggle="profile" aria-expanded="${String(editingProfile)}">${editingProfile ? "Done" : "Edit profile"}</button>
        </div>
        <div class="pf-mentor-bar">
            <span class="pf-mentor-who"><span aria-hidden="true">${m.emoji}</span> <span>Mentor: <b>${m.name}</b></span></span>
            <button type="button" class="link" data-pftoggle="mentor" aria-expanded="${String(editingMentor)}">${editingMentor ? "Done" : "Customize"}</button>
        </div>
    </section>`;

const profileEditCard = (a, v) => html`
    <div class="gcard">
        <div class="pf-edit-head">
            <b>Edit profile</b>
            <button type="button" class="link" data-pftoggle="profile">Done</button>
        </div>
        <label class="note" for="pf-name">Your name</label>
        <input id="pf-name" maxlength="40" value="${a.name}" placeholder="Name or nickname" autocomplete="off">
        <label class="note" for="pf-phase">Current life phase (optional)</label>
        <input id="pf-phase" data-pfphase="1" maxlength="60" value="${state.settings.lifePhase || ""}" placeholder="e.g. Exam prep, New job, Slow season" autocomplete="off">
        <label class="note">Avatar</label>
        <div class="ip">
            <button type="button" data-pa="emoji" data-v="" aria-pressed="${String(!v.emoji && !v.photo)}" aria-label="Use my initials">Aa</button>
            ${AVATARS.map(e => html`<button type="button" data-pa="emoji" data-v="${e}" aria-pressed="${String(!v.photo && v.emoji === e)}">${e}</button>`)}
        </div>
        <label class="note">Colour</label>
        ${swatches("data-pcol", v.color)}
        <div class="row wrap" style="margin-top:8px">
            <label class="btn">${v.photo ? "Change photo" : "Use a photo"}<input id="pf-photo" type="file" accept="image/*" hidden></label>
            ${v.photo ? html`<button type="button" class="btn" data-pa="nophoto">Remove photo</button>` : ""}
        </div>
        <p class="hint">A photo is shrunk to a small square and kept on your devices only.</p>
    </div>`;

/* ---- Sync & Devices tab */
const deviceRow = d => html`
    <div class="devrow">
        <div class="grow">
            <div class="name">${d.name}</div>
            <div class="meta">${d.last ? "Last sync " + agoText(d.last.at) : "Paired"} · encrypted</div>
        </div>
        <button type="button" class="btn" data-pa="sendto" data-dev="${d.id}">Send</button>
        <button type="button" class="link" data-pa="forget" data-dev="${d.id}">Forget</button>
    </div>`;

export function devicesHtml() {
    const L = getSync().deviceList();
    return L.length
        ? html`${L.map(deviceRow)}`
        : html`<p class="meta">No trusted devices yet. When you send to a new device and it merges, both devices remember each other. After that, codes between them are encrypted and can go by any app: Copy, Share or a file. No camera needed on either side.</p>`;
}

const syncCard = L => html`
    <div class="gcard">
        <b>Sync with another device</b>
        <p class="meta">Your data lives on this device. Send it with a QR code or connect directly over the same Wi-Fi. Both sides merge cleanly—no account server needed.</p>
        <div class="row wrap">
            <button type="button" class="add" data-pa="send">Send to a device</button>
            <button type="button" class="btn" data-pa="receive">Receive from a device</button>
        </div>
        <div class="row wrap" style="margin-top:8px">
            <button type="button" class="btn" data-pa="lanhost">Connect over Wi-Fi</button>
            <button type="button" class="btn" data-pa="lanjoin">Join over Wi-Fi</button>
        </div>
        <p class="hint">${L ? "Last merge: " + agoText(L.at) + " from " + L.from + ", " + L.n + (L.n === 1 ? " change" : " changes") + "." : "No merge yet on this device."} To get the same data on both devices, send in one direction, then send back.</p>
    </div>`;

/* Device-specific QR settings tucked into a collapsible disclosure to keep the Sync tab clean. */
const thisDeviceCard = (v, o) => html`
    <details>
        <summary>This device &amp; QR settings</summary>
        <div class="set-body">
            <label class="note" for="pf-dev">Device name</label>
            <input id="pf-dev" maxlength="30" value="${getSync().DEVICE.name}" placeholder="${getSync().deviceGuess()}" autocomplete="off">
            <div class="cols">
                <div><label class="note" for="pf-dens">QR size</label>${selectBox("pf-dens", [["s", "Small: easiest to scan"], ["m", "Medium"], ["l", "Large: fewest frames"]], o.density)}</div>
                <div><label class="note" for="pf-speed">QR speed</label>${selectBox("pf-speed", [[2, "Slow: 2 a second"], [4, "Normal: 4 a second"], [6, "Fast: 6 a second"]], o.speed)}</div>
            </div>
            ${v.photo ? html`<label class="chkrow" style="margin-top:8px"><input type="checkbox" id="pf-photosync"${o.photo ? " checked" : ""}> Include my photo when sending (adds frames)</label>` : ""}
            <p class="hint">These options are saved on this device only.</p>
        </div>
    </details>`;

const howSyncWorks = () => html`
    <details>
        <summary>How sync works</summary>
        <ul class="nl">
            <li>Each device keeps a full copy. Sending shows your data as a short loop of QR codes. The other device scans them in any order.</li>
            <li>Before anything changes you see a summary and choose Merge. You can undo a merge right afterwards.</li>
            <li>Per day and per habit, the newest change wins. Habits that exist on only one device are added. A habit deleted on one device is deleted on the other.</li>
            <li>Both devices need the correct date and time.</li>
            <li>No camera or scanner? Use Copy code, Share or Save file on one device, and Paste or Open file on the other. Only a phone or tablet ever uses its camera; a laptop or desktop just pastes or opens the code.</li>
            <li>Trusted devices share a secret key created at the first send. The first code is not encrypted, so show it only to the device you are pairing. Later codes are encrypted and cannot be changed or read by anyone else. Forget a device here and on the other device to unpair.</li>
            <li>Export JSON in Settings is still the safest full backup.</li>
        </ul>
    </details>`;

const syncTabView = (v, o, L) => html`
    ${syncCard(L)}
    <div class="gcard"><b>My devices</b>${devicesHtml()}</div>
    ${thisDeviceCard(v, o)}
    ${howSyncWorks()}`;

const companionsTabView = () => html`
    <details class="los-card pf-sec" data-sec="pf-comp-active" open>
        <summary><span class="set-sum"><span>Active companion &amp; unlocks</span><span class="meta">Presence, onboarding &amp; progress</span></span></summary>
        ${onboardingBeatsCard()}${companionUnlocksCard()}${mentorPresenceCard()}
    </details>
    <details class="los-card pf-sec" data-sec="pf-comp-prefs">
        <summary><span class="set-sum"><span>Preferences, tone &amp; boundaries</span><span class="meta">How your companion communicates</span></span></summary>
        ${supportPreferencesCard()}${mentorToneCard(undefined, { compact: true })}${mentorBoundariesCard()}
    </details>
    <details class="los-card pf-sec" data-sec="pf-comp-guidance">
        <summary><span class="set-sum"><span>Guidance, life phase &amp; outcomes</span><span class="meta">Recommendations &amp; usefulness log</span></span></summary>
        ${mentorOutcomesCard()}${lifePhaseCard()}${mentorRecommendationsCard()}
    </details>
    <details class="los-card pf-sec" data-sec="pf-comp-stories">
        <summary><span class="set-sum"><span>Discovery, roster &amp; stories</span><span class="meta">Experiments, mentors &amp; story library</span></span></summary>
        ${discoveryCard()}${narrativeRosterCard()}${storyLibraryCard()}
    </details>`;

const PROFILE_TABS = [["badges", "🏅 Badges"], ["companions", "🌱 Companions"], ["sync", "🔄 Sync & devices"]];

export function profileView() {
    const { DEVICE, ensureAccount } = getSync();
    const a = ensureAccount(), v = a.avatar, o = DEVICE.opts, L = DEVICE.last;
    const stats = profileStats(), m = mentor();
    return html`
        ${profileHero(a, stats, m)}
        ${editingProfile ? profileEditCard(a, v) : ""}
        ${editingMentor ? mentorEditor() : ""}
        <div class="rng pf-tabs" role="tablist" aria-label="Profile sections">
            ${PROFILE_TABS.map(([id, label]) => html`<button type="button" role="tab" class="tab" data-pftab="${id}" aria-selected="${String(profileTab === id)}">${label}</button>`)}
        </div>
        <div role="tabpanel">
            ${profileTab === "badges"
                ? html`${baseProgressionCard()}${identityBadgesCard()}<div class="gcard row" style="justify-content:space-between;align-items:center"><div><b>🏅 Milestones &amp; Badges</b><p class="meta" style="margin:2px 0 0">Full streak and focus badge collection lives in Insights.</p></div><button type="button" class="btn-ghost" data-view="badges">Open in Insights →</button></div>`
                : profileTab === "companions"
                    ? companionsTabView()
                    : syncTabView(v, o, L)}
        </div>`;
}

/* ---- Profile UI interactions */
onAction("data-pftab", el => { profileTab = el.dataset.pftab; render(); });
onAction("data-pftoggle", el => {
    if (el.dataset.pftoggle === "profile") {
        editingProfile = !editingProfile;
        if (editingProfile) {editingMentor = false;}
    } else {
        editingMentor = !editingMentor;
        if (editingMentor) {editingProfile = false;}
    }
    render();
});
onChange("data-pfphase", el => setLifePhase(el.value));
