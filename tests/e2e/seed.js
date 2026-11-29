// Sample state for the browser tests. Dates are relative to today, so the tests keep working whenever they run.
const day = n => new Date(Date.now() - n * 864e5).toLocaleDateString("en-CA"); // YYYY-MM-DD in local time

export function seedState() {
    const start = day(10);
    const daily = { t: "daily" };
    return {
        v: 6,
        settings: {
            weekStart: 1, weekend: [5, 6], rollover: 4, coachOn: true, promptSeen: true,
            profile: { name: "Sam", tone: "warm", focus: ["move"], at: start },
            goals: [{ id: "g1", name: "Pass the exam", desc: "", status: "active", created: start, obj: [{ id: "o1", name: "Finish the syllabus", mode: "check", done: false, created: start }] }],
        },
        cats: null,
        habits: [
            { id: "r", name: "Read 20 pages", type: "num", unit: "pages", cat: "study", color: "#2f9e6e", created: start, cycles: 3, freq: daily, done: { [day(1)]: 20 }, notes: {}, obj: "o1", by: "morning", target: 20 },
            { id: "e", name: "English grammar", type: "num", unit: "minutes", cat: "study", color: "#3b82c4", created: start, cycles: 3, freq: daily, done: {}, notes: {}, obj: "o1", by: "afternoon", target: 45, timer: true },
            { id: "m", name: "Meditate", type: "yes", cat: "self", color: "#8b5cf6", created: start, cycles: 3, freq: daily, done: {}, notes: {} },
            { id: "w", name: "Drink water", type: "yes", cat: "health", color: "#2f9e6e", created: start, cycles: 3, freq: daily, done: {}, notes: {} },
        ],
    };
}
