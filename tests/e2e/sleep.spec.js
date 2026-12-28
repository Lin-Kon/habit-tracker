import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

test.beforeEach(async ({ page }) => {
    const base = seedState();
    const d = new Date();
    const pad = n => String(n).padStart(2, "0");
    const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    base.habits.push({
        id: "e2e-timer",
        name: "Deep Work",
        cat: base.cats?.[0]?.id || "health",
        type: "num",
        unit: "minutes",
        target: 60,
        timer: true,
        color: "#2d5a3d",
        created: today,
        done: {},
        ent: {}
    });
    base.settings.sleep = { start: "01:00", end: "09:00", on: true, active: null, log: {} };

    await page.addInitScript(s => {
        if (!sessionStorage.getItem("seeded")) {
            localStorage.setItem("habit-tracker-v1", s);
            sessionStorage.setItem("seeded", "1");
        }
    }, JSON.stringify(base));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

test("Going to sleep auto-pauses active timer, logs sleep on wake, and shows Sleep consistency in Reports", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));

    await page.goto("/");

    // Expand Quick timer (folded by default) and start a habit timer on Today
    await page.locator('[data-sec="qtimer"] > summary').click();
    await page.locator('.qchip', { hasText: "Deep Work" }).first().click();
    await expect(page.locator("[data-xend]")).toBeVisible();

    // Click Going to sleep -> should auto-pause the running timer
    await page.locator("[data-sleeptog]").click();
    await expect(page.locator("[data-xend]")).toHaveCount(0);
    await expect(page.locator("[data-sleeptog]")).toContainText("Awake");

    // Click Awake -> should log the sleep session
    await page.locator("[data-sleeptog]").click();
    await expect(page.locator("[data-sleeptog]")).toContainText("Sleep");

    // Verify Sleep consistency appears in Insights
    await page.locator("#menu-btn").click();
    await page.locator('#app-menu button[data-view="insights"]').click();
    await expect(page.locator("#view")).toContainText("Sleep consistency");

    expect(errors).toEqual([]);
});
