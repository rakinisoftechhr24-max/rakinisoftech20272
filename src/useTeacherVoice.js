import { useCallback, useEffect, useRef, useState } from "react";

// Teaching voice. The server renders the answer with a neural voice in the chosen
// language; if no voice provider covers that language the browser's own speech
// engine takes over. Every label says the audio is synthetic, because it is.
export function useTeacherVoice({ api, language = "en", onError } = {}) {
  const [status, setStatus] = useState("idle"); // idle | loading | playing
  const [speaker, setSpeaker] = useState(null); // { label, voice, synthetic, engine }
  const audioRef = useRef(null);
  const utteranceRef = useRef(null);
  const errorRef = useRef(onError);
  errorRef.current = onError;

  const browserSupported = typeof window !== "undefined" && "speechSynthesis" in window;
  const audioSupported = typeof window !== "undefined" && typeof window.Audio === "function";

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (browserSupported) window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setStatus("idle");
  }, [browserSupported]);

  useEffect(() => () => stop(), [stop]);

  const speakInBrowser = useCallback((text, lang) => {
    if (!browserSupported) {
      errorRef.current?.("This browser cannot read answers aloud. Ask your teacher to enable a cloud voice.");
      setStatus("idle");
      return;
    }
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) {
      setStatus("idle");
      errorRef.current?.("This device has no speech voices installed, so the answer cannot be read aloud.");
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    const match = voices.find((voice) => String(voice.lang || "").toLowerCase().startsWith(String(lang).slice(0, 2)));
    if (match) utterance.voice = match;
    utterance.rate = 0.98;
    utterance.pitch = 1;
    utterance.onend = () => setStatus("idle");
    utterance.onerror = () => setStatus("idle");
    utteranceRef.current = utterance;
    setSpeaker({ label: "Browser speech", voice: match?.name || lang, synthetic: true, engine: "browser" });
    setStatus("playing");
    window.speechSynthesis.speak(utterance);
  }, [browserSupported]);

  const speak = useCallback(async (text, { language: override, agentId = "general" } = {}) => {
    const lang = override || language;
    if (!String(text || "").trim()) return;
    stop();
    setStatus("loading");
    try {
      const result = await api.announce({ text, language: lang, agentId });
      if (!audioSupported) {
        speakInBrowser(text, lang);
        return;
      }
      const audio = new Audio(`data:${result.mime};base64,${result.audio}`);
      audioRef.current = audio;
      audio.onended = () => setStatus("idle");
      audio.onerror = () => setStatus("idle");
      setSpeaker({
        label: result.providerLabel || result.provider,
        voice: result.voice,
        synthetic: result.synthetic !== false,
        engine: "neural",
      });
      setStatus("playing");
      await audio.play();
    } catch (error) {
      if (error.code === "no_voice_provider" || error.code === "voice_language_unavailable") {
        speakInBrowser(text, lang);
        return;
      }
      setStatus("idle");
      errorRef.current?.(error.message);
    }
  }, [api, language, speakInBrowser, stop]);

  return { speak, stop, status, speaker, browserSupported, speaking: status === "playing" };
}
