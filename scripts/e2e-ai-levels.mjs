// End-to-end regression for AI Tutor Intelligence: teaching levels, the nine
// languages across subjects, research-level honesty (no invented citations),
// speech speed and language coverage, and practice regeneration with analytics.
//   npm run test:levels
const API = process.env.API_ORIGIN || "http://localhost:8787";
const COLLEGE = "levels-test-college";
const stamp = Date.now().toString().slice(-5);

const failures = [];
const check = (name, condition, detail = "") => {
  if (condition) console.log(`  ok   ${name}`);
  else {
    console.log(`  FAIL ${name} ${detail}`);
    failures.push(name);
  }
};

const SCRIPTS = {
  en: null,
  mr: /[\u0900-\u097F]/,
  hi: /[\u0900-\u097F]/,
  te: /[\u0C00-\u0C7F]/,
  ta: /[\u0B80-\u0BFF]/,
  kn: /[\u0C80-\u0CFF]/,
  gu: /[\u0A80-\u0AFF]/,
  pa: /[\u0A00-\u0A7F]/,
  bn: /[\u0980-\u09FF]/,
};

const LEVELS = ["simple", "beginner", "intermediate", "advanced", "professional", "research"];

const headers = (role = "admin", extra = {}) => ({
  "content-type": "application/json",
  "x-rakini-role": role,
  "x-rakini-user": `${role}-${stamp}`,
  "x-rakini-name": encodeURIComponent(`${role} tester`),
  "x-rakini-college": COLLEGE,
  ...extra,
});

async function call(method, path, { role = "admin", body, extra } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: headers(role, extra),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data, headers: response.headers };
}

const words = (text) => String(text || "").split(/\s+/).filter(Boolean).length;

async function main() {
  const health = await fetch(`${API}/api/health`);
  if (!health.ok) throw new Error(`The API is not answering at ${API}. Start it with npm run dev:api.`);

  console.log("\nTeaching levels change the lesson shape");
  const lessons = {};
  for (const level of LEVELS) {
    const response = await call("POST", "/api/ai/concept", {
      body: { subject: "biology", topic: "photosynthesis", level, language: "en" },
    });
    lessons[level] = response;
    check(`${level} lesson is built`, response.status === 200 && response.data?.sections?.length > 0, JSON.stringify(response.data).slice(0, 160));
  }

  const simple = lessons.simple.data;
  const intermediate = lessons.intermediate.data;
  const advanced = lessons.advanced.data;
  const professional = lessons.professional.data;
  const research = lessons.research.data;

  check("simple lesson stays short", words(simple?.lesson) <= 200 && simple?.sections?.length <= 6, `${words(simple?.lesson)} words, ${simple?.sections?.length} sections`);
  check("simple lesson is shorter than beginner", words(simple?.lesson) < words(lessons.beginner.data?.lesson), `${words(simple?.lesson)} vs ${words(lessons.beginner.data?.lesson)}`);
  check("advanced lesson uses its own section plan", (advanced?.sections || []).some((section) => /Assumptions/i.test(section.title)) && (advanced?.sections || []).some((section) => /Derivation/i.test(section.title)), JSON.stringify((advanced?.sections || []).map((s) => s.title)).slice(0, 200));
  check("professional lesson argues a decision", (professional?.sections || []).some((section) => /Decision/i.test(section.title)) && (professional?.sections || []).some((section) => /Trade-offs/i.test(section.title)), JSON.stringify((professional?.sections || []).map((s) => s.title)).slice(0, 200));
  check("advanced is longer than intermediate", words(advanced?.lesson) > words(intermediate?.lesson), `${words(advanced?.lesson)} vs ${words(intermediate?.lesson)}`);
  check("research lesson uses the research plan", (research?.sections || []).length >= 8 && (research?.sections || []).some((section) => /Hypothes/i.test(section.title)), JSON.stringify((research?.sections || []).map((s) => s.title)).slice(0, 240));
  check("research lesson separates established findings from proposals", /established/i.test(research?.lesson || "") && /not findings|proposal/i.test(research?.lesson || ""), "separation wording missing");
  check("research lesson keeps an assessment and references section", (research?.sections || []).some((section) => /Assessment/i.test(section.title)) && (research?.sections || []).some((section) => /References/i.test(section.title)), "missing section");
  check("every level reports its structure check", LEVELS.every((level) => lessons[level].data?.meta?.structure?.ok === true), JSON.stringify(LEVELS.map((level) => [level, lessons[level].data?.meta?.structure])).slice(0, 240));

  // The SVG namespace is the only permitted URL; anything else would be an invented link.
  const allText = LEVELS.map((level) => lessons[level].data?.lesson || "").join("\n").replace(/http:\/\/www\.w3\.org\/[^"']*/g, "");
  check("no fabricated citation markers", !/doi:\s*10\./i.test(allText) && !/\bet al\./i.test(allText) && !/https?:\/\//i.test(allText), "citation-like text found");

  console.log("\nNine languages across subjects");
  const subjects = ["biology", "mathematics", "physics", "chemistry", "commerce", "programming", "humanities"];
  for (const subject of subjects) {
    const response = await call("POST", "/api/ai/concept", {
      body: { subject, topic: "photosynthesis", level: "intermediate", language: "en" },
    });
    check(`${subject} lesson builds`, response.status === 200 && words(response.data?.lesson) > 100, `${response.status}`);
  }
  for (const [language, script] of Object.entries(SCRIPTS)) {
    const response = await call("POST", "/api/ai/concept", {
      body: { subject: "biology", topic: "photosynthesis", level: "research", language },
    });
    const headings = (response.data?.sections || []).map((section) => section.title).join(" ");
    check(`${language} research headings use the target script`, response.status === 200 && (!script || script.test(headings)), headings.slice(0, 80));
  }

  console.log("\nSpeech: speed control and language coverage");
  const voices = await call("GET", "/api/ai/voices");
  const coverage = voices.data?.coverage || {};
  check("coverage is reported for all nine languages", Object.keys(coverage).length === 9, Object.keys(coverage).join(","));
  check("punjabi reports a browser fallback", coverage.pa?.browserFallback === true, JSON.stringify(coverage.pa).slice(0, 200));
  check("english has a key-free server voice", coverage.en?.keyFree === true, JSON.stringify(coverage.en).slice(0, 200));

  const normal = await call("POST", "/api/ai/tts", { body: { text: "Photosynthesis converts light energy into chemical energy.", language: "en" } });
  if (normal.status === 200) {
    check("speech returns audio", typeof normal.data?.audio === "string" && normal.data.audio.length > 1000, `audio ${normal.data?.audio?.length || 0}`);
    const slow = await call("POST", "/api/ai/tts", { body: { text: "Photosynthesis converts light energy into chemical energy.", language: "en", speed: 0.75 } });
    check("a slower speed is accepted", slow.status === 200 && /^-/.test(slow.data?.rate || ""), JSON.stringify({ status: slow.status, rate: slow.data?.rate }));
    const fast = await call("POST", "/api/ai/tts", { body: { text: "Photosynthesis converts light energy into chemical energy.", language: "en", speed: 1.3 } });
    check("a faster speed is accepted", fast.status === 200 && /^\+/.test(fast.data?.rate || ""), JSON.stringify({ status: fast.status, rate: fast.data?.rate }));
    check("slower speech is a longer clip", String(slow.data?.audio || "").length > String(fast.data?.audio || "").length, "clip lengths do not follow the speed");
  } else {
    check("missing voice is reported as a browser fallback", normal.status === 503 && normal.data?.fallback === "browser", JSON.stringify(normal.data).slice(0, 200));
  }

  console.log("\nDocument practice: regeneration and analytics");
  const text = [
    "Chapter 1: Cell Structure",
    "The cell membrane controls what enters and leaves the cell. The nucleus stores genetic material.",
    "Mitochondria release energy through respiration. Ribosomes assemble proteins.",
    "Chapter 2: Cell Division",
    "Mitosis produces two identical daughter cells. Meiosis produces four gametes with half the chromosome number.",
  ].join("\n");
  const document = await call("POST", "/api/ai/documents", { body: { title: `Levels fixture ${stamp}`, text } });
  const documentId = document.data?.document?.id;
  check("text document is indexed", document.status === 200 && Boolean(documentId), JSON.stringify(document.data).slice(0, 200));

  const chapters = await call("GET", `/api/ai/practice/chapters/${documentId}`);
  check("unstyled text is split into chapters", (chapters.data?.chapters || []).length >= 2, JSON.stringify(chapters.data).slice(0, 200));

  const paper = await call("POST", "/api/ai/practice", { body: { documentId, count: 6, difficulty: "intermediate", formats: ["mcq", "short"] } });
  check("practice paper is generated with page references", paper.status === 200 && (paper.data?.paper?.items || []).every((item) => /page \d+/.test(item.reference || "")), JSON.stringify(paper.data).slice(0, 240));

  const paperId = paper.data?.paper?.id;
  const regenerated = await call("POST", `/api/ai/practice/${paperId}/regenerate`, { body: {} });
  check("paper can be regenerated from its own settings", regenerated.status === 200 && regenerated.data?.paper?.regeneratedFrom === paperId, JSON.stringify(regenerated.data).slice(0, 200));
  check("regenerated paper differs", (regenerated.data?.paper?.items || []).map((item) => item.prompt).join("|") !== (paper.data?.paper?.items || []).map((item) => item.prompt).join("|"), "identical items");

  const attempt = await call("POST", `/api/ai/practice/${paperId}/attempt`, { body: { answers: {} } });
  check("attempt is recorded", attempt.status === 200 && typeof attempt.data?.attempt?.percentage === "number", JSON.stringify(attempt.data).slice(0, 160));
  const analytics = await call("GET", "/api/ai/practice/analytics");
  const entry = (analytics.data?.documents || []).find((row) => row.documentId === documentId);
  check("analytics count the recorded attempt", analytics.status === 200 && entry?.attempts >= 1 && typeof entry?.average === "number", JSON.stringify(analytics.data).slice(0, 240));

  console.log(failures.length ? `\n${failures.length} check(s) failed.` : "\nAll AI tutor checks passed.");
  if (failures.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
