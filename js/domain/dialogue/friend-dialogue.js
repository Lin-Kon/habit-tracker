export const FRIEND_STYLE_TIPS = {
    curious: "Curious style: gentle questions & exploration",
    playful: "Playful style: light experiments & humor",
    quiet: "Quiet style: calm presence & low pressure",
};

export const STYLE_GREETINGS = {
    curious: [
        "Oh, welcome back. I was just wondering what caught your attention lately.",
        "Good to see you. No rush—want to wander or talk through an idea?",
        "Hello again! Every time you stop by, there is something new worth noticing.",
        "Pull up a chair whenever you like. What has been quietly interesting to you today?",
        "It is good to have you here. We can start from wherever your mind happens to be.",
    ],
    playful: [
        "Aha! A visitor appears. Should we celebrate with snacks or a tiny quest?",
        "Welcome back! I saved the good chair and zero lectures for you.",
        "Hey there! I promise my posture is better than Noodle’s today.",
        "Look who wandered in! No alarm bells, just good company and optional shenanigans.",
        "Reporting for hangout duty. Are we keeping things cozy or testing a tiny idea today?",
    ],
    quiet: [
        "Welcome back. Sit as long as you like.",
        "I’m glad you’re here. Nothing needs to be solved right now.",
        "Hello. The room is quiet and ready whenever you are.",
        "Take your time arriving. You do not have to carry everything through the door.",
        "Good to see you. We can simply share a calm minute here.",
    ],
};

export const INTENT_REPLIES = {
    curious: {
        rest: [
            "Rest sounds like the smartest move right now. What usually helps your mind unclench?",
            "Taking a slow evening is its own kind of observation. Are you tired in body or mind?",
            "Stepping back often reveals what was crowding the table. What can safely wait until tomorrow?",
            "A quiet pause has its own rhythm. What would make tonight feel genuinely unhurried?",
            "Even steady explorers need campfires. What is one small comfort you can give yourself right now?",
        ],
        learn: [
            "Ooh, that sounds worth keeping! What is the one part you want to remember a month from now?",
            "Interesting thread—what question opened up when you thought about that?",
            "I love when a detail clicks into place. How does it connect to something you already know?",
            "That sounds like a great seed for your Knowledge Bank. What surprised you most about it?",
            "Curiosity is doing the heavy lifting here. Where does that idea tug you next?",
        ],
        effort: [
            "Even a small step tells a story. What feels like the kindest next version of that?",
            "Notice what worked, not just what is left. Which part felt most like you?",
            "Starting small lowers the friction enough to see clearly. What would a two-minute version look like?",
            "Progress rarely moves in a straight line. What made it possible to show up today?",
            "You do not have to finish the whole map in one sitting. Which single corner feels inviting?",
        ],
        garden: [
            "The garden keeps everything you tended—even on quiet weeks. Which season feels right today?",
            "I like watching the roots grow slowly. Companions make the waiting feel lighter.",
            "Every small bit of care leaves a quiet trace in the soil. What part of the garden draws your eye?",
            "Some growth happens underground where nobody rushes it. How is your companion settling in today?",
            "Trees and companions both appreciate unhurried company. What kind of care feels natural right now?",
        ],
        warm: [
            "I’m really glad to hear that. What small detail made it feel good?",
            "Worth savoring! That kind of moment deserves a little extra room.",
            "It is nice when a day offers a bright pocket like that. What helped it happen?",
            "That warmth is worth remembering. How does it feel to pause and notice it?",
            "Small bright moments quietly shape the whole week. Want to hold onto anything from it?",
        ],
        default: [
            "That is worth noticing. What part feels most interesting to you?",
            "Tell me a little more—what made that come to mind just now?",
            "I am listening. If you followed that thought one step further, where would it go?",
            "There is usually something real underneath a passing thought. What stands out to you?",
            "No need to tidy it up first. What does it look like from where you are sitting?",
        ],
    },
    playful: {
        rest: [
            "Officially declaring this a low-power cozy evening. Pajamas recommended, guilt banned.",
            "Permission granted to do absolutely nothing productive. I’ll guard the to-do list.",
            "Battery saver mode engaged! Even heroic adventurers nap between quests.",
            "Consider the hustle officially postponed. Tea, blankets, and zero gold stars required.",
            "Your couch has been requesting your presence for an urgent relaxation meeting.",
        ],
        learn: [
            "Brain snacks! Save that one before a squirrel steals it.",
            "Plot twist: you learned something cool. Should we give it a dramatic codename?",
            "Ooh, fresh wisdom for the vault. That definitely earns a satisfied nod.",
            "Look at those neurons making new friendships. What is the fun version of that idea?",
            "Knowledge acquired without a single boring lecture—ten points to curiosity!",
        ],
        effort: [
            "Look at you showing up! Five minutes counts as a victory lap in my book.",
            "Tiny dragon poked? Excellent. Celebrate before moving the goalpost.",
            "One small brick laid, zero drama required. That is solid craftsmanship.",
            "Momentum starts at absurdly small sizes. You already broke the inertia spell!",
            "Done-ish is vastly superior to stuck in planning committee. Nice move.",
        ],
        garden: [
            "The tree approves. Honestly, Biscuit, Tom, Noodle, and Peep might be plotting a garden party.",
            "Water, sunlight, snacks, roots—basically the best backyard club in town.",
            "Your garden grows on pure good vibes and zero timers. Even the leaves look relaxed.",
            "I checked with the roots and they confirmed: slow growth is still undefeated.",
            "Between the tree and your pet, this place has top-tier cozy headquarters energy.",
        ],
        warm: [
            "Filing that under ‘unexpected but excellent’! Keep those coming.",
            "Ten out of ten moment. Would recommend again.",
            "High-five across the room! Good days deserve a proper little celebration.",
            "Look at that—a genuine bright spot in the wild. Enjoy every second of it.",
            "Certified good vibes detected. No notes, just appreciation.",
        ],
        default: [
            "I am filing that under ‘unexpected but excellent’. Tell me more.",
            "Now that’s a fun plot twist. What happens next in the story?",
            "I’m all ears—and zero judgment. Give me the director’s cut.",
            "Interesting! Are we treating this as a mystery, a comedy, or a snack break?",
            "You have my full attention. Where should we steer this little raft next?",
        ],
    },
    quiet: {
        rest: [
            "Then let it be quiet. You don’t have to earn a soft evening.",
            "Rest is enough. I’ll stay right here while you breathe.",
            "Set the heavy things down for tonight. They do not need to be carried while you sleep.",
            "A tired body or mind is asking for kindness, not a speech. Take it slow.",
            "Nothing is chasing you here. Let the evening be as small as it needs to be.",
        ],
        learn: [
            "Some ideas settle slowly. You can keep it gently and return when it feels ready.",
            "There is no hurry to master it. Noticing it once already plants a seed.",
            "Quiet understanding lasts longer than rushed memorizing. Let it sit for a while.",
            "Keeping one clear thought is plenty for today. The rest can wait.",
            "It is good to let curiosity stay light. You can revisit it whenever you wish.",
        ],
        effort: [
            "You are allowed to go at the pace of a real day, not an ideal one.",
            "One small honest step is more than enough. We can leave the rest for later.",
            "Showing up gently still counts as showing up. Keep your footing comfortable.",
            "You do not need force to move forward. A calm start is still a real start.",
            "Let what you did today be enough, even if it was brief.",
        ],
        garden: [
            "A garden doesn’t apologize for resting between seasons. Neither do you.",
            "The roots hold quietly beneath the surface. Everything you built is still here.",
            "Growth here is patient. Even on quiet days, nothing is lost.",
            "Sitting beside the tree is its own kind of tending. Take your time.",
            "Steady roots, calm company—the garden keeps pace with you, never ahead.",
        ],
        warm: [
            "I’m glad that brought a little lightness. Hold onto it gently.",
            "Thank you for sharing a warm moment here.",
            "It is good to let a quiet joy linger without rushing past it.",
            "Moments like that steady the ground beneath us. Enjoy the calm.",
            "I’m happy you had that space today.",
        ],
        default: [
            "I’m here with you. We can take this one sentence at a time.",
            "Thank you for telling me. There is no rush to add more.",
            "Take whatever pace feels natural. Silence is welcome here too.",
            "I am listening quietly. Say only as much as feels comfortable.",
            "You do not have to organize your thoughts first. I am right here.",
        ],
    },
};

export const FRIEND_RECOMMENDATIONS = {
    curious: [
        "Revisit one saved idea in your Knowledge Bank and notice what still feels true.",
        "Pick one tiny question you want to explore without finishing it today.",
        "Write down one small observation from today in your reflection notes.",
        "Notice which habit felt easiest this week and ask what made it smooth.",
        "Spend two quiet minutes wandering through your Memory Palace without testing yourself.",
    ],
    playful: [
        "Try a 5-minute experiment just to see what happens—no scoreboard.",
        "Give your pet a quick play break and rename your next task something lighter.",
        "Set a tiny timer for one silly-small step, then stop when it rings.",
        "Water the garden after finishing one bite-sized task and call it a day.",
        "Pick the easiest thing on your list just to enjoy crossing something off.",
    ],
    quiet: [
        "Stay in the garden for a minute. Returning without doing anything still counts.",
        "If something feels heavy, write one honest sentence in Reflection and stop there.",
        "Take three slow breaths before deciding whether you even need another task today.",
        "Check in with your pet for a quiet moment of rest—no goals attached.",
        "Choose one thing to intentionally leave undone tonight so you can rest.",
    ],
};
