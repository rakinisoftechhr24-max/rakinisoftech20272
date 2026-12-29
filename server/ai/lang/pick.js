import { LANGS, LANG_IDS, SCRIPTS, isLang } from "./catalog.js";

// Questions arrive as plain prose, romanised text, native script, or a mix of the
// two. Code and mathematics are stripped first: "print(2 ** 3)" and "x^2" carry no
// language signal, and counting them as Latin made every maths question look English.
function proseOnly(text) {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\$[^$]*\$/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[0-9]+/g, " ");
}

const SCRIPT_LANG = {
  Devanagari: ["mr", "hi"],
  Telugu: ["te"],
  Tamil: ["ta"],
  Kannada: ["kn"],
  Gujarati: ["gu"],
  Gurmukhi: ["pa"],
  Bengali: ["bn"],
};

// Word cues separate languages that share a script, and read romanised questions.
const CUES = {
  mr: ["mhanje", "mhanun", "aahe", "ahe", "kaay", "kay", "kase", "kasa", "samjawa", "samjavun", "samjau", "sanga", "sang", "udaharan", "kiva", "nahi", "hotat", "karto", "madhe", "sathi", "prashn", "uttar", "marathi"],
  hi: ["kya", "kyun", "kyon", "kaise", "hai", "hain", "samjhao", "samjhaiye", "batao", "udaharan", "ke liye", "nahi", "hota", "karta", "mein", "prashn", "uttar", "matlab", "hindi"],
  te: ["enti", "ela", "enduku", "cheppu", "cheppandi", "udaharanam", "kadu", "avutundi", "kosam", "prashna", "samadhanam", "artham", "telugu"],
  ta: ["enna", "eppadi", "ethanai", "sollu", "sollungal", "udaharanam", "illai", "aagum", "enbadhu", "kelvi", "bathil", "artham", "tamil"],
  kn: ["enu", "hege", "yake", "heli", "heliri", "udaharana", "illa", "aagutthe", "nalli", "prashne", "uttara", "artha", "kannada"],
  gu: ["shu", "kem", "kaho", "udaharan", "nathi", "thay", "sawal", "jawab", "matlab", "gujarati"],
  pa: ["kivein", "kyon", "dasso", "udaaharan", "nahi", "hunda", "sawal", "jawab", "matlab", "punjabi"],
  bn: ["kemon", "keno", "bolo", "udaharan", "nei", "hoy", "proshno", "uttor", "ortho", "bangla", "bengali"],
};

// Devanagari serves both Marathi and Hindi, so the script itself cannot separate
// them: these are the function words that differ between the two.
const DEVANAGARI_CUES = {
  mr: [
    "आहे", "आहेत", "म्हणजे", "म्हणून", "काय", "कसे", "कसा", "कशी", "किती", "कोणते", "नाही",
    "होते", "होतो", "समजावून", "समजवा", "सांगा", "उदाहरण", "मध्ये", "साठी", "प्रश्न", "उत्तर",
    "करा", "सोडवा", "सोडवून", "लिहा", "काढा", "द्या", "आणि", "मराठी",
  ],
  hi: [
    "है", "हैं", "क्या", "कैसे", "क्यों", "कौन", "कब", "कहाँ", "कितना", "कितनी", "नहीं",
    "होता", "होती", "करता", "करती", "करो", "करें", "करना", "कीजिए", "समझाओ", "समझाइए",
    "बताओ", "बताइए", "लिखो", "दो", "को", "का", "के", "की", "और", "भी", "यह", "वह",
    "उदाहरण", "लिए", "में", "प्रश्न", "उत्तर", "मतलब", "अंतर", "सूत्र", "हल", "हिंदी",
  ],
};

// Cues are matched as whole words: "करो" must not be read out of "करोड़", and shared
// words like "उदाहरण" score for both languages so they cancel out instead of tipping
// the result.
const DEVANAGARI_WORD = /[\u0900-\u097F]+/g;

function devanagariScores(text) {
  const words = new Set(text.match(DEVANAGARI_WORD) || []);
  const scores = { mr: 0, hi: 0 };
  for (const [id, cues] of Object.entries(DEVANAGARI_CUES)) {
    for (const cue of cues) {
      if (cue.includes(" ")) {
        if (text.includes(cue)) scores[id] += 2;
      } else if (words.has(cue)) {
        scores[id] += 1;
      }
    }
  }
  return scores;
}

// Native-language ways of asking for a language, e.g. "मराठीत समजावून सांगा".
const NATIVE_REQUEST = {
  mr: [/मराठी(त|मध्ये)/, /मराठीत/],
  hi: [/हिंदी( में| मे)/, /हिंदी में/],
  te: [/తెలుగు(లో| లో)/],
  ta: [/தமிழி(ல்| ல்)/],
  kn: [/ಕನ್ನಡ(ದಲ್ಲಿ| ದಲ್ಲಿ)/],
  gu: [/ગુજરાતી(માં| માં)/],
  pa: [/ਪੰਜਾਬੀ( ਵਿੱਚ| ਵਿਚ)/],
  bn: [/বাংলা(য়|য়|তে)/],
};

const ENGLISH_REQUEST = [
  [/answer (?:me )?in (english)/i, "en"],
  [/in english\b/i, "en"],
  [/speak english/i, "en"],
  [/translate (?:it )?(?:in)?to english/i, "en"],
];

function countScript(text, pattern) {
  const matches = text.match(new RegExp(pattern.source, "g"));
  return matches ? matches.length : 0;
}

function cueScores(text) {
  const lower = ` ${text.toLowerCase()} `;
  const scores = {};
  for (const [id, words] of Object.entries(CUES)) {
    let score = 0;
    for (const word of words) {
      if (lower.includes(` ${word} `) || lower.includes(` ${word},`) || lower.includes(` ${word}.`)) score += 1;
    }
    scores[id] = score;
  }
  return scores;
}

export function requestedLanguage(text) {
  const value = String(text || "");
  for (const [id, patterns] of Object.entries(NATIVE_REQUEST)) {
    if (patterns.some((pattern) => pattern.test(value))) return id;
  }
  for (const [pattern, id] of ENGLISH_REQUEST) {
    if (pattern.test(value)) return id;
  }
  for (const lang of LANGS) {
    if (lang.id === "en") continue;
    if (new RegExp(`\\b(in|into)\\s+${lang.label}\\b`, "i").test(value)) return lang.id;
    if (value.includes(lang.native)) return lang.id;
  }
  return null;
}

// Works out the language of the question itself.
export function pickLanguage(question, { fallback = "en" } = {}) {
  const text = proseOnly(question);
  const counts = {};
  let scriptTotal = 0;
  for (const [script, pattern] of Object.entries(SCRIPTS)) {
    counts[script] = countScript(text, pattern);
    scriptTotal += counts[script];
  }
  const latin = countScript(text, /[A-Za-z]/);
  const letters = scriptTotal + latin;

  if (scriptTotal > 0) {
    const dominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    let id;
    if (dominant === "Devanagari") {
      const script = devanagariScores(text);
      const roman = cueScores(text);
      const mrScore = script.mr + (roman.mr || 0);
      const hiScore = script.hi + (roman.hi || 0);
      // A tie means nothing in the text separates the two; Hindi is the safer guess
      // for shared Devanagari prose.
      id = hiScore >= mrScore ? "hi" : "mr";
    } else {
      id = SCRIPT_LANG[dominant][0];
    }
    const nativeRatio = scriptTotal / Math.max(letters, 1);
    return {
      language: id,
      mixed: nativeRatio < 0.75 && latin > 3,
      script: dominant,
      confidence: Number(Math.min(0.99, 0.6 + nativeRatio * 0.4).toFixed(2)),
      reason: `question is written in ${dominant}`,
    };
  }

  const scores = cueScores(text);
  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] >= 2) {
    return {
      language: best[0],
      mixed: true,
      script: "Latin",
      confidence: Number(Math.min(0.9, 0.5 + best[1] * 0.1).toFixed(2)),
      reason: "romanised words match this language",
    };
  }

  return {
    language: fallback,
    mixed: false,
    script: "Latin",
    confidence: best && best[1] === 1 ? 0.45 : 0.8,
    reason: best && best[1] === 1 ? "one weak cue only; used the fallback" : "no non-English cue found",
  };
}

// Precedence: an explicit request in the message wins, then the student's saved
// preference, then the language of the question, then English.
export function resolveLanguage({ question = "", explicit = null, preferred = null } = {}) {
  const picked = pickLanguage(question, { fallback: "en" });
  const asked = isLang(explicit) ? String(explicit).toLowerCase() : null;
  const fromText = requestedLanguage(question);
  const saved = isLang(preferred) ? String(preferred).toLowerCase() : null;

  let response = "en";
  let source = "default";
  if (asked) {
    response = asked;
    source = "explicit";
  } else if (fromText) {
    response = fromText;
    source = "request";
  } else if (saved && saved !== "en") {
    response = saved;
    source = "profile";
  } else if (picked.language !== "en") {
    response = picked.language;
    source = "question";
  }

  return {
    response,
    detected: picked.language,
    requested: asked || fromText || null,
    preferred: saved,
    mixed: picked.mixed,
    script: picked.script,
    confidence: picked.confidence,
    source,
    reason: picked.reason,
  };
}

export function languageMeta(resolved) {
  return {
    detected: resolved.detected,
    requested: resolved.requested,
    response: resolved.response,
    preferred: resolved.preferred,
    mixed: resolved.mixed,
    script: resolved.script,
    source: resolved.source,
    confidence: resolved.confidence,
  };
}

export { LANG_IDS };
