import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TODAY, addDays } from "#domain/time-math.js";
import { dateStrip, resolveDateStripDates } from "#ui/kit/date-strip.js";

describe("dateStrip (universal component)", () => {
    it("defaults to the last 7 days ending today for backward compatibility", () => {
        const t = TODAY();
        const days = resolveDateStripDates({ anchorDate: t });
        assert.equal(days.length, 7);
        assert.equal(days[0], addDays(t, -6));
        assert.equal(days[6], t);

        const out = String(dateStrip(t));
        assert.match(out, /aria-label="Last 7 days"/);
        assert.match(out, new RegExp(`data-pickday="${t}" aria-pressed="true"`));
        assert.match(out, />Today</);
    });

    it("supports plain Yesterday and Tomorrow links with no card or date sub-label", () => {
        const t = TODAY();
        const y = addDays(t, -1);
        const tm = addDays(t, 1);
        const out = String(dateStrip(t, {
            dates: [y, tm],
            label: "Yesterday and tomorrow",
            plain: true,
            relativeLabels: true,
            formatSub: () => "",
            className: "home-day-jump",
        }));

        assert.match(out, /class="date-strip date-strip--plain home-day-jump"/);
        assert.match(out, /aria-label="Yesterday and tomorrow"/);
        assert.match(out, new RegExp(`data-pickday="${y}"`));
        assert.match(out, new RegExp(`data-pickday="${tm}"`));
        assert.match(out, />Yesterday</);
        assert.match(out, />Tomorrow</);
        assert.doesNotMatch(out, /<b>/);
        assert.doesNotMatch(out, new RegExp(`data-pickday="${t}"`));
    });

    it("supports custom windows, exclude anchor, custom attr, bounds, and day metadata", () => {
        const anchor = "2027-01-10";
        const days = resolveDateStripDates({ anchorDate: anchor, before: 2, after: 2, includeAnchor: false });
        assert.deepEqual(days, ["2027-01-08", "2027-01-09", "2027-01-11", "2027-01-12"]);

        const out = String(dateStrip({
            activeDate: "2027-01-09",
            anchorDate: anchor,
            before: 1,
            after: 1,
            attr: "data-custom-day",
            label: "Journal dates",
            minDate: "2027-01-09",
            maxDate: "2027-01-10",
            formatLabel: iso => iso.slice(-2),
            getDayMeta: iso => iso === "2027-01-09" ? { badge: "2", dot: true, ariaLabel: "Jan 9, 2 entries" } : null,
        }));

        assert.match(out, /aria-label="Journal dates"/);
        assert.match(out, /data-custom-day="2027-01-09" aria-pressed="true" aria-label="Jan 9, 2 entries"/);
        assert.match(out, /<small class="date-pill-badge">2<\/small>/);
        assert.match(out, /<i class="date-pill-dot" aria-hidden="true"><\/i>/);
        assert.match(out, /data-custom-day="2027-01-11"[^>]*disabled/);
    });

    it("falls back to data-pickday when attr is unsafe", () => {
        const out = String(dateStrip({ dates: ["2027-01-10"], attr: "onclick" }));
        assert.match(out, /data-pickday="2027-01-10"/);
        assert.doesNotMatch(out, /onclick=/);
    });
});
