export const ENGINEERING_ENTRIES = [
  {
    id: "engineering-circuits",
    subject: "engineering",
    topic: "circuits",
    title: "DC circuit analysis",
    summary: "Circuit analysis applies two conservation laws: charge at every node and energy around every loop. Once the laws are written down, the rest is algebra.",
    definitions: [
      "Kirchhoff's current law: the currents entering a node sum to the currents leaving it.",
      "Kirchhoff's voltage law: the algebraic sum of voltages around any closed loop is zero.",
      "Series: same current through each element, resistances add.",
      "Parallel: same voltage across each element, conductances add.",
    ],
    formulas: [
      { latex: "V = IR", note: "Ohm's law" },
      { latex: "R_{\\text{series}} = R_1 + R_2", note: "series resistances" },
      { latex: "\\frac{1}{R_{\\text{parallel}}} = \\frac{1}{R_1} + \\frac{1}{R_2}", note: "parallel resistances" },
      { latex: "P = VI = I^{2}R", note: "power dissipated" },
    ],
    steps: [
      "Label every node and assign a current direction to each branch.",
      "Write Kirchhoff's current law at the nodes and the voltage law around the loops.",
      "Solve the linear system, keeping the signs from your assigned directions.",
      "A negative result means the real current flows opposite to your assumption; keep it.",
      "Check the power balance: power supplied equals power dissipated.",
    ],
    worked: {
      problem: "A 12 V source drives 4 Ω and 6 Ω in series. Find the current and the power in each resistor.",
      working: [
        "Series resistance: R = 4 + 6 = 10 Ω.",
        "Current: I = V/R = 12/10 = 1.2 A.",
        "Power in 4 Ω: I²R = 1.44 × 4 = 5.76 W.",
        "Power in 6 Ω: 1.44 × 6 = 8.64 W; total 14.4 W, matching 12 × 1.2.",
      ],
      answer: "I = 1.2 A, P = 5.76 W and 8.64 W",
    },
    pitfalls: [
      "Flipping signs partway through the loop equations.",
      "Adding parallel resistances directly instead of adding conductances.",
      "Forgetting that an ideal voltage source fixes the voltage across its branch, not the current.",
    ],
    checks: [
      "Two 10 Ω resistors in parallel: what is the equivalent resistance? (Answer: 5 Ω.)",
      "Why must the power supplied equal the power dissipated? (Answer: energy conservation.)",
    ],
    sources: [
      { title: "Nilsson and Riedel, Electric Circuits, 11th edition, Chapters 2-4", kind: "textbook" },
      { title: "NCERT Physics, Class 12, Current Electricity", kind: "textbook" },
    ],
  },
  {
    id: "engineering-mechanics-of-materials",
    subject: "engineering",
    topic: "mechanics-of-materials",
    title: "Stress, strain and bending",
    summary: "Mechanics of materials relates loads to deformation. Stress is load per area, strain is deformation per length, and the two are linked by the material's stiffness.",
    definitions: [
      "Normal stress: force perpendicular to the cross-section divided by its area.",
      "Strain: change in length divided by original length, dimensionless.",
      "Young's modulus: the slope of the stress-strain curve in the elastic region.",
      "Bending moment: the internal moment that resists bending at a section.",
    ],
    formulas: [
      { latex: "\\sigma = \\frac{F}{A}", note: "normal stress" },
      { latex: "\\epsilon = \\frac{\\Delta L}{L}", note: "engineering strain" },
      { latex: "\\sigma = E\\epsilon", note: "Hooke's law in one dimension" },
      { latex: "\\sigma_{\\max} = \\frac{My}{I}", note: "bending stress, y distance from the neutral axis" },
    ],
    steps: [
      "Draw the free-body diagram and find the support reactions.",
      "Compute the internal axial force, shear and bending moment at the section of interest.",
      "Compute the geometric property needed: area or second moment of area.",
      "Apply the stress formula and compare with the allowable stress.",
    ],
    worked: {
      problem: "A 20 mm diameter steel rod carries a 30 kN tensile load. Find the stress (π ≈ 3.14).",
      working: [
        "Area = πd²/4 = 3.14 × 400/4 = 314 mm².",
        "Stress = F/A = 30,000 N / 314 mm².",
        "That is about 95.5 N/mm², or 95.5 MPa.",
      ],
      answer: "σ ≈ 95.5 MPa",
    },
    pitfalls: [
      "Using diameter instead of radius when computing the area.",
      "Mixing newtons and kilonewtons, which shifts the answer by 1000.",
      "Applying the elastic formula beyond the yield point.",
    ],
    checks: [
      "What are the SI units of stress? (Answer: pascal, N/m².)",
      "Why is bending stress zero at the neutral axis? (Answer: the material there is neither stretched nor compressed.)",
    ],
    sources: [
      { title: "Hibbeler, Mechanics of Materials, 10th edition, Chapters 1 and 6", kind: "textbook" },
      { title: "Beer, Johnston, DeWolf and Mazurek, Mechanics of Materials, 8th edition", kind: "textbook" },
    ],
  },
  {
    id: "engineering-control",
    subject: "engineering",
    topic: "control",
    title: "Feedback control systems",
    summary: "A feedback loop measures the output, compares it with the reference, and acts on the error. Stability and speed of response are the two properties that decide whether the loop is usable.",
    definitions: [
      "Open-loop: the controller acts without measuring the output.",
      "Closed-loop: the controller acts on the measured error, reference minus output.",
      "Proportional control: control action proportional to the error.",
      "Steady-state error: the residual error once the response has settled.",
    ],
    formulas: [
      { latex: "e(t) = r(t) - y(t)", note: "error signal" },
      { latex: "u(t) = K_p e(t) + K_i \\int e\\,dt + K_d \\frac{de}{dt}", note: "PID control" },
    ],
    steps: [
      "Write the plant model and the sensor model.",
      "Close the loop algebraically and find the characteristic equation.",
      "Check stability: all roots must have negative real parts.",
      "Tune gains: proportional for speed, integral for steady-state error, derivative for damping.",
    ],
    worked: {
      problem: "Why does adding integral action remove steady-state error but risk instability?",
      working: [
        "The integral term keeps accumulating while any error remains.",
        "It therefore drives the error to zero at steady state for a step input.",
        "But the accumulated term acts with memory, adding phase lag.",
        "Enough lag turns negative feedback into oscillation, so the loop can become unstable.",
      ],
      answer: "Integral action removes offset but adds lag, which reduces phase margin.",
    },
    pitfalls: [
      "Increasing gain to reduce error without checking stability margins.",
      "Ignoring actuator saturation, which makes the linear analysis invalid.",
      "Tuning the derivative term on noisy measurements, which amplifies that noise.",
    ],
    checks: [
      "What does the derivative term respond to? (Answer: the rate of change of the error.)",
      "What is steady-state error? (Answer: the error remaining after the transient has decayed.)",
    ],
    sources: [
      { title: "Ogata, Modern Control Engineering, 5th edition, Chapters 1 and 5", kind: "textbook" },
      { title: "Nise, Control Systems Engineering, 8th edition", kind: "textbook" },
    ],
  },
  {
    id: "engineering-thermal-engineering",
    subject: "engineering",
    topic: "thermal-engineering",
    title: "Heat transfer and the first law",
    summary: "Thermal engineering tracks energy through a system. The first law balances energy in, out and stored; the three transfer modes say how that energy moves.",
    definitions: [
      "Conduction: heat transfer through a material by molecular vibration, governed by Fourier's law.",
      "Convection: heat transfer between a surface and a moving fluid.",
      "Radiation: heat transfer by electromagnetic waves, governed by Stefan-Boltzmann.",
      "Steady state: no change in stored energy with time.",
    ],
    formulas: [
      { latex: "\\dot{Q} = -kA\\frac{dT}{dx}", note: "Fourier's law of conduction" },
      { latex: "\\dot{Q} = hA(T_s - T_\\infty)", note: "Newton's law of cooling" },
      { latex: "\\dot{Q} = \\epsilon\\sigma A(T_s^{4} - T_{sur}^{4})", note: "net radiation, σ = 5.67×10⁻⁸ W/m²K⁴" },
    ],
    steps: [
      "Define the control volume and list every energy flow crossing it.",
      "Apply the first law: energy in − energy out = change in stored energy.",
      "Choose the transfer mode for each surface and compute the rate.",
      "For steady state, set the storage term to zero and solve for the unknown.",
    ],
    worked: {
      problem: "A wall of area 10 m² and thickness 0.2 m has k = 0.5 W/mK, with faces at 30 °C and 10 °C. Find the steady heat rate.",
      working: [
        "Temperature difference ΔT = 20 K.",
        "Fourier's law: Q̇ = kAΔT/L.",
        "Q̇ = 0.5 × 10 × 20 / 0.2.",
        "Q̇ = 500 W.",
      ],
      answer: "500 W",
    },
    pitfalls: [
      "Using degrees Celsius where absolute temperature is required, as in radiation.",
      "Forgetting to convert millimetres to metres in the thickness.",
      "Mixing up steady state with thermal equilibrium; steady state can still have a heat flow.",
    ],
    checks: [
      "Which mode needs no medium? (Answer: radiation.)",
      "What does a negative heat rate indicate? (Answer: heat flows opposite to the assumed direction.)",
    ],
    sources: [
      { title: "Incropera, DeWitt, Bergman and Lavine, Fundamentals of Heat and Mass Transfer, 7th edition, Chapters 1-3", kind: "textbook" },
      { title: "Cengel and Boles, Thermodynamics: An Engineering Approach, 9th edition", kind: "textbook" },
    ],
  },
];
