export const HUMANITIES_ENTRIES = [
  {
    id: "humanities-geography",
    subject: "humanities",
    topic: "geography",
    title: "Climate, landforms and the monsoon",
    summary: "Physical geography links energy from the sun to winds, rainfall and the shape of the land. India's monsoon is the clearest school example of that chain.",
    definitions: [
      "Monsoon: a seasonal reversal of wind direction that brings a wet and a dry season.",
      "Latitude and altitude: the two strongest controls on temperature.",
      "Orographic rainfall: rain caused when moist air is forced to rise over mountains.",
      "Plate tectonics: the movement of lithospheric plates that builds mountains and causes earthquakes.",
    ],
    steps: [
      "Identify the energy source and the pressure difference driving the wind.",
      "Trace the moisture source and the path of the air.",
      "Note where the air rises, cools and condenses.",
      "Explain the landform or climate pattern from that sequence.",
    ],
    worked: {
      problem: "Why does the Western Ghats' western slope get heavy rain while the plateau to the east is dry?",
      working: [
        "The south-west monsoon brings moist air from the Arabian Sea.",
        "The Western Ghats force the air to rise.",
        "Rising air cools and condenses, producing heavy orographic rain on the windward slope.",
        "The air descends on the leeward side, warms and dries, creating a rain shadow.",
      ],
      answer: "Windward slope gets orographic rain; the leeward side lies in a rain shadow.",
    },
    pitfalls: [
      "Explaining rainfall by distance from the sea alone, ignoring relief and wind direction.",
      "Confusing the south-west and north-east monsoon seasons.",
      "Treating the monsoon as purely predictable; its onset and strength vary year to year.",
    ],
    checks: [
      "Which monsoon brings rain to Tamil Nadu in October-December? (Answer: the north-east monsoon.)",
      "What causes a rain shadow? (Answer: air descending after crossing a mountain range warms and dries.)",
    ],
    sources: [
      { title: "NCERT Geography, Class 11, Fundamentals of Physical Geography", kind: "textbook" },
      { title: "NCERT Geography, Class 11, India: Physical Environment", kind: "textbook" },
    ],
  },
  {
    id: "humanities-polity",
    subject: "humanities",
    topic: "polity",
    title: "Constitutional structure and rights",
    summary: "A constitution distributes power and limits it. In India the separation of legislature, executive and judiciary is reinforced by fundamental rights and judicial review.",
    definitions: [
      "Federalism: power divided between a central government and states, each with defined authority.",
      "Fundamental rights: enforceable rights that limit state action, such as equality and free speech.",
      "Judicial review: the power of courts to test laws and actions against the constitution.",
      "Separation of powers: legislature makes law, executive implements it, judiciary interprets it.",
    ],
    steps: [
      "Identify which branch of government is acting.",
      "Find the constitutional article or principle that authorises or limits that action.",
      "Check whether a fundamental right is engaged and what restriction the state claims.",
      "Apply the test for a reasonable restriction: lawful purpose, proportionality, non-arbitrariness.",
    ],
    worked: {
      problem: "A state bans peaceful assembly on a public road for two hours to allow a parade. Is that a violation of Article 19(1)(b)?",
      working: [
        "Assembly is protected by Article 19(1)(b).",
        "The right is subject to reasonable restrictions under Article 19(3), including public order.",
        "The restriction is limited in time and place and serves a specific purpose.",
        "A short, targeted restriction is likely reasonable; an indefinite blanket ban would not be.",
      ],
      answer: "Probably a reasonable restriction, because it is narrow in time and purpose.",
    },
    pitfalls: [
      "Treating fundamental rights as absolute; each carries defined restrictions.",
      "Confusing directive principles with enforceable rights; they guide policy but are not directly justiciable.",
      "Assuming the judiciary can make policy; it interprets and reviews.",
    ],
    checks: [
      "Which article guarantees equality before the law? (Answer: Article 14.)",
      "What is judicial review? (Answer: courts testing laws and state action against the constitution.)",
    ],
    sources: [
      { title: "NCERT Political Science, Class 11, Indian Constitution at Work", kind: "textbook" },
      { title: "The Constitution of India, Parts III and IV", kind: "statute" },
    ],
  },
  {
    id: "humanities-sociology",
    subject: "humanities",
    topic: "sociology",
    title: "Socialisation, culture and institutions",
    summary: "Sociology studies how societies shape individuals and how individuals reproduce or change those structures. Socialisation and institutions are its two central ideas.",
    definitions: [
      "Culture: shared beliefs, values, norms and practices of a group.",
      "Socialisation: the process of learning the norms and roles of a society.",
      "Institution: an established pattern of behaviour organised around a social need, such as family, school or state.",
      "Social stratification: ranking of groups by wealth, status or power.",
    ],
    steps: [
      "Name the social structure the question is about.",
      "Identify the agents involved: family, school, peers, media, religion.",
      "Explain how the structure shapes behaviour, and how behaviour can change it.",
      "Distinguish description from evaluation; sociology explains, it does not just judge.",
    ],
    worked: {
      problem: "Why does education both reduce and reproduce inequality?",
      working: [
        "Education can raise mobility by teaching skills and credentials.",
        "Access depends on family resources, so better-off families invest more.",
        "Schools also sort students through exams and streams.",
        "So education opens mobility for some while reflecting existing inequality for others.",
      ],
      answer: "It is both a ladder and a mirror: mobility for some, reproduction of advantage for others.",
    },
    pitfalls: [
      "Explaining social outcomes purely by individual choice, ignoring structure.",
      "Treating one's own culture as the neutral standard.",
      "Assuming correlation in a study proves a causal mechanism.",
    ],
    checks: [
      "Name two agents of socialisation. (Answer: family and school, among others.)",
      "What is social stratification? (Answer: the ranking of social groups by unequal resources or status.)",
    ],
    sources: [
      { title: "NCERT Sociology, Class 11, Introducing Sociology", kind: "textbook" },
      { title: "Giddens and Sutton, Sociology, 8th edition", kind: "textbook" },
    ],
  },
  {
    id: "humanities-philosophy",
    subject: "humanities",
    topic: "philosophy",
    title: "Arguments, validity and evidence",
    summary: "Philosophy trains the evaluation of arguments. The core skill is separating whether the reasoning is valid from whether the premises are true.",
    definitions: [
      "Argument: a set of premises offered in support of a conclusion.",
      "Validity: the conclusion follows necessarily from the premises, whatever their truth.",
      "Soundness: valid reasoning with true premises.",
      "Fallacy: a pattern of reasoning that looks persuasive but does not support the conclusion.",
    ],
    steps: [
      "Identify the conclusion, then the premises offered for it.",
      "Test validity by asking whether the premises could be true while the conclusion is false.",
      "Check each premise for truth and for support.",
      "Name any fallacy and explain why it fails.",
    ],
    worked: {
      problem: "Assess: 'All students who study pass. Ravi passed. Therefore Ravi studied.'",
      working: [
        "The premise is a conditional about studying guaranteeing passing.",
        "The conclusion affirms the antecedent from the consequent, which is invalid.",
        "A counterexample: Ravi passed because the paper was easy, without studying.",
        "The argument is invalid, so it is unsound regardless of the truth of the premise.",
      ],
      answer: "Invalid (affirming the consequent), therefore unsound.",
    },
    pitfalls: [
      "Judging validity by whether you believe the conclusion.",
      "Confusing necessary and sufficient conditions.",
      "Accepting an argument because an authority asserted it.",
    ],
    checks: [
      "What is the difference between valid and sound? (Answer: validity is about form; soundness adds true premises.)",
      "Name the fallacy of attacking the person rather than the argument. (Answer: ad hominem.)",
    ],
    sources: [
      { title: "Copi, Cohen and McMahon, Introduction to Logic, 14th edition", kind: "textbook" },
      { title: "Stanford Encyclopedia of Philosophy, entry on Validity and Soundness", kind: "reference" },
    ],
  },
];
