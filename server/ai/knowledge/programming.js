export const PROGRAMMING_ENTRIES = [
  {
    id: "programming-python",
    subject: "programming",
    topic: "python",
    title: "Python: data structures and idioms",
    summary: "Python code is short because its built-in types do most of the work. Knowing list, dict, set and tuple behaviour, plus comprehensions and exceptions, covers most school and first-year problems.",
    definitions: [
      "List: ordered, mutable sequence.",
      "Tuple: ordered, immutable sequence; usable as a dictionary key.",
      "Dictionary: hash map from keys to values, preserving insertion order since Python 3.7.",
      "Exception: an object raised when an operation fails, caught with try/except.",
    ],
    formulas: [
      { latex: "\\text{squares} = [x*x \\text{ for } x \\text{ in range}(10)]", note: "list comprehension" },
      { latex: "\\text{average} = \\text{sum}(\\text{values}) / \\text{len}(\\text{values})", note: "guard against an empty list" },
    ],
    steps: [
      "Choose the type by the operations you need: order, uniqueness, lookup by key.",
      "Prefer a comprehension to an append loop when the logic stays readable.",
      "Handle the empty and missing cases explicitly rather than relying on truthiness.",
      "Catch only the exception you can handle, and let the rest propagate.",
    ],
    worked: {
      problem: "Explain why def add(item, bag=[]) is a bug and how to fix it.",
      working: [
        "Default arguments are evaluated once, when the function is defined.",
        "So every call that omits bag shares the same list object.",
        "Appending in one call changes the default seen by the next call.",
        "Use None as the sentinel and create a new list inside the function.",
      ],
      answer: "def add(item, bag=None): bag = [] if bag is None else bag; bag.append(item); return bag",
    },
    pitfalls: [
      "Mutating a list while iterating over it.",
      "Using a mutable default argument, which is shared across calls.",
      "Assuming dict iteration order was guaranteed before Python 3.7.",
    ],
    checks: [
      "What does {1, 2, 2, 3} contain? (Answer: {1, 2, 3}; a set removes duplicates.)",
      "Why does 0.1 + 0.2 != 0.3 in Python? (Answer: binary floating point cannot represent those decimals exactly.)",
    ],
    sources: [
      { title: "Python Software Foundation, The Python Tutorial", kind: "official-docs" },
      { title: "Lutz, Learning Python, 5th edition", kind: "textbook" },
    ],
  },
  {
    id: "programming-oop",
    subject: "programming",
    topic: "oop",
    title: "Object-oriented design",
    summary: "Objects bundle state with the operations that keep that state valid. Encapsulation, inheritance and polymorphism are the vocabulary; composition is usually the safer default.",
    definitions: [
      "Encapsulation: hiding internal state behind methods so invariants can be enforced.",
      "Inheritance: a class reuses and extends another class's behaviour (is-a).",
      "Polymorphism: one interface, several implementations, chosen at run time.",
      "Composition: an object holds another object and delegates to it (has-a).",
    ],
    steps: [
      "Name the responsibility of the class in one sentence.",
      "Keep attributes private and expose behaviour, not raw state.",
      "Prefer composition unless the is-a relationship is genuine and stable.",
      "Program against an interface so callers do not depend on a concrete class.",
    ],
    worked: {
      problem: "Model a bank account that cannot go below zero, with a subclass for accounts that allow an overdraft.",
      working: [
        "Account holds a private balance and exposes deposit() and withdraw().",
        "withdraw() checks the amount against the balance and raises an error if it would go negative.",
        "OverdraftAccount overrides the limit check with its overdraft allowance.",
        "Callers use the same withdraw() interface, so polymorphism keeps the calling code unchanged.",
      ],
      answer: "A base Account enforcing the invariant, with OverdraftAccount overriding the limit rule.",
    },
    pitfalls: [
      "Deep inheritance trees that force subclasses to inherit behaviour they do not want.",
      "Exposing mutable internal collections directly, which lets callers break invariants.",
      "Using inheritance for code reuse when composition would express the relationship better.",
    ],
    checks: [
      "Which relationship does inheritance express: is-a or has-a? (Answer: is-a.)",
      "Why is a private attribute better than a public one with the same name? (Answer: the class can enforce invariants and change the representation later.)",
    ],
    sources: [
      { title: "Gamma, Helm, Johnson and Vlissides, Design Patterns (GoF), Introduction", kind: "textbook" },
      { title: "Martin, Clean Code, Chapters 6 and 10", kind: "textbook" },
    ],
  },
  {
    id: "programming-testing",
    subject: "programming",
    topic: "testing",
    title: "Automated testing",
    summary: "A test is an executable claim about behaviour. Good tests pin the contract, document intent, and fail loudly when a change breaks something else.",
    definitions: [
      "Unit test: exercises one function or class in isolation.",
      "Integration test: exercises several units together, including their real dependencies.",
      "Regression test: a test added because a bug happened, to stop it happening again.",
      "Coverage: the share of code executed by the test suite; it measures reach, not correctness.",
    ],
    steps: [
      "State the behaviour under test in one sentence.",
      "Arrange the inputs, act once, then assert on the observable result.",
      "Cover the happy path, the boundary values and the error path.",
      "Keep tests independent and deterministic: no shared mutable state, no real clock or network.",
    ],
    worked: {
      problem: "Write the cases a divide(a, b) function needs.",
      working: [
        "Happy path: divide(6, 3) returns 2.",
        "Boundary: divide(0, 5) returns 0 and divide(-6, 3) returns -2.",
        "Precision: divide(1, 3) is compared with a tolerance, not with equality.",
        "Error path: divide(1, 0) raises a specific error rather than returning infinity.",
      ],
      answer: "Four cases: typical, zero numerator, negative and division by zero.",
    },
    pitfalls: [
      "Asserting on a floating-point value with exact equality.",
      "Writing tests that depend on execution order or on the current time.",
      "Chasing 100% coverage while leaving the error paths untested.",
    ],
    checks: [
      "What are the three parts of a test? (Answer: arrange, act, assert.)",
      "Why is a test that never fails useless? (Answer: it does not constrain behaviour, so it cannot catch a regression.)",
    ],
    sources: [
      { title: "Beck, Test-Driven Development: By Example", kind: "textbook" },
      { title: "Martin, Clean Code, Chapter 9 (Unit Tests)", kind: "textbook" },
    ],
  },
  {
    id: "programming-recursion",
    subject: "programming",
    topic: "recursion",
    title: "Recursion and memoisation",
    summary: "A recursive function solves a problem by solving smaller instances of itself. It needs a base case that stops the descent, and it costs stack space for every open call.",
    definitions: [
      "Base case: the input small enough to answer directly.",
      "Recursive case: the step that reduces the input towards the base case.",
      "Stack depth: the number of open calls; too deep causes a stack overflow.",
      "Memoisation: caching results of subproblems so each is computed once.",
    ],
    formulas: [
      { latex: "T(n) = T(n-1) + O(1)", note: "linear recursion, giving O(n) time and O(n) stack" },
      { latex: "F(n) = F(n-1) + F(n-2)", note: "naive Fibonacci, exponential without memoisation" },
    ],
    steps: [
      "Write the base case first and prove it returns without recursing.",
      "Write the recursive case so every call is strictly smaller.",
      "Check the recursion terminates for every valid input, including zero and negatives.",
      "Add memoisation if the same subproblems repeat.",
    ],
    worked: {
      problem: "Why is naive Fibonacci slow, and how does memoisation fix it?",
      working: [
        "fib(n) calls fib(n-1) and fib(n-2), which recompute the same values repeatedly.",
        "The number of calls grows like the Fibonacci sequence itself, so the cost is exponential.",
        "Memoisation stores each result the first time it is computed.",
        "Each of the n values is then computed once, so the cost becomes O(n).",
      ],
      answer: "Naive recursion is O(φⁿ); with memoisation it is O(n) time and O(n) space.",
    },
    pitfalls: [
      "Missing or unreachable base cases, which cause infinite recursion.",
      "Recursing on the same input size, so the problem never shrinks.",
      "Using recursion where a loop is clearer and avoids stack limits.",
    ],
    checks: [
      "What is the base case of a recursive factorial? (Answer: factorial(0) = 1.)",
      "Why can recursion overflow the stack while an equivalent loop does not? (Answer: each open call keeps a frame.)",
    ],
    sources: [
      { title: "Sedgewick and Wayne, Algorithms, 4th edition, Section 2.3", kind: "textbook" },
      { title: "Abelson and Sussman, Structure and Interpretation of Computer Programs, Chapter 1", kind: "textbook" },
    ],
  },
];
