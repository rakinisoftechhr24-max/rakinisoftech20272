export const MATHEMATICS_ENTRIES = [
  {
    id: "mathematics-trigonometry",
    subject: "mathematics",
    topic: "trigonometry",
    title: "Trigonometry",
    summary: "Trigonometry relates the angles of a triangle to its side lengths. The same ratios extend to any angle through the unit circle, which is what makes them useful for waves, rotation and periodic motion.",
    definitions: [
      "In a right triangle: sin θ = opposite/hypotenuse, cos θ = adjacent/hypotenuse, tan θ = opposite/adjacent.",
      "On the unit circle, (cos θ, sin θ) is the point reached by rotating θ counter-clockwise from the positive x-axis.",
      "Radians measure angle by arc length on a unit circle: 180° = π radians.",
    ],
    formulas: [
      { latex: "\\sin^{2}\\theta + \\cos^{2}\\theta = 1", note: "Pythagorean identity" },
      { latex: "\\sin(A \\pm B) = \\sin A\\cos B \\pm \\cos A\\sin B", note: "addition formula" },
      { latex: "\\frac{a}{\\sin A} = \\frac{b}{\\sin B} = \\frac{c}{\\sin C}", note: "law of sines" },
      { latex: "c^{2} = a^{2} + b^{2} - 2ab\\cos C", note: "law of cosines" },
    ],
    steps: [
      "Draw the triangle and mark the known angles and sides.",
      "Choose the ratio or law that contains exactly one unknown.",
      "Substitute, then solve for the unknown.",
      "Check that the answer is sensible: the longest side faces the largest angle.",
      "If the angle could be obtuse, check both solutions before discarding one.",
    ],
    worked: {
      problem: "Solve 2 sin x = 1 for 0° ≤ x < 360°.",
      working: [
        "Divide both sides by 2: sin x = 0.5.",
        "The reference angle is 30°, because sin 30° = 0.5.",
        "Sine is positive in the first and second quadrants.",
        "The second solution is 180° − 30° = 150°.",
      ],
      answer: "x = 30° or x = 150°",
    },
    pitfalls: [
      "Reporting only 30° and forgetting the second-quadrant solution.",
      "Using the law of sines when the known data is side-angle-side; the law of cosines is required there.",
      "Mixing degrees and radians inside the same calculation.",
    ],
    checks: [
      "Solve tan x = 1 for 0° ≤ x < 360°. (Answer: x = 45° or 225°.)",
      "A triangle has sides 7 and 9 with an included angle of 60°. Which law finds the third side? (Answer: the law of cosines.)",
    ],
    sources: [
      { title: "NCERT Mathematics, Class 10, Introduction to Trigonometry", kind: "textbook" },
      { title: "OpenStax Algebra and Trigonometry, Chapters 7-9", kind: "open-textbook" },
    ],
  },
  {
    id: "mathematics-statistics",
    subject: "mathematics",
    topic: "statistics",
    title: "Descriptive statistics",
    summary: "Descriptive statistics summarise a data set with a typical value and a measure of spread. A mean without a spread hides how representative it is.",
    definitions: [
      "Mean: the sum of the values divided by how many there are.",
      "Median: the middle value once the data is ordered; the average of the two middle values for an even count.",
      "Mode: the most frequent value; a data set can have none or several.",
      "Standard deviation: the typical distance of a value from the mean, in the same units as the data.",
    ],
    formulas: [
      { latex: "\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i", note: "mean" },
      { latex: "s^{2} = \\frac{1}{n-1}\\sum_{i=1}^{n}(x_i - \\bar{x})^{2}", note: "sample variance" },
      { latex: "s = \\sqrt{s^{2}}", note: "sample standard deviation" },
    ],
    steps: [
      "Order the data if the median or quartiles are needed.",
      "Compute the mean and subtract it from each value to get deviations.",
      "Square the deviations, add them, then divide by n (population) or n − 1 (sample).",
      "Take the square root to return to the original units.",
      "Report the mean with the standard deviation, not on its own.",
    ],
    worked: {
      problem: "Find the mean and population standard deviation of 2, 4, 4, 4, 5, 5, 7, 9.",
      working: [
        "Sum = 40 and n = 8, so the mean is 5.",
        "Deviations: −3, −1, −1, −1, 0, 0, 2, 4.",
        "Squared deviations: 9, 1, 1, 1, 0, 0, 4, 16, which total 32.",
        "Divide by n = 8 to get variance 4, then take the square root.",
      ],
      answer: "mean = 5, population standard deviation = 2",
    },
    pitfalls: [
      "Dividing by n when the data is a sample; that understates the spread.",
      "Using the mean for skewed data such as incomes, where the median is more representative.",
      "Forgetting that standard deviation is in the same units as the data, while variance is in squared units.",
    ],
    checks: [
      "For 1, 2, 3, 4 what are the mean and the median? (Answer: both 2.5.)",
      "Why can the median be more useful than the mean for house prices? (Answer: a few very high prices pull the mean up.)",
    ],
    sources: [
      { title: "NCERT Mathematics, Class 10, Statistics", kind: "textbook" },
      { title: "OpenStax Introductory Statistics, Chapter 2", kind: "open-textbook" },
    ],
  },
  {
    id: "mathematics-geometry",
    subject: "mathematics",
    topic: "geometry",
    title: "Plane geometry: triangles and circles",
    summary: "Geometry reasons from a small set of definitions and theorems. Most school problems reduce to similarity, the Pythagorean relation, or a circle theorem about angles and chords.",
    definitions: [
      "Two triangles are similar when their corresponding angles are equal; their sides are then in a fixed ratio.",
      "The perpendicular from the centre of a circle to a chord bisects the chord.",
      "The angle subtended by an arc at the centre is twice the angle it subtends at the circumference.",
      "A tangent to a circle is perpendicular to the radius at the point of contact.",
    ],
    formulas: [
      { latex: "a^{2} + b^{2} = c^{2}", note: "Pythagoras, for a right triangle" },
      { latex: "A = \\tfrac{1}{2}bh", note: "area of a triangle" },
      { latex: "A = \\pi r^{2}, \\quad C = 2\\pi r", note: "area and circumference of a circle" },
    ],
    steps: [
      "Mark every known length and angle on the diagram.",
      "Look for a right angle, a pair of parallel lines, or two angles standing on the same arc.",
      "Choose the theorem that connects the knowns to the unknown.",
      "Write the equation before substituting numbers.",
      "Check that the answer satisfies the diagram: the largest angle faces the longest side.",
    ],
    worked: {
      problem: "A right triangle has legs 6 cm and 8 cm. Find the hypotenuse and the area.",
      working: [
        "Pythagoras: c² = 6² + 8² = 36 + 64 = 100.",
        "c = 10 cm.",
        "Area = ½ × base × height = ½ × 6 × 8.",
      ],
      answer: "hypotenuse = 10 cm, area = 24 cm²",
    },
    pitfalls: [
      "Applying Pythagoras to a triangle without a right angle.",
      "Assuming a figure is to scale; only the stated values can be used.",
      "Using the diameter where the radius belongs, or the reverse, in circle formulas.",
    ],
    checks: [
      "An angle at the centre is 80°. What angle does the same arc subtend at the circumference? (Answer: 40°.)",
      "Two triangles have equal angles but sides in the ratio 1:3. What is the ratio of their areas? (Answer: 1:9.)",
    ],
    sources: [
      { title: "NCERT Mathematics, Class 10, Triangles and Circles", kind: "textbook" },
      { title: "Euclid, Elements, Book I and Book III", kind: "classical-text" },
    ],
  },
];
