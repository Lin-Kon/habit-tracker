// Exports pure-data sample and dialogue modules into packs/samples/*.json and
// packs/locales/*.json, recomputing byte sizes and SHA-256 hashes in packs/manifest.json.
// The original JS modules stay in place as offline fallbacks.
//
// Usage:
//   node tools/build-packs.mjs
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./shell-list.mjs";
import { validatePackManifest } from "../js/domain/pack-manifest.js";

import {
    makeSample,
    makeSampleGoals,
    makeSampleNotifications,
} from "../js/domain/sample/habits-sample.js";
import {
    makeSampleTasks,
    makeSampleKnowledgeBank,
    makeSamplePeriodReflections,
    makeSamplePeriodPlans,
    makeSampleReviews,
    makeSampleMoodLogs,
    makeSampleLikings,
    makeSamplePromises,
    makeSampleCooldowns,
    makeSampleProfile,
    makeSampleRoutine,
    makeSampleMentorState,
    makeSampleFocusMode,
    makeSampleBaseProgression,
} from "../js/domain/sample/lifeos-sample.js";
import { makeSampleMemoryPalaces } from "../js/domain/sample/palace-sample.js";
import {
    makeSampleFriends,
    makeSampleFriendMessages,
    makeSampleGarden,
} from "../js/domain/sample/social-sample.js";

import {
    FRIEND_STYLE_TIPS,
    STYLE_GREETINGS,
    INTENT_REPLIES,
    FRIEND_RECOMMENDATIONS,
} from "../js/domain/dialogue/friend-dialogue.js";
import { CAT_PROFILE, CAT_PROACTIVE_LINES } from "../js/domain/dialogue/pet-cat.js";
import { DOG_PROFILE, DOG_PROACTIVE_LINES } from "../js/domain/dialogue/pet-dog.js";
import { SNAKE_PROFILE, SNAKE_PROACTIVE_LINES } from "../js/domain/dialogue/pet-snake.js";
import { BIRD_PROFILE, BIRD_PROACTIVE_LINES } from "../js/domain/dialogue/pet-bird.js";
import { RECOMMENDATION_CATEGORIES, CORRECTION_TOPICS, RECOMMENDATION_CATALOG } from "../js/domain/mentor-recommendations.js";
import { STORY_CATEGORIES, VIGNETTES, CHARACTER_ARCS } from "../js/domain/story-library.js";
import { TEMPLATE_CATEGORIES, TEMPLATE_STYLES, BUILTIN_SVG_TEMPLATES } from "../js/domain/palace-template-catalog.js";
import { SCIENCE_PAPERS, LOCALE_SCIENCE_NOTES } from "../js/domain/science-notes.js";
import { getLocalePack } from "../js/ui/chat/core/chat-locale.js";

const PACKS_DIR = path.join(ROOT_DIR, "packs");
const MANIFEST_PATH = path.join(PACKS_DIR, "manifest.json");
const PACK_VERSION = "1.0.0";

const PACK_SPECS = [
    {
        id: "sample-habits",
        category: "samples",
        locale: "en",
        url: "./packs/samples/habits-sample.json",
        label: "Sample habits, goals & notifications",
        build: () => ({
            habits: makeSample(),
            goals: makeSampleGoals(),
            notifications: makeSampleNotifications(),
        }),
    },
    {
        id: "sample-lifeos",
        category: "samples",
        locale: "en",
        url: "./packs/samples/lifeos-sample.json",
        label: "Sample Life OS workspace data",
        build: () => ({
            tasks: makeSampleTasks(),
            knowledgeBank: makeSampleKnowledgeBank(),
            periodReflections: makeSamplePeriodReflections(),
            periodPlans: makeSamplePeriodPlans(),
            reviews: makeSampleReviews(),
            moodLogs: makeSampleMoodLogs(),
            likings: makeSampleLikings(),
            promises: makeSamplePromises(),
            cooldowns: makeSampleCooldowns(),
            profile: makeSampleProfile(),
            routine: makeSampleRoutine(),
            mentorState: makeSampleMentorState(),
            focusMode: makeSampleFocusMode(),
            baseProgression: makeSampleBaseProgression(),
        }),
    },
    {
        id: "sample-palace",
        category: "samples",
        locale: "en",
        url: "./packs/samples/palace-sample.json",
        label: "Sample memory palaces",
        build: () => ({
            memoryPalaces: makeSampleMemoryPalaces(),
        }),
    },
    {
        id: "sample-social",
        category: "samples",
        locale: "en",
        url: "./packs/samples/social-sample.json",
        label: "Sample friends, messages & garden",
        build: () => ({
            friends: makeSampleFriends(),
            friendMessages: makeSampleFriendMessages(),
            garden: makeSampleGarden(),
        }),
    },
    {
        id: "locale-friend-dialogue",
        category: "locales",
        locale: "en",
        url: "./packs/locales/friend-dialogue.json",
        label: "Friend dialogue lines",
        build: () => ({
            styleTips: FRIEND_STYLE_TIPS,
            styleGreetings: STYLE_GREETINGS,
            intentReplies: INTENT_REPLIES,
            recommendations: FRIEND_RECOMMENDATIONS,
        }),
    },
    {
        id: "locale-pet-cat",
        category: "locales",
        locale: "en",
        url: "./packs/locales/pet-cat.json",
        label: "Cat companion dialogue (Tom)",
        build: () => ({
            profile: CAT_PROFILE,
            proactiveLines: CAT_PROACTIVE_LINES,
        }),
    },
    {
        id: "locale-pet-dog",
        category: "locales",
        locale: "en",
        url: "./packs/locales/pet-dog.json",
        label: "Dog companion dialogue (Biscuit)",
        build: () => ({
            profile: DOG_PROFILE,
            proactiveLines: DOG_PROACTIVE_LINES,
        }),
    },
    {
        id: "locale-pet-snake",
        category: "locales",
        locale: "en",
        url: "./packs/locales/pet-snake.json",
        label: "Snake companion dialogue (Noodle)",
        build: () => ({
            profile: SNAKE_PROFILE,
            proactiveLines: SNAKE_PROACTIVE_LINES,
        }),
    },
    {
        id: "locale-pet-bird",
        category: "locales",
        locale: "en",
        url: "./packs/locales/pet-bird.json",
        label: "Bird companion dialogue (Peep)",
        build: () => ({
            profile: BIRD_PROFILE,
            proactiveLines: BIRD_PROACTIVE_LINES,
        }),
    },
    {
        id: "chat-locale-en",
        category: "locales",
        locale: "en",
        url: "./packs/locales/chat-en.json",
        label: "Companion chat locale pack (English)",
        build: () => getLocalePack("en"),
    },
    {
        id: "chat-locale-bn",
        category: "locales",
        locale: "bn",
        url: "./packs/locales/chat-bn.json",
        label: "Companion chat locale pack (Bengali)",
        build: () => getLocalePack("bn"),
    },
    {
        id: "chat-locale-bn-roman",
        category: "locales",
        locale: "bn-roman",
        url: "./packs/locales/chat-bn-roman.json",
        label: "Companion chat locale pack (Banglish)",
        build: () => getLocalePack("bn-roman"),
    },
    {
        id: "intel-mentor-recommendations",
        category: "intel",
        locale: "en",
        url: "./packs/intel/mentor-recommendations.json",
        label: "Curated mentor recommendations catalog",
        build: () => ({
            categories: RECOMMENDATION_CATEGORIES,
            correctionTopics: CORRECTION_TOPICS,
            items: RECOMMENDATION_CATALOG,
        }),
    },
    {
        id: "intel-story-library",
        category: "intel",
        locale: "en",
        url: "./packs/intel/story-library.json",
        label: "Story vignettes & character arcs catalog",
        build: () => ({
            categories: STORY_CATEGORIES,
            vignettes: VIGNETTES,
            characterArcs: CHARACTER_ARCS,
        }),
    },
    {
        id: "intel-palace-templates",
        category: "intel",
        locale: "en",
        url: "./packs/intel/palace-template-catalog.json",
        label: "Memory Palace SVG template catalog",
        build: () => ({
            categories: TEMPLATE_CATEGORIES,
            styles: TEMPLATE_STYLES,
            templates: BUILTIN_SVG_TEMPLATES,
        }),
    },
    {
        id: "intel-science-notes",
        category: "intel",
        locale: "en",
        url: "./packs/intel/science-notes.json",
        label: "Verified peer-reviewed science notes catalog",
        build: () => ({
            papers: SCIENCE_PAPERS,
            localeOverrides: LOCALE_SCIENCE_NOTES,
        }),
    },
];

function digestBuffer(buf) {
    return {
        bytes: buf.byteLength,
        sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    };
}

function readExistingManifest() {
    if (!fs.existsSync(MANIFEST_PATH)) {
        return { version: PACK_VERSION, packs: [] };
    }
    const raw = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
    return {
        version: raw.version || PACK_VERSION,
        packs: Array.isArray(raw.packs) ? raw.packs : [],
    };
}

function assertValidEntry(entry) {
    const res = validatePackManifest(entry);
    if (!res.ok) {
        throw new Error(`Invalid manifest entry for ${entry.id}: ${res.error}`);
    }
    return res.manifest;
}

function main() {
    const existing = readExistingManifest();
    const generatedIds = new Set(PACK_SPECS.map((s) => s.id));
    const preserved = [];

    // Keep hand-authored packs (e.g. locale-en, habit-templates) and refresh their hashes.
    for (const entry of existing.packs) {
        if (generatedIds.has(entry.id)) { continue; }
        const rel = String(entry.url || "").replace(/^\.\//, "");
        const abs = path.join(ROOT_DIR, rel);
        if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
            const { bytes, sha256 } = digestBuffer(fs.readFileSync(abs));
            preserved.push(assertValidEntry({ ...entry, bytes, sha256 }));
        } else {
            preserved.push(assertValidEntry(entry));
        }
    }

    const generated = [];
    for (const spec of PACK_SPECS) {
        const rel = spec.url.replace(/^\.\//, "");
        const abs = path.join(ROOT_DIR, rel);
        fs.mkdirSync(path.dirname(abs), { recursive: true });

        const payload = spec.build();
        const json = `${JSON.stringify(payload, null, 2)}\n`;
        const buf = Buffer.from(json, "utf8");
        fs.writeFileSync(abs, buf);

        const { bytes, sha256 } = digestBuffer(buf);
        const manifest = assertValidEntry({
            id: spec.id,
            category: spec.category,
            locale: spec.locale,
            version: PACK_VERSION,
            url: spec.url,
            bytes,
            sha256,
            label: spec.label,
        });
        generated.push(manifest);
        console.log(`wrote ${rel} (${bytes} B, sha256:${sha256.slice(0, 12)}...)`);
    }

    const manifestOut = {
        version: existing.version || PACK_VERSION,
        packs: [...preserved, ...generated],
    };
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifestOut, null, 2)}\n`, "utf8");
    console.log(`updated packs/manifest.json (${manifestOut.packs.length} packs total: ${preserved.length} preserved, ${generated.length} generated)`);
}

main();
