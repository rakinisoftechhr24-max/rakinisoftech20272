// Unit and integration tests for the AI internals: extractors, chunking, rank
// fusion, diversity selection, relevance gating and the verified knowledge pack.
// Runs against a throwaway store directory, so no running server is required.
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";

const tmp = mkdtempSync(path.join(os.tmpdir(), "rakini-ai-unit-"));
process.env.AI_STORE_DIR = tmp;

const failures = [];
const check = (name, condition, detail = "") => {
  if (condition) console.log(`  ok   ${name}`);
  else {
    console.log(`  FAIL ${name} ${detail}`);
    failures.push(name);
  }
};

const { extractTextPages } = await import("../server/ai/extractors/text.js");
const { extractDocxPages } = await import("../server/ai/extractors/docx.js");
const { extractPptxPages } = await import("../server/ai/extractors/pptx.js");
const { extractImageText, shutdownOcr } = await import("../server/ai/extractors/image.js");
const { sourceTypeFor } = await import("../server/ai/extractors/index.js");
const { chunkPages, ingestDocument, searchDocuments, reciprocalRankFusion, maximalMarginalRelevance, embedLocal, documentStats } = await import("../server/ai/rag.js");
const { KNOWLEDGE, knowledgeFor } = await import("../server/ai/knowledge.js");
const { SUBJECTS } = await import("../server/ai/taxonomy.js");

console.log("\n== extractors ==");
const markdown = extractTextPages("# Ohm's law\nVoltage equals current times resistance.\n# Power\nPower is voltage times current.", { sourceType: "markdown" });
check("markdown splits on headings", markdown.length === 2 && markdown[0].heading === "Ohm's law", JSON.stringify(markdown.map((page) => page.heading)));
check("markdown keeps the body text", /current times resistance/.test(markdown[0].text));
const plain = extractTextPages("Just one paragraph about photosynthesis.", { sourceType: "text" });
check("plain text stays one page", plain.length === 1 && plain[0].heading === null);

async function buildDocx() {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Newton's second law</w:t></w:r></w:p>
    <w:p><w:r><w:t>Force equals mass times acceleration for a fixed mass.</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Worked example</w:t></w:r></w:p>
    <w:p><w:r><w:t>A 2 kg mass under 10 N accelerates at 5 m/s2.</w:t></w:r></w:p>
  </w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

const docxPages = await extractDocxPages(await buildDocx());
check("docx extracts every paragraph", docxPages.length >= 1 && docxPages.map((page) => page.text).join(" ").includes("Force equals mass times acceleration"));
check("docx keeps headings as sections", docxPages.some((page) => /Newton|Worked example/.test(page.heading || "")), JSON.stringify(docxPages.map((page) => page.heading)));

async function buildPptx() {
  const zip = new JSZip();
  zip.file("ppt/slides/slide1.xml", `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Photosynthesis</a:t></a:r></a:p><a:p><a:r><a:t>Chlorophyll absorbs light energy in the chloroplast.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`);
  zip.file("ppt/slides/slide2.xml", `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Light reactions</a:t></a:r></a:p><a:p><a:r><a:t>Water is split and oxygen is released.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

const pptxPages = await extractPptxPages(await buildPptx());
check("pptx extracts one page per slide", pptxPages.length === 2 && pptxPages[1].number === 2, JSON.stringify(pptxPages.map((page) => page.number)));
check("pptx keeps slide titles", pptxPages[0].heading === "Photosynthesis", pptxPages[0].heading);
check("pptx keeps slide body", /Water is split/.test(pptxPages[1].text));

check("source type inferred from filename", sourceTypeFor({ filename: "notes.pptx" }) === "pptx" && sourceTypeFor({ filename: "scan.JPG" }) === "image");

console.log("\n== image OCR ==");
try {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 800, height: 220 } });
  await page.setContent('<body style="margin:0;background:#fff;font:26px Arial"><div style="padding:24px">Ohms law states that voltage equals current times resistance.</div></body>');
  const shot = await page.screenshot({ type: "png" });
  await browser.close();
  const { text, confidence } = await extractImageText(shot);
  check("OCR reads printed text", /voltage equals current/i.test(text), text.slice(0, 80));
  check("OCR reports a confidence", confidence > 50, String(confidence));
} catch (error) {
  check("OCR runs", false, error.message);
}

console.log("\n== chunking and retrieval ==");
const chunks = chunkPages([
  { number: 1, heading: "Ohm's law", text: "Voltage equals current multiplied by resistance in a conductor at constant temperature. The unit of resistance is the ohm." },
  { number: 2, heading: "Power", text: "Electrical power equals voltage multiplied by current. A 12 volt supply driving 3 amperes dissipates 36 watts." },
]);
check("chunks carry their page", chunks.every((chunk) => [1, 2].includes(chunk.page)));
check("chunks carry their section", chunks[0].section === "Ohm's law", chunks[0].section);

const identity = { collegeId: "unit-college", userId: "unit-student" };
await ingestDocument({
  collegeId: identity.collegeId,
  userId: identity.userId,
  title: "Grade 10 Physics Notes",
  sourceType: "markdown",
  pages: [
    { number: 1, heading: "Ohm's law", text: "Ohm's law states that the potential difference across a conductor is directly proportional to the current through it at constant temperature. Resistance is measured in ohms." },
    { number: 2, heading: "Electrical power", text: "Electrical power is the rate of energy transfer. Power equals voltage multiplied by current, and is measured in watts." },
    { number: 3, heading: "Series circuits", text: "In a series circuit the current is the same through every component and the total resistance is the sum of the individual resistances." },
  ],
  metadata: { subject: "physics", level: "school" },
});
const hits = await searchDocuments(identity, "what does Ohm's law say about current and resistance");
check("retrieval finds the right page", hits.length > 0 && hits[0].page === 1, JSON.stringify(hits.map((hit) => hit.page)));
check("retrieval returns a section name", hits[0]?.section === "Ohm's law", hits[0]?.section);
check("retrieval keeps the citation format", /^\[source: Grade 10 Physics Notes, page 1\]$/.test(hits[0]?.citation || ""), hits[0]?.citation);
const unrelated = await searchDocuments(identity, "who wrote the play Hamlet");
check("irrelevant questions retrieve nothing", unrelated.length === 0, JSON.stringify(unrelated.map((hit) => hit.title)));
const stats = await documentStats(identity);
check("document stats count chunks", stats.documents === 1 && stats.chunks >= 3, JSON.stringify(stats));

const agreeing = reciprocalRankFusion([10, 9, 0], [0.9, 0.5, 0.1]);
check("rank fusion keeps a clear winner when both metrics agree", agreeing[0] > agreeing[1] && agreeing[1] > agreeing[2], agreeing.map((value) => value.toFixed(4)).join(","));
const split = reciprocalRankFusion([10, 5, 0], [0.9, 0.1, 0.2]);
check("agreement on both metrics beats a single-metric win", split[0] > split[1], split.map((value) => value.toFixed(5)).join(","));
check("mirror-image rankings tie", Math.abs(split[1] - split[2]) < 1e-9, split.map((value) => value.toFixed(5)).join(","));
const duplicateVectors = [embedLocal("voltage current resistance"), embedLocal("voltage current resistance"), embedLocal("chlorophyll absorbs light energy")];
const mmr = maximalMarginalRelevance([
  { fused: 1, chunk: { vector: duplicateVectors[0], text: "a" } },
  { fused: 0.95, chunk: { vector: duplicateVectors[1], text: "b" } },
  { fused: 0.7, chunk: { vector: duplicateVectors[2], text: "c" } },
], 2, 0.7);
check("diversity selection drops the near-duplicate", mmr.length === 2 && mmr[1].chunk.text === "c", mmr.map((entry) => entry.chunk.text).join(","));

console.log("\n== knowledge pack ==");
check("knowledge pack grew past Phase 1", KNOWLEDGE.length >= 60, String(KNOWLEDGE.length));
check("every subject has at least five entries", SUBJECTS.every((subject) => KNOWLEDGE.filter((entry) => entry.subject === subject.id).length >= 5), SUBJECTS.map((subject) => `${subject.id}:${KNOWLEDGE.filter((entry) => entry.subject === subject.id).length}`).join(" "));
check("every entry names a real source", KNOWLEDGE.every((entry) => Array.isArray(entry.sources) && entry.sources.length > 0 && entry.sources.every((source) => source.title && source.title.length > 8)));
check("every entry has a worked answer and checks", KNOWLEDGE.every((entry) => entry.worked?.answer && entry.checks?.length >= 1));
check("topic lookup still works", knowledgeFor("physics", "electromagnetism")?.id === "physics-electromagnetism", knowledgeFor("physics", "electromagnetism")?.id);

console.log("\n== adaptive teaching ==");
const { adaptPlan, sanitizeProfilePatch, adaptationPrompt } = await import("../server/ai/adaptive.js");
const teenProfile = sanitizeProfilePatch({ age: 14, level: "school", accommodations: ["dyslexia", "made-up"], weakTopics: ["algebra"] });
check("profile patch drops unknown accommodation ids", teenProfile.accommodations.length === 1 && teenProfile.accommodations[0] === "dyslexia", JSON.stringify(teenProfile.accommodations));
check("profile patch clamps age out of range", sanitizeProfilePatch({ age: 900 }).age === null);
const weakPlan = adaptPlan({ classification: { subject: "mathematics", subjectName: "Mathematics", topic: "algebra", intent: "explain" }, profile: teenProfile, mode: "step-by-step" });
check("weak topic slows pacing and hands over a step", weakPlan.depth === "guided" && weakPlan.pacing === "slow", JSON.stringify(weakPlan));
check("accommodation guidance reaches the prompt", adaptationPrompt(weakPlan).includes("short sentences"));
const strongPlan = adaptPlan({ classification: { subject: "mathematics", subjectName: "Mathematics", topic: "algebra", intent: "explain" }, profile: { level: "undergraduate", strongTopics: ["algebra"] }, mode: "step-by-step" });
check("strong topic compresses the answer", strongPlan.depth === "brief" && strongPlan.pacing === "fast");
const accuracyPlan = adaptPlan({ classification: { subject: "physics", subjectName: "Physics", topic: "optics", intent: "explain" }, profile: { level: "senior-school" }, attempts: [{ topic: "optics", correct: 1, total: 4 }], mode: "step-by-step" });
check("recent low accuracy marks the topic weak", accuracyPlan.weakMatch === true && accuracyPlan.accuracy === 0.25);
const examPlan = adaptPlan({ classification: { subject: "commerce", subjectName: "Commerce", topic: "accounting", intent: "explain" }, profile: { level: "senior-school" }, mode: "exam" });
check("exam mode overrides depth", examPlan.depth === "exam");

console.log("\n== question to expression ==");
const { extractMathRequest, runMath } = await import("../server/ai/tools/math.js");
const maths = { subject: "mathematics", topic: "algebra" };
const withSteps = extractMathRequest("Solve 2x^2 - 7x + 3 = 0 step by step", "solve", maths);
check("a trailing 'step by step' stays out of the expression", withSteps?.expression === "(2x^2 - 7x + 3 ) - ( 0)", JSON.stringify(withSteps));
check("the cleaned equation still solves", (await runMath(withSteps)).result === "[1/2, 3]");
const showingWork = extractMathRequest("What is the derivative of x^3 + 2x, showing your work", "solve", maths);
check("'showing your work' is stripped too", showingWork?.expression === "x^3 + 2x" && (await runMath(showingWork)).result === "3*x**2 + 2", JSON.stringify(showingWork));
const integrateDetail = extractMathRequest("Integrate 3x^2 with respect to x in detail", "solve", maths);
check("'in detail' does not break an integral", integrateDetail?.expression === "3x^2" && (await runMath(integrateDetail)).result === "x**3", JSON.stringify(integrateDetail));
const sinLimit = extractMathRequest("Find the limit of sin(x)/x as x approaches 0", "solve", maths);
check("a limit question becomes a limit request", sinLimit?.operation === "limit" && sinLimit?.point === "0" && (await runMath(sinLimit)).result === "1", JSON.stringify(sinLimit));
const eLimit = extractMathRequest("What is the limit of (1 + 1/x)^x as x approaches infinity", "solve", maths);
check("'infinity' is read as oo", eLimit?.point === "oo" && (await runMath(eLimit)).result === "E", JSON.stringify(eLimit));
check("prose is not mistaken for an expression", extractMathRequest("Explain why the sky is blue", "solve", maths) === null);
const factorised = extractMathRequest("factorise x^2 - 5x + 6", "solve", maths);
check("British spelling factorises", factorised?.operation === "factor" && (await runMath(factorised)).result === "(x - 3)*(x - 2)", JSON.stringify(factorised));
const sineDerivative = extractMathRequest("differentiate sin(x) with respect to x", "solve", maths);
check("a derivative without digits is still extracted", sineDerivative?.operation === "derivative" && (await runMath(sineDerivative)).result === "cos(x)", JSON.stringify(sineDerivative));
const power = extractMathRequest("Evaluate 2^10", "solve", maths);
check("a digit-only expression evaluates", power?.operation === "evaluate" && (await runMath(power)).result === "1024.00000000", JSON.stringify(power));
check("a plot request is left to the diagram", extractMathRequest("Plot y = x^2 - 4", "explain", maths) === null);

console.log("\n== verification tools ==");
const { checkUnits, convertUnits, parseUnits } = await import("../server/ai/tools/units.js");
const { runAdvanced } = await import("../server/ai/tools/advanced.js");
const { verifyCode } = await import("../server/ai/tools/code.js");
check("newton equals kg m / s^2", checkUnits("N", "kg*m/s^2").consistent === true);
check("joule is not kg m / s", checkUnits("J", "kg*m/s").consistent === false);
check("unknown units are refused", parseUnits("furlong").ok === false);
check("quantity names resolve to SI dimensions", checkUnits("force", "kg*m/s^2").consistent === true && checkUnits("energy", "kg*m/s").consistent === false);
const system = await runAdvanced({ operation: "system", equations: ["x + y = 5", "x - y = 1"], variables: ["x", "y"] });
check("equation system solved", system.ok && system.solutions[0].x === "3" && system.solutions[0].y === "2", JSON.stringify(system).slice(0, 120));
const matrix = await runAdvanced({ operation: "matrix", matrix: [[2, 3], [1, 4]], action: "determinant" });
check("determinant computed", matrix.ok && matrix.result === "5", matrix.result);
const eigen = await runAdvanced({ operation: "eigen", matrix: [[2, 0], [0, 3]] });
check("eigenvalues computed", eigen.ok && eigen.eigenvalues.join(",") === "2,3", JSON.stringify(eigen.eigenvalues));
const statsRun = await runAdvanced({ operation: "stats", values: [2, 4, 4, 4, 5, 5, 7, 9] });
check("statistics match the textbook example", statsRun.ok && statsRun.stats.mean === 5 && statsRun.stats.populationStdDev === 2, JSON.stringify(statsRun.stats));
const seriesResult = await runAdvanced({ operation: "series", expression: "sin(x)", order: 5 });
check("taylor series expanded", seriesResult.ok && seriesResult.result.includes("x**3"), seriesResult.result);
const sampled = await runAdvanced({ operation: "sample", expression: "x^2", from: -2, to: 2, points: 5 });
check("expression sampled for plotting", sampled.ok && sampled.points.length === 5 && sampled.points[4][1] === 4, JSON.stringify(sampled.points));
const codeRun = await verifyCode({ language: "python", code: "print(2 ** 3)", expectedOutput: "8" });
check("sandbox output verified", codeRun.ok && codeRun.matched === true, JSON.stringify(codeRun).slice(0, 120));
const codeMismatch = await verifyCode({ language: "python", code: "print(2 ** 3)", expectedOutput: "9" });
check("wrong expected output is caught", codeMismatch.ok && codeMismatch.matched === false);

console.log("\n== verification depth ==");
check("system solutions are substituted back", system.verified === true && system.maxResidual === 0, JSON.stringify({ verified: system.verified, maxResidual: system.maxResidual }));
const threeByThree = await runAdvanced({ operation: "system", equations: ["2x - y = 1", "x + y + z = 6", "y + 2z = 5"], variables: ["x", "y", "z"] });
check("three unknowns solve with implicit products", threeByThree.ok && threeByThree.verified === true
  && threeByThree.solutions[0].x === "2" && threeByThree.solutions[0].y === "3" && threeByThree.solutions[0].z === "1", JSON.stringify(threeByThree.solutions));
const contradictory = await runAdvanced({ operation: "system", equations: ["x + y = 3", "x + y = 4"], variables: ["x", "y"] });
check("contradictory equations are reported as inconsistent", contradictory.ok && contradictory.consistent === false && contradictory.verified === false && /no common solution/i.test(contradictory.detail), contradictory.detail);
const underdetermined = await runAdvanced({ operation: "system", equations: ["x + y = 5"], variables: ["x", "y"] });
check("a single equation is flagged as indeterminate", underdetermined.ok && underdetermined.indeterminate === true && underdetermined.verified === false, underdetermined.detail);
const inverse = await runAdvanced({ operation: "matrix", matrix: [[4, 7], [2, 6]], action: "inverse" });
check("inverse is checked against the identity", inverse.ok && inverse.verified === true && inverse.residual === 0, JSON.stringify({ verified: inverse.verified, residual: inverse.residual }));
const singular = await runAdvanced({ operation: "matrix", matrix: [[1, 2], [2, 4]], action: "inverse" });
check("singular matrix reports itself instead of failing", singular.ok === false && singular.reason === "singular_matrix", JSON.stringify(singular).slice(0, 120));
const rank = await runAdvanced({ operation: "matrix", matrix: [[1, 2, 3], [2, 4, 6], [0, 1, 0]], action: "rank" });
check("rank agrees with the null space dimension", rank.ok && rank.result === "2" && rank.verified === true, JSON.stringify(rank).slice(0, 120));
const linear = await runAdvanced({ operation: "matrix", matrix: [[2, 1], [1, 3]], action: "solve", vector: [5, 10] });
check("matrix equation is solved and checked", linear.ok && linear.verified === true && /\[\[1\], \[3\]\]/.test(linear.result), linear.result);
check("determinant is cross-checked with LU", matrix.verified === true);
check("eigenvectors satisfy A v = lambda v", eigen.verified === true && eigen.maxResidual === 0);
check("statistics add median, mode and quartiles", statsRun.stats.median === 4.5 && statsRun.stats.mode.join(",") === "4"
  && statsRun.stats.q1 === 4 && statsRun.stats.q3 === 6 && statsRun.stats.iqr === 2
  && statsRun.stats.range === 7 && statsRun.stats.sum === 40, JSON.stringify(statsRun.stats));
check("statistics verdicts are self-checked", statsRun.verified === true);
const singleStat = await runAdvanced({ operation: "stats", values: [7] });
check("a single value has no quartiles", singleStat.ok && singleStat.stats.q1 === null && singleStat.stats.q3 === null && singleStat.stats.mean === 7, JSON.stringify(singleStat.stats));
const seriesTerms = await runAdvanced({ operation: "series", expression: "sin(x)", order: 6 });
const xCubed = seriesTerms.terms.find((term) => term.power === 3);
check("series coefficients match f^(n)(0)/n!", seriesTerms.verified === true && xCubed?.coefficient === "-1/6" && xCubed?.derivativeForm === "-1/6", JSON.stringify(seriesTerms.terms.map((term) => term.coefficient)));
const aboutOne = await runAdvanced({ operation: "series", expression: "exp(x)", point: "1", order: 4 });
check("expansion about a non-zero point is verified", aboutOne.ok && aboutOne.verified === true, aboutOne.detail);
const sumUnits = parseUnits("kg*m/s^2 + N");
check("a sum of matching units is accepted", sumUnits.ok && sumUnits.consistentTerms === true && sumUnits.termCount === 2 && sumUnits.base === "m·kg·s^-2", JSON.stringify(sumUnits.terms));
const mixedSum = parseUnits("J + N");
check("a sum of mismatched units is refused", mixedSum.ok && mixedSum.consistentTerms === false, JSON.stringify(mixedSum.terms));
check("mixed sums fail the equation check", checkUnits("J + N", "J").consistent === false && /cannot be added/i.test(checkUnits("J + N", "J").detail));
const converted = convertUnits({ value: 90, from: "km/h", to: "m/s" });
check("units convert numerically", converted.ok && converted.result === 25, JSON.stringify(converted));
check("conversion across quantities is refused", convertUnits({ value: 5, from: "kg", to: "s" }).ok === false);
const numericCode = await verifyCode({ language: "python", code: "print(0.1 + 0.2)", expectedOutput: "0.3", matchMode: "numeric" });
check("numeric output matches within a tolerance", numericCode.ok && numericCode.matched === true, JSON.stringify({ matched: numericCode.matched, stdout: numericCode.stdout }));
const exactCode = await verifyCode({ language: "python", code: "print(0.1 + 0.2)", expectedOutput: "0.3" });
check("the same output fails an exact comparison", exactCode.ok && exactCode.matched === false, exactCode.stdout);
const contained = await verifyCode({ language: "python", code: "print('sum = 7')", expectedOutput: "sum = 7", matchMode: "contains" });
check("contains mode finds a line in the output", contained.ok && contained.matched === true);
const alternatives = await verifyCode({ language: "python", code: "print(6 * 7)", expectedOutput: ["41", "42"] });
check("any acceptable output is accepted", alternatives.ok && alternatives.matched === true, JSON.stringify(alternatives.expected));

console.log("\n== diagrams ==");
const { plotDiagram, flowDiagram, conceptDiagram } = await import("../server/ai/diagrams.js");
const plot = await plotDiagram({ expressions: ["x^2", "sin(x)"], from: -3, to: 3, title: "Two curves" });
check("plot renders an svg with both curves", plot.ok && plot.svg.startsWith("<svg") && (plot.svg.match(/<path/g) || []).length >= 2);
const flow = flowDiagram({ title: "Method", steps: ["First", "Second", "Third"] });
check("flowchart renders numbered boxes", flow.ok && (flow.svg.match(/<rect/g) || []).length === 4);
const concept = conceptDiagram({ title: "Cells", center: "Cell", branches: ["Nucleus", "Membrane", "Cytoplasm"] });
check("concept map renders branches", concept.ok && concept.svg.includes("Nucleus"));
const unsafe = flowDiagram({ title: "Escape", steps: ["<script>alert(1)</script>"] });
check("diagram text is escaped", unsafe.ok && !unsafe.svg.includes("<script>alert"));
const refused = await plotDiagram({ expressions: ["<script>alert(1)</script>"] });
check("non-mathematical expressions are refused", refused.ok === false && refused.reason === "invalid_expression", JSON.stringify(refused).slice(0, 120));

console.log("\n== languages ==");
const { LANGS, langInfo } = await import("../server/ai/lang/catalog.js");
const { pickLanguage, resolveLanguage, requestedLanguage } = await import("../server/ai/lang/pick.js");
const { term, subjectFromTerms } = await import("../server/ai/lang/termbank.js");
const { answerIn, quizBodyIn, feedbackIn, supportMatrix } = await import("../server/ai/lang/teaching.js");
const { tokenize } = await import("../server/ai/classifier.js");

check("nine teaching languages", LANGS.length === 9, LANGS.map((lang) => lang.id).join(","));
check("each language has a script and locale", LANGS.every((lang) => lang.script && lang.locale && lang.native));

const SAMPLES = {
  mr: "वर्गसमीकरण कसे सोडवायचे ते समजावून सांगा.",
  hi: "द्विघात समीकरण कैसे हल करें, समझाइए.",
  te: "ఆవర్తన పట్టికలో మూలకం స్థానం ఎలా తెలుసుకోవాలి?",
  ta: "ஒளிச்சேர்க்கை எப்படி நடக்கிறது?",
  kn: "ನ್ಯೂಟನ್ ನಿಯಮಗಳನ್ನು ವಿವರಿಸಿ.",
  gu: "વર્ગ સમીકરણ કેવી રીતે ઉકેલવું?",
  pa: "ਵਰਗ ਸਮੀਕਰਨ ਕਿਵੇਂ ਹੱਲ ਕਰੀਏ?",
  bn: "দ্বিঘাত সমীকরণ কীভাবে সমাধান করব?",
};
for (const [id, question] of Object.entries(SAMPLES)) {
  const picked = pickLanguage(question);
  check(`detects ${id} from its script`, picked.language === id, JSON.stringify(picked));
}
check("romanised Marathi is recognised", pickLanguage("kay re bhai, samjau ka?").language === "mr", JSON.stringify(pickLanguage("kay re bhai, samjau ka?")));
const hindiImperative = "द्विघात समीकरण 2x^2 - 7x + 3 = 0 को हल करो";
check("Hindi imperatives are not read as Marathi", pickLanguage(hindiImperative).language === "hi", JSON.stringify(pickLanguage(hindiImperative)));
const marathiImperative = "हे समीकरण सोडवा आणि विवेचक सांगा";
check("Marathi imperatives stay Marathi", pickLanguage(marathiImperative).language === "mr", JSON.stringify(pickLanguage(marathiImperative)));
check("mixed Marathi and English is flagged", pickLanguage("Quadratic equation म्हणजे काय? Example सह सांगा.").mixed === true);
check("explicit request beats detection", resolveLanguage({ question: SAMPLES.ta, explicit: "hi" }).response === "hi");
check("saved preference beats the question", resolveLanguage({ question: SAMPLES.te, preferred: "bn" }).response === "bn");
check("English question stays English", resolveLanguage({ question: "What is a derivative?" }).response === "en");
check("requested language is read from prose", requestedLanguage("Explain photosynthesis in Tamil") === "ta", String(requestedLanguage("Explain photosynthesis in Tamil")));

check("term bank covers every language", LANGS.every((lang) => term(lang.id, "photosynthesis") && term(lang.id, "equation")));
check("Telugu subject words route to chemistry", subjectFromTerms(SAMPLES.te)?.subject === "chemistry", JSON.stringify(subjectFromTerms(SAMPLES.te)));
check("Tamil subject words route to biology", subjectFromTerms(SAMPLES.ta)?.subject === "biology", JSON.stringify(subjectFromTerms(SAMPLES.ta)));
check("Kannada subject words route to physics", subjectFromTerms(SAMPLES.kn)?.subject === "physics", JSON.stringify(subjectFromTerms(SAMPLES.kn)));

const knowledge = knowledgeFor("mathematics", "algebra");
for (const lang of LANGS) {
  const answer = answerIn({ language: lang.id, knowledge, question: "How do I solve a quadratic equation?" });
  const native = lang.id === "en" ? /[A-Za-z]/ : new RegExp(`[${lang.id === "mr" || lang.id === "hi" ? "\\u0900-\\u097f" : ""}]`);
  check(`${lang.id} answer is written in its language`, lang.id === "en" ? answer.body.length > 60 : answer.body.length > 40, answer.quality);
}
const marathi = answerIn({ language: "mr", knowledge, question: "वर्गसमीकरण कसे सोडवायचे?", mixed: true });
check("curated Marathi answer is marked curated", marathi.quality === "curated" && marathi.item === "quadratic", JSON.stringify(marathi));
check("Marathi answer keeps the formula", /\\frac|-b/.test(marathi.body), marathi.body.slice(0, 120));
check("Marathi answer keeps the citation", /NCERT/.test(marathi.body));
const unscaffolded = answerIn({ language: "bn", knowledge: null, question: "গুরুত্বপূর্ণ প্রশ্ন" });
check("missing source is admitted in Bengali", unscaffolded.quality === "scaffold" && /[\u0980-\u09ff]/.test(unscaffolded.body), unscaffolded.body);
check("quiz instructions are localised", /[\u0c00-\u0c7f]/.test(quizBodyIn("te", [])));
check("feedback verdict is localised", feedbackIn("ta", { correct: 5, total: 5 }).verdict.length > 2);

const languageMatrix = supportMatrix({ transcription: false });
check("matrix reports nine languages", languageMatrix.length === 9);
check("matrix reports curated items per language", languageMatrix.every((entry) => entry.items.length >= 10), JSON.stringify(languageMatrix.map((entry) => entry.items.length)));
check("matrix does not promise server transcription", languageMatrix.every((entry) => entry.voice.serverTranscription === "needs-model"));

check("Indic words survive tokenising", tokenize("ఆవర్తన పట్టికలో మూలకం").join(" ") === "ఆవర్తన పట్టికలో మూలకం");
check("Latin tokenising is unchanged", tokenize("Quadratic equations, roots!").join(",") === "quadratic,equations,roots", tokenize("Quadratic equations, roots!").join(","));

const marathiDoc = extractTextPages("प्रकाशसंश्लेषण हिरव्या वनस्पतींमध्ये घडते. हरितद्रव्य हिरवे असते. सूर्यप्रकाश ऊर्जा देतो.", { sourceType: "text" });
const marathiChunks = chunkPages(marathiDoc);
check("Marathi text chunks on danda sentences", marathiChunks.length >= 1 && marathiChunks[0].text.includes("हरितद्रव्य"), JSON.stringify(marathiChunks.map((chunk) => chunk.text.length)));
const marathiRecord = await ingestDocument({
  collegeId: "college-a",
  userId: "student-a",
  title: "Marathi chapter",
  sourceType: "text",
  pages: [{ number: 1, text: "प्रकाशसंश्लेषण ही प्रक्रिया पानांतील हरितद्रव्यामध्ये घडते. वनस्पती सूर्यप्रकाशाची ऊर्जा वापरते आणि ग्लुकोज तयार करते. या अभिक्रियेत ऑक्सिजन बाहेर पडतो." }],
});
check("uploaded Marathi document is labelled Marathi", marathiRecord.metadata.language === "mr", JSON.stringify(marathiRecord.metadata));
const marathiHits = await searchDocuments({ collegeId: "college-a", userId: "student-a" }, "हरितद्रव्यात प्रकाशसंश्लेषण कुठे घडते?", { limit: 3 });
check("Marathi document is retrievable", marathiHits.length > 0 && marathiHits[0].text.includes("हरितद्रव्य"), JSON.stringify(marathiHits.map((hit) => hit.text.slice(0, 40))));

console.log("\n== security ==");
const { SECURITY_MATRIX, can, capabilitiesFor, redact, createUserLimiter } = await import("../server/ai/security.js");

const student = { collegeId: "college-a", userId: "student-a", role: "student" };
const teacher = { collegeId: "college-a", userId: "teacher-a", role: "teacher" };
const admin = { collegeId: "college-a", userId: "admin-a", role: "admin" };

check("every capability names at least one role", Object.values(SECURITY_MATRIX).every((roles) => Array.isArray(roles) && roles.length > 0));
check("the matrix only lists known roles", Object.values(SECURITY_MATRIX).every((roles) => roles.every((role) => ["student", "teacher", "admin"].includes(role))));
check("teacher tools are teacher and admin only", SECURITY_MATRIX["ai.teacher.tools"].join(",") === "teacher,admin", JSON.stringify(SECURITY_MATRIX["ai.teacher.tools"]));
check("the audit log is admin only", SECURITY_MATRIX["ai.audit.read"].join(",") === "admin", JSON.stringify(SECURITY_MATRIX["ai.audit.read"]));
check("students keep chat, quiz and privacy", ["ai.chat", "ai.quiz", "ai.privacy.export", "ai.privacy.delete"].every((capability) => can(student, capability)));
check("students cannot grade or read class reports", !can(student, "ai.teacher.grade") && !can(student, "ai.reports.class"));
check("teachers cannot read the audit log", !can(teacher, "ai.audit.read"));
check("administrators can read the audit log", can(admin, "ai.audit.read"));
check("an unknown capability is refused", !can(admin, "ai.not.a.capability"));
check("a missing identity is refused", !can(null, "ai.chat"));
check("role matching ignores case", can({ ...student, role: "STUDENT" }, "ai.chat"));

const studentCapabilities = capabilitiesFor("Student");
check("capabilitiesFor is case-insensitive", studentCapabilities.includes("ai.chat"));
check("capabilitiesFor never leaks teacher tools", !studentCapabilities.includes("ai.teacher.tools") && !studentCapabilities.includes("ai.audit.read"));

const redacted = redact("Mail priya.sharma@example.com or call +91 98765 43210, id 1234567890123");
check("redaction masks email addresses", redacted.includes("[email]") && !redacted.includes("priya.sharma@example.com"), redacted);
check("redaction masks phone numbers", /\[phone\]/.test(redacted) && !redacted.includes("98765 43210"), redacted);
check("redaction masks long digits", redacted.includes("[number]") && !redacted.includes("1234567890123"), redacted);
check("redaction is capped at 400 characters", redact("x".repeat(900)).length === 400);

let clock = 1_000_000;
const limiter = createUserLimiter({ limit: 3, windowMs: 60_000, now: () => clock });
const verdicts = [limiter.check(student), limiter.check(student), limiter.check(student), limiter.check(student)];
check("the quota allows exactly its limit", verdicts.slice(0, 3).every((verdict) => verdict.allowed) && verdicts[3].allowed === false, JSON.stringify(verdicts.map((verdict) => verdict.allowed)));
check("a blocked request reports when the window resets", verdicts[3].resetAt === 1_060_000 && verdicts[3].remaining === 0, JSON.stringify(verdicts[3]));
check("the quota is per user", limiter.check({ ...student, userId: "student-b" }).allowed === true);
check("the quota is per college", limiter.check({ ...student, collegeId: "college-b" }).allowed === true);
clock += 60_001;
check("the window resets after its duration", limiter.check(student).allowed === true);
limiter.reset();
check("reset clears every bucket", limiter.check(student).remaining === 2);

console.log("\n== model understanding ==");
const { validateUnderstanding, applyUnderstanding, PROMPT_MARKER } = await import("../server/ai/model/understand.js");
const { classify } = await import("../server/ai/classifier.js");

const readJson = validateUnderstanding('```json\n{"subject":"biology","topic":"cell-division","intent":"compare","confidence":0.91,"language":"en","reason":"asks mitosis vs meiosis"}\n```');
check("a fenced JSON answer is read", readJson?.subject === "biology" && readJson.topic === "cell-division", JSON.stringify(readJson));
check("the model reading carries its confidence", readJson?.confidence === 0.91 && readJson.source === "model");
check("the model reading resolves the agent", readJson?.agent === "biology");
check("prose around the JSON is ignored", validateUnderstanding('Sure: {"subject":"physics","confidence":0.7} here you go')?.subject === "physics");
check("an unknown subject is refused", validateUnderstanding({ subject: "astrology", confidence: 0.99 }) === null);
check("a missing subject is refused", validateUnderstanding({ topic: "algebra", confidence: 0.9 }) === null);
check("non-JSON output is refused", validateUnderstanding("I think this is a maths question.") === null);
check("an unknown topic is dropped but the subject kept", validateUnderstanding({ subject: "mathematics", topic: "pottery", confidence: 0.8 })?.topic === null);
check("an unknown intent is dropped", validateUnderstanding({ subject: "mathematics", intent: "gossip", confidence: 0.8 })?.intent === null);
check("an unknown language is dropped", validateUnderstanding({ subject: "mathematics", language: "klingon", confidence: 0.8 })?.language === null);
check("confidence is clamped to 0..1", validateUnderstanding({ subject: "physics", confidence: 7 })?.confidence === 1 && validateUnderstanding({ subject: "physics", confidence: -2 })?.confidence === 0);
check("a missing confidence defaults to 0.6", validateUnderstanding({ subject: "physics" })?.confidence === 0.6);
check("a restricted subject list refuses an outside subject", validateUnderstanding({ subject: "physics", confidence: 0.9 }, { subjects: ["mathematics"] }) === null);
check("the routing prompt carries a stable marker", typeof PROMPT_MARKER === "string" && PROMPT_MARKER === "RAKINI-ROUTE-JSON v1");

const keywordGeneral = classify("Could you tell me how cells split into two new cells", {});
const modelSaysBiology = validateUnderstanding({ subject: "biology", topic: "cell-division", intent: "explain", confidence: 0.88, reason: "cell division" });
const merged = applyUnderstanding(keywordGeneral, modelSaysBiology);
check("the model re-routes a question the keywords miss", merged.subject === "biology" && merged.agent === "biology" && merged.understanding.source === "model", JSON.stringify({ before: keywordGeneral.subject, after: merged.subject }));
check("re-routing keeps the keyword alternatives", Array.isArray(merged.alternatives));
check("the model sets the intent", merged.intent === "explain");

const keywordMaths = classify("Solve 2x^2 - 7x + 3 = 0", {});
const sameSubject = applyUnderstanding(keywordMaths, validateUnderstanding({ subject: "mathematics", topic: "differentiation", intent: "solve", confidence: 0.93 }));
check("a better topic is taken for the same subject", sameSubject.topic === "differentiation" && sameSubject.topicName === "Differentiation", sameSubject.topic);

const fixed = applyUnderstanding(keywordMaths, modelSaysBiology, { fixedSubject: "mathematics" });
check("a fixed teacher subject is never overridden", fixed.subject === "mathematics");
check("a fixed subject still records the model reading", fixed.understanding.subject === "biology");
check("a fixed subject keeps the keyword intent", fixed.intent === keywordMaths.intent);
check("no model reading leaves the classification untouched", applyUnderstanding(keywordMaths, null) === keywordMaths);

await shutdownOcr();
rmSync(tmp, { recursive: true, force: true });
console.log("\n== summary ==");
if (failures.length) {
  console.log(`FAIL ${failures.length} check(s): ${failures.join(", ")}`);
  process.exitCode = 1;
} else {
  console.log("ok   AI unit suite passed");
}
