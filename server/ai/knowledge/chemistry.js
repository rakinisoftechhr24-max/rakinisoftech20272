export const CHEMISTRY_ENTRIES = [
  {
    id: "chemistry-bonding",
    subject: "chemistry",
    topic: "bonding",
    title: "Chemical bonding",
    summary: "Atoms bond to reach a lower-energy arrangement, usually by transferring or sharing electrons. The type of bond sets the melting point, solubility and conductivity of the substance.",
    definitions: [
      "Ionic bond: electrostatic attraction between oppositely charged ions formed by electron transfer.",
      "Covalent bond: a shared pair of electrons between atoms.",
      "Metallic bond: delocalised electrons shared across a lattice of positive ions.",
      "Electronegativity: the tendency of an atom in a bond to attract the shared electrons.",
    ],
    formulas: [
      { latex: "\\Delta\\mathrm{EN} > 1.7", note: "rule of thumb for predominantly ionic character" },
      { latex: "\\text{formal charge} = V - N - \\tfrac{1}{2}B", note: "V valence electrons, N non-bonding, B bonding electrons" },
    ],
    steps: [
      "Count the valence electrons for every atom.",
      "Compare electronegativities to decide whether electrons transfer or are shared.",
      "Draw the Lewis structure and check the octet (duet for hydrogen).",
      "Use VSEPR to find the shape from the number of electron domains.",
      "Relate the structure to physical properties such as melting point and conductivity.",
    ],
    worked: {
      problem: "Explain why sodium chloride has a high melting point and conducts electricity only when molten.",
      working: [
        "Na donates one electron to Cl, forming Na⁺ and Cl⁻.",
        "The ions pack into a three-dimensional lattice held by strong electrostatic attraction.",
        "Breaking the lattice needs a lot of energy, so the melting point is high (801 °C).",
        "In the solid the ions are fixed; when molten they are free to move and carry current.",
      ],
      answer: "Strong ionic lattice gives a high melting point; mobile ions when molten give conduction.",
    },
    pitfalls: [
      "Treating every bond as purely ionic or purely covalent; bonding is a continuum.",
      "Forgetting lone pairs when predicting shape, which changes the bond angle.",
      "Assuming covalent substances never conduct; graphite and molten covalent salts are exceptions.",
    ],
    checks: [
      "What is the shape of methane according to VSEPR? (Answer: tetrahedral, about 109.5°.)",
      "Why does NaCl conduct when molten but not when solid? (Answer: ions are mobile only in the liquid.)",
    ],
    sources: [
      { title: "NCERT Chemistry, Class 11, Chemical Bonding and Molecular Structure", kind: "textbook" },
      { title: "OpenStax Chemistry 2e, Chapter 7 (Chemical Bonding and Molecular Geometry)", kind: "open-textbook" },
    ],
  },
  {
    id: "chemistry-organic",
    subject: "chemistry",
    topic: "organic",
    title: "Organic chemistry: functional groups and naming",
    summary: "Organic chemistry is organised by functional group. Once the group is identified, the naming, the typical reactions and the physical properties follow predictably.",
    definitions: [
      "Functional group: the atom or group that determines the chemistry of a molecule.",
      "Homologous series: compounds differing by one CH₂ unit with the same functional group.",
      "Structural isomer: same molecular formula, different connectivity.",
      "Nucleophile: an electron-rich species that attacks an electron-poor centre; an electrophile is the opposite.",
    ],
    formulas: [
      { latex: "\\mathrm{C}_n\\mathrm{H}_{2n+2}", note: "alkanes" },
      { latex: "\\mathrm{C}_n\\mathrm{H}_{2n+1}\\mathrm{OH}", note: "alcohols" },
      { latex: "\\mathrm{C}_n\\mathrm{H}_{2n}\\mathrm{O}", note: "aldehydes and ketones (same formula, different position)" },
    ],
    steps: [
      "Identify the longest carbon chain containing the functional group.",
      "Number the chain so the functional group gets the lowest possible locant.",
      "Name the substituents with their positions and assemble the IUPAC name.",
      "Predict reactions from the group: alkenes add, alkanes substitute, alcohols oxidise and dehydrate.",
    ],
    worked: {
      problem: "Name CH₃–CH₂–OH and state what it forms on controlled oxidation.",
      working: [
        "Two carbons with an –OH group, so the parent is ethanol.",
        "The –OH is on carbon 1 by numbering from that end.",
        "Controlled oxidation with acidified potassium dichromate removes two hydrogen atoms.",
        "The product is ethanal (acetaldehyde), an aldehyde.",
      ],
      answer: "ethanol; controlled oxidation gives ethanal",
    },
    pitfalls: [
      "Numbering the chain from the wrong end and giving the functional group a higher locant.",
      "Confusing aldehydes with ketones; only aldehydes are oxidised by Tollens' reagent.",
      "Writing a substitution reaction where an addition is required.",
    ],
    checks: [
      "What is the IUPAC name of CH₃–CH₂–CH₂–OH? (Answer: propan-1-ol.)",
      "Which test distinguishes an aldehyde from a ketone? (Answer: Tollens' or Fehling's test, which aldehydes reduce.)",
    ],
    sources: [
      { title: "NCERT Chemistry, Class 11 and 12, Organic Chemistry chapters", kind: "textbook" },
      { title: "Clayden, Greeves and Warren, Organic Chemistry, 2nd edition", kind: "textbook" },
    ],
  },
  {
    id: "chemistry-periodic",
    subject: "chemistry",
    topic: "periodic",
    title: "Periodic table and periodic trends",
    summary: "The periodic table orders elements by atomic number, and the trends in size, ionisation energy and metallic character follow from effective nuclear charge and shielding.",
    definitions: [
      "Atomic radius: a measure of the size of an atom, decreasing across a period and increasing down a group.",
      "First ionisation energy: the energy needed to remove the outermost electron from a gaseous atom.",
      "Electronegativity: increases across a period and decreases down a group.",
      "Metallic character: decreases across a period as elements become less willing to lose electrons.",
    ],
    formulas: [
      { latex: "Z_{\\mathrm{eff}} = Z - \\sigma", note: "effective nuclear charge, Z atomic number, σ shielding" },
    ],
    steps: [
      "Locate the element by group and period.",
      "Across a period, protons increase while electrons enter the same shell, so effective nuclear charge rises and radius falls.",
      "Down a group, a new shell is added, so radius rises and the outer electron is easier to remove.",
      "Use these trends to compare ionisation energy, electronegativity and metallic character.",
    ],
    worked: {
      problem: "Why is the first ionisation energy of magnesium higher than that of sodium?",
      working: [
        "Both are in period 3: Na is group 1, Mg is group 2.",
        "Mg has one more proton, so the effective nuclear charge on the outer electron is larger.",
        "The outer electron is in the same 3s subshell and is held more tightly.",
        "Therefore more energy is needed to remove it: Na 496 kJ/mol, Mg 738 kJ/mol.",
      ],
      answer: "Mg > Na because of the larger effective nuclear charge.",
    },
    pitfalls: [
      "Assuming ionisation energy always rises smoothly across a period; the drop from Mg to Al reflects the 3p electron being easier to remove.",
      "Confusing atomic radius with ionic radius, which depends on charge.",
      "Explaining trends by atomic mass rather than atomic number and shielding.",
    ],
    checks: [
      "Which is larger: Na or Na⁺? (Answer: Na, because the cation has lost a whole shell.)",
      "Why is fluorine more electronegative than chlorine? (Answer: smaller atom, outer electrons closer to the nucleus.)",
    ],
    sources: [
      { title: "NCERT Chemistry, Class 11, Classification of Elements and Periodicity", kind: "textbook" },
      { title: "OpenStax Chemistry 2e, Chapter 6 (Electronic Structure and Periodic Properties)", kind: "open-textbook" },
    ],
  },
];
