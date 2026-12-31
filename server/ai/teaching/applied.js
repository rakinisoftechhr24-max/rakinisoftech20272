// Advanced and professional lessons. Both levels use their own section plan instead
// of the twelve-section sequence: advanced answers "can this be derived and does it
// hold?", professional answers "what should a practitioner decide and what will
// catch a mistake?". The bodies are assembled from the verified pack, and every
// section says which part of it the pack does not record.
const ADVANCED_HEADINGS = {
  en: ["Assumptions", "Derivation", "Edge cases", "Implementation", "Validation", "Limitations"],
  mr: ["गृहीतके", "सिद्धता", "सीमांत प्रकरणे", "अंमलबजावणी", "पडताळणी", "मर्यादा"],
  hi: ["पूर्वधारणाएँ", "व्युत्पत्ति", "सीमांत स्थितियाँ", "कार्यान्वयन", "सत्यापन", "सीमाएँ"],
  te: ["ఊహలు", "ఉత్పాదన", "అంచు సందర్భాలు", "అమలు", "ధృవీకరణ", "పరిమితులు"],
  ta: ["அனுமானங்கள்", "வழிமுறை விளக்கம்", "விளிம்பு நிலைகள்", "செயலாக்கம்", "சரிபார்ப்பு", "வரம்புகள்"],
  kn: ["ಊಹೆಗಳು", "ವ್ಯುತ್ಪತ್ತಿ", "ತುದಿ ಪ್ರಕರಣಗಳು", "ಅನುಷ್ಠಾನ", "ಪರಿಶೀಲನೆ", "ಮಿತಿಗಳು"],
  gu: ["ધારણાઓ", "વ્યુત્પત્તિ", "સીમાંત કિસ્સાઓ", "અમલીકરણ", "ચકાસણી", "મર્યાદાઓ"],
  pa: ["ਧਾਰਨਾਵਾਂ", "ਵਿਉਤਪਤੀ", "ਸੀਮਾ ਕੇਸ", "ਲਾਗੂਕਰਨ", "ਪੜਤਾਲ", "ਸੀਮਾਵਾਂ"],
  bn: ["অনুমান", "প্রতিপাদন", "প্রান্তিক ক্ষেত্র", "বাস্তবায়ন", "যাচাই", "সীমাবদ্ধতা"],
};

const PROFESSIONAL_HEADINGS = {
  en: ["Decision", "Options and trade-offs", "Constraints", "Risks", "Verification", "Recommendation"],
  mr: ["निर्णय", "पर्याय आणि तडजोडी", "बंधने", "जोखीम", "पडताळणी", "शिफारस"],
  hi: ["निर्णय", "विकल्प और समझौते", "बाधाएँ", "जोखिम", "सत्यापन", "सिफ़ारिश"],
  te: ["నిర్ణయం", "ఎంపికలు మరియు రాజీలు", "నిబంధనలు", "ప్రమాదాలు", "ధృవీకరణ", "సిఫార్సు"],
  ta: ["முடிவு", "விருப்பங்களும் சமரசங்களும்", "கட்டுப்பாடுகள்", "அபாயங்கள்", "சரிபார்ப்பு", "பரிந்துரை"],
  kn: ["ನಿರ್ಣಯ", "ಆಯ್ಕೆಗಳು ಮತ್ತು ರಾಜಿಯೊಪ್ಪಂದಗಳು", "ನಿರ್ಬಂಧಗಳು", "ಅಪಾಯಗಳು", "ಪರಿಶೀಲನೆ", "ಶಿಫಾರಸು"],
  gu: ["નિર્ણય", "વિકલ્પો અને સમાધાનો", "બંધનો", "જોખમો", "ચકાસણી", "ભલામણ"],
  pa: ["ਫੈਸਲਾ", "ਵਿਕਲਪ ਅਤੇ ਸਮਝੌਤੇ", "ਪਾਬੰਦੀਆਂ", "ਜੋਖਮ", "ਪੜਤਾਲ", "ਸਿਫ਼ਾਰਸ਼"],
  bn: ["সিদ্ধান্ত", "বিকল্প ও সমঝোতা", "বাধা", "ঝুঁকি", "যাচাই", "সুপারিশ"],
};

const KEYS_ADVANCED = ["assumptions", "derivation", "edge", "implementation", "validation", "limitations"];
const KEYS_PROFESSIONAL = ["decision", "options", "constraints", "risks", "verification", "recommendation"];

export function appliedHeadings(levelId, language) {
  const table = levelId === "professional" ? PROFESSIONAL_HEADINGS : ADVANCED_HEADINGS;
  return table[language] || table.en;
}

export function appliedKeys(levelId) {
  return levelId === "professional" ? KEYS_PROFESSIONAL : KEYS_ADVANCED;
}

function bullets(lines) {
  return lines.map((line) => `- ${line}`).join("\n");
}

function advancedSections({ subject, topic, knowledge, language }) {
  const titles = appliedHeadings("advanced", language);
  const name = knowledge?.title || topic || "this concept";
  const gaps = [];
  const add = (index, body, source = "knowledge") => ({ key: KEYS_ADVANCED[index], title: titles[index], body: String(body).trim(), source });

  const formulaLines = (knowledge?.formulas || []).map((formula) => `$${formula.latex}$${formula.note ? ` — ${formula.note}` : ""}`);
  const definitionLines = (knowledge?.definitions || []).slice(0, 5);
  const steps = (knowledge?.steps || []).slice(0, 8);
  const pitfalls = (knowledge?.pitfalls || []).slice(0, 4);

  const assumptions = [
    "**Units.** Every quantity carries the unit its definition gives it; a formula mixing units silently changes the constant.",
    "**Symbols.** A symbol keeps one meaning for the whole derivation. Reusing a symbol for a second quantity is the most common source of a wrong result.",
    ...(definitionLines.length ? [`**Definitions in force.** ${definitionLines.join(" ")}`] : []),
    formulaLines.length
      ? "**Range of validity.** The relation is applied inside the range where it was established; extrapolating past it is a modelling assumption, not a result."
      : "**Range of validity.** No relation is recorded, so no range of validity can be stated.",
    "**Idealisation.** Friction, heat loss, measurement noise and sampling error are treated as negligible unless a recorded pitfall says otherwise.",
  ];
  if (!formulaLines.length) gaps.push("a recorded formula to derive from");

  const derivation = formulaLines.length
    ? [
      "**Recorded relations**",
      "",
      bullets(formulaLines),
      "",
      "**Derivation path**",
      "",
      steps.length
        ? bullets(steps.map((step, index) => `Step ${index + 1}: ${step} — check the units and the sign before moving on.`))
        : "_The pack records the relations but no step sequence._",
      "",
      "**What the derivation shows.** Each step replaces one quantity by its definition, so the result holds exactly when the definitions hold. If a step needs an approximation, that approximation is an assumption and belongs in the list above.",
    ].join("\n")
    : "_No derivation is recorded for this concept in the verified pack, so this section states no result._";

  const edge = pitfalls.length
    ? [
      "**Recorded edge cases and traps**",
      "",
      bullets(pitfalls),
      "",
      "**Limiting cases to test by hand**",
      "",
      bullets([
        "Drive the driving quantity to zero: the result must collapse to the trivial case, not to a constant.",
        "Drive the driving quantity large: check whether the relation still has physical meaning or predicts an impossible value.",
        "Set two variables equal: symmetry in the expression must be visible in the result.",
      ]),
    ].join("\n")
    : "_No edge cases are recorded for this concept yet; the limiting cases below still apply._";
  if (!pitfalls.length) gaps.push("recorded edge cases");

  const implementation = knowledge?.worked
    ? [
      `**Worked case.** ${knowledge.worked.problem}`,
      "",
      bullets((knowledge.worked.working || []).slice(0, 8)),
      "",
      `**Result.** ${knowledge.worked.answer}`,
      "",
      "**Implementation checklist**",
      "",
      bullets([
        "Write the relation before substituting any number.",
        "Substitute with units attached, and cancel units as you go.",
        "State the answer with its unit and its precision.",
      ]),
    ].join("\n")
    : "_No worked implementation is recorded for this concept yet, so this section does not invent one._";
  if (!knowledge?.worked) gaps.push("a worked implementation");

  const validation = [
    "**Dimensional check.** Every term carries the unit its definition gives it; a mismatch means the relation was applied outside its assumptions.",
    "**Limiting case.** Push one variable to zero or infinity and confirm the result behaves as the definition predicts.",
    knowledge?.worked
      ? `**Numerical spot check.** Reproduce the recorded answer (${knowledge.worked.answer}) from the relation alone, without copying the working.`
      : "**Numerical spot check.** Recompute one value independently, by a second route if possible.",
    "**Error budget.** Name the two largest sources of error and say whether they change the conclusion or only the last digit.",
    "**Reproducibility.** Another teacher with the same inputs must reach the same answer; if not, a step is under-specified.",
  ];

  const limitations = [
    ...pitfalls.slice(0, 2),
    knowledge
      ? "The pack records the method and the result, not the experimental conditions or the sample behind them, so the accuracy of the constants is unverified here."
      : "No verified entry exists for this concept, so this level states no result and recommends adding one before teaching it as settled.",
    "The derivation is valid only under the assumptions listed above; relaxing any of them requires a new derivation, not a patch.",
  ];

  return {
    sections: [
      add(0, bullets(assumptions)),
      add(1, derivation, formulaLines.length ? "knowledge" : "gap"),
      add(2, edge, pitfalls.length ? "knowledge" : "gap"),
      add(3, implementation, knowledge?.worked ? "knowledge" : "gap"),
      add(4, bullets(validation), "generated"),
      add(5, bullets(limitations.filter(Boolean)), "generated"),
    ],
    gaps,
  };
}

function professionalSections({ subject, topic, knowledge, language }) {
  const titles = appliedHeadings("professional", language);
  const name = knowledge?.title || topic || "this concept";
  const gaps = [];
  const add = (index, body, source = "knowledge") => ({ key: KEYS_PROFESSIONAL[index], title: titles[index], body: String(body).trim(), source });

  const pitfalls = (knowledge?.pitfalls || []).slice(0, 3);
  const steps = (knowledge?.steps || []).slice(0, 6);
  const definitionLines = (knowledge?.definitions || []).slice(0, 3);

  const decision = [
    `**Decision to make.** How to teach ${name} so a student can use it unaided: which sequence, which worked example, and which check tells you the student has it.`,
    "",
    "**Why it is a decision and not a default.** The same concept can be taught definition-first or problem-first, and the two sequences fail for different students. Choosing one without a check is how a class ends up able to copy the example and unable to transfer it.",
    definitionLines.length ? `**What the student must end up able to state.** ${definitionLines.join(" ")}` : "",
  ].filter(Boolean).join("\n");

  const options = [
    "**Option A — definition first, then one worked example, then practice.**",
    bullets([
      "Best when the class has gaps in prerequisites: nothing is used before it is named.",
      "Costs more time; the first exercise comes late in the period.",
      steps.length ? `Recorded method fits this option: ${steps[0]}` : "No recorded method is available to anchor this option.",
    ]),
    "",
    "**Option B — problem first, then the definition as the tool that solves it.**",
    bullets([
      "Best when the class is fluent and the concept is a method rather than a new object.",
      "Fails when a prerequisite is missing, because the failure looks like carelessness.",
      "Needs a second example to make the definition general rather than a trick for one problem.",
    ]),
    "",
    "**Trade-off.** Option A spends time to protect weak students; Option B spends clarity to keep strong students engaged. A split lesson (short problem, then definition, then transfer item) is usually the compromise, at the cost of preparation time.",
  ].join("\n");

  const constraints = [
    "**Time.** Periods available for this topic in your scheme of work, and whether the assessment is in the same term.",
    "**Language.** The terminology the class already uses; switching to a new term mid-topic costs a lesson.",
    "**Resources.** Laboratory, equipment or software the applications require, and whether the class can use them in one sitting.",
    "**Assessment pattern.** Whether the board or university awards method marks, which changes how much working must be written.",
    "**Class size.** A transfer check that works with twenty students does not work with sixty without a written item.",
  ];

  const risks = [
    ...pitfalls,
    "**Copy-without-transfer.** Students reproduce the worked example and fail a changed variable; the check must use a variable that changed.",
    "**Terminology drift.** The class learns the local word and cannot read the exam question; both terms must appear once, together.",
    "**Assessment mismatch.** Practice rewards the final answer while the board rewards the method, so the class practises the wrong habit.",
  ].filter(Boolean);

  const verification = [
    "**Transfer item.** One question with a changed variable, marked on method, not on the same numbers.",
    "**Spot check.** Ask two students to state the unit and the limiting case before the bell; a wrong unit catches most method errors.",
    "**Error log.** Keep the mistakes you see per class and retaught once; repeating the same correction five times is a planning signal.",
    "**Timing check.** If the transfer item takes more than a third of the period, the sequence is too long for the topic.",
  ];

  const recommendation = knowledge?.steps?.length
    ? [
      `Use the recorded method in the order the pack gives it, keep the worked example visible while students start practice, and require a transfer item before moving on.`,
      "",
      `**Delivery plan.** 1) Name the quantity and its unit. 2) Walk the recorded method once, narrating each check. 3) Set one practice item with the same structure. 4) Set one transfer item with a changed variable. 5) Close with the unit and the limiting case.`,
      "",
      "**What to measure.** Transfer-item score per class, not the repeat score; that is the number that tells you the sequence worked.",
    ].join("\n")
    : `No verified method is recorded for ${name}, so teach only what you can check and add a verified entry before using this as a scheme of work.`;
  if (!knowledge?.steps?.length) gaps.push("a recorded method");

  return {
    sections: [
      add(0, decision, "generated"),
      add(1, options, "generated"),
      add(2, bullets(constraints), "generated"),
      add(3, bullets(risks), "generated"),
      add(4, bullets(verification), "generated"),
      add(5, recommendation, knowledge?.steps?.length ? "knowledge" : "gap"),
    ],
    gaps,
  };
}

export function appliedLesson({ subject = "general", topic = "", knowledge = null, language = "en", level = null } = {}) {
  return level?.id === "professional"
    ? professionalSections({ subject, topic, knowledge, language })
    : advancedSections({ subject, topic, knowledge, language });
}
