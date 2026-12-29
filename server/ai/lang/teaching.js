import { LANGS, langInfo } from "./catalog.js";
import { TERMS, term, TERM_IDS } from "./termbank.js";
import { frames } from "./frames.js";
import { CONTENT_A } from "./content-a.js";
import { CONTENT_B } from "./content-b.js";
import { CONTENT_C } from "./content-c.js";

export const CURATED = { ...CONTENT_A, ...CONTENT_B, ...CONTENT_C };

// Which curated item a question or a knowledge entry belongs to. Matched on the
// entry's own title and topic, and on the student's words, so "photosynthesis"
// finds the biology item even when the question is in Tamil.
const ITEM_CUES = [
  ["quadratic", /quadratic|discriminant|ax\^?2|ax²/i],
  ["newton", /newton|inertia|f\s*=\s*ma/i],
  ["balancing", /balanc|stoichiometr|conservation of mass/i],
  ["photosynthesis", /photosynth|chlorophyll|calvin|प्रकाशसंश्लेषण|प्रकाश संश्लेषण/i],
  ["binary-search", /binary search|log\s*2?\s*n|time complexity/i],
  ["index-error", /indexerror|index error|list index/i],
  ["units", /dimensional|si unit|dimension|unit conversion/i],
  ["past-tense", /present perfect|past simple|past tense/i],
  ["debit-credit", /debit|credit|journal entry|ledger/i],
  ["ww1", /world war|1914/i],
  ["lit-review", /literature review|systematic review/i],
  ["study-plan", /spaced|revision plan|study plan/i],
];

export const ITEM_IDS = ITEM_CUES.map(([id]) => id);

export function itemFor(knowledge, question = "") {
  const haystack = [
    question,
    knowledge?.title || "",
    knowledge?.topic || "",
    knowledge?.summary || "",
  ].join(" \n ");
  for (const [id, cue] of ITEM_CUES) {
    if (cue.test(haystack)) return id;
  }
  return null;
}

const NO_SOURCE = {
  en: "I do not hold a verified reference passage for this question yet, so I will not invent one.",
  mr: "या प्रश्नासाठी माझ्याकडे पडताळलेला संदर्भ उतारा नाही, म्हणून मी तो तयार करून सांगणार नाही.",
  hi: "इस प्रश्न के लिए मेरे पास सत्यापित संदर्भ नहीं है, इसलिए मैं उसे बनाकर नहीं बताऊँगा.",
  te: "ఈ ప్రశ్నకు నా దగ్గర ధృవీకరించిన మూల పాఠం లేదు, కాబట్టి నేను కల్పించను.",
  ta: "இந்தக் கேள்விக்கு என்னிடம் சரிபார்க்கப்பட்ட மூலப் பகுதி இல்லை, எனவே நான் கற்பனையாக எழுதமாட்டேன்.",
  kn: "ಈ ಪ್ರಶ್ನೆಗೆ ನನ್ನ ಬಳಿ ಪರಿಶೀಲಿಸಿದ ಮೂಲ ಪಠ್ಯ ಇಲ್ಲ, ಆದ್ದರಿಂದ ನಾನು ಅದನ್ನು ಸೃಷ್ಟಿಸುವುದಿಲ್ಲ.",
  gu: "આ પ્રશ્ન માટે મારી પાસે ચકાસાયેલ સંદર્ભ લખાણ નથી, તેથી હું તે બનાવીને નહીં કહું.",
  pa: "ਇਸ ਸਵਾਲ ਲਈ ਮੇਰੇ ਕੋਲ ਪਰਖਿਆ ਹੋਇਆ ਸਰੋਤ ਪਾਠ ਨਹੀਂ ਹੈ, ਇਸ ਲਈ ਮੈਂ ਉਹ ਬਣਾ ਕੇ ਨਹੀਂ ਦੱਸਾਂਗਾ.",
  bn: "এই প্রশ্নের জন্য আমার কাছে যাচাই করা সূত্র পাঠ নেই, তাই আমি সেটি বানিয়ে বলব না.",
};

const MIXED_NOTE = {
  en: "",
  mr: "तुमचा मिश्र भाषेतील प्रश्न मला समजला; उत्तर मराठीत आहे आणि इंग्रजी संज्ञा जशाच्या तशा ठेवल्या आहेत.",
  hi: "आपका मिश्र भाषा वाला प्रश्न मैं समझ गया; उत्तर हिंदी में है और अंग्रेज़ी शब्द जैसे हैं वैसे रखे हैं.",
  te: "మీ మిశ్రమ భాష ప్రశ్న నాకు అర్థమైంది; సమాధానం తెలుగులో, ఆంగ్ల పదాలు అలాగే ఉంచాను.",
  ta: "உங்கள் கலப்பு மொழிக் கேள்வி எனக்குப் புரிந்தது; பதில் தமிழில், ஆங்கிலச் சொற்கள் அப்படியே வைக்கப்பட்டுள்ளன.",
  kn: "ನಿಮ್ಮ ಮಿಶ್ರ ಭಾಷೆಯ ಪ್ರಶ್ನೆ ನನಗೆ ಅರ್ಥವಾಯಿತು; ಉತ್ತರ ಕನ್ನಡದಲ್ಲಿ, ಇಂಗ್ಲಿಷ್ ಪದಗಳನ್ನು ಹಾಗೆಯೇ ಇಟ್ಟಿದ್ದೇನೆ.",
  gu: "તમારો મિશ્ર ભાષાનો પ્રશ્ન મને સમજાયો; જવાબ ગુજરાતીમાં છે અને અંગ્રેજી શબ્દો જેમ છે તેમ રાખ્યા છે.",
  pa: "ਤੁਹਾਡਾ ਮਿਲੀ-ਜੁਲੀ ਭਾਸ਼ਾ ਦਾ ਸਵਾਲ ਮੈਂ ਸਮਝ ਗਿਆ; ਜਵਾਬ ਪੰਜਾਬੀ ਵਿੱਚ ਹੈ ਅਤੇ ਅੰਗਰੇਜ਼ੀ ਸ਼ਬਦ ਜਿਵੇਂ ਸਨ ਤਿਵੇਂ ਰੱਖੇ ਹਨ.",
  bn: "আপনার মিশ্র ভাষার প্রশ্ন আমি বুঝেছি; উত্তর বাংলায়, ইংরেজি শব্দগুলি যেমন ছিল তেমনই রাখা হয়েছে.",
};

function topicNameIn(language, classification, knowledge) {
  const id = knowledge?.topic || classification?.topic;
  const name = term(language, id, null);
  if (name && name !== id) return name;
  return classification?.topicName || knowledge?.title || "";
}

// Formula notes in the verified pack are English prose, so they are kept for English
// answers only; a localised answer shows the formula and explains it in its own words.
function formulaLines(knowledge, language = "en") {
  return (knowledge?.formulas || []).map((formula) => {
    const note = language === "en" && formula.note ? ` — ${formula.note}` : "";
    return `$$${formula.latex}$$${note}`;
  });
}

function sourceLines(knowledge) {
  return (knowledge?.sources || []).map((source) => `- ${source.title}${source.page ? `, p. ${source.page}` : ""}`);
}

// Builds the body of an answer in `language`. Formulas, code, numbers and citations
// are copied unchanged: only the teaching words change.
export function answerIn({ language = "en", knowledge = null, question = "", classification = null, mixed = false }) {
  const f = frames(language);
  const id = itemFor(knowledge, question);
  const item = CURATED[language]?.[id] || null;
  const lines = [];
  const sources = sourceLines(knowledge);
  let quality = "scaffold";

  if (item) {
    quality = "curated";
    lines.push(`### ${item.title}`, "");
    if (mixed && MIXED_NOTE[language]) lines.push(`_${MIXED_NOTE[language]}_`, "");
    lines.push(item.explain, "");
    if (item.example) lines.push(`**${f.example}** ${item.example}`, "");
    const formulas = formulaLines(knowledge, language);
    if (formulas.length) lines.push(`**${f.formula}**`, ...formulas, "");
    if (knowledge?.worked?.answer) lines.push(`**${f.answer}** ${knowledge.worked.answer}`, "");
    if (item.practice) lines.push(`**${f.practice}** ${item.practice}`, `_${f.practiceLead}_`, "");
    if (sources.length) lines.push(`**${f.reference}**`, ...sources, "");
    return { body: lines.join("\n"), quality, item: id };
  }

  if (knowledge) {
    quality = "composed";
    const name = topicNameIn(language, classification, knowledge);
    lines.push(`### ${name}`, "");
    lines.push(`_${f.englishOnly}_`, "");
    if (knowledge.definitions?.length) {
      lines.push(`**${f.definition}**`, ...knowledge.definitions.map((line) => `- ${line}`), "");
    }
    const formulas = formulaLines(knowledge, language);
    if (formulas.length) lines.push(`**${f.formula}**`, ...formulas, "");
    if (knowledge.steps?.length) {
      lines.push(`**${f.steps}**`, ...knowledge.steps.map((step, index) => `${index + 1}. ${step}`), "");
    }
    if (knowledge.worked) {
      lines.push(`**${f.example}** ${knowledge.worked.problem}`, "", `**${f.answer}** ${knowledge.worked.answer}`, "");
    }
    if (knowledge.checks?.length) lines.push(`**${f.check}**`, `- ${knowledge.checks[0]}`, "");
    if (sources.length) lines.push(`**${f.reference}**`, ...sources, "");
    return { body: lines.join("\n"), quality, item: null };
  }

  const name = topicNameIn(language, classification, knowledge);
  if (name) lines.push(`### ${name}`, "");
  lines.push(NO_SOURCE[language] || NO_SOURCE.en, "");
  if (mixed && MIXED_NOTE[language]) lines.push(`_${MIXED_NOTE[language]}_`, "");
  return { body: lines.join("\n"), quality, item: null };
}

export function quizBodyIn(language, items) {
  const f = frames(language);
  const lines = [`### ${f.practice}`, "", `_${f.practiceLead}_`, ""];
  items.forEach((item, index) => {
    lines.push(`**${index + 1}. ${item.prompt}**`);
    (item.options || []).forEach((option, optionIndex) => lines.push(`- ${String.fromCharCode(65 + optionIndex)}) ${option}`));
    lines.push("");
  });
  return lines.join("\n");
}

export function feedbackIn(language, { correct = 0, total = 0 } = {}) {
  const f = frames(language);
  const share = total ? correct / total : 0;
  const verdict = share >= 0.8 ? f.feedback.correct : share >= 0.4 ? f.feedback.partial : f.feedback.wrong;
  return { verdict, line: `${verdict}: ${correct}/${total}` };
}

// What the API reports about each language. Voice fields state what is actually
// configured: a device voice or a browser recogniser is not the same promise as a
// server transcription model, and the matrix keeps that difference visible.
export function supportMatrix({ transcription = false } = {}) {
  return LANGS.map((lang) => ({
    id: lang.id,
    label: lang.label,
    native: lang.native,
    script: lang.script,
    locale: lang.locale,
    voiceLocale: lang.voice,
    fonts: lang.fonts,
    items: Object.keys(CURATED[lang.id] || {}),
    terms: Object.keys(TERMS[lang.id] || {}).length,
    text: true,
    voice: {
      serverTranscription: transcription ? "configured" : "needs-model",
      browserRecognition: "browser",
      browserSynthesis: "device-voices",
      note: transcription
        ? "Server transcription is configured; accuracy per language depends on the model."
        : "No transcription model is configured, so spoken questions rely on the browser's own recogniser, which is unavailable in some browsers and uneven across languages.",
    },
  }));
}

export function languageCount() {
  return LANGS.length;
}

export function termCoverage() {
  return LANGS.map((lang) => ({ id: lang.id, terms: TERM_IDS.filter((id) => term(lang.id, id) !== TERMS.en[id] || lang.id === "en").length }));
}

export { langInfo };

const NOTES = {
  en: {
    noModel: "Answered from Rakini's verified teaching notes and symbolic tools. No language model is configured, so breadth is limited to those notes and your uploaded documents.",
    unverified: "I could not fully verify this answer against a reference. Treat it as a starting point and check it with your teacher or textbook.",
  },
  mr: {
    noModel: "हे उत्तर राकिनीच्या पडताळलेल्या अध्यापन नोंदी आणि गणिती साधनांवरून दिले आहे. भाषा-मॉडेल जोडलेले नाही, म्हणून व्याप्ती या नोंदी आणि तुमच्या अपलोड केलेल्या कागदपत्रांपुरती मर्यादित आहे.",
    unverified: "हे उत्तर संदर्भाशी पूर्ण तपासता आले नाही. ते सुरुवातीचा आधार माना आणि शिक्षक किंवा पुस्तकातून तपासा.",
  },
  hi: {
    noModel: "यह उत्तर राकिनी के सत्यापित शिक्षण नोट्स और गणितीय उपकरणों से दिया गया है. भाषा-मॉडल जुड़ा नहीं है, इसलिए विस्तार इन नोट्स और आपके अपलोड किए दस्तावेज़ों तक सीमित है.",
    unverified: "यह उत्तर संदर्भ से पूरी तरह जाँचा नहीं जा सका. इसे शुरुआती आधार मानें और शिक्षक या पुस्तक से जाँचें.",
  },
  te: {
    noModel: "ఈ సమాధానం రాకిని ధృవీకరించిన బోధన నోట్స్ మరియు గణిత సాధనాల ఆధారంగా ఇచ్చాను. భాషా మోడల్ కలపలేదు, కాబట్టి పరిధి ఈ నోట్స్ మరియు మీరు అప్‌లోడ్ చేసిన పత్రాలకే పరిమితం.",
    unverified: "ఈ సమాధానాన్ని మూలంతో పూర్తిగా ధృవీకరించలేకపోయాను. దీన్ని మొదలుగా తీసుకుని ఉపాధ్యాయుడు లేదా పాఠ్యపుస్తకంతో సరిచూసుకోండి.",
  },
  ta: {
    noModel: "இந்தப் பதில் ராகினி சரிபார்த்த கற்பித்தல் குறிப்புகள் மற்றும் கணிதக் கருவிகளிலிருந்து தரப்பட்டது. மொழி மாதிரி இணைக்கப்படவில்லை, எனவே எல்லை இந்தக் குறிப்புகள் மற்றும் நீங்கள் பதிவேற்றிய ஆவணங்களுக்கே உள்ளது.",
    unverified: "இந்தப் பதிலை மூலத்துடன் முழுமையாகச் சரிபார்க்க முடியவில்லை. இதைத் தொடக்கப் புள்ளியாக எடுத்து ஆசிரியர் அல்லது பாடப்புத்தகத்துடன் சரிபாருங்கள்.",
  },
  kn: {
    noModel: "ಈ ಉತ್ತರ ರಾಕಿನಿ ಪರಿಶೀಲಿಸಿದ ಬೋಧನಾ ಟಿಪ್ಪಣಿಗಳು ಮತ್ತು ಗಣಿತ ಸಾಧನಗಳಿಂದ ನೀಡಲಾಗಿದೆ. ಭಾಷಾ ಮಾದರಿ ಸಂಪರ್ಕಿಸಿಲ್ಲ, ಆದ್ದರಿಂದ ವ್ಯಾಪ್ತಿ ಈ ಟಿಪ್ಪಣಿಗಳು ಮತ್ತು ನೀವು ಅಪ್‌ಲೋಡ್ ಮಾಡಿದ ದಾಖಲೆಗಳಿಗೆ ಸೀಮಿತ.",
    unverified: "ಈ ಉತ್ತರವನ್ನು ಮೂಲದೊಂದಿಗೆ ಪೂರ್ಣವಾಗಿ ಪರಿಶೀಲಿಸಲಾಗಿಲ್ಲ. ಇದನ್ನು ಆರಂಭವೆಂದು ತೆಗೆದುಕೊಂಡು ಶಿಕ್ಷಕರು ಅಥವಾ ಪಠ್ಯಪುಸ್ತಕದೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ.",
  },
  gu: {
    noModel: "આ જવાબ રાકિનીના ચકાસાયેલા શિક્ષણ નોંધ અને ગણિત સાધનો પરથી આપ્યો છે. ભાષા-મોડેલ જોડાયેલું નથી, તેથી વ્યાપ્તિ આ નોંધ અને તમે અપલોડ કરેલા દસ્તાવેજો પૂરતી મર્યાદિત છે.",
    unverified: "આ જવાબ સંદર્ભ સાથે પૂરો ચકાસી શકાયો નથી. તેને શરૂઆતનો આધાર ગણો અને શિક્ષક કે પુસ્તક દ્વારા ચકાસો.",
  },
  pa: {
    noModel: "ਇਹ ਜਵਾਬ ਰਾਕਿਨੀ ਦੇ ਪਰਖੇ ਹੋਏ ਅਧਿਆਪਨ ਨੋਟ ਅਤੇ ਗਣਿਤ ਸਾਧਨਾਂ ਤੋਂ ਦਿੱਤਾ ਗਿਆ ਹੈ. ਭਾਸ਼ਾ-ਮਾਡਲ ਜੋੜਿਆ ਨਹੀਂ ਹੈ, ਇਸ ਲਈ ਘੇਰਾ ਇਹਨਾਂ ਨੋਟਾਂ ਅਤੇ ਤੁਹਾਡੇ ਅੱਪਲੋਡ ਕੀਤੇ ਦਸਤਾਵੇਜ਼ਾਂ ਤੱਕ ਸੀਮਿਤ ਹੈ.",
    unverified: "ਇਹ ਜਵਾਬ ਸਰੋਤ ਨਾਲ ਪੂਰੀ ਤਰ੍ਹਾਂ ਪਰਖਿਆ ਨਹੀਂ ਜਾ ਸਕਿਆ. ਇਸਨੂੰ ਸ਼ੁਰੂਆਤੀ ਆਧਾਰ ਮੰਨੋ ਅਤੇ ਅਧਿਆਪਕ ਜਾਂ ਕਿਤਾਬ ਤੋਂ ਪਰਖੋ.",
  },
  bn: {
    noModel: "এই উত্তর রাকিনির যাচাই করা শিক্ষণ নোট ও গণিত সরঞ্জাম থেকে দেওয়া হয়েছে. ভাষা-মডেল যুক্ত নয়, তাই পরিসর এই নোট ও আপনার আপলোড করা নথির মধ্যেই সীমিত.",
    unverified: "এই উত্তরটি সূত্রের সঙ্গে পুরোপুরি যাচাই করা যায়নি. এটিকে শুরুর ভিত্তি ধরে শিক্ষক বা বইয়ের সঙ্গে মিলিয়ে নিন.",
  },
};

export function notesIn(language, { noModel = false, unverified = false } = {}) {
  const table = NOTES[language] || NOTES.en;
  const lines = [];
  if (noModel) lines.push(`_${table.noModel}_`);
  if (unverified) lines.push(`_${table.unverified}_`);
  return lines.join("\n");
}

export function sourcesIn(language, sources = []) {
  if (!sources.length) return "";
  const f = frames(language);
  const lines = [`**${f.reference}**`];
  for (const source of sources) {
    lines.push(`> ${source.text.slice(0, 320)}${source.text.length > 320 ? "…" : ""}`);
    lines.push(`> ${source.citation}`);
  }
  return lines.join("\n");
}
