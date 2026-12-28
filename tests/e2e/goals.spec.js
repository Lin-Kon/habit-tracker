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
    await page.locator("#upc-name").fill("Pass the exam");
    await page.locator('#upc-form button[type="submit"]').click();
    await expect(page.locator("#view")).toContainText("Pass the exam");

    // the new goal opens with the objective form ready
    await page.locator("#xo-name").fill("Finish the syllabus");
    await page.locator("#xo-mode").selectOption("check"); // "done or not" needs no target
    await page.locator("[data-xosave]").first().click();
    await expect(page.locator("#view")).toContainText("Finish the syllabus");

    await page.locator("[data-xocheck]").first().click();
    await expect(page.locator("[data-xocheck]").first()).toHaveAttribute("aria-pressed", "true");

    // delete lives in the detail ⋮ overflow menu and takes two taps (re-open after re-render)
    await page.locator('details.los-more-menu > summary').click();
    await page.locator('[data-xgdel]').first().click();
    await page.locator('details.los-more-menu > summary').click();
    await page.locator('[data-xgdel]').first().click();
    await expect(page.locator("#view")).not.toContainText("Pass the exam");
    expect(errors).toEqual([]);
});

test("a goal and an objective can be edited", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.goto("/");
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('[data-ptab="goals"]').click();

    await page.locator("[data-xgnew]").first().click();
    await page.locator("#upc-name").fill("Original goal");
    await page.locator('#upc-form button[type="submit"]').click();
    await expect(page.locator("#view")).toContainText("Original goal");

    await page.locator("#xo-name").fill("Original objective");
    await page.locator("#xo-mode").selectOption("num");
    await page.locator("#xo-target").fill("10");
    await page.locator("#xo-unit").fill("pages");
    await page.locator("[data-xosave]").first().click();
    await expect(page.locator("#view")).toContainText("Original objective");

    // edit the goal via the detail ⋮ overflow menu
    await page.locator('details.los-more-menu > summary').click();
    await page.locator('[data-xgedit]').first().click();
    await page.locator("#upc-name").fill("Updated goal");
    await page.locator('#upc-form button[type="submit"]').click();
    await expect(page.locator("#view")).toContainText("Updated goal");

    // edit the objective
    await page.locator("[data-xoedit]").first().click();
    await page.locator("#xoe-name").fill("Updated objective");
    await page.locator("#xoe-target").fill("20");
    await page.locator("#xoe-unit").fill("chapters");
    await page.locator("[data-xoeditsave]").first().click();
    await expect(page.locator("#view")).toContainText("Updated objective");
    await expect(page.locator("#view")).toContainText("0 of 20 chapters");

    expect(errors).toEqual([]);
});
