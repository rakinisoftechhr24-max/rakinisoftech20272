// Worked examples for seed entries that shipped with definitions, method and
// checks but no fully worked answer. Kept separate so the seed corpus stays
// untouched; knowledge.js merges them in by id.
export const WORKED_SUPPLEMENTS = {
  "biology-photosynthesis": {
    problem: "A leaf fixes 6 mol of CO₂. How much O₂ is released, and how much glucose is formed?",
    working: [
      "The balanced overall equation is 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂.",
      "The equation is 1:1 between CO₂ and O₂, so 6 mol CO₂ releases 6 mol O₂.",
      "Six CO₂ molecules make one glucose molecule, so 6 mol CO₂ gives 1 mol glucose.",
      "The oxygen comes from water split in the light reactions, not from CO₂.",
    ],
    answer: "6 mol O₂ and 1 mol glucose",
  },
  "biology-genetics": {
    problem: "Two heterozygous parents (Aa × Aa) are crossed. Predict the offspring ratios.",
    working: [
      "Each parent forms gametes A and a in equal proportion.",
      "A Punnett square gives AA, Aa, Aa and aa in four equally likely combinations.",
      "Genotypic ratio: 1 AA : 2 Aa : 1 aa.",
      "With complete dominance, AA and Aa look the same, so the phenotypic ratio is 3 dominant : 1 recessive.",
    ],
    answer: "1:2:1 genotypes, 3:1 phenotypes",
  },
  "computer-science-data-structures": {
    problem: "A stack receives push(1), push(2), push(3), then one pop. What is returned, and what remains?",
    working: [
      "A stack is last-in, first-out.",
      "Pushing 1, 2, 3 leaves 3 on top.",
      "pop() removes and returns the top element, which is 3.",
      "The stack now contains 1 at the bottom and 2 on top.",
    ],
    answer: "pop() returns 3; the stack holds [1, 2]",
  },
  "computer-science-complexity": {
    problem: "How many times does the inner statement run in two nested loops over n items?",
    working: [
      "The outer loop runs n times.",
      "For each outer iteration the inner loop runs n times.",
      "Total executions = n × n = n².",
      "Constants and lower-order terms are dropped, so the complexity is O(n²).",
    ],
    answer: "n² executions, O(n²)",
  },
  "programming-debugging": {
    problem: "for i in range(len(items) + 1): print(items[i]) raises IndexError. Why, and what is the fix?",
    working: [
      "A list of length n has valid indices 0 to n − 1.",
      "range(len(items) + 1) produces indices 0 to n, and index n is out of range.",
      "The off-by-one comes from adding 1 to the length.",
      "Fix: iterate over range(len(items)), or better, over the items directly.",
    ],
    answer: "Off-by-one in the range; iterate over range(len(items)) or the list itself.",
  },
  "languages-grammar": {
    problem: "Choose between 'She has finished the report yesterday' and 'She finished the report yesterday'.",
    working: [
      "'Yesterday' names a finished past time.",
      "The present perfect links a past action to the present and does not take a finished-time adverb.",
      "The simple past is the correct form with a definite past time.",
      "So: 'She finished the report yesterday.' For no stated time, 'She has finished the report' is also correct.",
    ],
    answer: "She finished the report yesterday.",
  },
  "commerce-microeconomics": {
    problem: "Price rises from ₹10 to ₹12 and quantity demanded falls from 100 to 80. Find the price elasticity of demand.",
    working: [
      "Percentage change in quantity = (80 − 100) / 100 = −20%.",
      "Percentage change in price = (12 − 10) / 10 = +20%.",
      "PED = %ΔQ / %ΔP = −20 / 20 = −1.",
      "Taking the magnitude, elasticity is 1: unit elastic, so revenue is unchanged.",
    ],
    answer: "PED = −1 (unit elastic)",
  },
  "humanities-history": {
    problem: "Assess a 1915 army recruitment poster as a historical source.",
    working: [
      "Origin: produced by a government or recruiting authority during the First World War.",
      "Purpose: to persuade men to enlist, so it is propaganda rather than neutral reportage.",
      "Value: it shows the arguments and imagery authorities believed would persuade the public.",
      "Limitation: it says nothing reliable about actual enlistment numbers or soldiers' experience.",
    ],
    answer: "Valuable for official persuasion and attitudes; limited for facts about recruitment or combat.",
  },
  "humanities-psychology": {
    problem: "A study gives one class a new revision method and another class the old one, then compares test scores. Identify the variables.",
    working: [
      "Independent variable: the revision method, with two levels.",
      "Dependent variable: the test score, measured the same way for both classes.",
      "Confounding variables: teacher, time of day, prior attainment, class ability.",
      "Random allocation of students, not classes, would reduce those confounds.",
    ],
    answer: "IV = method, DV = score; class-level confounds must be controlled.",
  },
  "research-methodology": {
    problem: "Turn 'students learn better with feedback' into a testable hypothesis.",
    working: [
      "Name the population and the comparison: undergraduate students, feedback versus no feedback.",
      "Operationalise the outcome: score on a 20-item test taken one week later.",
      "State the direction: the feedback group will score higher.",
      "Fix the analysis before collecting data, including the significance level.",
    ],
    answer: "Students given feedback will score higher on a delayed 20-item test than students given none.",
  },
  "research-citations": {
    problem: "Write an APA 7 reference for the PRISMA 2020 statement.",
    working: [
      "APA order: authors, year, title, journal, volume, article number, DOI.",
      "Authors: Page, M. J., McKenzie, J. E., Bossuyt, P. M., et al.",
      "Title in sentence case, journal name italicised, volume italicised.",
      "Result: Page, M. J., McKenzie, J. E., Bossuyt, P. M., et al. (2021). The PRISMA 2020 statement: An updated guideline for reporting systematic reviews. BMJ, 372, n71. https://doi.org/10.1136/bmj.n71",
    ],
    answer: "Page et al. (2021), BMJ, 372, n71, with the DOI.",
  },
  "general-study-plan": {
    problem: "You have 10 days and six topics, three weak, two moderate, one strong. How do you allocate the days?",
    working: [
      "Diagnose first: one short test per topic to confirm the weak and strong labels.",
      "Allocate in the ratio 3:2:1, so weak topics get three shares, moderate two, strong one.",
      "Six topics give eight shares: three weak topics get 3/8 of the time between them, and so on.",
      "Keep the last two days free for mixed retrieval practice and buffer.",
    ],
    answer: "Diagnose, split the remaining eight days 3:2:1 by weakness, reserve two days for mixed practice.",
  },
};
