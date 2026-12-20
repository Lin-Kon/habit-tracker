import { test, expect } from "@playwright/test";

test.describe("Optional Cloud Account & Data Sharing Settings", () => {
    test("toggles opt-in status and slice preferences and persists across reloads", async ({ page }) => {
        await page.goto("/?view=set");

        // Open the Cloud account & data sharing accordion
        const section = page.locator('details[data-sec="acct"]');
        await expect(section).toBeAttached();
        await section.locator("summary").click();

        // Verify default "Offline Root" badge
        await expect(section.locator(".set-badge")).toHaveText("Offline Root");

        // Toggle opt-in checkbox
        const optInCheckbox = section.locator("input[data-acct-optin]");
        await expect(optInCheckbox).not.toBeChecked();
        await optInCheckbox.check();

        // Verify badge updates to "Opted In"
        await expect(section.locator(".set-badge")).toHaveText("Opted In");

        // Toggle "Goals & milestones" share slice
        const goalsCheckbox = section.locator('input[data-acct-slice="goals"]');
        await expect(goalsCheckbox).not.toBeChecked();
        await goalsCheckbox.check();

        // Wait briefly for async IndexedDB persistence, then reload on Settings view
        await page.waitForTimeout(150);
        await page.goto("/?view=set");
        await page.locator('details[data-sec="acct"] summary').click();

        await expect(page.locator('details[data-sec="acct"] .set-badge')).toHaveText("Opted In");
        await expect(page.locator("input[data-acct-optin]")).toBeChecked();
        await expect(page.locator('input[data-acct-slice="goals"]')).toBeChecked();
    });
});
