/* templates.js: starter sets of habits. Adding a template never replaces data; every habit stays editable. */
export const TEMPLATES = [
    { id: "bcs", name: "BCS preparation", desc: "A BCS group with English and Bangla grammar and literature, maths, science, affairs, practice questions", group: "BCS preparation", groupIcon: "🎓", habits: [
            { name: "English grammar", cat: "Study", type: "num", unit: "minutes", target: 60, by: "morning" },
            { name: "English literature", cat: "Study", type: "num", unit: "minutes", target: 45 },
            { name: "Bangla grammar", cat: "Study", type: "num", unit: "minutes", target: 60 },
            { name: "Bangla literature", cat: "Study", type: "num", unit: "minutes", target: 45 },
            { name: "Mathematics", cat: "Study", type: "num", unit: "minutes", target: 60 },
            { name: "General science", cat: "Study", type: "num", unit: "minutes", target: 45 },
            { name: "Bangladesh affairs", cat: "Study", type: "num", unit: "minutes", target: 45 },
            { name: "International affairs", cat: "Study", type: "num", unit: "minutes", target: 45 },
            { name: "Questions solved", cat: "Study", type: "num", unit: "questions", target: 50 },
            { name: "Revision", cat: "Study", type: "num", unit: "minutes", target: 30 }
        ] },
    { id: "routine", name: "Daily routine", desc: "Wake up, bedtime, meal times, water, exercise", habits: [
            { name: "Wake up", cat: "Self care", type: "time", target: "06:30" },
            { name: "Bedtime", cat: "Self care", type: "time", target: "23:00" },
            { name: "Breakfast", cat: "Health", type: "time", target: "09:00" },
            { name: "Lunch", cat: "Health", type: "time", target: "14:00" },
            { name: "Dinner", cat: "Health", type: "time", target: "21:00" },
            { name: "Water", cat: "Health", type: "num", unit: "glasses", target: 8 },
            { name: "Exercise", cat: "Health", type: "num", unit: "minutes", target: 30, freq: { t: "weekly", n: 4 } }
        ] },
    { id: "fun", name: "Entertainment log", desc: "TV episodes, movies, gaming", habits: [
            { name: "TV episodes", cat: "Entertainment", type: "num", unit: "episodes", mpu: 40 },
            { name: "Movies watched", cat: "Entertainment", type: "num", unit: "movies", mpu: 110 },
            { name: "Gaming", cat: "Entertainment", type: "num", unit: "minutes" }
        ] },
    { id: "student", name: "Student", desc: "Classes, self-study, homework, revision, practice", habits: [
            { name: "Attend classes", cat: "Study", type: "yes", freq: { t: "weekdays" } },
            { name: "Self-study", cat: "Study", type: "num", unit: "minutes", target: 120 },
            { name: "Homework tasks", cat: "Study", type: "num", unit: "tasks" },
            { name: "Revision", cat: "Study", type: "num", unit: "minutes", target: 45 },
            { name: "Practice problems", cat: "Study", type: "num", unit: "problems", target: 20 }
        ] },
    { id: "jobs", name: "Job seeker", desc: "Applications, networking, skills, CV, interview practice", habits: [
            { name: "Applications sent", cat: "Work", type: "num", unit: "applications", target: 3, freq: { t: "weekdays" } },
            { name: "Networking messages", cat: "Work", type: "num", unit: "messages", target: 2 },
            { name: "Skill practice", cat: "Work", type: "num", unit: "minutes", target: 60 },
            { name: "CV and portfolio work", cat: "Work", type: "num", unit: "minutes", target: 30 },
            { name: "Interview practice", cat: "Work", type: "num", unit: "minutes", target: 30 }
        ] },
    { id: "area_health", kind: "life_area", icon: "💚", name: "Health", desc: "Movement, hydration, sleep rhythm, and recovery", habits: [
            { name: "Daily walk", cat: "Health", type: "num", unit: "minutes", target: 30 },
            { name: "Drink water", cat: "Health", type: "num", unit: "glasses", target: 8 },
            { name: "Stretch or mobility", cat: "Health", type: "num", unit: "minutes", target: 10 },
            { name: "Wind down before bed", cat: "Self care", type: "yes" }
        ] },
    { id: "area_learning", kind: "life_area", icon: "📚", name: "Learning", desc: "Focused reading, active recall, and reflection notes", habits: [
            { name: "Read nonfiction", cat: "Study", type: "num", unit: "pages", target: 15 },
            { name: "Skill practice", cat: "Study", type: "num", unit: "minutes", target: 30 },
            { name: "Review notes", cat: "Study", type: "yes", freq: { t: "weekly", n: 4 } }
        ] },
    { id: "area_work", kind: "life_area", icon: "💼", name: "Work", desc: "Deep focus blocks, top priorities, and shutdown", habits: [
            { name: "Plan top 3 priorities", cat: "Work", type: "yes", freq: { t: "weekdays" } },
            { name: "Deep work block", cat: "Work", type: "num", unit: "minutes", target: 60, freq: { t: "weekdays" } },
            { name: "End-of-day shutdown", cat: "Work", type: "yes", freq: { t: "weekdays" } }
        ] },
    { id: "area_relationships", kind: "life_area", icon: "🤝", name: "Relationships", desc: "Stay present and connected with people who matter", habits: [
            { name: "Check in with someone", cat: "Relationships", type: "yes", freq: { t: "weekly", n: 3 } },
            { name: "Unplugged quality time", cat: "Relationships", type: "num", unit: "minutes", target: 30 }
        ] },
    { id: "area_home", kind: "life_area", icon: "🏡", name: "Home", desc: "Low-effort resets to keep living spaces calm", habits: [
            { name: "10-minute tidy reset", cat: "Home", type: "num", unit: "minutes", target: 10 },
            { name: "Weekly laundry or prep", cat: "Home", type: "yes", freq: { t: "weekly", n: 1 } }
        ] },
    { id: "area_finances", kind: "life_area", icon: "💰", name: "Finances", desc: "Light awareness of spending, bills, and savings", habits: [
            { name: "Log daily spending", cat: "Finances", type: "yes" },
            { name: "Weekly budget check-in", cat: "Finances", type: "yes", freq: { t: "weekly", n: 1 } }
        ] },
    { id: "area_creativity", kind: "life_area", icon: "🎨", name: "Creativity", desc: "Make room for writing, sketching, music, or play", habits: [
            { name: "Creative session", cat: "Creativity", type: "num", unit: "minutes", target: 25, freq: { t: "weekly", n: 4 } },
            { name: "Capture one idea", cat: "Creativity", type: "yes" }
        ] }
];
