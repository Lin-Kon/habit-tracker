import test from "node:test";
import assert from "node:assert/strict";
import {
    cycleVoiceLang,
    defaultVoiceLangFromSettings,
    getVoiceLangMeta,
    normalizeEnabledVoiceLangs,
    normalizeVoiceLangCode,
    normalizeVoiceSettings,
    resolveVoiceEngine,
    voiceLangAriaLabel,
    voiceLangLabel,
    voiceLangToBcp47,
} from "#domain/voice-prefs.js";

test("defaultVoiceLangFromSettings respects enabledLangs, palacePrefs, and browser locale", () => {
    assert.equal(defaultVoiceLangFromSettings({ palacePrefs: { localeStyle: "bn-roman" } }, "en-US"), "bn");
    assert.equal(defaultVoiceLangFromSettings({ palacePrefs: { localeStyle: "bn" } }, "en-US"), "bn");
    assert.equal(defaultVoiceLangFromSettings({ palacePrefs: { localeStyle: "en" } }, "bn-BD"), "en");
    assert.equal(defaultVoiceLangFromSettings({}, "bn-BD"), "bn");
    assert.equal(defaultVoiceLangFromSettings({}, "ar-SA", ["en", "ar"]), "ar");
    assert.equal(defaultVoiceLangFromSettings({}, "hi-IN", ["ur", "en"]), "ur");
});

test("normalizeVoiceSettings is language-agnostic and defaults to en/bn enabled", () => {
    const def = normalizeVoiceSettings({}, { settings: { palacePrefs: { localeStyle: "bn-roman" } } });
    assert.deepEqual(def, { engine: "auto", lang: "bn", enabledLangs: ["en", "bn"], autoDetectInstalled: false });

    const multi = normalizeVoiceSettings(
        { enabledLangs: ["en", "bn", "hi", "ur", "ar", "hi"], lang: "ur" },
        { browserLang: "en-US" },
    );
    assert.deepEqual(multi.enabledLangs, ["en", "bn", "hi", "ur", "ar"]);
    assert.equal(multi.lang, "ur");

    const invalid = normalizeVoiceSettings({ engine: "bogus", lang: "123" }, { browserLang: "en-US" });
    assert.deepEqual(invalid, { engine: "auto", lang: "en", enabledLangs: ["en", "bn"], autoDetectInstalled: false });

    const autoNoPack = normalizeVoiceSettings({ lang: "auto", autoDetectInstalled: false }, { browserLang: "en-US" });
    assert.equal(autoNoPack.lang, "en");

    const autoWithPack = normalizeVoiceSettings({ lang: "auto", autoDetectInstalled: true }, { browserLang: "en-US" });
    assert.equal(autoWithPack.lang, "auto");
});

test("catalog metadata, BCP-47 mapping, and cycling work for any language", () => {
    assert.equal(normalizeVoiceLangCode("bn-BD"), "bn");
    assert.equal(normalizeVoiceLangCode("ar_EG"), "ar");
    assert.equal(voiceLangToBcp47("bn"), "bn-BD");
    assert.equal(voiceLangToBcp47("hi"), "hi-IN");
    assert.equal(voiceLangToBcp47("ur"), "ur-PK");
    assert.equal(voiceLangToBcp47("ar"), "ar-SA");
    assert.equal(voiceLangToBcp47("ar-EG"), "ar-EG");
    assert.equal(voiceLangToBcp47("auto", "ur-PK"), "ur-PK");

    assert.equal(cycleVoiceLang("en", ["en", "bn"]), "bn");
    assert.equal(cycleVoiceLang("bn", ["en", "bn"]), "en");
    assert.equal(cycleVoiceLang("en", ["en", "hi", "ar"]), "hi");
    assert.equal(cycleVoiceLang("hi", ["en", "hi", "ar"]), "ar");
    assert.equal(cycleVoiceLang("ar", ["en", "hi", "ar"]), "en");

    assert.equal(voiceLangLabel("bn"), "বাং");
    assert.equal(voiceLangLabel("hi"), "हि");
    assert.equal(voiceLangLabel("ur"), "اردو");
    assert.equal(voiceLangLabel("ar"), "ع");
    assert.equal(getVoiceLangMeta("es").label, "ES");
    assert.match(voiceLangAriaLabel("hi", ["hi", "ur"]), /Hindi.*Urdu/i);
    assert.deepEqual(normalizeEnabledVoiceLangs([]), ["en", "bn"]);
});

test("resolveVoiceEngine picks cached TinyASR or Web Speech fallback for any language", () => {
    assert.equal(resolveVoiceEngine({ engine: "auto", lang: "bn", installedPacks: ["bn"], online: false, webSpeechSupported: false }), "tinyasr");
    assert.equal(resolveVoiceEngine({ engine: "auto", lang: "hi", installedPacks: ["hi"], online: false, webSpeechSupported: false }), "tinyasr");
    assert.equal(resolveVoiceEngine({ engine: "auto", lang: "auto", enabledLangs: ["ar", "ur"], installedPacks: ["ur"], online: false, webSpeechSupported: false }), "tinyasr");
    assert.equal(resolveVoiceEngine({ engine: "auto", lang: "en", installedPacks: ["bn"], online: true, webSpeechSupported: true }), "webspeech");
    assert.equal(resolveVoiceEngine({ engine: "auto", lang: "en", installedPacks: ["bn"], online: false, webSpeechSupported: true }), "unavailable");
    assert.equal(resolveVoiceEngine({ engine: "tinyasr", lang: "ar", installedPacks: [], online: true, webSpeechSupported: true }), "webspeech");
    assert.equal(resolveVoiceEngine({ engine: "tinyasr", lang: "ar", installedPacks: [], online: false, webSpeechSupported: true }), "unavailable");
});
