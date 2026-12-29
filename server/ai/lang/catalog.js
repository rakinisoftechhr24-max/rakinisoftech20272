// The nine teaching languages of Rakini AI. One catalogue drives the language
// picker, fonts, voice locales and the API, so a subject agent never needs a
// per-language copy: this layer wraps whatever the agent produces.
//
// `script` names the Unicode block. Marathi and Hindi share Devanagari, so they are
// separated by word cues in pick.js and never by script alone.
export const LANGS = [
  {
    id: "en",
    label: "English",
    native: "English",
    script: "Latin",
    locale: "en-IN",
    voice: "en-IN",
    fonts: '"Inter", "Noto Sans", system-ui, sans-serif',
  },
  {
    id: "mr",
    label: "Marathi",
    native: "मराठी",
    script: "Devanagari",
    locale: "mr-IN",
    voice: "mr-IN",
    fonts: '"Noto Sans Devanagari", "Mangal", sans-serif',
  },
  {
    id: "hi",
    label: "Hindi",
    native: "हिंदी",
    script: "Devanagari",
    locale: "hi-IN",
    voice: "hi-IN",
    fonts: '"Noto Sans Devanagari", "Mangal", sans-serif',
  },
  {
    id: "te",
    label: "Telugu",
    native: "తెలుగు",
    script: "Telugu",
    locale: "te-IN",
    voice: "te-IN",
    fonts: '"Noto Sans Telugu", "Gautami", sans-serif',
  },
  {
    id: "ta",
    label: "Tamil",
    native: "தமிழ்",
    script: "Tamil",
    locale: "ta-IN",
    voice: "ta-IN",
    fonts: '"Noto Sans Tamil", "Latha", sans-serif',
  },
  {
    id: "kn",
    label: "Kannada",
    native: "ಕನ್ನಡ",
    script: "Kannada",
    locale: "kn-IN",
    voice: "kn-IN",
    fonts: '"Noto Sans Kannada", "Tunga", sans-serif',
  },
  {
    id: "gu",
    label: "Gujarati",
    native: "ગુજરાતી",
    script: "Gujarati",
    locale: "gu-IN",
    voice: "gu-IN",
    fonts: '"Noto Sans Gujarati", "Shruti", sans-serif',
  },
  {
    id: "pa",
    label: "Punjabi",
    native: "ਪੰਜਾਬੀ",
    script: "Gurmukhi",
    locale: "pa-IN",
    voice: "pa-IN",
    fonts: '"Noto Sans Gurmukhi", "Mukti", sans-serif',
  },
  {
    id: "bn",
    label: "Bengali",
    native: "বাংলা",
    script: "Bengali",
    locale: "bn-IN",
    voice: "bn-IN",
    fonts: '"Noto Sans Bengali", "Vrinda", sans-serif',
  },
];

export const LANG_IDS = LANGS.map((lang) => lang.id);

const BY_ID = new Map(LANGS.map((lang) => [lang.id, lang]));

export function langInfo(id) {
  return BY_ID.get(String(id || "").toLowerCase()) || BY_ID.get("en");
}

export function isLang(id) {
  return BY_ID.has(String(id || "").toLowerCase());
}

export function langLabel(id) {
  const info = langInfo(id);
  return info.id === "en" ? info.label : `${info.label} (${info.native})`;
}

// Unicode blocks used to work out which language a question is written in.
export const SCRIPTS = {
  Devanagari: /[\u0900-\u097f]/,
  Telugu: /[\u0c00-\u0c7f]/,
  Tamil: /[\u0b80-\u0bff]/,
  Kannada: /[\u0c80-\u0cff]/,
  Gujarati: /[\u0a80-\u0aff]/,
  Gurmukhi: /[\u0a00-\u0a7f]/,
  Bengali: /[\u0980-\u09ff]/,
};
