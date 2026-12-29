export const BIOLOGY_ENTRIES = [
  {
    id: "biology-cell-biology",
    subject: "biology",
    topic: "cell-biology",
    title: "Cell structure and membrane transport",
    summary: "A cell is the smallest unit that can carry out all the processes of life. Its organelles divide the labour, and the plasma membrane controls what enters and leaves.",
    definitions: [
      "Prokaryotic cell: no membrane-bound nucleus; bacteria and archaea.",
      "Eukaryotic cell: DNA enclosed in a nucleus, with membrane-bound organelles.",
      "Selectively permeable membrane: a phospholipid bilayer that lets some substances through and not others.",
      "Osmosis: the movement of water across a semi-permeable membrane from higher to lower water potential.",
    ],
    steps: [
      "Name the organelle and its function before describing a process.",
      "Decide whether transport needs energy: diffusion and osmosis do not, active transport does.",
      "Compare solute concentrations to predict the direction of osmosis.",
      "State the consequence for the cell: turgid, flaccid, or shrunken (crenation).",
    ],
    worked: {
      problem: "A plant cell is placed in pure water. Explain what happens and why.",
      working: [
        "The cell sap contains dissolved solutes, so its water potential is lower than pure water.",
        "Water moves in by osmosis across the selectively permeable membrane.",
        "The vacuole swells and pushes the cytoplasm against the cell wall.",
        "The wall resists further expansion, so the cell becomes turgid rather than bursting.",
      ],
      answer: "Water enters by osmosis until the wall stops expansion; the cell becomes turgid.",
    },
    pitfalls: [
      "Saying water moves from high solute concentration to low; osmosis moves water towards the higher solute concentration.",
      "Assuming animal cells behave like plant cells in pure water; animal cells can burst because they have no wall.",
      "Calling the cell wall selectively permeable; the plasma membrane is the selective barrier.",
    ],
    checks: [
      "Which organelle produces ATP by aerobic respiration? (Answer: the mitochondrion.)",
      "What happens to an animal cell in a very salty solution? (Answer: water leaves by osmosis and the cell shrinks.)",
    ],
    sources: [
      { title: "NCERT Science, Class 9, The Fundamental Unit of Life", kind: "textbook" },
      { title: "OpenStax Biology 2e, Chapter 4 (Cell Structure)", kind: "open-textbook" },
    ],
  },
  {
    id: "biology-human-physiology",
    subject: "biology",
    topic: "human-physiology",
    title: "Human physiology: circulation, respiration and excretion",
    summary: "Organ systems keep the internal environment stable. Each system is a transport or exchange problem: move a substance, exchange it across a thin surface, and remove the waste.",
    definitions: [
      "Double circulation: blood passes through the heart twice per complete circuit, once to the lungs and once to the body.",
      "Alveolus: a thin-walled air sac where gas exchange with blood takes place.",
      "Nephron: the functional unit of the kidney that filters blood and reabsorbs useful substances.",
      "Homeostasis: keeping internal conditions such as temperature and pH within a narrow range.",
    ],
    formulas: [
      { latex: "\\text{cardiac output} = \\text{heart rate} \\times \\text{stroke volume}", note: "litres per minute" },
    ],
    steps: [
      "Trace the path of the substance from source to destination.",
      "Identify the exchange surface and say why it is efficient (thin, moist, large area, good blood supply).",
      "Name the transport mechanism: diffusion, active transport or bulk flow.",
      "State what is reabsorbed or excreted, and where.",
    ],
    worked: {
      problem: "Trace the path of oxygen from an alveolus to a muscle cell.",
      working: [
        "Oxygen diffuses from the alveolar air across the alveolar wall and capillary wall into the blood.",
        "It binds to haemoglobin in red blood cells.",
        "The heart pumps oxygenated blood through the left side to the aorta and then the systemic arteries.",
        "At the muscle capillary, oxygen diffuses from blood into the tissue fluid and into the cell.",
      ],
      answer: "Alveolus → blood (haemoglobin) → left heart → arteries → capillary → muscle cell.",
    },
    pitfalls: [
      "Mixing up arteries and veins; arteries carry blood away from the heart, not always oxygenated blood.",
      "Forgetting that the pulmonary artery carries deoxygenated blood.",
      "Describing gas exchange as active transport; it is diffusion down a concentration gradient.",
    ],
    checks: [
      "Which chamber of the heart pumps blood to the lungs? (Answer: the right ventricle.)",
      "Name two adaptations of the alveolus for gas exchange. (Answer: thin walls and a large total surface area, with a rich capillary supply.)",
    ],
    sources: [
      { title: "NCERT Science, Class 10, Life Processes", kind: "textbook" },
      { title: "OpenStax Biology 2e, Chapters 40-41 (Circulation and Gas Exchange)", kind: "open-textbook" },
    ],
  },
  {
    id: "biology-cell-division",
    subject: "biology",
    topic: "cell-division",
    title: "Cell division: mitosis and meiosis",
    summary: "Cells divide to grow, repair tissue and make gametes. Mitosis keeps the chromosome number the same; meiosis halves it and shuffles the genes, so offspring differ from their parents.",
    definitions: [
      "Mitosis: one parent cell divides once to give two genetically identical daughter cells with the same chromosome number (diploid to diploid).",
      "Meiosis: one parent cell divides twice to give four haploid cells whose chromosomes differ from each other.",
      "Homologous chromosomes: the pair carrying the same genes, one inherited from each parent.",
      "Crossing over: exchange of matching segments between homologous chromosomes in prophase I, which creates new allele combinations.",
    ],
    steps: [
      "State the purpose: growth and repair (mitosis) or gamete formation (meiosis).",
      "Compare the chromosome number before and after division.",
      "Count the divisions and the daughter cells produced.",
      "Describe what happens to homologous pairs: they separate in meiosis I, and sister chromatids separate in meiosis II.",
      "Name the sources of variation in meiosis: independent assortment and crossing over.",
    ],
    worked: {
      problem: "A human body cell has 46 chromosomes. Give the number of cells and the chromosome number after mitosis and after meiosis.",
      working: [
        "Mitosis copies each chromosome and divides once, so two cells form, each with 46 chromosomes.",
        "Meiosis also copies the chromosomes first, but divides twice, so four cells form.",
        "Each of those four cells has half the chromosome number: 23 chromosomes.",
        "Because homologous pairs separate and cross over, the four cells are genetically different.",
      ],
      answer: "Mitosis gives two cells with 46 chromosomes; meiosis gives four cells with 23 chromosomes.",
    },
    pitfalls: [
      "Saying meiosis produces two cells; it produces four.",
      "Confusing the separation of homologous chromosomes (meiosis I) with the separation of sister chromatids (mitosis and meiosis II).",
      "Claiming mitosis creates genetic variation; variation comes from meiosis and mutation.",
    ],
    checks: [
      "Which process produces gametes, mitosis or meiosis? (Answer: meiosis.)",
      "How many cells does one meiosis produce, and are they identical? (Answer: four, and they differ genetically.)",
    ],
    sources: [
      { title: "NCERT Science, Class 10, How do Organisms Reproduce?", kind: "textbook" },
      { title: "OpenStax Biology 2e, Chapter 10 (Cell Reproduction)", kind: "open-textbook" },
    ],
  },
  {
    id: "biology-evolution",
    subject: "biology",
    topic: "evolution",
    title: "Evolution by natural selection",
    summary: "Evolution is change in the heritable characteristics of a population over generations. Natural selection explains how that change happens when individuals differ in traits that affect survival and reproduction.",
    definitions: [
      "Variation: differences in traits among individuals, arising from mutation and recombination.",
      "Natural selection: heritable variants that improve survival and reproduction become more common.",
      "Adaptation: a trait shaped by selection that improves fitness in a given environment.",
      "Speciation: the formation of new species, usually after populations become reproductively isolated.",
    ],
    steps: [
      "State the variation present in the population.",
      "State the selection pressure in the environment.",
      "Explain why one variant has higher fitness.",
      "Explain the change in allele frequency over generations.",
      "Separate observation from inference: selection acts on individuals, populations evolve.",
    ],
    worked: {
      problem: "Explain how a population of beetles could become darker over many generations in a dark forest.",
      working: [
        "The beetles vary in colour, and colour is heritable.",
        "Birds hunt by sight, so pale beetles on dark bark are eaten more often.",
        "Darker beetles survive and reproduce more successfully.",
        "Their offspring inherit the darker colour, so the frequency of dark alleles rises.",
      ],
      answer: "Directional selection raises the frequency of dark alleles over generations.",
    },
    pitfalls: [
      "Saying an individual 'evolves' or 'adapts' during its lifetime; populations evolve across generations.",
      "Treating natural selection as purposeful or goal-directed.",
      "Confusing acquired characteristics with heritable variation.",
    ],
    checks: [
      "Why do bacteria become resistant to antibiotics so quickly? (Answer: resistance alleles already exist; the antibiotic removes susceptible cells, so resistant ones multiply.)",
      "Name one line of evidence for evolution. (Answer: the fossil record, homologous structures, or shared DNA sequences.)",
    ],
    sources: [
      { title: "NCERT Science, Class 10, Heredity and Evolution", kind: "textbook" },
      { title: "OpenStax Biology 2e, Chapter 18 (Evolution and the Origin of Species)", kind: "open-textbook" },
    ],
  },
];
