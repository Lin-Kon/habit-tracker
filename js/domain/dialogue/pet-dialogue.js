import { CAT_PROFILE, CAT_PROACTIVE_LINES } from "./pet-cat.js";
import { DOG_PROFILE, DOG_PROACTIVE_LINES } from "./pet-dog.js";
import { SNAKE_PROFILE, SNAKE_PROACTIVE_LINES } from "./pet-snake.js";
import { BIRD_PROFILE, BIRD_PROACTIVE_LINES } from "./pet-bird.js";

export const PET_PROFILES = {
    cat: CAT_PROFILE,
    dog: DOG_PROFILE,
    snake: SNAKE_PROFILE,
    bird: BIRD_PROFILE,
};

export const PROACTIVE_PET_LINES = {
    cat: CAT_PROACTIVE_LINES,
    dog: DOG_PROACTIVE_LINES,
    snake: SNAKE_PROACTIVE_LINES,
    bird: BIRD_PROACTIVE_LINES,
};

export const USER_CARE_LINES = {
    pet: [
        "Initiated mandatory chin-scratch protocol 🤍",
        "Deployed gentle head pats 🤍",
        "Offered premium behind-the-ear scritches 🤍",
    ],
    feed: [
        "Slid a crunchy bribe across the floor 🍪",
        "Delivered emergency snack rations 🍪",
        "Presented a gourmet treat offering 🍪",
    ],
    play: [
        "Wiggled the feather wand at maximum speed 🎾",
        "Launched the sacred squeaky toy 🎾",
        "Started an impromptu zoomie session 🎾",
    ],
    rest: [
        "Tucked in a warm blanket corner 💤",
        "Activated official nap-time quiet hours 💤",
        "Dimmed the lights for cozy loafing 💤",
    ],
};
