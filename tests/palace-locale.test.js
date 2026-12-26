import test from "node:test";
import assert from "node:assert/strict";
import {
    DEFAULT_DEV_LOCALE,
    buildCoachPalacePrompt,
    getPalaceTemplate,
    getPalaceTemplatesForLocale,
    reorderLocus,
    createPalace,
    addRoom,
    addLocus,
} from "../js/domain/memory-palace.js";

test("BD localized palace templates support Romanized Bangla, Bangla script, and English", () => {
    assert.equal(DEFAULT_DEV_LOCALE, "BD");

    const roman = getPalaceTemplate("childhood", { country: "BD", style: "bn-roman" });
    assert.equal(roman.label, "Chhotobelar Bari");
    assert.deepEqual(roman.starterZones, ["Baranda", "Uthan", "Aam Gach"]);

    const bangla = getPalaceTemplate("nature", { country: "BD", style: "bn" });
    assert.equal(bangla.label, "বাগান / পুকুর পাড়");
    assert.ok(bangla.starterZones.includes("বাগান"));

    const english = getPalaceTemplate("childhood", { country: "BD", style: "en" });
    assert.equal(english.label, "Childhood Home");
    assert.deepEqual(english.starterZones, ["Veranda", "Courtyard", "Doorway"]);

    const list = getPalaceTemplatesForLocale({ country: "BD", style: "bn-roman" });
    assert.equal(list.length, 6);
});

test("buildCoachPalacePrompt includes only scoped Memory Palace context", () => {
    const palace = createPalace({ name: "Chhotobelar Bari", theme: "childhood" }).palace;
    const withRoom = addRoom(palace, { id: "r1", name: "Uthan" }).palace;
    const prompt = buildCoachPalacePrompt({ palace: withRoom, country: "BD", style: "bn-roman" });
    assert.match(prompt, /country=BD/);
    assert.match(prompt, /Romanized Bangla/);
    assert.match(prompt, /Chhotobelar Bari/);
    assert.match(prompt, /Uthan/);
});

test("reorderLocus moves stops along a room route and guards bounds", () => {
    let p = createPalace({ name: "Test", theme: "home" }).palace;
    p = addRoom(p, { id: "r1", name: "Dorja" }).palace;
    p = addLocus(p, "r1", { id: "l1", anchor: "A", fact: "1" }).palace;
    p = addLocus(p, "r1", { id: "l2", anchor: "B", fact: "2" }).palace;
    p = addLocus(p, "r1", { id: "l3", anchor: "C", fact: "3" }).palace;

    const up = reorderLocus(p, "r1", "l2", -1);
    assert.equal(up.ok, true);
    assert.deepEqual(up.palace.rooms[0].loci.map(l => l.id), ["l2", "l1", "l3"]);

    const edge = reorderLocus(up.palace, "r1", "l2", -1);
    assert.equal(edge.ok, true);
    assert.deepEqual(edge.palace.rooms[0].loci.map(l => l.id), ["l2", "l1", "l3"]);

    assert.equal(reorderLocus(p, "missing", "l1", 1).ok, false);
    assert.equal(reorderLocus(p, "r1", "missing", 1).ok, false);
    assert.equal(reorderLocus(p, "r1", "l1", 0).ok, false);
});

test("updatePalaceMeta validates and clears optional local backdropDataUrl", async () => {
    const { updatePalaceMeta } = await import("../js/domain/memory-palace.js");
    const palace = createPalace({ name: "My Room", theme: "home" }).palace;
    const sample = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";

    const setRes = updatePalaceMeta(palace, { backdropDataUrl: sample });
    assert.equal(setRes.ok, true);
    assert.equal(setRes.palace.backdropDataUrl, sample);

    const badRes = updatePalaceMeta(setRes.palace, { backdropDataUrl: "https://example.com/pic.jpg" });
    assert.equal(badRes.ok, false);

    const cleared = updatePalaceMeta(setRes.palace, { backdropDataUrl: null });
    assert.equal(cleared.ok, true);
    assert.equal(cleared.palace.backdropDataUrl, null);
});

test("updatePalaceMeta validates bgMediaId, clears legacy backdropDataUrl, and registers in media-refs", async () => {
    const { updatePalaceMeta } = await import("../js/domain/memory-palace.js");
    const { collectMediaRefs } = await import("../js/domain/media-refs.js");
    const hashId = "sha256:" + "a".repeat(64);
    const palace = {
        ...createPalace({ name: "Study", theme: "library" }).palace,
        backdropDataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
    };

    const bad = updatePalaceMeta(palace, { bgMediaId: "not-a-hash" });
    assert.equal(bad.ok, false);

    const setRes = updatePalaceMeta(palace, { bgMediaId: hashId });
    assert.equal(setRes.ok, true);
    assert.equal(setRes.palace.bgMediaId, hashId);
    assert.equal(setRes.palace.backdropDataUrl, null);

    const refs = collectMediaRefs({ memoryPalaces: [setRes.palace] });
    assert.equal(refs.has(hashId), true);

    const cleared = updatePalaceMeta(setRes.palace, { bgMediaId: null });
    assert.equal(cleared.ok, true);
    assert.equal(cleared.palace.bgMediaId, null);
});
