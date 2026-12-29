export const COMMERCE_ENTRIES = [
  {
    id: "commerce-macroeconomics",
    subject: "commerce",
    topic: "macroeconomics",
    title: "Macroeconomic aggregates",
    summary: "Macroeconomics studies the economy as a whole through a few aggregates: output, unemployment, inflation and the balance of payments. Each is measured carefully because policy reacts to them.",
    definitions: [
      "Gross domestic product: the market value of final goods and services produced within a country in a period.",
      "Nominal versus real GDP: real GDP is adjusted for price changes using a base year.",
      "Inflation: a sustained rise in the general price level, measured by a consumer price index.",
      "Unemployment rate: unemployed people actively seeking work as a share of the labour force.",
    ],
    formulas: [
      { latex: "\\mathrm{GDP} = C + I + G + (X - M)", note: "expenditure approach" },
      { latex: "\\text{real GDP} = \\frac{\\text{nominal GDP}}{\\text{price index}} \\times 100", note: "deflating" },
      { latex: "\\text{unemployment rate} = \\frac{\\text{unemployed}}{\\text{labour force}} \\times 100", note: "labour force excludes people not seeking work" },
    ],
    steps: [
      "Decide which aggregate the question asks about and how it is defined.",
      "Use the matching identity or index formula.",
      "Keep the base year and the units consistent.",
      "Interpret the number in context: a rate, a share or a growth rate.",
    ],
    worked: {
      problem: "Nominal GDP is ₹220 crore and the price index is 110. What is real GDP?",
      working: [
        "Real GDP = nominal GDP / price index × 100.",
        "Real GDP = 220 / 110 × 100.",
        "Real GDP = ₹200 crore.",
        "The 10% price rise explains the gap between the two figures.",
      ],
      answer: "₹200 crore",
    },
    pitfalls: [
      "Adding transfer payments to GDP; they are not production.",
      "Comparing nominal GDP across years without deflating.",
      "Counting discouraged workers as unemployed; they are outside the labour force.",
    ],
    checks: [
      "Why are intermediate goods excluded from GDP? (Answer: their value is already inside the final goods, so counting them double-counts.)",
      "What does a rising price index with flat output imply? (Answer: inflation without real growth.)",
    ],
    sources: [
      { title: "NCERT Economics, Class 12, National Income Accounting", kind: "textbook" },
      { title: "Mankiw, Principles of Economics, 8th edition, Chapters 23-24", kind: "textbook" },
    ],
  },
  {
    id: "commerce-finance",
    subject: "commerce",
    topic: "finance",
    title: "Time value of money",
    summary: "A rupee today is worth more than a rupee later because it can earn a return. Compounding and discounting put cash flows at different dates on the same footing.",
    definitions: [
      "Present value: the value today of a future cash flow, given a discount rate.",
      "Future value: the value of an amount after compounding.",
      "Net present value: present value of inflows minus present value of outflows.",
      "Internal rate of return: the discount rate at which net present value is zero.",
    ],
    formulas: [
      { latex: "FV = PV(1 + r)^{n}", note: "annual compounding" },
      { latex: "PV = \\frac{FV}{(1 + r)^{n}}", note: "discounting" },
      { latex: "\\mathrm{NPV} = \\sum_{t=1}^{n} \\frac{C_t}{(1+r)^{t}} - C_0", note: "project appraisal" },
    ],
    steps: [
      "Draw a timeline and place every cash flow on its date.",
      "Choose the rate per period, matching the compounding period.",
      "Discount each flow to today, or compound it forward, using the same rate.",
      "Compare alternatives on net present value, not on undiscounted totals.",
    ],
    worked: {
      problem: "What is the present value of ₹10,000 received in 3 years at 10% per year?",
      working: [
        "PV = FV / (1 + r)ⁿ.",
        "PV = 10,000 / (1.10)³.",
        "(1.10)³ = 1.331.",
        "PV ≈ ₹7,513.",
      ],
      answer: "≈ ₹7,513",
    },
    pitfalls: [
      "Mixing a monthly rate with annual periods.",
      "Adding cash flows at different dates without discounting.",
      "Choosing a project on IRR alone when the projects differ in scale.",
    ],
    checks: [
      "At 10% per year, roughly how long does money take to double? (Answer: about 7.3 years, by the rule of 72 or 1.1⁷ ≈ 1.95.)",
      "What does a negative NPV mean? (Answer: the project returns less than the required rate.)",
    ],
    sources: [
      { title: "Brealey, Myers and Allen, Principles of Corporate Finance, 13th edition, Chapters 2-3", kind: "textbook" },
      { title: "NCERT Accountancy, Class 12, Capital Budgeting", kind: "textbook" },
    ],
  },
  {
    id: "commerce-business",
    subject: "commerce",
    topic: "business",
    title: "Forms of business organisation",
    summary: "The legal form of a business decides who owns it, who is liable for its debts, how it is taxed and how it raises capital.",
    definitions: [
      "Sole proprietorship: one owner, unlimited personal liability, taxed as personal income.",
      "Partnership: two or more owners sharing profits under an agreement; liability depends on the type.",
      "Company: a separate legal person owned by shareholders, with limited liability.",
      "Limited liability partnership: partners have limited liability while retaining flexible management.",
    ],
    steps: [
      "Identify the scale of capital required and the risk exposure.",
      "Compare liability, taxation and compliance cost across forms.",
      "Check the minimum-member and reporting requirements in the relevant law.",
      "Choose the form that matches the risk the owners can carry.",
    ],
    worked: {
      problem: "A two-person software startup expects losses for two years and may need outside investors. Which form fits best?",
      working: [
        "Losses and outside investment point to a separate legal entity.",
        "A company allows equity investors to hold shares and limits their liability.",
        "A partnership would expose the founders' personal assets and complicates equity issuance.",
        "Compliance cost is higher, but investor access and liability protection outweigh it at this stage.",
      ],
      answer: "A private limited company.",
    },
    pitfalls: [
      "Assuming a company's directors are personally liable for company debts; limited liability protects them except in specific breaches.",
      "Ignoring the compliance cost of a company for a very small business.",
      "Treating a partnership deed as optional; without it, default legal rules apply.",
    ],
    checks: [
      "Who bears unlimited liability in a sole proprietorship? (Answer: the owner.)",
      "What is the key advantage of a company form? (Answer: limited liability with a separate legal identity.)",
    ],
    sources: [
      { title: "NCERT Business Studies, Class 11, Forms of Business Organisation", kind: "textbook" },
      { title: "The Companies Act, 2013 (India), provisions on incorporation", kind: "statute" },
    ],
  },
  {
    id: "commerce-taxation",
    subject: "commerce",
    topic: "taxation",
    title: "Goods and services tax mechanics",
    summary: "GST is a destination-based value-added tax. Each business in the chain collects tax on its sale and claims credit for tax already paid on its purchases, so the final burden falls on the consumer.",
    definitions: [
      "Output tax: tax charged on a sale.",
      "Input tax credit: credit for tax paid on purchases, set against output tax.",
      "Place of supply: the rule that decides which state or country may tax a transaction.",
      "Reverse charge: the buyer, not the seller, pays the tax.",
    ],
    formulas: [
      { latex: "\\text{net GST payable} = \\text{output tax} - \\text{eligible input tax credit}", note: "per return period" },
    ],
    steps: [
      "Classify the supply and its rate.",
      "Determine the place of supply and whether it is intra-state or inter-state.",
      "Compute output tax on the taxable value.",
      "Subtract eligible input tax credit to get the net payable.",
    ],
    worked: {
      problem: "A trader buys goods for ₹10,000 plus 18% GST and sells for ₹15,000 plus 18% GST. Find the net GST payable.",
      working: [
        "Input tax = 18% of 10,000 = ₹1,800.",
        "Output tax = 18% of 15,000 = ₹2,700.",
        "Net payable = 2,700 − 1,800 = ₹900.",
        "That ₹900 equals 18% of the ₹5,000 value added.",
      ],
      answer: "₹900",
    },
    pitfalls: [
      "Claiming credit for purchases not used in the business.",
      "Applying the wrong rate because the classification was wrong.",
      "Ignoring the place-of-supply rules for inter-state transactions.",
    ],
    checks: [
      "Why does GST not cascade like a tax on tax? (Answer: input credit removes the tax already paid at earlier stages.)",
      "Who bears the final GST burden? (Answer: the end consumer.)",
    ],
    sources: [
      { title: "CBIC, GST Acts and Rules (India), input tax credit provisions", kind: "statute" },
      { title: "NCERT Accountancy, Class 12, GST accounting entries", kind: "textbook" },
    ],
  },
];
