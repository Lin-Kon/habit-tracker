import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

test.beforeEach(async ({ page }) => {
    const base = seedState();
    const d = new Date();
    const pad = n => String(n).padStart(2, "0");
    const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    base.habits.push({
        id: "e2e-read",
        name: "Reading",
        cat: base.cats?.[0]?.id || "health",
        type: "num",
        unit: "minutes",
        target: 30,
        timer: true,
        color: "#2d5a3d",
        created: today,
        done: { [today]: 45 },
        ent: { [today]: [{ t: "16:15", d: 2700 }] }
    });
    base.settings.rollover = 4;
    base.settings.sleep = { start: "01:00", end: "09:00", on: true, active: null };

    await page.addInitScript(s => {
        if (!sessionStorage.getItem("seeded")) {
            localStorage.setItem("habit-tracker-v1", s);
            sessionStorage.setItem("seeded", "1");
        }
    }, JSON.stringify(base));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

test("Log timeline renders AM/PM, duration tooltips, and sleep band", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));

    await page.goto("/");
    await page.locator('.date-strip .date-pill').first().click();
    await page.locator('[data-nav="1"]').click();

    await expect(page.locator("#view")).toContainText("Timers this day");
    await expect(page.locator(".tline .axis")).toContainText("4 AM");
    await expect(page.locator(".tline .axis")).toContainText("4 PM");
    await expect(page.locator("#view")).toContainText("4:15 PM");
    await expect(page.locator('.tline .trk i[title*="Reading"]').first()).toHaveAttribute("title", /Reading · 45/);
    await expect(page.locator(".tline .trk .sleep-band").first()).toHaveAttribute("title", "Sleep: 1:00 AM – 9:00 AM");
    expect(errors).toEqual([]);
});
