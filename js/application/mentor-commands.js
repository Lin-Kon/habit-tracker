import { state } from "#domain/state.js";
import { commit } from "./commit.js";

/* mentor-commands.js: mentor persona data and commands (no DOM, no toast). */
export const MENTOR_AVATARS = ["🧑‍🏫", "🧔", "👩‍🏫", "🦉", "🧭", "🌟", "🫶", "🎓"];
export const MENTOR_COLOURS = ["#d98e04", "#0f9f8f", "#b5487a", "#4d7fd1", "#7a6cd8"];
export const mentor = () => (state.settings.mentor ||= { name: "Big Bro", emoji: MENTOR_AVATARS[0], color: MENTOR_COLOURS[0] });

export function saveMentor(patch) {
    const next = { ...patch };
    if ("name" in next) {
        const name = String(next.name ?? "").trim().slice(0, 30);
        if (!name)
            {return { ok: false, error: "Your mentor needs a name.", restore: mentor().name };}
        next.name = name;
    }
    Object.assign(mentor(), next);
    commit();
    return { ok: true };
}
