// The nine teaching languages, mirroring server/ai/lang/catalog.js so the selector
// renders before any request finishes. Coverage details (curated items, voice mode)
// still come from /api/ai/languages so the two can never drift silently.
export const LANGUAGES = [
  { id: "en", label: "English", native: "English", locale: "en-IN", script: "Latin" },
  { id: "mr", label: "Marathi", native: "मराठी", locale: "mr-IN", script: "Devanagari" },
  { id: "hi", label: "Hindi", native: "हिंदी", locale: "hi-IN", script: "Devanagari" },
  { id: "te", label: "Telugu", native: "తెలుగు", locale: "te-IN", script: "Telugu" },
  { id: "ta", label: "Tamil", native: "தமிழ்", locale: "ta-IN", script: "Tamil" },
  { id: "kn", label: "Kannada", native: "ಕನ್ನಡ", locale: "kn-IN", script: "Kannada" },
  { id: "gu", label: "Gujarati", native: "ગુજરાતી", locale: "gu-IN", script: "Gujarati" },
  { id: "pa", label: "Punjabi", native: "ਪੰਜਾਬੀ", locale: "pa-IN", script: "Gurmukhi" },
  { id: "bn", label: "Bengali", native: "বাংলা", locale: "bn-IN", script: "Bengali" },
];

export function languageOf(id) {
  return LANGUAGES.find((language) => language.id === id) || LANGUAGES[0];
}

export function languageLabel(id) {
  const language = languageOf(id);
  return language.id === "en" ? language.label : `${language.native} · ${language.label}`;
}

export const PROFICIENCY = [
  { id: "beginner", label: "Beginner — simple words, one idea per sentence" },
  { id: "school", label: "School level — textbook words" },
  { id: "comfortable", label: "Comfortable — normal classroom pace" },
  { id: "fluent", label: "Fluent — full technical vocabulary" },
];
