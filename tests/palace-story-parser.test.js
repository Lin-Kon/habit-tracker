import assert from "node:assert/strict";
import test from "node:test";
import { parsePalaceDescription } from "../js/domain/palace-story-parser.js";
import { createPalace } from "../js/domain/memory-palace.js";

test("parsePalaceDescription parses L-shape childhood home with reversed compass phrasing", () => {
    const input = "my childhood home had 4 room in l shape. the master bedroom was at the west north side. the main gate was east north side.";
    const parsed = parsePalaceDescription(input);

    assert.equal(parsed.name, "Childhood Home");
    assert.equal(parsed.theme, "home");
    assert.equal(parsed.layout, "l-shape");
    assert.equal(parsed.requestedCount, 4);
    assert.equal(parsed.zones.length, 4);

    // Entrance/gate should be sorted first in the route.
    assert.equal(parsed.zones[0].name, "Main Gate");
    assert.equal(parsed.zones[0].compass, "NE");
    assert.equal(parsed.zones[0].compassLabel, "North-East");

    const master = parsed.zones.find(z => z.name === "Master Bedroom");
    assert.ok(master, "Expected Master Bedroom zone");
    assert.equal(master.compass, "NW");
    assert.equal(master.compassLabel, "North-West");

    const placeholders = parsed.zones.filter(z => z.placeholder);
    assert.equal(placeholders.length, 2);
});

test("parsePalaceDescription handles inverted compass clauses and creates valid palace", () => {
    const input = "Our old library is U-shaped. At the north side there is a reading desk. To the west lies the archive. In the south-east corner sits the foyer.";
    const parsed = parsePalaceDescription(input);

    assert.equal(parsed.theme, "library");
    assert.equal(parsed.layout, "u-shape");
    assert.equal(parsed.zones.length, 3);
    assert.equal(parsed.zones[0].name, "Foyer");
    assert.equal(parsed.zones[0].compass, "SE");

    const res = createPalace({
        name: parsed.name,
        theme: parsed.theme,
        subtitle: parsed.subtitle,
        story: parsed.story,
        rooms: parsed.rooms,
    });
    assert.equal(res.ok, true);
    assert.equal(res.palace.rooms.length, 3);
    assert.equal(res.palace.story, input);
});

test("parsePalaceDescription handles empty input safely", () => {
    const parsed = parsePalaceDescription("   ");
    assert.equal(parsed.name, "");
    assert.equal(parsed.zones.length, 0);
    assert.equal(parsed.layout, null);
});

test("parsePalaceDescription parses comma-separated rooms without compass directions", () => {
    const parsed = parsePalaceDescription("My garden courtyard has a koi pond, rose arch, and stone bench.");
    assert.equal(parsed.theme, "nature");
    assert.equal(parsed.layout, "courtyard");
    assert.equal(parsed.zones.length, 3);
    assert.deepEqual(
        parsed.zones.map(z => z.name).sort(),
        ["Koi Pond", "Rose Arch", "Stone Bench"],
    );
});
