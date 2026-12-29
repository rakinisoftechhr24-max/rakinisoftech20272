export const RESEARCH_ENTRIES = [
  {
    id: "research-literature",
    subject: "research",
    topic: "literature",
    title: "Systematic literature review",
    summary: "A literature review is an argument about what is known, not a list of summaries. A systematic review adds a documented, repeatable search so the conclusion can be checked.",
    definitions: [
      "Systematic review: a review with a pre-registered protocol, explicit search strategy and inclusion criteria.",
      "Inclusion criteria: the rules that decide whether a study enters the review.",
      "PRISMA: the reporting standard for systematic reviews and meta-analyses.",
      "Grey literature: reports, theses and conference papers outside commercial journals.",
    ],
    steps: [
      "State the review question in a structured form (population, intervention, comparison, outcome).",
      "Write the search strategy: databases, terms, date range, languages.",
      "Screen titles and abstracts, then full texts, against the inclusion criteria; record exclusions.",
      "Extract data into a table and assess risk of bias.",
      "Synthesise by theme or by meta-analysis, and report the flow of studies.",
    ],
    worked: {
      problem: "Your search returns 480 records. What makes the review reproducible?",
      working: [
        "A written protocol fixed before screening.",
        "The exact search strings and databases, with the date of the search.",
        "Two independent screeners with a recorded disagreement rule.",
        "A PRISMA flow diagram giving the number excluded at each stage and why.",
      ],
      answer: "Protocol, exact search, independent screening and a PRISMA flow diagram.",
    },
    pitfalls: [
      "Reviewing only the papers that support the hypothesis.",
      "Reporting the number of results without the exclusion reasons.",
      "Treating a narrative summary as a systematic review.",
    ],
    checks: [
      "What does PRISMA standardise? (Answer: the reporting of systematic reviews, including the flow of studies.)",
      "Why record exclusion reasons? (Answer: so a reader can judge whether the review missed relevant work.)",
    ],
    sources: [
      { title: "Page et al., The PRISMA 2020 statement, BMJ 2021", kind: "guideline" },
      { title: "Booth, Sutton and Papaioannou, Systematic Approaches to a Successful Literature Review", kind: "textbook" },
    ],
  },
  {
    id: "research-writing",
    subject: "research",
    topic: "writing",
    title: "Writing a research report",
    summary: "A research report answers one question in a fixed order: what was asked, how it was studied, what was found, and what it means. Readers expect that order and read selectively.",
    definitions: [
      "IMRaD: Introduction, Methods, Results and Discussion, the standard report structure.",
      "Abstract: a standalone summary of question, method, key result and conclusion.",
      "Results versus discussion: results report what was observed; discussion interprets it.",
      "Limitation: a stated constraint on what the findings can support.",
    ],
    steps: [
      "Write the question and the claim in one sentence each.",
      "Describe the method so another person could repeat it.",
      "Report results with the statistics and units, without interpretation.",
      "Interpret in the discussion, including effect size and limitations.",
      "Revise the abstract last, so it matches the finished paper.",
    ],
    worked: {
      problem: "Where does 'the difference was not statistically significant' belong?",
      working: [
        "It is an observation about the analysis, so it belongs in Results.",
        "The Discussion explains what it means for the hypothesis and for practice.",
        "The Abstract states it briefly, with the sample size.",
        "Do not move the caveat to a footnote where readers will miss it.",
      ],
      answer: "Results, with the interpretation in the Discussion.",
    },
    pitfalls: [
      "Reporting p-values without effect sizes or confidence intervals.",
      "Hiding null results or limitations.",
      "Writing the abstract first and never reconciling it with the final analysis.",
    ],
    checks: [
      "What does IMRaD stand for? (Answer: Introduction, Methods, Results, Discussion.)",
      "Why report an effect size alongside a p-value? (Answer: significance says whether an effect is detectable, not how large it is.)",
    ],
    sources: [
      { title: "American Psychological Association, Publication Manual, 7th edition, Chapter 2", kind: "style-manual" },
      { title: "Swales and Feak, Academic Writing for Graduate Students, 3rd edition", kind: "textbook" },
    ],
  },
  {
    id: "research-latex",
    subject: "research",
    topic: "latex",
    title: "LaTeX for reports and papers",
    summary: "LaTeX separates content from layout: you write structure and markup, and the engine handles numbering, cross-references and typography.",
    definitions: [
      "Preamble: the part before \\begin{document}, holding document class, packages and settings.",
      "Environment: a block between \\begin{name} and \\end{name}, such as equation or table.",
      "Label and reference: \\label{key} names an object; \\ref{key} prints its number.",
      "Compilation pass: LaTeX may need two passes to resolve references and the table of contents.",
    ],
    steps: [
      "Choose the document class and load only the packages you need.",
      "Write the structure first: sections, figures, tables, equations.",
      "Use labels for everything you will reference.",
      "Compile twice, then check the log for undefined references and overfull boxes.",
      "Keep the bibliography in a .bib file and use a citation manager.",
    ],
    worked: {
      problem: "A figure reference prints as '??'. What is wrong?",
      working: [
        "The label is either missing or placed after the reference is resolved.",
        "The first pass writes labels to the .aux file; the second pass reads them.",
        "If the label is inside a float that moved, the number may also change between passes.",
        "Recompile twice and check that the label key matches the reference exactly.",
      ],
      answer: "Missing or mismatched label, or only one compilation pass.",
    },
    pitfalls: [
      "Using manual numbering instead of labels, which breaks when content moves.",
      "Loading conflicting packages without checking the log.",
      "Putting a label outside the float it belongs to.",
    ],
    checks: [
      "Why does LaTeX sometimes need two compilations? (Answer: to resolve cross-references through the .aux file.)",
      "What is the preamble? (Answer: the setup section before \\begin{document}.)",
    ],
    sources: [
      { title: "Lamport, LaTeX: A Document Preparation System, 2nd edition", kind: "textbook" },
      { title: "Overleaf, Learn LaTeX in 30 minutes", kind: "guide" },
    ],
  },
  {
    id: "research-statistics-research",
    subject: "research",
    topic: "statistics-research",
    title: "Inference, p-values and confidence intervals",
    summary: "Statistical inference asks how much a sample can tell us about a population. A p-value and a confidence interval answer different questions, and a study needs both to be interpretable.",
    definitions: [
      "Null hypothesis: the default claim of no effect or no difference.",
      "p-value: the probability of data at least as extreme as observed, if the null hypothesis were true.",
      "Confidence interval: a range of plausible values for the parameter, with a stated coverage such as 95%.",
      "Statistical power: the probability of detecting an effect that is really there.",
    ],
    formulas: [
      { latex: "\\bar{x} \\pm z^{*}\\frac{\\sigma}{\\sqrt{n}}", note: "large-sample confidence interval for a mean" },
      { latex: "n \\approx \\frac{16\\sigma^{2}}{\\Delta^{2}}", note: "rough sample size for detecting a difference Δ at 80% power" },
    ],
    steps: [
      "State the hypotheses and the significance level before looking at the data.",
      "Check the assumptions of the test you plan to use.",
      "Report the estimate with a confidence interval, not the p-value alone.",
      "Interpret in terms of the research question, not as proof.",
    ],
    worked: {
      problem: "A test gives p = 0.03 with a 95% CI of [0.2, 4.1] for a mean difference. How should it be reported?",
      working: [
        "The p-value is below 0.05, so the result is statistically significant at that level.",
        "The interval excludes zero, which agrees with the test.",
        "The interval is wide, so the effect size is uncertain.",
        "Report the estimate, the interval and the sample size, not 'proves the effect'.",
      ],
      answer: "A statistically significant but imprecisely estimated positive difference.",
    },
    pitfalls: [
      "Reading a p-value as the probability that the null hypothesis is true.",
      "Running many tests and reporting only the significant ones.",
      "Treating a non-significant result as evidence of no effect.",
    ],
    checks: [
      "What does a 95% confidence interval mean? (Answer: about 95% of intervals built this way would contain the true parameter.)",
      "Why does multiple testing inflate false positives? (Answer: with many tests, some will cross the threshold by chance.)",
    ],
    sources: [
      { title: "Wasserstein and Lazar, The ASA Statement on p-Values, 2016", kind: "guideline" },
      { title: "Field, Discovering Statistics Using IBM SPSS Statistics, 5th edition", kind: "textbook" },
    ],
  },
];
