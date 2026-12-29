export const COMPUTER_SCIENCE_ENTRIES = [
  {
    id: "computer-science-algorithms",
    subject: "computer-science",
    topic: "algorithms",
    title: "Searching and sorting algorithms",
    summary: "An algorithm is judged by correctness first and cost second. Searching and sorting are the standard worked examples of that trade-off.",
    definitions: [
      "Linear search checks each element in turn; it needs no ordering and runs in O(n).",
      "Binary search halves a sorted range each step; it runs in O(log n) and needs random access.",
      "Merge sort divides, sorts and merges, giving O(n log n) time in all cases and O(n) extra space.",
      "Quicksort partitions around a pivot, averaging O(n log n) but degrading to O(n²) on bad pivots.",
    ],
    formulas: [
      { latex: "T_{\\text{binary}}(n) = \\lceil \\log_2 n \\rceil", note: "worst-case comparisons" },
      { latex: "T_{\\text{merge}}(n) = 2T(n/2) + \\Theta(n)", note: "merge sort recurrence, giving Θ(n log n)" },
    ],
    steps: [
      "State the input size and the operation that dominates the cost.",
      "Check the precondition: binary search needs sorted data, merge sort needs extra memory.",
      "Count comparisons or writes per step, then write the recurrence or sum.",
      "Solve the recurrence and state the worst case, not just the average.",
    ],
    worked: {
      problem: "How many comparisons does binary search need at most for 1000 sorted items?",
      working: [
        "Each comparison halves the range: 1000 → 500 → 250 → 125 → 63 → 32 → 16 → 8 → 4 → 2 → 1.",
        "That is 10 halvings, so the worst case is 10 comparisons.",
        "Equivalently ⌈log₂ 1000⌉ = 10, because 2¹⁰ = 1024.",
      ],
      answer: "10 comparisons",
    },
    pitfalls: [
      "Applying binary search to unsorted data.",
      "Writing mid = (low + high) / 2 in a fixed-width language, which can overflow for large arrays.",
      "Assuming quicksort is always O(n log n); sorted input with a bad pivot gives O(n²).",
    ],
    checks: [
      "Which sort is stable by default: merge sort or quicksort? (Answer: merge sort.)",
      "What is the best-case complexity of insertion sort on already sorted data? (Answer: O(n).)",
    ],
    sources: [
      { title: "Cormen, Leiserson, Rivest and Stein, Introduction to Algorithms, 4th edition, Chapters 2 and 4", kind: "textbook" },
      { title: "Sedgewick and Wayne, Algorithms, 4th edition, Chapters 2 and 3", kind: "textbook" },
    ],
  },
  {
    id: "computer-science-networks",
    subject: "computer-science",
    topic: "networks",
    title: "How the internet moves a request",
    summary: "Networking is layered so each layer solves one problem: addressing, reliable delivery, and application semantics. Following one request through the layers explains most of the vocabulary.",
    definitions: [
      "IP address: a numeric address that identifies an interface on a network.",
      "TCP: a connection-oriented protocol providing ordered, reliable delivery with retransmission.",
      "UDP: a connectionless protocol with no delivery guarantee, used where latency matters more than loss.",
      "DNS: the system that maps human-readable names to IP addresses.",
    ],
    formulas: [
      { latex: "\\text{hosts per subnet} = 2^{h} - 2", note: "h host bits, subtracting network and broadcast addresses" },
    ],
    steps: [
      "Resolve the name to an address with DNS.",
      "Open a transport connection (TCP three-way handshake).",
      "Send the application request over that connection.",
      "Receive the response, then close or reuse the connection.",
      "If something fails, check each step in order: DNS, route, port, TLS, application.",
    ],
    worked: {
      problem: "Describe what happens when a browser opens https://example.com.",
      working: [
        "DNS resolves example.com to an IP address.",
        "The browser opens a TCP connection to port 443 (SYN, SYN-ACK, ACK).",
        "TLS negotiates keys and certificates, so the channel is encrypted and the server is authenticated.",
        "The browser sends an HTTP GET request and receives the response.",
        "The connection stays open for reuse or closes after the idle timeout.",
      ],
      answer: "DNS → TCP handshake → TLS → HTTP request/response.",
    },
    pitfalls: [
      "Saying TCP is faster than UDP; TCP trades latency for reliability.",
      "Forgetting that HTTPS is HTTP over TLS, not a different application protocol.",
      "Confusing the network and broadcast addresses in subnet calculations.",
    ],
    checks: [
      "Which protocol would you choose for live video and why? (Answer: UDP, because a late frame is useless and retransmission adds delay.)",
      "How many usable hosts are in a /29 subnet? (Answer: 6.)",
    ],
    sources: [
      { title: "Kurose and Ross, Computer Networking: A Top-Down Approach, 8th edition, Chapter 1", kind: "textbook" },
      { title: "Tanenbaum and Wetherall, Computer Networks, 5th edition", kind: "textbook" },
    ],
  },
  {
    id: "computer-science-databases",
    subject: "computer-science",
    topic: "databases",
    title: "Relational databases and normalisation",
    summary: "A relational database stores facts once and protects them with constraints. Normalisation removes redundancy that would otherwise let the same fact disagree with itself.",
    definitions: [
      "Primary key: the column or columns that uniquely identify a row.",
      "Foreign key: a column that references a primary key in another table, enforcing referential integrity.",
      "Functional dependency: X → Y means each value of X determines exactly one value of Y.",
      "Third normal form: 2NF plus no transitive dependency of a non-key attribute on the key.",
    ],
    steps: [
      "List the attributes and the functional dependencies you know.",
      "Choose a candidate key for each relation.",
      "Remove repeating groups (1NF), then partial dependencies (2NF), then transitive dependencies (3NF).",
      "Add foreign keys and constraints, then check that every query can still be answered by joins.",
    ],
    worked: {
      problem: "Normalise (student_id, student_name, course_id, course_name, instructor) to third normal form.",
      working: [
        "The key is (student_id, course_id); student_name depends only on student_id, a partial dependency.",
        "course_name depends only on course_id, also partial.",
        "Split into students(student_id, student_name), courses(course_id, course_name, instructor) and enrolments(student_id, course_id).",
        "Each remaining non-key attribute now depends on the whole key and nothing else.",
      ],
      answer: "students, courses and enrolments, joined by foreign keys.",
    },
    pitfalls: [
      "Denormalising for speed before measuring the query cost.",
      "Assuming more tables always means a better design; over-normalisation adds joins without benefit.",
      "Forgetting that a foreign key prevents deleting a referenced row unless the action cascades.",
    ],
    checks: [
      "What does ACID stand for? (Answer: Atomicity, Consistency, Isolation, Durability.)",
      "Which normal form removes transitive dependencies? (Answer: third normal form.)",
    ],
    sources: [
      { title: "Elmasri and Navathe, Fundamentals of Database Systems, 7th edition, Chapters 14-15", kind: "textbook" },
      { title: "Silberschatz, Korth and Sudarshan, Database System Concepts, 7th edition", kind: "textbook" },
    ],
  },
];
