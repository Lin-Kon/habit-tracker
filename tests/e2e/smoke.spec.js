// Smoke tests: every main screen opens, the core actions work, and nothing throws.
import { test, expect } from "@playwright/test";
import { seedState } from "./seed.js";

test.beforeEach(async ({ page }) => {
    const seed = JSON.stringify(seedState());
    // Seed once per browser session. The app then reads it like any saved data.
    await page.addInitScript(s => {
        if (!sessionStorage.getItem("seeded")) {
            localStorage.setItem("habit-tracker-v1", s);
            sessionStorage.setItem("seeded", "1");
        }
    }, seed);
    // Fonts come from another site. Block them so the run does not depend on the network.
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort());
});

/* Collect uncaught errors for each test and fail on any. */
test.beforeEach(async ({ page }, testInfo) => {
    testInfo.errors = [];
    page.on("pageerror", e => testInfo.errors.push(String(e)));
});
test.afterEach(async ({ page }, testInfo) => {
    void page;
    expect(testInfo.errors, "uncaught page errors").toEqual([]);
});

const tab = (page, view) => page.locator(`.bnav button[data-view="${view}"]`);

test("the app opens on Today with the mentor and habit sections", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".home-hero")).toBeVisible();
    await expect(page.locator(".tr-fg").first()).toBeAttached();
    await page.locator('.today-list-disclosure > summary').click();
    await expect(page.locator(".trow").first()).toBeVisible();
});

test("ticking a habit updates the day count", async ({ page }) => {
    await page.goto("/");
    const disc = page.locator(".today-list-disclosure");
    await disc.locator("> summary").click();
    await expect(disc).toHaveAttribute("open", "");
    const before = await page.locator(".home-hero-top b").innerText();
    const chk = disc.getByRole("button", { name: "Mark Meditate done" });
    await chk.click();
    await expect(page.locator(".home-hero-top b")).not.toHaveText(before);
});

test("sort and category chips reorder the list", async ({ page }) => {
    await page.goto("/");
    await page.locator('.today-list-disclosure > summary').click();
    await page.locator("#tsort-sel").selectOption("name");
    await expect(page.locator(".trow .name").first()).toHaveText("English grammar");
    await page.locator('[data-tcat="health"]').click();
    await expect(page.locator(".trow .name")).toHaveText(["Drink water"]);
});

test("every bottom-bar screen opens", async ({ page }) => {
    await page.goto("/");
    await page.locator(".date-strip .date-pill").nth(5).click();
    await expect(page.locator("#view")).toContainText("Hide done");
    await tab(page, "plan").click();
    await expect(page.locator("h2.los-sh-title")).toHaveText("Plan");
    await page.locator('[data-ptab="hab"]').first().click();
    await expect(page.locator("h2.los-sh-title")).toHaveText("Habits");
    await expect(page.locator("#hvsort")).toBeVisible();
    await page.locator('details:has([aria-label="More options for Habits"]) > summary').click();
    await page.locator("[data-habmanage]").click();
    await expect(page.locator(".hab-mgr")).toBeVisible();
    await page.locator('details:has([aria-label="More options for Habits"]) > summary').click();
    await page.locator("[data-habmanage]").click();
    await page.locator('[data-ptab="overview"]').click();
    await page.locator('[data-ptab="goals"]').first().click();
    await expect(page.locator("#view")).toContainText("Pass the exam");
    await page.locator("#menu-btn").click();
    await page.locator('#app-menu button[data-view="insights"]').click();
    await expect(page.locator("#view")).toContainText("Summary");
    await page.locator('[data-itab="badges"]').first().click();
    await expect(page.locator(".bd").first()).toBeAttached();
    await tab(page, "guide").click();
    await expect(page.locator("#view")).toBeVisible();
    await page.locator("#menu-btn").click();
    await page.locator("#settings-btn").click();
    await expect(page.locator('details[data-sec="pref"]')).toBeAttached();
    await expect(page.locator('details[data-sec="pom"]')).toBeAttached();
    await expect(page.locator('details[data-sec="lock"]')).toBeAttached();
    await tab(page, "home").click();
    await expect(page.locator(".home-hero")).toBeAttached();
});

test("empty Today opens the new-habit form directly", async ({ page }) => {
    await page.goto("/");
    await page.locator("#menu-btn").click();
    await page.locator("#settings-btn").click();
    await page.locator('details[data-sec="test"] > summary').click();
    await page.locator("[data-clear]").click();
    await page.locator('.bnav button[data-view="home"]').click();

    const emptyCard = await page.locator(".home-hero-empty").boundingBox();
    expect(emptyCard.height).toBeLessThan(240);
    await expect(page.locator(".home-ready")).toHaveCount(0);
    await expect(page.locator("[data-first-habit]")).toHaveText("Create your first habit");
    await page.locator("[data-first-habit]").click();
    await expect(page.locator("h2.los-sh-title")).toHaveText("Habits");
    await expect(page.locator("#upc-form")).toBeVisible();
});

test("the month calendar opens a day's detail", async ({ page }) => {
    await page.goto("/");
    await tab(page, "plan").click();
    await page.locator('[data-ptab="cal"]').first().click();
    await page.locator('[data-cmode="month"]').click();
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    await expect(page.locator("[data-calpick]")).toHaveCount(daysInMonth);
    await page.locator("[data-calpick]").nth(10).click();
    await expect(page.locator(".detail")).toBeVisible();
});

test("a timer starts from Today and stops from the Log, saving the time", async ({ page }) => {
    await page.goto("/");
    await page.locator(".today-list-disclosure > summary").click();
    await page.locator('[data-ttoggle="e"]').first().scrollIntoViewIfNeeded();
    await page.locator('[data-ttoggle="e"]').first().click();
    await expect(page.locator('[data-ttoggle="e"]').first()).toHaveAttribute("aria-label", /Pause/);
    await page.locator(".date-strip .date-pill").nth(5).click();
    await expect(page.locator(".runbar")).toBeVisible();
    await page.locator("[data-xend]").first().click();
    await expect(page.locator(".runbar")).toHaveCount(0);
    await expect(page.locator("#toast")).toContainText("Saved");
});

test("the mentor can be renamed and recoloured from Profile", async ({ page }) => {
    await page.goto("/");
    await page.locator("#menu-btn").click();
    await page.locator("#avatar").click();
    await page.locator('[data-pftoggle="mentor"]').click();
    await page.locator("#mn-name").fill("Big Sis");
    await page.locator("#mn-name").dispatchEvent("change");
    await page.locator('[data-mn-color="#0f9f8f"]').click();
    await tab(page, "home").click();
    await expect(page.locator(".mname")).toHaveText("Big Sis");
});

test.describe("offline support", () => {
    test.use({ serviceWorkers: "allow" });

    test("the app works offline after the first visit", async ({ page, context }) => {
        await page.goto("/?sw=1");
        // Wait until sw.js finishes install (all 82 SHELL files cached) and activates:
        await page.evaluate(async () => {
            await navigator.serviceWorker.ready;
            if (!navigator.serviceWorker.controller) {
                await new Promise(resolve => {
                    navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true });
                });
            }
        });
        await context.setOffline(true);
        await page.reload();
        await expect(page.locator(".home-hero")).toBeVisible();
        await context.setOffline(false);
    });
});
// npx playwright test tests/e2e/smoke.spec.js:120 --project=phone-chromium --trace on
test("header menu, More submenu, quick-adjust timer chips, and Make main switch work", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#menu-btn")).toBeVisible();
    await expect(page.locator("#hdr-date")).toHaveCount(0);
    await expect(page.locator("#cmd-btn")).toBeVisible();
    await expect(page.locator("#notif-btn")).toBeVisible();

    await page.locator("#menu-btn").click();
    await expect(page.locator("#avatar")).toBeVisible();
    await expect(page.locator("#settings-btn")).toBeVisible();
    await page.locator("#menu-btn").click();

    await page.locator(".today-list-disclosure > summary").click();
    await page.locator('[data-ttoggle="e"]').first().scrollIntoViewIfNeeded();
    await page.locator('[data-ttoggle="e"]').first().click();
    await expect(page.locator(".tadj")).toBeVisible();
    await page.locator('[data-xadj="run"][data-delta="10"]').click();
    await expect(page.locator(".bigt")).toContainText("0:10:");

    // 1. Grab the first available background habit dynamically from the dropdown
    const bgOption = page.locator('#xbgsel option:not([value=""])').first();
    const bgId = await bgOption.getAttribute('value');
    const bgName = (await bgOption.textContent()).trim();
    // 2. Select it as background and verify the Background card appears
    await page.locator("#xbgsel").selectOption(bgId);
    await expect(page.locator('.hcard.bgc .hname')).toContainText(bgName);
    // 3. Click "Make main" specifically inside the Background card (avoids top-bar collisions)
    await page.locator('.hcard.bgc [data-xswapbg]').click();
    // 4. Verify the Background card cleared and the Main card now shows that exact habit
    await expect(page.locator('.hcard.bgc [data-xswapbg]')).toHaveCount(0);
    await expect(page.locator('.hcard.main .hname')).toContainText(bgName);
});
