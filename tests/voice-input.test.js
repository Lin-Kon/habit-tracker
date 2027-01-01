import test from "node:test";
import assert from "node:assert/strict";
import {
    appendTranscript,
    getSpeechRecognitionCtor,
    isVoiceInputSupported,
    voiceButton,
    voiceErrorMessage,
} from "#ui/kit/voice-input.js";

test("voice-input detects SpeechRecognition and webkitSpeechRecognition", () => {
    assert.equal(getSpeechRecognitionCtor({}), null);
    assert.equal(isVoiceInputSupported({}), false);

    class FakeSpeech {}
    assert.equal(getSpeechRecognitionCtor({ SpeechRecognition: FakeSpeech }), FakeSpeech);
    assert.equal(isVoiceInputSupported({ SpeechRecognition: FakeSpeech }), true);
    assert.equal(getSpeechRecognitionCtor({ webkitSpeechRecognition: FakeSpeech }), FakeSpeech);
    assert.equal(isVoiceInputSupported({ webkitSpeechRecognition: FakeSpeech }), true);
});

test("voiceButton renders nothing when Web Speech API is unavailable", () => {
    assert.equal(voiceButton("refl-text", "Dictate reflection"), "");
});

test("appendTranscript joins cleanly without double spaces", () => {
    assert.equal(appendTranscript("", "hello world"), "hello world");
    assert.equal(appendTranscript("   ", "hello world"), "hello world");
    assert.equal(appendTranscript("Existing note", "new line"), "Existing note new line");
    assert.equal(appendTranscript("Existing note ", "new line"), "Existing note new line");
    assert.equal(appendTranscript("Existing note", "   "), "Existing note");
});

test("voiceErrorMessage maps common browser errors to graceful fallback copy", () => {
    assert.match(voiceErrorMessage("network"), /connection/i);
    assert.match(voiceErrorMessage("not-allowed"), /permission/i);
    assert.match(voiceErrorMessage("audio-capture"), /microphone/i);
    assert.match(voiceErrorMessage("no-speech"), /didn't catch/i);
    assert.match(voiceErrorMessage("unknown"), /keep typing/i);
});

test("configureVoiceInput and getActiveVoiceLang honor configured language", async () => {
    const { configureVoiceInput, getActiveVoiceLang } = await import("#ui/kit/voice-input.js");
    configureVoiceInput({ getLang: () => "bn" });
    assert.equal(getActiveVoiceLang(), "bn");
    configureVoiceInput({ getLang: () => "en-US" });
    assert.equal(getActiveVoiceLang(), "en");
});

test("canUseVoiceInput and voiceButton enable dictation when TinyASR packs are installed or selected", async () => {
    const { canUseVoiceInput, configureVoiceInput, setInstalledVoicePacks, voiceButton } = await import("#ui/kit/voice-input.js");
    configureVoiceInput({ getEngine: () => "auto" });
    setInstalledVoicePacks([]);
    assert.equal(canUseVoiceInput({ win: {} }), false);
    assert.equal(voiceButton("kb-create-summary", "Dictate summary"), "");

    setInstalledVoicePacks(["bn"]);
    assert.equal(canUseVoiceInput({ win: {} }), true);
    assert.match(String(voiceButton("kb-create-summary", "Dictate summary")), /data-voice-target="kb-create-summary"/);

    setInstalledVoicePacks([]);
    configureVoiceInput({ getEngine: () => "tinyasr" });
    assert.equal(canUseVoiceInput({ win: {} }), true);
    assert.match(String(voiceButton("kb-edit-notes", "Dictate private notes")), /data-voice-target="kb-edit-notes"/);

    configureVoiceInput({ getEngine: () => "auto" });
    setInstalledVoicePacks([]);
});
