// Curated multiple-choice items. Each answer is a settled textbook fact, so the
// grader can mark them exactly instead of relying on a model's judgement.
const BANK = [
  { id: "math-algebra-1", subject: "mathematics", topic: "algebra", level: "school", difficulty: "easy", prompt: "Solve x² − 5x + 6 = 0.", options: ["x = 2 or x = 3", "x = −2 or x = −3", "x = 1 or x = 6", "x = −1 or x = −6"], answer: "x = 2 or x = 3", explanation: "Factorise: (x − 2)(x − 3) = 0, so x = 2 or x = 3." },
  { id: "math-derivative-1", subject: "mathematics", topic: "differentiation", level: "senior-school", difficulty: "easy", prompt: "What is d/dx (x³)?", options: ["3x²", "x²", "3x", "x⁴/4"], answer: "3x²", explanation: "Power rule: d/dx xⁿ = n·xⁿ⁻¹, so n = 3 gives 3x²." },
  { id: "math-integral-1", subject: "mathematics", topic: "integration", level: "senior-school", difficulty: "easy", prompt: "What is ∫ 2x dx?", options: ["x² + C", "2x² + C", "x + C", "2 + C"], answer: "x² + C", explanation: "∫2x dx = 2·x²/2 + C = x² + C." },
  { id: "math-probability-1", subject: "mathematics", topic: "probability", level: "school", difficulty: "medium", prompt: "Two fair dice are rolled. What is the probability the sum is 7?", options: ["1/6", "1/12", "7/36", "1/36"], answer: "1/6", explanation: "Six of the 36 equally likely outcomes give 7, so 6/36 = 1/6." },
  { id: "math-matrix-1", subject: "mathematics", topic: "matrices", level: "undergraduate", difficulty: "easy", prompt: "What is det([[2, 3], [1, 4]])?", options: ["5", "11", "8", "−5"], answer: "5", explanation: "For [[a, b], [c, d]] the determinant is ad − bc = 8 − 3 = 5." },
  { id: "physics-newton-1", subject: "physics", topic: "newtons-laws", level: "school", difficulty: "easy", prompt: "A net force of 10 N acts on a 2 kg mass. What is the acceleration?", options: ["5 m/s²", "20 m/s²", "0.2 m/s²", "12 m/s²"], answer: "5 m/s²", explanation: "a = F/m = 10/2 = 5 m/s²." },
  { id: "physics-ohm-1", subject: "physics", topic: "electromagnetism", level: "school", difficulty: "easy", prompt: "A 12 V battery is connected across a 4 Ω resistor. What current flows?", options: ["3 A", "48 A", "0.33 A", "16 A"], answer: "3 A", explanation: "Ohm's law: I = V/R = 12/4 = 3 A." },
  { id: "physics-carnot-1", subject: "physics", topic: "thermodynamics", level: "undergraduate", difficulty: "medium", prompt: "What is the Carnot efficiency of an engine between 500 K and 300 K?", options: ["40%", "60%", "20%", "80%"], answer: "40%", explanation: "η = 1 − T_C/T_H = 1 − 300/500 = 0.4, so 40%." },
  { id: "chem-mole-1", subject: "chemistry", topic: "mole-concept", level: "school", difficulty: "easy", prompt: "How many moles are in 36 g of water (molar mass 18 g/mol)?", options: ["2 mol", "0.5 mol", "18 mol", "36 mol"], answer: "2 mol", explanation: "n = m/M = 36/18 = 2 mol." },
  { id: "chem-ph-1", subject: "chemistry", topic: "acid-base", level: "senior-school", difficulty: "easy", prompt: "What is the pH of 0.001 M HCl?", options: ["3", "11", "1", "0.001"], answer: "3", explanation: "HCl is strong, so [H⁺] = 10⁻³ M and pH = −log(10⁻³) = 3." },
  { id: "bio-photo-1", subject: "biology", topic: "photosynthesis", level: "school", difficulty: "easy", prompt: "The oxygen released in photosynthesis comes from which molecule?", options: ["Water", "Carbon dioxide", "Glucose", "Chlorophyll"], answer: "Water", explanation: "Photolysis of water in the light reactions releases electrons, protons and O₂." },
  { id: "bio-genetics-1", subject: "biology", topic: "genetics", level: "school", difficulty: "medium", prompt: "In a cross Aa × Aa with complete dominance, what phenotypic ratio is expected?", options: ["3 dominant : 1 recessive", "1 : 2 : 1", "1 : 1", "9 : 3 : 3 : 1"], answer: "3 dominant : 1 recessive", explanation: "Genotypes are 1 AA : 2 Aa : 1 aa, which is 3 dominant : 1 recessive phenotypically." },
  { id: "cs-complexity-1", subject: "computer-science", topic: "complexity", level: "undergraduate", difficulty: "easy", prompt: "What is the worst-case time complexity of binary search on a sorted array of n items?", options: ["O(log n)", "O(n)", "O(n log n)", "O(1)"], answer: "O(log n)", explanation: "Each comparison halves the search interval, giving ⌈log₂ n⌉ steps." },
  { id: "cs-hash-1", subject: "computer-science", topic: "data-structures", level: "undergraduate", difficulty: "easy", prompt: "What is the expected lookup cost in a well-sized hash table?", options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"], answer: "O(1)", explanation: "With a good hash function and low load factor, expected lookup is constant time." },
  { id: "prog-python-1", subject: "programming", topic: "python", level: "school", difficulty: "easy", prompt: "What does print(2 ** 3) output in Python?", options: ["8", "6", "9", "23"], answer: "8", explanation: "** is exponentiation, so 2 ** 3 = 8." },
  { id: "prog-debug-1", subject: "programming", topic: "debugging", level: "school", difficulty: "medium", prompt: "A Python list has 5 items. Which index raises IndexError?", options: ["5", "4", "0", "−1"], answer: "5", explanation: "Valid indices are 0–4; index 5 is out of range." },
  { id: "commerce-accounting-1", subject: "commerce", topic: "accounting", level: "senior-school", difficulty: "easy", prompt: "Assets are ₹5,00,000 and liabilities ₹2,00,000. What is capital?", options: ["₹3,00,000", "₹7,00,000", "₹2,50,000", "₹5,00,000"], answer: "₹3,00,000", explanation: "Capital = Assets − Liabilities = ₹5,00,000 − ₹2,00,000." },
  { id: "humanities-ww1-1", subject: "humanities", topic: "history", level: "school", difficulty: "medium", prompt: "Which event triggered the July Crisis of 1914?", options: ["Assassination of Archduke Franz Ferdinand", "The Russian Revolution", "The Treaty of Versailles", "The sinking of the Lusitania"], answer: "Assassination of Archduke Franz Ferdinand", explanation: "The Sarajevo assassination on 28 June 1914 set off the ultimatum and mobilisation chain." },
  { id: "research-design-1", subject: "research", topic: "methodology", level: "postgraduate", difficulty: "medium", prompt: "Which design best supports a causal claim?", options: ["Randomised controlled experiment", "Cross-sectional survey", "Single case study", "Descriptive correlational study"], answer: "Randomised controlled experiment", explanation: "Randomisation balances confounders across groups, which is what a causal claim needs." },
  { id: "general-revision-1", subject: "general", topic: "memory", level: "school", difficulty: "easy", prompt: "Which revision method has the strongest evidence for durable recall?", options: ["Self-testing with spaced repetition", "Re-reading the chapter three times", "Highlighting the textbook", "Copying notes word for word"], answer: "Self-testing with spaced repetition", explanation: "Retrieval practice combined with spacing produces stronger long-term retention than passive review." },
  { id: "languages-tense-1", subject: "languages", topic: "grammar", level: "school", difficulty: "easy", prompt: "Choose the correct form: 'She ___ to school yesterday.'", options: ["went", "has gone", "goes", "go"], answer: "went", explanation: "'Yesterday' names a finished past time, so the simple past 'went' is required." },
  { id: "engineering-statics-1", subject: "engineering", topic: "statics", level: "undergraduate", difficulty: "medium", prompt: "A 4 m simply supported beam carries 10 kN at midspan. What is each reaction?", options: ["5 kN", "10 kN", "2.5 kN", "20 kN"], answer: "5 kN", explanation: "By symmetry each support carries half the load." },
];

export function quizItems({ subject, topic, level, count = 5 } = {}) {
  let items = BANK;
  if (subject) items = items.filter((item) => item.subject === subject);
  if (topic) items = items.filter((item) => item.topic === topic);
  if (level) items = items.filter((item) => item.level === level);
  if (items.length === 0) items = BANK.filter((item) => !subject || item.subject === subject);
  if (items.length === 0) items = BANK;
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled.slice(0, Math.max(1, Math.min(count, shuffled.length)));
}

export function findItem(id) {
  return BANK.find((item) => item.id === id) || null;
}

export function bankSize() {
  return BANK.length;
}
