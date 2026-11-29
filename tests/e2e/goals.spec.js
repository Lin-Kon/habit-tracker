// Goals: create a goal, add a measured objective, mark it done, and delete the goal.
import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

test.beforeEach(async ({ page }) => {
    const seed = JSON.stringify({ ...seedState(), settings: { ...seedState().settings, goals: [] } });
    await page.addInitScript(s => {
        if (!sessionStorage.getItem("seeded")) {
            localStorage.setItem("habit-tracker-v1", s);
            sessionStorage.setItem("seeded", "1");
        }
    }, seed);
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

test("a goal and an objective can be added, completed and removed", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("/");
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('[data-ptab="goals"]').click();

    await page.locator("[data-xgnew]").first().click();
    await page.locator("#xg-name").fill("Pass the exam");
    await page.locator("[data-xgsave]").first().click();
    await expect(page.locator("#view")).toContainText("Pass the exam");

    // the new goal opens with the objective form ready
    await page.locator("#xo-name").fill("Finish the syllabus");
    await page.locator("#xo-mode").selectOption("check"); // "done or not" needs no target
    await page.locator("[data-xosave]").first().click();
    await expect(page.locator("#view")).toContainText("Finish the syllabus");

    await page.locator("[data-xocheck]").first().click();
    await expect(page.locator("[data-xocheck]").first()).toContainText("Undo done");

    // delete takes two taps: the first arms it
    await page.locator("[data-xgdel]").first().click();
    await page.locator("[data-xgdel]").first().click();
    await expect(page.locator("#view")).not.toContainText("Pass the exam");
    expect(errors).toEqual([]);
});
