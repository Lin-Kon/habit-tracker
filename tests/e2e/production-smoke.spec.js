import { test, expect } from "@playwright/test";

test("app boots cleanly with no uncaught errors, failed requests, or bad JS MIME types", async ({ page }) => {
    const pageErrors = [];
    const consoleErrors = [];
    const failedRequests = [];
    const badResponses = [];

    // Attach all listeners BEFORE navigating so early startup errors are caught.
    page.on("pageerror", err => pageErrors.push(err.message));
    page.on("console", msg => {
        if (msg.type() === "error") {consoleErrors.push(msg.text());}
    });
    page.on("requestfailed", req => {
        failedRequests.push(`${req.url()} (${req.failure()?.errorText || "failed"})`);
    });
    page.on("response", res => {
        const url = res.url();
        const status = res.status();
        if (status >= 400) {
            badResponses.push(`${status} ${url}`);
            return;
        }
        if (url.endsWith(".js") || url.includes(".js?")) {
            const ct = res.headers()["content-type"] || "";
            if (!/^(application|text)\/javascript\b/i.test(ct)) {
                badResponses.push(`Bad JS MIME "${ct}" for ${url}`);
            }
        }
    });

    // Fonts come from another site; block them so the smoke check does not depend on external DNS.
    await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.fulfill({ status: 200, contentType: "text/css", body: "" }));

    await page.goto("/");
    await expect(page.locator("body")).toBeVisible();

    // Verify IndexedDB is usable.
    const idbOk = await page.evaluate(() => new Promise(resolve => {
        const req = indexedDB.open("lifeos-smoke-check", 1);
        req.onerror = () => resolve(false);
        req.onsuccess = () => {
            req.result.close();
            indexedDB.deleteDatabase("lifeos-smoke-check");
            resolve(true);
        };
    }));
    expect(idbOk).toBe(true);

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join("; ")}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join("; ")}`).toEqual([]);
    expect(failedRequests, `Failed requests: ${failedRequests.join("; ")}`).toEqual([]);
    expect(badResponses, `Bad HTTP/MIME responses: ${badResponses.join("; ")}`).toEqual([]);
});

test.describe("service worker", () => {
    test.use({ serviceWorkers: "allow" });

    test("service worker registers, precaches assets, and supports offline reload", async ({ page, context }) => {
        await page.goto("/?sw=1");

        const swState = await page.evaluate(async () => {
            if (!("serviceWorker" in navigator)) {return { supported: false };}
            const reg = await navigator.serviceWorker.ready;
            const keys = await caches.keys();
            const cachedUrls = [];
            for (const key of keys) {
                const cache = await caches.open(key);
                const reqs = await cache.keys();
                cachedUrls.push(...reqs.map(r => new URL(r.url).pathname));
            }
            return {
                supported: true,
                active: Boolean(reg.active),
                keys,
                cachedUrls
            };
        });

        expect(swState.supported).toBe(true);
        expect(swState.active).toBe(true);
        expect(swState.keys.length).toBeGreaterThan(0);
        expect(swState.cachedUrls.some(u => u.endsWith("/vendor/@lin-kon/qr-data-share/qr.js"))).toBe(true);

        // Verify offline reload works from precache.
        await context.setOffline(true);
        await page.reload({ waitUntil: "domcontentloaded" });
        await expect(page.locator("body")).toBeVisible();
        await context.setOffline(false);
    });
});
