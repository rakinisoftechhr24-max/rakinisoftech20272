import { EXTENDED_ENTRIES } from "./knowledge/index.js";
import { WORKED_SUPPLEMENTS } from "./knowledge/worked-supplements.js";

// Curated seed corpus. Every entry states only settled textbook content and
// names a real source so the answer can be checked; nothing here is generated.
// The Phase 2 expansion lives in server/ai/knowledge/ and is appended below.
const SEED_ENTRIES = [
  {
    id: "mathematics-differentiation",
    subject: "mathematics",
    topic: "differentiation",
    title: "Differentiation",
    summary: "The derivative measures the instantaneous rate at which one quantity changes with another. Geometrically it is the slope of the tangent to the curve y = f(x) at a point.",
    definitions: [
      "Derivative: f'(x) = lim(h→0) [f(x+h) − f(x)] / h, when that limit exists.",
      "Differentiability at a point implies continuity there, but continuity does not imply differentiability (for example y = |x| at x = 0).",
    ],
    formulas: [
      { latex: "\\frac{d}{dx}x^{n} = n x^{n-1}", note: "power rule" },
      { latex: "\\frac{d}{dx}[f(g(x))] = f'(g(x))\\,g'(x)", note: "chain rule" },
      { latex: "\\frac{d}{dx}(uv) = u'v + uv'", note: "product rule" },
    ],
    steps: [
      "Identify the outer function and the inner function before differentiating a composite expression.",
      "Differentiate the outer function, keeping the inner function intact.",
      "Multiply by the derivative of the inner function.",
      "Simplify the result.",
    ],
    worked: {
      problem: "Differentiate y = (3x^2 + 1)^5.",
      working: [
        "Outer function: u^5 with u = 3x^2 + 1, so the outer derivative is 5u^4.",
        "Inner derivative: d/dx(3x^2 + 1) = 6x.",
        "By the chain rule, dy/dx = 5(3x^2 + 1)^4 · 6x.",
        "Simplified: 30x(3x^2 + 1)^4.",
      ],
      answer: "dy/dx = 30x(3x^2 + 1)^4",
    },
    pitfalls: [
      "Forgetting the inner derivative in the chain rule, which gives 5(3x^2 + 1)^4 instead of 30x(3x^2 + 1)^4.",
      "Treating d/dx(x^n) as n·x^(n+1); the exponent decreases by one.",
    ],
    checks: [
      "Differentiate y = sin(4x). (Answer: 4cos(4x).)",
      "Where does y = x^3 − 3x have a stationary point, and which is a minimum? (Answers: x = ±1; x = 1 is the minimum.)",
    ],
    sources: [{ title: "NCERT Mathematics, Class 12, Chapter 5 (Continuity and Differentiability)", kind: "textbook" }, { title: "OpenStax Calculus Volume 1, Chapter 3", kind: "open-textbook" }],
  },
  {
    id: "mathematics-integration",
    subject: "mathematics",
    topic: "integration",
    title: "Integration",
    summary: "Integration reverses differentiation and measures accumulation. The definite integral equals the signed area between the curve and the x-axis.",
    definitions: [
      "Indefinite integral: ∫f(x)dx = F(x) + C where F'(x) = f(x).",
      "Fundamental Theorem of Calculus: ∫ₐᵇ f(x)dx = F(b) − F(a) for any antiderivative F of continuous f.",
    ],
    formulas: [
      { latex: "\\int x^{n}dx = \\frac{x^{n+1}}{n+1} + C,\\; n \\neq -1", note: "power rule" },
      { latex: "\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)", note: "evaluation" },
      { latex: "\\int u\\,dv = uv - \\int v\\,du", note: "integration by parts" },
    ],
    steps: [
      "Match the integrand to a standard form, or substitute to reach one.",
      "For a product of unlike functions, use integration by parts and choose u by the LIATE order.",
      "Integrate, then add the constant for an indefinite integral.",
      "For a definite integral, substitute both limits and subtract; keep the sign.",
    ],
    worked: {
      problem: "Evaluate ∫₁² 3x^2 dx.",
      working: [
        "An antiderivative of 3x^2 is x^3.",
        "Apply the limits: [x^3] from 1 to 2.",
        "Compute 2^3 − 1^3 = 8 − 1.",
      ],
      answer: "7",
    },
    pitfalls: [
      "Dropping the constant of integration in indefinite integrals.",
      "Reversing the limits, which flips the sign of a definite integral.",
    ],
    checks: [
      "Evaluate ∫₀¹ 2x dx. (Answer: 1.)",
      "Which substitution simplifies ∫ 2x·cos(x^2) dx? (Answer: u = x^2.)",
    ],
    sources: [{ title: "NCERT Mathematics, Class 12, Chapter 7 (Integrals)", kind: "textbook" }, { title: "OpenStax Calculus Volume 1, Chapter 5", kind: "open-textbook" }],
  },
  {
    id: "mathematics-algebra",
    subject: "mathematics",
    topic: "algebra",
    title: "Quadratic equations",
    summary: "A quadratic equation has the form ax^2 + bx + c = 0 with a ≠ 0. Its roots are governed by the discriminant, and it can be solved by factorisation, completing the square or the quadratic formula.",
    definitions: [
      "Discriminant D = b^2 − 4ac. D > 0 gives two distinct real roots, D = 0 gives one repeated root, D < 0 gives a complex-conjugate pair.",
      "Sum of roots = −b/a and product of roots = c/a.",
    ],
    formulas: [
      { latex: "x = \\frac{-b \\pm \\sqrt{b^{2}-4ac}}{2a}", note: "quadratic formula" },
      { latex: "ax^{2}+bx+c = a\\left(x-\\frac{-b+\\sqrt{D}}{2a}\\right)\\left(x-\\frac{-b-\\sqrt{D}}{2a}\\right)" },
    ],
    steps: [
      "Write the equation in standard form so that one side is zero.",
      "Compute the discriminant to see how many real roots exist.",
      "Factorise if the roots are rational; otherwise apply the quadratic formula.",
      "Check by substituting each root back into the original equation.",
    ],
    worked: {
      problem: "Solve 2x^2 − 7x + 3 = 0.",
      working: [
        "Here a = 2, b = −7, c = 3, so D = 49 − 24 = 25.",
        "√D = 5, therefore x = (7 ± 5)/4.",
        "x = 12/4 = 3 or x = 2/4 = 0.5.",
      ],
      answer: "x = 3 or x = 0.5",
    },
    pitfalls: [
      "Forgetting that a must be non-zero; otherwise the equation is linear.",
      "Losing the sign of b, which swaps the roots.",
    ],
    checks: [
      "Solve x^2 + x − 6 = 0. (Answer: x = 2 or x = −3.)",
      "For which k does x^2 + kx + 9 = 0 have one real root? (Answer: k = ±6.)",
    ],
    sources: [{ title: "NCERT Mathematics, Class 10, Chapter 4 (Quadratic Equations)", kind: "textbook" }],
  },
  {
    id: "mathematics-probability",
    subject: "mathematics",
    topic: "probability",
    title: "Probability",
    summary: "Probability assigns a number between 0 and 1 to an event, measuring how likely it is under stated assumptions. It is defined on a sample space of equally plausible outcomes or through long-run relative frequency.",
    definitions: [
      "For equally likely outcomes, P(A) = (number of outcomes in A) / (total outcomes).",
      "Conditional probability P(A|B) = P(A ∩ B)/P(B) with P(B) > 0.",
    ],
    formulas: [
      { latex: "P(A \\cup B) = P(A) + P(B) - P(A \\cap B)", note: "addition rule" },
      { latex: "P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)}", note: "conditional probability" },
      { latex: "P(A \\cap B) = P(A)\\,P(B)", note: "valid only when A and B are independent" },
    ],
    steps: [
      "Write down the sample space or the assumptions before choosing a rule.",
      "Decide whether events are independent, mutually exclusive or neither.",
      "Select the matching rule and substitute counts or probabilities.",
      "Check that the result lies between 0 and 1.",
    ],
    worked: {
      problem: "Two fair dice are rolled. What is the probability the sum is 7?",
      working: [
        "The sample space has 6 × 6 = 36 equally likely ordered pairs.",
        "Sums equal to 7: (1,6), (2,5), (3,4), (4,3), (5,2), (6,1) — 6 outcomes.",
        "P = 6/36.",
      ],
      answer: "1/6 ≈ 0.167",
    },
    pitfalls: [
      "Adding probabilities of events that can occur together, which double counts the overlap.",
      "Assuming independence without evidence.",
    ],
    checks: [
      "A card is drawn from a standard deck. What is P(king or heart)? (Answer: 16/52 = 4/13.)",
      "Are 'rain today' and 'rain tomorrow' independent? Explain your reasoning.",
    ],
    sources: [{ title: "NCERT Mathematics, Class 12, Chapter 13 (Probability)", kind: "textbook" }],
  },
  {
    id: "mathematics-complexity",
    subject: "mathematics",
    topic: "matrices",
    title: "Matrices and determinants",
    summary: "A matrix is a rectangular array of numbers representing a linear map or a system of equations. Determinants test invertibility, and Gaussian elimination solves square systems.",
    definitions: [
      "A square matrix is invertible exactly when its determinant is non-zero.",
      "The rank of a matrix is the number of linearly independent rows (equivalently, columns).",
    ],
    formulas: [
      { latex: "\\det\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} = ad - bc" },
      { latex: "A^{-1} = \\frac{1}{\\det A}\\,\\text{adj}(A)", note: "2×2 case: swap a,d and negate b,c" },
      { latex: "\\det(AB) = \\det(A)\\det(B)" },
    ],
    steps: [
      "Write the coefficient matrix and the constant vector.",
      "Reduce to row-echelon form with elementary row operations.",
      "Back-substitute from the last pivot upward.",
      "If a pivot disappears, the system is singular: no solution or infinitely many.",
    ],
    worked: {
      problem: "Solve x + y = 5 and 2x − y = 1 by elimination.",
      working: [
        "Add the equations to eliminate y: 3x = 6.",
        "So x = 2.",
        "Substitute: 2 + y = 5 gives y = 3.",
      ],
      answer: "x = 2, y = 3",
    },
    pitfalls: [
      "Concluding a system has a unique solution when the determinant is zero.",
      "Forgetting that row operations change the determinant by known factors.",
    ],
    checks: [
      "Compute det [[3, 4], [2, 5]]. (Answer: 7.)",
      "When does a 2×2 system have no solution? (Answer: determinant zero with an inconsistent constant vector.)",
    ],
    sources: [{ title: "NCERT Mathematics, Class 12, Chapter 3 and 4 (Matrices, Determinants)", kind: "textbook" }, { title: "Strang, Introduction to Linear Algebra", kind: "textbook" }],
  },
  {
    id: "physics-newtons-laws",
    subject: "physics",
    topic: "newtons-laws",
    title: "Newton's laws of motion",
    summary: "Newton's laws connect force and motion for bodies moving well below the speed of light. The second law is the working equation of mechanics: net force equals mass times acceleration.",
    definitions: [
      "First law: a body stays at rest or in uniform motion unless a net external force acts on it (inertia).",
      "Second law: the net force on a body equals the rate of change of its momentum; for constant mass, F = ma.",
      "Third law: forces come in equal and opposite pairs acting on different bodies.",
    ],
    formulas: [
      { latex: "\\vec{F}_{\\text{net}} = m\\vec{a}" },
      { latex: "\\vec{F}_{\\text{net}} = \\frac{d\\vec{p}}{dt}", note: "general form" },
      { latex: "f_k = \\mu_k N", note: "kinetic friction" },
    ],
    steps: [
      "Choose the body and draw a free-body diagram with every force acting on it.",
      "Pick axes: one along the motion and one perpendicular to it.",
      "Resolve each force into components and sum them per axis.",
      "Apply F = ma per axis and solve for the unknown, keeping units.",
    ],
    worked: {
      problem: "A 5 kg block is pulled with 20 N on a frictionless horizontal surface. What is its acceleration?",
      working: [
        "Only the horizontal force matters because the vertical forces cancel.",
        "a = F/m = 20 N / 5 kg.",
      ],
      answer: "4 m/s² in the direction of the pull",
    },
    pitfalls: [
      "Putting the reaction force of the third law on the same body as the action force.",
      "Using weight mg as the normal force on an incline; N = mg cos θ there.",
    ],
    checks: [
      "A 2 kg book rests on a table. What is the normal force? (Answer: about 19.6 N upward.)",
      "Why do you feel pushed back into your seat when a bus accelerates forward?",
    ],
    sources: [{ title: "NCERT Physics, Class 11, Chapter 5 (Laws of Motion)", kind: "textbook" }, { title: "OpenStax College Physics 2e, Chapter 4", kind: "open-textbook" }],
  },
  {
    id: "physics-thermodynamics",
    subject: "physics",
    topic: "thermodynamics",
    title: "Thermodynamics",
    summary: "Thermodynamics describes energy transfer as heat and work, and the direction in which processes can proceed. The second law fixes that direction through entropy.",
    definitions: [
      "First law (closed system): ΔU = Q − W, where Q is heat added to the system and W is work done by it.",
      "Entropy is a state function; the entropy of an isolated system never decreases.",
      "Carnot efficiency of a heat engine between reservoirs at T_H and T_C is 1 − T_C/T_H (absolute temperatures).",
    ],
    formulas: [
      { latex: "\\Delta U = Q - W" },
      { latex: "\\eta_{\\text{Carnot}} = 1 - \\frac{T_C}{T_H}" },
      { latex: "W = \\int p\\,dV", note: "work by a gas" },
    ],
    steps: [
      "Define the system and the sign convention for heat and work.",
      "Identify which quantities are given and which are state functions.",
      "Apply the first law; use the process type (isothermal, adiabatic, isochoric, isobaric) for the path terms.",
      "Check the answer against the second law: entropy of an isolated system cannot fall.",
    ],
    worked: {
      problem: "A heat engine takes 500 J from a 600 K reservoir and rejects heat to a 300 K reservoir. What is the maximum possible efficiency?",
      working: [
        "Maximum efficiency is the Carnot value.",
        "η = 1 − 300/600 = 1 − 0.5.",
      ],
      answer: "0.5 (50%); the actual engine delivers less",
    },
    pitfalls: [
      "Using Celsius temperatures in the Carnot formula.",
      "Confusing ΔU with Q when work is done.",
    ],
    checks: [
      "In an adiabatic process, what is Q? (Answer: zero.)",
      "Why can a kitchen refrigerator not cool a room without work input?",
    ],
    sources: [{ title: "NCERT Physics, Class 11, Chapter 12 (Thermodynamics)", kind: "textbook" }, { title: "OpenStax College Physics 2e, Chapter 15", kind: "open-textbook" }],
  },
  {
    id: "physics-electromagnetism",
    subject: "physics",
    topic: "electromagnetism",
    title: "Current electricity and Ohm's law",
    summary: "Ohm's law relates voltage, current and resistance in a conductor at constant temperature. Kirchhoff's rules extend it to multi-loop circuits.",
    definitions: [
      "Current is the rate of charge flow, I = dQ/dt, measured in amperes.",
      "Resistance R = V/I; its unit is the ohm (Ω).",
      "Kirchhoff's junction rule conserves charge; the loop rule conserves energy.",
    ],
    formulas: [
      { latex: "V = IR" },
      { latex: "P = VI = I^{2}R = \\frac{V^{2}}{R}" },
      { latex: "R_{\\text{series}} = R_1 + R_2, \\quad \\frac{1}{R_{\\text{parallel}}} = \\frac{1}{R_1} + \\frac{1}{R_2}" },
    ],
    steps: [
      "Simplify series and parallel groups into single resistances.",
      "Assign current directions in each branch.",
      "Write the loop equation for each independent loop.",
      "Solve the linear system and check that power balances.",
    ],
    worked: {
      problem: "A 12 V battery drives two 6 Ω resistors in parallel. Find the total current.",
      working: [
        "Parallel combination: 1/R = 1/6 + 1/6 = 1/3, so R = 3 Ω.",
        "I = V/R = 12/3.",
      ],
      answer: "4 A",
    },
    pitfalls: [
      "Adding parallel resistances directly instead of adding reciprocals.",
      "Ignoring internal resistance of the source, which lowers terminal voltage under load.",
    ],
    checks: [
      "What is the power dissipated in a 4 Ω resistor carrying 3 A? (Answer: 36 W.)",
      "Two 10 Ω resistors in series across 20 V: what current flows? (Answer: 1 A.)",
    ],
    sources: [{ title: "NCERT Physics, Class 12, Chapter 3 (Current Electricity)", kind: "textbook" }, { title: "OpenStax College Physics 2e, Chapter 20 and 21", kind: "open-textbook" }],
  },
  {
    id: "chemistry-mole-concept",
    subject: "chemistry",
    topic: "mole-concept",
    title: "Mole concept and stoichiometry",
    summary: "The mole is the amount of substance containing 6.022 × 10²³ entities. Molar mass lets you convert between mass and moles, and the balanced equation gives the ratio in which substances react.",
    definitions: [
      "1 mole contains Avogadro's number, 6.022 × 10²³, of particles.",
      "Molar mass is the mass of one mole of a substance in grams per mole.",
      "The limiting reagent is consumed first and fixes the maximum product.",
    ],
    formulas: [
      { latex: "n = \\frac{m}{M}" },
      { latex: "N = n \\times 6.022 \\times 10^{23}" },
      { latex: "\\text{moles of gas at STP} = \\frac{V}{22.4\\,\\text{L}}" },
    ],
    steps: [
      "Write and balance the chemical equation.",
      "Convert every given mass or volume to moles.",
      "Divide each amount by its stoichiometric coefficient; the smallest quotient is the limiting reagent.",
      "Use the limiting reagent with the mole ratio to find product moles, then convert to grams.",
    ],
    worked: {
      problem: "How many grams of water form when 4 g of hydrogen reacts completely with excess oxygen? (H₂ + ½O₂ → H₂O)",
      working: [
        "Molar mass of H₂ is 2 g/mol, so n(H₂) = 4/2 = 2 mol.",
        "The ratio H₂ : H₂O is 1 : 1, so 2 mol of water forms.",
        "Molar mass of water is 18 g/mol, so mass = 2 × 18.",
      ],
      answer: "36 g of water",
    },
    pitfalls: [
      "Skipping the balance step, which breaks the mole ratio.",
      "Using the excess reagent to compute product yield.",
    ],
    checks: [
      "How many molecules are in 0.5 mol of CO₂? (Answer: 3.011 × 10²³.)",
      "What mass of NaCl is 0.25 mol? (Answer: 14.6 g.)",
    ],
    sources: [{ title: "NCERT Chemistry, Class 11, Chapter 1 (Some Basic Concepts of Chemistry)", kind: "textbook" }, { title: "OpenStax Chemistry 2e, Chapter 3 and 4", kind: "open-textbook" }],
  },
  {
    id: "chemistry-acid-base",
    subject: "chemistry",
    topic: "acid-base",
    title: "Acids, bases and pH",
    summary: "pH measures hydrogen-ion concentration on a logarithmic scale. Strong acids and bases dissociate completely; weak ones reach an equilibrium described by Ka or Kb.",
    definitions: [
      "pH = −log₁₀[H⁺] for dilute aqueous solutions.",
      "Kw = [H⁺][OH⁻] = 1.0 × 10⁻¹⁴ at 25 °C.",
      "A buffer resists pH change because it contains a weak acid and its conjugate base.",
    ],
    formulas: [
      { latex: "\\text{pH} = -\\log_{10}[H^{+}]", note: "and pOH = 14 − pH at 25 °C" },
      { latex: "\\text{pH} = pK_a + \\log_{10}\\frac{[A^{-}]}{[HA]}", note: "Henderson–Hasselbalch" },
      { latex: "K_a \\cdot K_b = K_w", note: "for a conjugate pair" },
    ],
    steps: [
      "Decide whether the acid or base is strong (complete dissociation) or weak.",
      "Convert concentration to [H⁺] using the dissociation you established.",
      "Take the negative logarithm; keep two decimals for pH.",
      "Sanity-check: an acidic solution must give pH < 7 at 25 °C.",
    ],
    worked: {
      problem: "Find the pH of 0.01 M HCl.",
      working: [
        "HCl is a strong acid, so [H⁺] = 0.01 mol/L.",
        "pH = −log₁₀(0.01).",
      ],
      answer: "pH = 2.00",
    },
    pitfalls: [
      "Using the Henderson–Hasselbalch equation for a strong acid.",
      "Forgetting that dilution changes pH by one unit per tenfold dilution, not linearly.",
    ],
    checks: [
      "What is the pH of a solution with [OH⁻] = 0.001 M at 25 °C? (Answer: 11.)",
      "Why does adding a little HCl barely change an acetate buffer's pH?",
    ],
    sources: [{ title: "NCERT Chemistry, Class 11, Chapter 7 (Equilibrium)", kind: "textbook" }, { title: "OpenStax Chemistry 2e, Chapter 14", kind: "open-textbook" }],
  },
  {
    id: "biology-photosynthesis",
    subject: "biology",
    topic: "photosynthesis",
    title: "Photosynthesis",
    summary: "Photosynthesis converts light energy into chemical energy: chlorophyll absorbs light, water is split, and the resulting reducing power and ATP drive carbon fixation into sugars.",
    definitions: [
      "Light reactions occur in the thylakoid membranes and produce ATP, NADPH and oxygen from water.",
      "The Calvin cycle occurs in the stroma and fixes CO₂ using Rubisco.",
    ],
    formulas: [
      { latex: "6CO_2 + 6H_2O + \\text{light} \\rightarrow C_6H_{12}O_6 + 6O_2", note: "overall summary" },
    ],
    steps: [
      "Light is absorbed by photosystems II and I in the thylakoid membrane.",
      "Photolysis of water releases electrons, protons and oxygen.",
      "Electron transport pumps protons, and ATP synthase makes ATP; NADP⁺ is reduced to NADPH.",
      "In the stroma, Rubisco fixes CO₂ onto RuBP; ATP and NADPH reduce the product to sugar.",
    ],
    pitfalls: [
      "Saying oxygen comes from CO₂; it comes from water.",
      "Confusing the site of the light reactions with the stroma.",
    ],
    checks: [
      "Which pigment absorbs light in the chloroplast? (Answer: chlorophyll.)",
      "What happens to photosynthesis if stomata close on a hot day? (Answer: CO₂ supply falls, so the rate drops.)",
    ],
    sources: [{ title: "NCERT Biology, Class 11, Chapter 13 (Photosynthesis in Higher Plants)", kind: "textbook" }, { title: "OpenStax Biology 2e, Chapter 8", kind: "open-textbook" }],
  },
  {
    id: "biology-genetics",
    subject: "biology",
    topic: "genetics",
    title: "Mendelian genetics",
    summary: "Traits follow predictable patterns when alleles segregate during meiosis and assort independently. Mono- and dihybrid crosses expose those ratios.",
    definitions: [
      "An allele is one version of a gene; a genotype is the allele pair, and the phenotype is the observable trait.",
      "Law of segregation: the two alleles of a gene separate into different gametes.",
      "Law of independent assortment: alleles of different genes on different chromosomes assort independently.",
    ],
    formulas: [
      { latex: "\\text{Aa} \\times \\text{Aa} \\rightarrow 1\\,\\text{AA} : 2\\,\\text{Aa} : 1\\,\\text{aa}", note: "genotypic ratio 1:2:1, phenotypic 3:1" },
      { latex: "\\text{AaBb} \\times \\text{AaBb} \\rightarrow 9:3:3:1", note: "independent assortment" },
    ],
    steps: [
      "Write the parental genotypes and the alleles each gamete can carry.",
      "Build a Punnett square with gametes on both axes.",
      "Combine the squares and count genotypes.",
      "Translate genotypes into phenotypes using the dominance relationship.",
    ],
    pitfalls: [
      "Reporting the genotypic ratio when the question asks for phenotypes.",
      "Assuming independent assortment for genes close together on the same chromosome.",
    ],
    checks: [
      "A cross of two heterozygous tall plants gives what fraction of short offspring? (Answer: 1/4.)",
      "What does a 1:1 ratio in a test cross tell you?",
    ],
    sources: [{ title: "NCERT Biology, Class 12, Chapter 5 (Principles of Inheritance and Variation)", kind: "textbook" }],
  },
  {
    id: "computer-science-data-structures",
    subject: "computer-science",
    topic: "data-structures",
    title: "Choosing a data structure",
    summary: "A data structure should be chosen from the operations that dominate the workload. Each structure trades a different mix of access time, insertion cost, memory and ordering guarantees.",
    definitions: [
      "An array gives O(1) indexed access but O(n) insertion in the middle.",
      "A hash table gives expected O(1) lookup, insertion and deletion, with no ordering.",
      "A balanced search tree keeps keys ordered with O(log n) operations.",
    ],
    formulas: [
      { latex: "T_{\\text{lookup}} = O(1) \\text{ (hash table, expected)}" },
      { latex: "T_{\\text{lookup}} = O(\\log n) \\text{ (balanced BST)}" },
    ],
    steps: [
      "List the operations the program performs and how often.",
      "Check whether order or range queries matter.",
      "Pick the simplest structure whose costs fit the dominant operations.",
      "Measure once the real data set is known; constants matter at small n.",
    ],
    pitfalls: [
      "Choosing a hash table for range queries, which it cannot answer efficiently.",
      "Ignoring worst-case degradation when many keys collide.",
    ],
    checks: [
      "Which structure suits an LRU cache needing O(1) get and put? (Answer: hash map plus doubly linked list.)",
      "Why is a dynamic array append amortised O(1)?",
    ],
    sources: [{ title: "Cormen, Leiserson, Rivest, Stein, Introduction to Algorithms, 4th ed., Part I", kind: "textbook" }],
  },
  {
    id: "computer-science-complexity",
    subject: "computer-science",
    topic: "complexity",
    title: "Asymptotic complexity",
    summary: "Big-O describes how running time grows with input size, ignoring constants. It predicts which algorithms stay usable as data grows.",
    definitions: [
      "f(n) = O(g(n)) if there exist constants c and n₀ with f(n) ≤ c·g(n) for all n ≥ n₀.",
      "Big-Theta tightens this to a two-sided bound; Big-Omega gives a lower bound.",
    ],
    formulas: [
      { latex: "n\\log n = O(n^{2}), \\quad \\log n = O(n)" },
      { latex: "T(n) = 2T(n/2) + O(n) \\Rightarrow T(n) = O(n\\log n)", note: "merge sort recurrence" },
    ],
    steps: [
      "Count the dominating operation as a function of n.",
      "Drop constant factors and lower-order terms.",
      "For recursion, write the recurrence and apply the master theorem or unrolling.",
      "State whether the bound is worst, average or amortised.",
    ],
    pitfalls: [
      "Quoting an average-case bound as if it were worst case.",
      "Comparing algorithms by Big-O alone when n is small and constants dominate.",
    ],
    checks: [
      "What is the complexity of binary search on a sorted array of n items? (Answer: O(log n).)",
      "Why is naive matrix multiplication O(n³)?",
    ],
    sources: [{ title: "Cormen, Leiserson, Rivest, Stein, Introduction to Algorithms, 4th ed., Chapter 3", kind: "textbook" }],
  },
  {
    id: "programming-debugging",
    subject: "programming",
    topic: "debugging",
    title: "Debugging a failing program",
    summary: "Debugging is the disciplined narrowing of where behaviour departs from intent. Reproduce first, then locate, then fix the cause rather than the symptom.",
    definitions: [
      "A stack trace lists the call chain at failure, with the innermost frame first for Python and Java.",
      "A minimal reproduction is the smallest input and code that still fails.",
    ],
    steps: [
      "Reproduce the failure and record the exact input, expected output and actual output.",
      "Read the error type and the innermost stack frame; note the file and line.",
      "Print or breakpoint the values on that line and one line above.",
      "Fix the cause, then add a test that fails before the fix and passes after.",
    ],
    pitfalls: [
      "Changing code in several places at once, which hides which change worked.",
      "Catching exceptions broadly so the original error disappears.",
    ],
    checks: [
      "Python raises IndexError on `items[len(items)]`. What is the correct index for the last element? (Answer: len(items) − 1.)",
      "What does a NullPointerException tell you about the reference you used?",
    ],
    sources: [{ title: "Lutz, Learning Python, 5th ed. (errors and exceptions)", kind: "textbook" }],
  },
  {
    id: "engineering-statics",
    subject: "engineering",
    topic: "statics",
    title: "Static equilibrium of beams",
    summary: "A body in static equilibrium has zero net force and zero net moment. Support reactions follow from those two vector conditions.",
    definitions: [
      "Equilibrium: ΣF = 0 and ΣM = 0 about any point.",
      "A simply supported beam has a pin (two reaction components) and a roller (one).",
    ],
    formulas: [
      { latex: "\\sum F_x = 0, \\quad \\sum F_y = 0, \\quad \\sum M = 0" },
      { latex: "M = F \\times d_{\\perp}", note: "moment of a force about a point" },
    ],
    steps: [
      "Draw the free-body diagram with all loads and reactions.",
      "Take moments about the support that removes the most unknowns.",
      "Solve for the remaining reaction from the force equations.",
      "Check by taking moments about a second point.",
    ],
    worked: {
      problem: "A 4 m simply supported beam carries a 10 kN load at its midpoint. Find the reactions.",
      working: [
        "Symmetry puts half the load on each support.",
        "ΣM about the left support: R_right × 4 = 10 × 2.",
      ],
      answer: "5 kN at each support",
    },
    pitfalls: [
      "Forgetting that a pin support resists horizontal force as well as vertical.",
      "Taking moments about a point where an unknown passes through and then losing it.",
    ],
    checks: [
      "Where would you place a load to maximise the bending moment at midspan?",
      "What does a negative reaction value indicate about the assumed direction?",
    ],
    sources: [{ title: "Hibbeler, Engineering Mechanics: Statics, Chapter 5", kind: "textbook" }],
  },
  {
    id: "languages-grammar",
    subject: "languages",
    topic: "grammar",
    title: "Present perfect versus simple past",
    summary: "The simple past places an action in a finished time; the present perfect connects a past action to the present. The time expression is usually the deciding clue.",
    definitions: [
      "Simple past: action completed at a definite past time — 'She wrote the report yesterday.'",
      "Present perfect: past action with present relevance, or experience up to now — 'She has written the report.'",
    ],
    steps: [
      "Look for a finished-time marker (yesterday, in 2019, last week) → simple past.",
      "Look for an unfinished-time marker (since, for, so far, already, yet) → present perfect.",
      "With 'ago', always use the simple past.",
      "Check that the auxiliary matches the subject (has/have).",
    ],
    pitfalls: [
      "Using present perfect with a finished time: 'I have seen him yesterday' is wrong.",
      "Mixing tense inside one narrative without a reason.",
    ],
    checks: [
      "Choose: 'I ___ (finish) my homework already.' (Answer: have finished.)",
      "Choose: 'They ___ (arrive) two hours ago.' (Answer: arrived.)",
    ],
    sources: [{ title: "Wren and Martin, High School English Grammar and Composition", kind: "textbook" }],
  },
  {
    id: "commerce-accounting",
    subject: "commerce",
    topic: "accounting",
    title: "Double-entry bookkeeping",
    summary: "Every transaction affects at least two accounts, and total debits always equal total credits. The accounting equation keeps that balance visible.",
    definitions: [
      "Assets = Liabilities + Capital (owner's equity).",
      "Debit the receiver, credit the giver for personal accounts; for real and nominal accounts, debit what comes in and credit what goes out, debit expenses and credit incomes.",
    ],
    formulas: [
      { latex: "\\text{Assets} = \\text{Liabilities} + \\text{Capital}" },
      { latex: "\\text{Capital} = \\text{Assets} - \\text{Liabilities}" },
    ],
    steps: [
      "Identify the two accounts the transaction touches.",
      "Classify each account (asset, liability, capital, income, expense).",
      "Apply the debit/credit rule for each class.",
      "Post to the ledger and confirm the trial balance totals agree.",
    ],
    worked: {
      problem: "The business buys furniture for ₹20,000 cash. Record the entry.",
      working: [
        "Furniture (asset) increases → debit.",
        "Cash (asset) decreases → credit.",
      ],
      answer: "Furniture A/c Dr ₹20,000; To Cash A/c ₹20,000",
    },
    pitfalls: [
      "Recording only one side of a transaction.",
      "Treating a cash sale as income without reducing stock.",
    ],
    checks: [
      "Assets ₹5,00,000 and liabilities ₹2,00,000: what is capital? (Answer: ₹3,00,000.)",
      "Which account is credited when the owner brings in capital? (Answer: Capital A/c.)",
    ],
    sources: [{ title: "NCERT Accountancy, Class 11, Chapter 3 (Recording of Transactions)", kind: "textbook" }],
  },
  {
    id: "commerce-microeconomics",
    subject: "commerce",
    topic: "microeconomics",
    title: "Demand, supply and elasticity",
    summary: "Price is set where the demand and supply curves meet. Elasticity measures how strongly quantity responds to price, and it determines what happens to revenue when price changes.",
    definitions: [
      "Law of demand: other things equal, quantity demanded falls as price rises.",
      "Price elasticity of demand = (% change in quantity) / (% change in price).",
    ],
    formulas: [
      { latex: "E_d = \\frac{\\%\\Delta Q}{\\%\\Delta P}", note: "|E| > 1 elastic, |E| < 1 inelastic" },
      { latex: "\\text{Revenue} = P \\times Q" },
    ],
    steps: [
      "Identify the determinants that shift the curve (income, tastes, substitutes) versus movement along it (own price).",
      "Find equilibrium by setting quantity demanded equal to quantity supplied.",
      "Compute elasticity at the point of interest.",
      "Predict the revenue effect: raising price helps only when demand is inelastic.",
    ],
    pitfalls: [
      "Confusing a shift of the curve with a movement along it.",
      "Using the simple percentage formula for large price changes, where the midpoint formula is better.",
    ],
    checks: [
      "If demand is elastic and price rises, what happens to total revenue? (Answer: it falls.)",
      "Which way does the demand curve for tea shift when coffee gets cheaper?",
    ],
    sources: [{ title: "Mankiw, Principles of Economics, Chapter 5", kind: "textbook" }, { title: "NCERT Economics, Class 12, Chapter 2 and 4", kind: "textbook" }],
  },
  {
    id: "humanities-history",
    subject: "humanities",
    topic: "history",
    title: "Causes of the First World War",
    summary: "Historians explain 1914 through long-term structural pressures and short-term decisions. The alliance system turned a regional crisis into a continental war.",
    definitions: [
      "The alliance blocs were the Triple Alliance (Germany, Austria-Hungary, Italy) and the Triple Entente (Britain, France, Russia).",
      "The trigger event was the assassination of Archduke Franz Ferdinand at Sarajevo on 28 June 1914.",
    ],
    steps: [
      "Separate long-term causes (nationalism, imperialism, militarism, alliances) from the July Crisis.",
      "Trace the decision chain after Sarajevo: Austrian ultimatum, Russian mobilisation, German declaration of war.",
      "Weigh responsibility using primary sources: diplomatic telegrams, memoirs, cabinet records.",
      "Note where historians disagree — for example Fischer's thesis on German war aims versus accounts stressing shared drift.",
    ],
    pitfalls: [
      "Treating the assassination as a sufficient cause; the crisis was managed for five weeks before war.",
      "Reading 1914 decisions with knowledge of the outcome, which exaggerates intent.",
    ],
    checks: [
      "Which two powers' mobilisation turned the Balkan crisis into a general war? (Answer: Russia and Germany.)",
      "How did the Schlieffen Plan widen the war?",
    ],
    sources: [{ title: "NCERT Themes in World History, Chapter 8", kind: "textbook" }, { title: "Strachan, The First World War, Volume I: To Arms", kind: "monograph" }],
  },
  {
    id: "humanities-psychology",
    subject: "humanities",
    topic: "psychology",
    title: "Memory: encoding, storage and retrieval",
    summary: "Memory is not a recording but a reconstruction. Information must be encoded, retained and retrieved, and each stage has known failure modes.",
    definitions: [
      "Working memory holds a small amount of information briefly and is where most study happens.",
      "Long-term memory has effectively unlimited capacity; retrieval strength depends on how often and how recently the trace was used.",
      "The testing effect: retrieving information strengthens memory more than re-reading it.",
    ],
    steps: [
      "Encode with meaning: connect new material to what is already known (elaboration).",
      "Space repetitions across days rather than massing them (spacing effect).",
      "Test yourself rather than re-reading (retrieval practice).",
      "Interleave related topics so retrieval cues become flexible.",
    ],
    pitfalls: [
      "Mistaking familiarity from re-reading for knowing the material.",
      "Cramming, which produces a fast-decaying trace.",
    ],
    checks: [
      "Why does testing yourself beat highlighting the textbook? (Answer: retrieval strengthens the trace; highlighting is passive.)",
      "What is the spacing effect?",
    ],
    sources: [{ title: "Schacter, Gilbert, Wegner, Nock, Psychology, 5th ed.", kind: "textbook" }, { title: "Dunlosky et al., Improving Students' Learning With Effective Learning Techniques, 2013", kind: "review" }],
  },
  {
    id: "research-methodology",
    subject: "research",
    topic: "methodology",
    title: "Choosing a research design",
    summary: "The design must be able to answer the question while ruling out the most plausible alternative explanations. Method follows from the claim being tested.",
    definitions: [
      "Internal validity: whether the design supports a causal claim about the observed effect.",
      "External validity: whether the finding generalises beyond the sample and setting.",
      "A confounding variable changes with the independent variable and can produce the effect by itself.",
    ],
    steps: [
      "State the research question and the claim type (descriptive, correlational, causal).",
      "Choose a design that can support that claim: experiment, quasi-experiment, survey, case study, or secondary data.",
      "Specify sampling, measures, and how confounders are controlled.",
      "Pre-register the analysis so the test is not chosen after seeing the data.",
      "State the threats to validity that remain.",
    ],
    pitfalls: [
      "Drawing causal conclusions from a cross-sectional correlation.",
      "Changing the outcome measure mid-study without reporting it.",
    ],
    checks: [
      "Which design supports a causal claim: a randomised experiment or a survey? (Answer: randomised experiment.)",
      "What is a threat to external validity in a single-college study?",
    ],
    sources: [{ title: "Creswell and Creswell, Research Design: Qualitative, Quantitative and Mixed Methods Approaches, 5th ed.", kind: "textbook" }],
  },
  {
    id: "research-citations",
    subject: "research",
    topic: "citations",
    title: "Citing sources honestly",
    summary: "A citation must point to a source the author actually read and that actually says what is claimed. Reference style is mechanical; accuracy is not.",
    definitions: [
      "APA 7th edition: Author, A. A. (Year). Title of work. Publisher. For journal articles, add journal, volume(issue), pages, DOI.",
      "IEEE: numbered references in citation order, [1], with author initials first.",
    ],
    steps: [
      "Record the DOI, authors, year, title and venue at the moment you read the source.",
      "Manage references in a reference manager so the same record feeds the text and the bibliography.",
      "Quote only what the source states; paraphrase with attribution.",
      "Check every entry resolves: DOI or URL, year and author list.",
    ],
    pitfalls: [
      "Citing a secondary source as if the primary was read.",
      "Copying a reference without checking the year, volume or DOI.",
    ],
    checks: [
      "What must a DOI make possible? (Answer: locating the exact article.)",
      "Why is a generated reference list unsafe without verification? (Answer: plausible-looking entries can be entirely fabricated.)",
    ],
    sources: [{ title: "American Psychological Association, Publication Manual, 7th ed.", kind: "manual" }],
  },
  {
    id: "general-study-plan",
    subject: "general",
    topic: "study-plan",
    title: "Building a revision plan",
    summary: "A plan works when it is sized to the time available, covers the syllabus by priority, and schedules retrieval rather than re-reading.",
    definitions: [
      "Spaced repetition: reviews separated by growing intervals.",
      "Interleaving: mixing problem types within a session.",
    ],
    steps: [
      "List topics and mark each as weak, moderate or strong from a diagnostic test.",
      "Count the study sessions available before the exam.",
      "Allocate sessions in the ratio 3:2:1 for weak, moderate and strong topics.",
      "Put a short retrieval quiz at the start of every session and a mixed quiz at the end of each week.",
      "Keep one session per week free as buffer for slippage.",
    ],
    pitfalls: [
      "Planning more hours than the week really contains.",
      "Spending the first week on strong topics because they feel productive.",
    ],
    checks: [
      "Why does a plan need a diagnostic test at the start?",
      "How should the last three days before an exam be spent?",
    ],
    sources: [{ title: "Roediger and Karpicke, Test-Enhanced Learning, 2006", kind: "review" }],
  },
];

const ENTRIES = [...SEED_ENTRIES, ...EXTENDED_ENTRIES].map((entry) => (
  entry.worked || !WORKED_SUPPLEMENTS[entry.id]
    ? entry
    : { ...entry, worked: WORKED_SUPPLEMENTS[entry.id] }
));

export const KNOWLEDGE = ENTRIES;

const byTopic = new Map(ENTRIES.map((entry) => [`${entry.subject}:${entry.topic}`, entry]));

export function knowledgeFor(subjectId, topicId) {
  return byTopic.get(`${subjectId}:${topicId}`) || null;
}

export function knowledgeForSubject(subjectId) {
  return ENTRIES.filter((entry) => entry.subject === subjectId);
}

export function knowledgeTitles() {
  return ENTRIES.map(({ id, subject, topic, title }) => ({ id, subject, topic, title }));
}
