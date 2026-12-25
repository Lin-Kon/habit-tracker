import { coachNote, coachOn } from "#domain/coach.js";
import { safeColor } from "#domain/habits.js";

import { MENTOR_AVATARS, MENTOR_COLOURS, mentor, saveMentor } from "#application/mentor-commands.js";

import { html } from "#ui/kit/template.js";
import { toast } from "#ui/kit/toast.js";
import { onAction, onInput } from "#ui/kit/ui-kit.js";

export { MENTOR_AVATARS, MENTOR_COLOURS, mentor, saveMentor };

/* mentor.js: the mentor persona UI (cards and input handlers). */
/* The persona card shown at the top of Today. Hidden when coach notes are turned off. */
export function mentorCard() {
    if (!coachOn()) { return ""; }
    const m = mentor();
    return html`
        <section class="mentor" style="--m:${safeColor(m.color)}">
            <span class="mav" aria-hidden="true">${m.emoji}</span>
            <div class="grow"><b class="mname">${m.name}</b>
                <p class="mmsg">${coachNote()}</p>
            </div>
            <button type="button" class="nb mentor-chat-btn" data-chat-coach="1">Chat</button>
        </section>`;
}
/* The persona editor, shown on the Profile screen. */
export function mentorEditor() {
    const m = mentor();
    return html`
        <div class="gcard">
            <b>My mentor</b>
            <p class="meta">A friendly voice that cheers your small steps. Name it, give it a face and a colour.</p>
            <label class="note" for="mn-name">Mentor name</label>
            <input id="mn-name" maxlength="30" value="${m.name}" autocomplete="off">
            <label class="note">Face</label>
            <div class="ip">${MENTOR_AVATARS.map(e => html`
                <button type="button" data-mn-emoji="${e}" aria-pressed="${String(m.emoji === e)}" aria-label="Face ${e}">${e}</button>`)}
            </div>
            <label class="note">Colour</label>
            <div class="sw">${MENTOR_COLOURS.map(c => html`
                <button type="button" data-mn-color="${c}" style="--c:${c}" aria-pressed="${String(m.color === c)}" aria-label="Colour ${c}"></button>`)}
            </div>
        </div>`;
}
onInput("mn-name", el => {
    const res = saveMentor({ name: el.value });
    if (!res.ok) {
        el.value = res.restore;
        toast(res.error, false, { tone: "err" });
    } else {
        toast("Mentor name saved.", false, { tone: "ok", duration: 1500 });
    }
});
onAction("data-mn-emoji", el => {
    saveMentor({ emoji: el.dataset.mnEmoji });
    toast("Mentor face updated.", false, { tone: "ok", duration: 1500 });
});
onAction("data-mn-color", el => {
    saveMentor({ color: el.dataset.mnColor });
    toast("Mentor colour updated.", false, { tone: "ok", duration: 1500 });
});
