import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

test.beforeEach(async ({ page }) => {
    const base = seedState();
    await page.addInitScript(s => {
        if (!sessionStorage.getItem("seeded")) {
            localStorage.setItem("habit-tracker-v1", s);
            sessionStorage.setItem("seeded", "1");
        }
    }, JSON.stringify(base));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

test("Tasks tab supports create, subtasks, edit, convert to habit, and delete", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));

    await page.goto("/");
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('[data-ptab="tasks"]').click();

    // Create task
    await page.locator("[data-task-new-toggle]").click();
    const addForm = page.locator("#upc-form");
    await addForm.locator('input[name="title"]').fill("Write lab notes");
    await addForm.locator('input[name="estMinutes"]').fill("25");
    await addForm.locator('button[type="submit"]').click();
    await expect(page.locator(".today-tasks")).toContainText("Write lab notes");
    await expect(page.locator(".today-tasks")).toContainText("25 min");

    // Open task detail page to manage subtasks, edit, convert, and delete
    await page.locator('.task-row [data-plan-detail="tasks"]').first().click();
    const subForm = page.locator('form[data-sub-add]');
    await subForm.locator('input[name="title"]').fill("Draft outline");
    await subForm.locator('button[type="submit"]').click();
    await expect(page.locator("#view")).toContainText("Draft outline");
    await expect(page.locator("#view")).toContainText("0/1");

    await page.locator('input[data-sub-toggle]').check();
    await expect(page.locator("#view")).toContainText("1/1");

    await page.locator('button[data-sub-del]').click();
    await expect(page.locator("#view")).toContainText("No subtasks yet.");

    // Modal edit via detail ⋮ overflow menu
    await page.locator("details.los-more-menu > summary").click();
    await page.locator('button[data-task-edit-toggle]').click();
    const editForm = page.locator("#upc-form");
    await editForm.locator('input[name="title"]').fill("Submit lab notes");
    await editForm.locator('button[type="submit"]').click();
    await expect(page.locator("#view")).toContainText("Submit lab notes");

    // Delete task via detail ⋮ overflow menu
    await page.locator("details.los-more-menu > summary").click();
    await page.locator('button[data-task-del]').first().click();
    await expect(page.locator("#view")).not.toContainText("Submit lab notes");

    // Create second task and convert to habit via detail ⋮ overflow menu
    await page.locator("[data-task-new-toggle]").click();
    await addForm.locator('input[name="title"]').fill("Evening stretch");
    await addForm.locator('button[type="submit"]').click();
    await page.locator('.task-row [data-plan-detail="tasks"]').first().click();
    await page.locator("details.los-more-menu > summary").click();
    await page.locator('button[data-task-to-habit]').first().click();
    await page.locator('[data-plan-detail-back="tasks"]').click();
    await page.locator('[data-ptab="overview"]').click();
    await page.locator('[data-ptab="hab"]').first().click();
    await expect(page.locator("#view")).toContainText("Evening stretch");

    expect(errors).toEqual([]);
});

test("Habit tier selector saves priority tier", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));

    await page.goto("/");
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('[data-ptab="hab"]').click();
    await page.locator("[data-first-habit]").click();

    await page.locator("#upc-title").fill("Morning hydration");
    await page.locator("#upc-tier").selectOption("anchor");
    await page.locator('#upc-form button[type="submit"]').click();

    await page.locator('[data-plan-detail="hab"]', { hasText: "Morning hydration" }).first().click();
    await page.locator("details.los-more-menu > summary").click();
    await page.locator('[data-edit]').first().click();
    const tierSel = page.locator('.edit select[data-f="tier"]');
    await expect(tierSel).toHaveValue("anchor");
    await tierSel.selectOption("optional");
    await expect(tierSel).toHaveValue("optional");

    expect(errors).toEqual([]);
});

test("Mood card toggles offline environment and emotion tags", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));

    await page.goto("/");
    await page.locator("[data-mood-toggle]").click();
    const moodDialog = page.locator("dialog.los-form-dialog");
    await expect(moodDialog).toBeVisible();
    const hotBtn = moodDialog.locator('button[data-fd-envtag="hot"]');
    await expect(hotBtn).toHaveAttribute("aria-pressed", "false");
    await hotBtn.click();
    await expect(hotBtn).toHaveAttribute("aria-pressed", "true");

    await hotBtn.click();
    await expect(hotBtn).toHaveAttribute("aria-pressed", "false");

    expect(errors).toEqual([]);
});

test("Task priority sorting and routine Task badge work together", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));

    await page.goto("/");
    await page.locator('.bnav button[data-view="plan"]').click();
    await page.locator('[data-ptab="tasks"]').click();

    const addForm = page.locator("#upc-form");
    await page.locator("[data-task-new-toggle]").click();
    await addForm.locator('input[name="title"]').fill("Low priority errand");
    await addForm.locator('select[name="priority"]').selectOption("low");
    await addForm.locator('input[name="estMinutes"]').fill("15");
    await addForm.locator('button[type="submit"]').click();

    await page.locator("[data-task-new-toggle]").click();
    await addForm.locator('input[name="title"]').fill("Urgent lab report");
    await addForm.locator('select[name="priority"]').selectOption("high");
    await addForm.locator('input[name="estMinutes"]').fill("20");
    await addForm.locator('button[type="submit"]').click();

    const rows = page.locator(".task-row");
    await expect(rows.nth(0)).toContainText("Urgent lab report");
    await expect(rows.nth(0)).toContainText("High");
    await expect(rows.nth(1)).toContainText("Low priority errand");
    await expect(rows.nth(1)).toContainText("Low");

    await page.locator('.bnav button[data-view="home"]').click();
    await page.locator('[data-routine-preset="school"]').click();
    const routineCard = page.locator('section[aria-label="Your daily routine"]');
    await expect(routineCard).toContainText("Urgent lab report");
    await expect(routineCard).toContainText("Task");

    expect(errors).toEqual([]);
});

test("Explore Home cosmetic storefront shows checkout preview", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));

    await page.goto("/");
    await page.locator('.home-utils-more > summary').click();
    await page.locator("[data-explore-open]").click();
    await page.locator("[data-cosmetics-panel] > summary").click();
    await page.locator('button[data-cosmetic-preview="light_lantern"]').click();

    const preview = page.locator('div[aria-label="Cosmetic checkout preview"]');
    await expect(preview).toContainText("Warm Lanterns");
    await expect(preview).toContainText("Cosmetic only");
    await expect(preview).toContainText("Offline preview");

    await preview.locator("[data-cosmetic-preview-close]").click();
    await expect(preview).toHaveCount(0);

    expect(errors).toEqual([]);
});
