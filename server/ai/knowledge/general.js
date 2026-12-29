export const GENERAL_ENTRIES = [
  {
    id: "general-exam-strategy",
    subject: "general",
    topic: "exam-strategy",
    title: "Exam technique and time allocation",
    summary: "Marks come from what the examiner can read and credit. A strategy that allocates time by marks available, reads the whole paper first and banks the easy marks protects the score when the paper is harder than expected.",
    definitions: [
      "Mark-to-minute ratio: the time a question deserves, roughly one minute per mark in most written papers.",
      "Command word: the verb that says what the examiner wants, such as state, explain, compare or evaluate.",
      "Method mark: a mark awarded for correct working even when the final answer is wrong.",
      "Sweep: a final pass that catches unfinished questions and transcription errors.",
    ],
    steps: [
      "Read the whole paper first and mark the questions you can definitely do.",
      "Divide the time by marks, then protect a final sweep of about 10% of the total time.",
      "Answer the confident questions first to bank marks and settle nerves.",
      "Underline the command word and the number of marks before writing.",
      "Leave working visible: method marks survive arithmetic slips.",
      "Sweep at the end for blank parts and misnumbered answers.",
    ],
    worked: {
      problem: "A 90-mark paper lasts 2 hours. You have spent 25 minutes on a 10-mark question. What now?",
      working: [
        "Total time per mark is about 120/90, so roughly 1.3 minutes per mark.",
        "A 10-mark question deserves about 13 minutes; you have used 25.",
        "Finish the current step if it is nearly complete, then move on.",
        "Return at the end if the sweep leaves time, rather than losing marks elsewhere.",
      ],
      answer: "Move on after finishing the step; protect the remaining marks.",
    },
    pitfalls: [
      "Spending the early minutes on the hardest question.",
      "Ignoring the number of marks and writing a paragraph for a one-mark part.",
      "Leaving answers unnumbered or on the wrong page, so they are not credited.",
    ],
    checks: [
      "Why do method marks matter? (Answer: credit is given for correct working even when the answer is wrong.)",
      "How much time should a 4-mark question take in a 100-mark, 2-hour paper? (Answer: about 4.8 minutes.)",
    ],
    sources: [
      { title: "Cambridge Assessment International Education, Exam technique guidance for candidates", kind: "guide" },
      { title: "Dunlosky et al., Improving Students' Learning With Effective Learning Techniques, 2013", kind: "review" },
    ],
  },
  {
    id: "general-time-management",
    subject: "general",
    topic: "time-management",
    title: "Time management for study",
    summary: "Time management is mostly about deciding what not to do. A weekly plan built from fixed commitments, one priority per block, and a visible record of what was finished beats a long to-do list.",
    definitions: [
      "Fixed commitment: a class, job or appointment that cannot move.",
      "Time block: a scheduled period with one named output.",
      "Parkinson's law: work expands to fill the time available, so blocks need an end.",
      "Procrastination: delaying a task that you intend to do, usually because the first step is unclear.",
    ],
    steps: [
      "List fixed commitments for the week before planning anything else.",
      "Name one output per study block, not a topic.",
      "Place the hardest block where your attention is best.",
      "Reduce the first step until it is trivial, then start.",
      "Review the week and reschedule what slipped instead of dropping it silently.",
    ],
    worked: {
      problem: "A student has 20 hours of classes, 10 free hours and four subjects, and keeps running out of time.",
      working: [
        "Ten free hours cannot cover four subjects equally at depth; something must be prioritised.",
        "Identify the two weakest subjects from a diagnostic test.",
        "Allocate six of the ten hours to those two, three to the moderate subject, one to the strong one.",
        "Add one buffer hour per week for slippage, and review at the end of the week.",
      ],
      answer: "Prioritise by weakness: 6 hours to the weakest two, 3 to moderate, 1 to strong, with a buffer.",
    },
    pitfalls: [
      "Planning every hour with no buffer, so one slip collapses the plan.",
      "Listing topics instead of outputs, which makes starting ambiguous.",
      "Confusing time spent with work completed.",
    ],
    checks: [
      "What is Parkinson's law? (Answer: work expands to fill the time available.)",
      "Why keep a buffer block? (Answer: real weeks contain slippage; the buffer absorbs it.)",
    ],
    sources: [
      { title: "Allen, Getting Things Done", kind: "book" },
      { title: "Newport, Deep Work", kind: "book" },
    ],
  },
  {
    id: "general-memory",
    subject: "general",
    topic: "memory",
    title: "How memory works and how to train it",
    summary: "Memory is not a recording; it is reconstructed. Retrieval practice and spacing strengthen the reconstruction, while familiarity from re-reading does not.",
    definitions: [
      "Encoding: turning experience into a memory trace.",
      "Retrieval practice: recalling information without looking at it.",
      "Spacing effect: reviews spread over time beat the same total time massed together.",
      "Interleaving: mixing problem types within a session instead of blocking one type.",
    ],
    steps: [
      "Encode with meaning: connect the new idea to something you already know.",
      "Test yourself before you feel ready.",
      "Space the reviews: same day, next day, then a week.",
      "Interleave related topics so you must choose the method, not just apply it.",
    ],
    worked: {
      problem: "You have three hours before a test. What is the best use of them?",
      working: [
        "Spend the first block on a self-test to find the gaps.",
        "Study only the gaps, writing answers from memory rather than re-reading.",
        "Take a short break, then test again on the same material.",
        "Finish with a mixed set covering everything, under time pressure.",
      ],
      answer: "Diagnose with a test, study the gaps, retest, then a timed mixed set.",
    },
    pitfalls: [
      "Re-reading and highlighting, which raise familiarity without improving recall.",
      "Cramming everything into one block and skipping sleep.",
      "Testing only what you already know, which feels good and teaches little.",
    ],
    checks: [
      "Why does self-testing beat re-reading? (Answer: retrieval strengthens the memory and exposes gaps.)",
      "What is interleaving? (Answer: mixing problem types within a practice session.)",
    ],
    sources: [
      { title: "Roediger and Karpicke, Test-Enhanced Learning, 2006", kind: "review" },
      { title: "Dunlosky et al., Improving Students' Learning With Effective Learning Techniques, 2013", kind: "review" },
    ],
  },
  {
    id: "general-focus",
    subject: "general",
    topic: "focus",
    title: "Attention, distraction and study sessions",
    summary: "Attention is limited and distraction costs more than the moment it takes. A study session works when the task is defined, the phone is out of reach, and breaks are scheduled rather than improvised.",
    definitions: [
      "Task switching: the cost of moving between tasks, which includes a re-focus period.",
      "Deep work: sustained concentration on a cognitively demanding task.",
      "Implementation intention: a plan in the form 'when X happens, I will do Y'.",
      "Environment design: arranging the workspace so the desired action is the easy one.",
    ],
    steps: [
      "Define the session's output: a specific number of problems or pages.",
      "Remove the phone from the desk, not just silence it.",
      "Work in a fixed block, then take a real break away from the screen.",
      "Record what you completed, so the next session starts with a target.",
    ],
    worked: {
      problem: "You keep checking your phone every few minutes. What change is most likely to work?",
      working: [
        "Willpower is unreliable, so change the environment instead.",
        "Put the phone in another room for the length of the block.",
        "State the block's output in advance so there is a clear stopping point.",
        "Schedule the break, so checking the phone has a defined time.",
      ],
      answer: "Remove the phone from the room and define the block's output.",
    },
    pitfalls: [
      "Relying on motivation rather than on a defined task and a clean environment.",
      "Taking breaks on the phone, which re-loads the distraction.",
      "Studying for hours without a defined output, then feeling productive without evidence.",
    ],
    checks: [
      "What is task switching? (Answer: the cost of moving attention between tasks.)",
      "Why define the session's output first? (Answer: it gives a stopping rule and a way to measure progress.)",
    ],
    sources: [
      { title: "Dunlosky et al., Improving Students' Learning With Effective Learning Techniques, 2013", kind: "review" },
      { title: "Newport, Deep Work", kind: "book" },
    ],
  },
];
