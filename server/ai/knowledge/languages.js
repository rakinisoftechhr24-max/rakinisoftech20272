export const LANGUAGES_ENTRIES = [
  {
    id: "languages-writing",
    subject: "languages",
    topic: "writing",
    title: "Academic writing: paragraphs and argument",
    summary: "Academic writing makes one claim per paragraph and supports it. Structure carries the argument; sentences only need to be clear and correct.",
    definitions: [
      "Topic sentence: the sentence that states the paragraph's claim.",
      "Evidence: a fact, quotation or data point that supports the claim.",
      "Cohesion: the way sentences link through pronouns, repetition and connectives.",
      "Thesis statement: the single claim the whole piece defends.",
    ],
    steps: [
      "Write the thesis as one arguable sentence.",
      "Give each paragraph one claim that advances the thesis.",
      "Support the claim with evidence, then explain how the evidence supports it.",
      "Link paragraphs with a transition that shows the logical relation.",
      "Revise for concision: cut hedges, repetition and throat-clearing.",
    ],
    worked: {
      problem: "Turn 'Social media is bad for students. Many studies show this.' into an argued paragraph.",
      working: [
        "Claim: social media use before bed is associated with shorter sleep in adolescents.",
        "Evidence: cite a specific study rather than 'many studies'.",
        "Explanation: shorter sleep predicts poorer next-day attention, which affects learning.",
        "Qualification: the effect depends on duration and time of use, not on the platform alone.",
      ],
      answer: "A claim with named evidence, an explained link and a stated limit.",
    },
    pitfalls: [
      "Citing 'studies' without naming them, which is not evidence.",
      "Putting two unrelated claims in one paragraph.",
      "Using long words to sound academic instead of making the logic explicit.",
    ],
    checks: [
      "What belongs in a topic sentence? (Answer: the paragraph's single claim.)",
      "Why is 'many studies show' weak evidence? (Answer: it names no study, so it cannot be checked.)",
    ],
    sources: [
      { title: "American Psychological Association, Publication Manual, 7th edition, Chapter 3", kind: "style-manual" },
      { title: "Purdue Online Writing Lab, Paragraphs and Topic Sentences", kind: "guide" },
    ],
  },
  {
    id: "languages-vocabulary",
    subject: "languages",
    topic: "vocabulary",
    title: "Building vocabulary that sticks",
    summary: "Vocabulary grows fastest when words are met in context, retrieved rather than re-read, and reused soon after learning.",
    definitions: [
      "Receptive knowledge: recognising a word when reading or listening.",
      "Productive knowledge: using the word correctly in speech or writing.",
      "Collocation: words that habitually appear together, such as 'heavy rain'.",
      "Word family: the forms of a word, such as decide, decision, decisive.",
    ],
    steps: [
      "Meet the word in a sentence that makes its meaning clear.",
      "Record the word with its collocations and one example of your own.",
      "Test yourself after one day, three days and a week.",
      "Use the word in speech or writing within a week, or it fades.",
    ],
    worked: {
      problem: "Learn the word 'mitigate' so it can be used in an essay.",
      working: [
        "Meaning: to make something less severe.",
        "Collocations: mitigate the risk, mitigate the impact, mitigate damage.",
        "Example: Planting trees mitigates urban heat.",
        "Contrast: mitigate reduces severity; prevent stops it happening at all.",
      ],
      answer: "mitigate = reduce severity; used with risk, impact or damage.",
    },
    pitfalls: [
      "Learning long word lists without context, which produces recognition but no use.",
      "Confusing near-synonyms that differ in register or collocation.",
      "Reviewing by re-reading instead of retrieving from memory.",
    ],
    checks: [
      "What is the difference between receptive and productive vocabulary? (Answer: recognising versus using a word.)",
      "Which is a natural collocation: 'strong rain' or 'heavy rain'? (Answer: heavy rain.)",
    ],
    sources: [
      { title: "Nation, Learning Vocabulary in Another Language, 2nd edition", kind: "textbook" },
      { title: "Council of Europe, Common European Framework of Reference (CEFR) Companion Volume", kind: "framework" },
    ],
  },
  {
    id: "languages-translation",
    subject: "languages",
    topic: "translation",
    title: "Translation: meaning before words",
    summary: "Translation transfers meaning, not word order. The first step is understanding the source sentence fully; the second is rebuilding it naturally in the target language.",
    definitions: [
      "Literal translation: word-for-word rendering, often ungrammatical.",
      "Idiom: a phrase whose meaning is not the sum of its words.",
      "Register: the level of formality appropriate to the situation.",
      "False friend: a word that looks similar across languages but means something different.",
    ],
    steps: [
      "Read the whole sentence and identify its main claim and its tone.",
      "Note idioms, cultural references and technical terms.",
      "Translate the meaning, then adjust to the target grammar.",
      "Check register and read the result aloud for naturalness.",
    ],
    worked: {
      problem: "Translate 'It is raining cats and dogs' into another language.",
      "working": [
        "The literal meaning is nonsense, so this is an idiom meaning very heavy rain.",
        "Find the target-language idiom for heavy rain rather than translating the animals.",
        "If no idiom exists, use a plain phrase such as 'it is raining very heavily'.",
        "Match the register: a conversational sentence stays conversational.",
      ],
      answer: "Use the target language's own expression for heavy rain.",
    },
    pitfalls: [
      "Translating idioms word for word.",
      "Keeping source word order when the target grammar requires another.",
      "Changing the register, for example making a casual sentence formal.",
    ],
    checks: [
      "What is a false friend? (Answer: a similar-looking word with a different meaning.)",
      "Why translate meaning rather than words? (Answer: word order and idiom differ, so literal renderings distort the message.)",
    ],
    sources: [
      { title: "Baker, In Other Words: A Coursebook on Translation, 3rd edition", kind: "textbook" },
      { title: "Newmark, A Textbook of Translation", kind: "textbook" },
    ],
  },
  {
    id: "languages-speaking",
    subject: "languages",
    topic: "speaking",
    title: "Speaking with fluency and accuracy",
    summary: "Fluency is the ability to keep going despite gaps; accuracy is getting the forms right. Practice that targets one at a time improves both faster than trying to fix everything at once.",
    definitions: [
      "Fluency: smooth, sustained speech with few long pauses.",
      "Accuracy: correct grammar, vocabulary and pronunciation.",
      "Filler strategy: a phrase that buys time, such as 'That is an interesting question'.",
      "Shadowing: repeating recorded speech just behind the speaker to train rhythm.",
    ],
    steps: [
      "Prepare three sentence frames you can reuse for opinions and examples.",
      "Practise one topic for two minutes without stopping, recording yourself.",
      "Listen back and note one accuracy problem only.",
      "Repeat the same topic, fixing that one problem.",
    ],
    worked: {
      problem: "You freeze when asked for an opinion in an exam. What is a reliable structure?",
      working: [
        "State the position: 'I think ... because ...'.",
        "Give one reason with a concrete example.",
        "Add a limit: 'However, ...'.",
        "Close with a short summary sentence.",
      ],
      answer: "Position → reason → example → limitation → summary.",
    },
    pitfalls: [
      "Memorising whole answers, which collapse when the question changes.",
      "Stopping to correct every error mid-sentence, which destroys fluency.",
      "Speaking too fast to hide uncertainty, which reduces clarity.",
    ],
    checks: [
      "What is shadowing? (Answer: repeating audio just behind the speaker to train rhythm and stress.)",
      "Why practise one accuracy point at a time? (Answer: attention is limited; one clear target is easier to change.)",
    ],
    sources: [
      { title: "Council of Europe, CEFR Companion Volume, spoken interaction scales", kind: "framework" },
      { title: "Thornbury, How to Teach Speaking", kind: "textbook" },
    ],
  },
];
