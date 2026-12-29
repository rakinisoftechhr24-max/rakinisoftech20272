import { useCallback, useEffect, useRef, useState } from "react";

// Speech in and out for the tutor. Dictation uses the browser engine when it exists
// and falls back to the server's transcription endpoint; reading answers aloud uses
// the system voice so it costs nothing and works offline.
export function useSpeech({ language = "en-IN", onText, onError } = {}) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const recognitionRef = useRef(null);
  const synthRef = useRef(null);
  const textHandler = useRef(onText);
  const errorHandler = useRef(onError);

  textHandler.current = onText;
  errorHandler.current = onError;

  const recognitionSupported = typeof window !== "undefined"
    && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const synthSupported = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => () => {
    recognitionRef.current?.abort?.();
    if (synthRef.current) synthRef.current.cancel();
  }, []);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop?.();
    setListening(false);
  }, []);

  const startListening = useCallback(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      errorHandler.current?.("This browser cannot listen. Type your question instead.");
      return false;
    }
    const recognition = new Recognition();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript || "")
        .join(" ")
        .trim();
      if (transcript) textHandler.current?.(transcript);
    };
    recognition.onerror = (event) => {
      setListening(false);
      if (event.error !== "aborted") errorHandler.current?.(`Microphone error: ${event.error}.`);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
    return true;
  }, [language]);

  const stopSpeaking = useCallback(() => {
    if (!synthSupported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [synthSupported]);

  const speak = useCallback((text) => {
    if (!synthSupported || !text) return false;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      String(text)
        .replace(/```[\s\S]*?```/g, " code block. ")
        .replace(/[#*_`$]/g, " ")
        .replace(/\s+/g, " ")
        .slice(0, 1200),
    );
    utterance.lang = language;
    utterance.rate = 1;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    synthRef.current = utterance;
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
    return true;
  }, [language, synthSupported]);

  const cancel = useCallback(() => {
    stopListening();
    stopSpeaking();
  }, [stopListening, stopSpeaking]);

  return {
    recognitionSupported,
    synthSupported,
    listening,
    speaking,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    cancel,
  };
}
