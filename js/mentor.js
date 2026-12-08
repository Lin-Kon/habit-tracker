import { state } from "./state.js";
import { coachNote, coachOn } from "./coach.js";
import { html } from "./template.js";
import { commit } from "./commit.js";
import { onAction, onInput } from "./ui-kit.js";
import { toast } from "./toast.js";

/* mentor.js: the mentor persona. A name, an avatar and a colour, stored in settings.mentor.
   The mentor speaks through the coach's lines (coach.js), so the tone chosen in Profile still applies. */
export const MENTOR_AVATARS = ["🧑‍🏫", "🧔", "👩‍🏫", "🦉", "🧭", "🌟", "🫶", "🎓"];
export const MENTOR_COLOURS = ["#d98e04", "#0f9f8f", "#b5487a", "#4d7fd1", "#7a6cd8"];
export const mentor = () => (state.settings.mentor ||= { name: "Big Bro", emoji: MENTOR_AVATARS[0], color: MENTOR_COLOURS[0] });
/* The persona card shown at the top of Today. Hidden when coach notes are turned off. */
export function mentorCard() {
    if (!coachOn())
        return "";
    const m = mentor();
    return html`<section class="mentor" style="--m:${m.color}"><span class="mav" aria-hidden="true">${m.emoji}</span><div class="grow"><b class="mname">${m.name}</b><p class="mmsg">${coachNote()}</p></div><button type="button" class="nb mentor-chat-btn" data-coach-chat="1">Chat</button></section>`;
}
/* The persona editor, shown on the Profile screen. */
export function mentorEditor() {
    const m = mentor();
    return html`<div class="gcard"><b>My mentor</b><p class="meta">A friendly voice that cheers your small steps. Name it, give it a face and a colour.</p><label class="note" for="mn-name">Mentor name</label><input id="mn-name" maxlength="30" value="${m.name}" autocomplete="off"><label class="note">Face</label><div class="ip">${MENTOR_AVATARS.map(e => html`<button type="button" data-mn-emoji="${e}" aria-pressed="${String(m.emoji === e)}" aria-label="Face ${e}">${e}</button>`)}</div><label class="note">Colour</label><div class="sw">${MENTOR_COLOURS.map(c => html`<button type="button" data-mn-color="${c}" style="--c:${c}" aria-pressed="${String(m.color === c)}" aria-label="Colour ${c}"></button>`)}</div></div>`;
}
export const saveMentor = patch => { Object.assign(mentor(), patch); commit(); };
onInput("mn-name", el => {
    const name = el.value.trim().slice(0, 30);
    if (name)
        saveMentor({ name });
    else {
        el.value = mentor().name;
        toast("Your mentor needs a name.");
    }
});
onAction("data-mn-emoji", el => saveMentor({ emoji: el.dataset.mnEmoji }));
onAction("data-mn-color", el => saveMentor({ color: el.dataset.mnColor }));
