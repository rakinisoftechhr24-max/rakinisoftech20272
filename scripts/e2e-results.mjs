// End-to-end regression for the result management system: register sync,
// class subjects, marks entry, verification, finalization, result generation,
// ledger (PDF + Excel), analysis, publication, and role-scoped access.
// Requires the dev servers (web on :12000) and Chromium. Run with a clean
// result store: `rm -f server/data/exam-results.json && npm run test:results`.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import * as XLSXNamespace from "xlsx";

const XLSX = XLSXNamespace.default || XLSXNamespace;

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "..", ".agent_tmp", "results-e2e");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const WEB = process.env.WEB_ORIGIN || "http://localhost:12000";
const CLASS_NAME = "Grade 10 · A";
const stamp = Date.now().toString().slice(-5);
const EXAM_NAME = `Annual Examination ${stamp}`;

const failures = [];
const check = (name, condition, detail = "") => {
  if (condition) console.log(`  ok   ${name}`);
  else {
    console.log(`  FAIL ${name} ${detail}`);
    failures.push(name);
  }
};

const pdfText = (file) => {
  if (!existsSync(file)) return "";
  try {
    return execFileSync("/usr/bin/pdftotext", [file, "-"], { encoding: "utf8" });
  } catch {
    // pdftotext is not installed everywhere; pypdf reads the same files.
    try {
      return execFileSync("python3", ["-c", [
        "import sys",
        "from pypdf import PdfReader",
        "print('\\f'.join((page.extract_text() or '') for page in PdfReader(sys.argv[1]).pages))",
      ].join("\n"), file], { encoding: "utf8" });
    } catch {
      return "";
    }
  }
};

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] });

async function openResults(app) {
  const page = await browser.newPage({ viewport: { width: 1680, height: 1300 }, acceptDownloads: true });
  page.on("pageerror", (error) => failures.push(`${app} pageerror: ${error.message}`));
  await page.goto(`${WEB}/?app=${app}`, { waitUntil: "networkidle" });
  await page.locator(".sidebar button", { hasText: "Results" }).first().click();
  await page.waitForSelector(".rm-page", { timeout: 20000 });
  return page;
}

const admin = await openResults("");
await admin.waitForSelector(".rm-viewbar");
check("admin results workspace loads", (await admin.locator("h1").first().innerText()).includes("Results"));

console.log("\nRegister and class setup");
await admin.getByRole("button", { name: /Sync register/ }).click();
await admin.waitForTimeout(1200);
await admin.locator(".rm-viewbar button", { hasText: "Classes & subjects" }).click();
await admin.waitForSelector(".rm-subject-table, .rm-panel");

// Grade 10 · A: seed subjects from the timetable and save.
await admin.locator('.rm-panel-head select[aria-label="Class"]').selectOption({ label: CLASS_NAME });
await admin.getByRole("button", { name: /Seed from timetable/ }).click();
await admin.waitForTimeout(400);
const seededRows = await admin.locator(".rm-subject-table tbody tr").count();
check("subjects seeded from the timetable", seededRows >= 2, `rows: ${seededRows}`);
await admin.getByRole("button", { name: /Save subjects/ }).click();
await admin.waitForTimeout(1200);

console.log("\nExamination, marks, verification");
await admin.locator(".rm-viewbar button", { hasText: "Examinations" }).click();
await admin.getByRole("button", { name: /New examination/ }).click();
await admin.locator(".rm-modal label", { hasText: "Examination name" }).locator("input").fill(EXAM_NAME);
await admin.locator(".rm-modal label", { hasText: "Academic year" }).locator("input").fill("2026-27");
await admin.locator(".rm-modal label", { hasText: "Examination completed on" }).locator("input").fill(new Date().toISOString().slice(0, 10));
const classBox = admin.locator(".rm-modal .rm-check", { hasText: CLASS_NAME }).locator("input");
if (!(await classBox.isChecked())) await classBox.check();
await admin.getByRole("button", { name: /Create examination/ }).click();
try {
  await admin.locator(".rm-exam-head", { hasText: EXAM_NAME }).waitFor({ timeout: 20000 });
} catch (error) {
  const modal = await admin.locator(".rm-modal").innerText().catch(() => "(modal closed)");
  console.log("  create failed, modal:", modal.replace(/\n/g, " | ").slice(0, 220));
  console.log("  content:", (await admin.locator(".content-area").innerText()).replace(/\n/g, " | ").slice(0, 500));
  await admin.screenshot({ path: path.join(OUT, "create-failure.png"), fullPage: true });
  throw error;
}
const examHeadText = await admin.locator(".rm-exam-head").innerText();
check("examination created for the class", examHeadText.includes(EXAM_NAME), examHeadText.replace(/\n/g, " | ").slice(0, 160));

console.log("\nTeacher marks entry");
const teacherEntry = await openResults("teacher");
await teacherEntry.waitForSelector(".rm-open-exam", { timeout: 20000 });
await teacherEntry.locator(".rm-open-exam-head").first().click();
await teacherEntry.waitForSelector(".rm-open-exam-body");
const teacherSubjectOptions = await teacherEntry.locator('select[aria-label="Marks subject"] option').allInnerTexts();
check("teacher marks entry lists only their subjects", teacherSubjectOptions.length === 2 && !teacherSubjectOptions.some((name) => /Science|Biology/.test(name)), teacherSubjectOptions.join(" | "));
const teacherInputs = teacherEntry.locator(".rm-open-exam-body tbody tr").first().locator('input[type="number"]');
await teacherInputs.nth(0).fill("19");
await teacherInputs.nth(1).fill("64");
await teacherEntry.getByRole("button", { name: /Save marks/ }).click();
await teacherEntry.waitForSelector(".rm-note-good", { timeout: 15000 });
check("teacher saves marks for their own subject", /saved/i.test(await teacherEntry.locator(".rm-note-good").innerText()));
await teacherEntry.close();

await admin.locator(".rm-tabs button", { hasText: "Marks entry" }).click();
await admin.waitForSelector(".rm-table tbody tr");
const adminFirstRow = admin.locator(".rm-table tbody tr").first().locator('input[type="number"]');
check("teacher-entered marks reach the admin grid", (await adminFirstRow.nth(0).inputValue()) === "19" && (await adminFirstRow.nth(1).inputValue()) === "64", `${await adminFirstRow.nth(0).inputValue()}/${await adminFirstRow.nth(1).inputValue()}`);
const subjectOptions = await admin.locator('.rm-inline select[aria-label="Subject"] option').allInnerTexts();
check("marks entry lists the class subjects", subjectOptions.length >= 2, subjectOptions.join(" | "));

const marksBySubject = [
  [22, 68, 20, 61],
  [18, 55, 12, 40],
];
for (let index = 0; index < subjectOptions.length; index += 1) {
  await admin.locator('.rm-inline select[aria-label="Subject"]').selectOption({ index });
  await admin.waitForTimeout(200);
  const rows = admin.locator(".rm-table tbody tr");
  const rowCount = await rows.count();
  for (let row = 0; row < rowCount; row += 1) {
    const values = marksBySubject[row % marksBySubject.length];
    const inputs = rows.nth(row).locator('input[type="number"]');
    await inputs.nth(0).fill(String(values[0] + index));
    await inputs.nth(1).fill(String(values[1] - index * 3));
    if ((await inputs.count()) > 2) {
      await inputs.nth(2).fill(String(values[2]));
      await inputs.nth(3).fill(String(values[3]));
    }
  }
  await admin.getByRole("button", { name: /Save marks/ }).click();
  await admin.waitForTimeout(900);
}
const saveToast = await admin.locator(".toast, .cl-toast").first().innerText().catch(() => "");
check("marks saved for every subject", /marks saved/i.test(saveToast), saveToast.slice(0, 80));

await admin.locator(".rm-tabs button", { hasText: "Verify & finalize" }).click();
await admin.waitForSelector(".rm-verify-grid");
const missing = await admin.locator(".rm-verify-card", { hasText: "Missing" }).innerText();
check("all mark entries present before verification", /0/.test(missing), missing.replace(/\n/g, " "));
await admin.getByRole("button", { name: /Verify marks/ }).click();
await admin.waitForTimeout(1200);
await admin.getByRole("button", { name: /Finalize marks/ }).click();
await admin.waitForTimeout(1500);
const statusAfterFinalize = await admin.locator(".rm-exam-head .rm-status").innerText();
check("marks finalized and locked", /finalized/i.test(statusAfterFinalize), statusAfterFinalize);

console.log("\nResult generation, ledger, analysis");
await admin.locator(".rm-tabs button", { hasText: "Results" }).click();
await admin.waitForSelector(".rm-panel");
await admin.getByRole("button", { name: /Generate results/ }).click();
await admin.waitForSelector(".rm-table tbody tr", { timeout: 20000 });
const resultRows = await admin.locator(".rm-table tbody tr").count();
check("student results generated", resultRows >= 2, `rows: ${resultRows}`);

await admin.getByRole("button", { name: /Publish results/ }).click();
await admin.waitForTimeout(1500);
check("results published", /published/i.test(await admin.locator(".rm-exam-head .rm-status").innerText()));

const [studentPdf] = await Promise.all([
  admin.waitForEvent("download"),
  admin.locator(".rm-table tbody tr").first().getByRole("button", { name: /PDF/ }).click(),
]);
const studentPath = path.join(OUT, "student-result.pdf");
await studentPdf.saveAs(studentPath);
const studentText = pdfText(studentPath);
check("student statement PDF downloads", studentText.includes("STATEMENT OF MARKS"), studentText.slice(0, 60));
check("statement carries the student and marks", /Aarav Sharma|Vivaan Mehta/.test(studentText) && /Mathematics|Algebra|Geometry|Science/.test(studentText));

const [allPdf] = await Promise.all([
  admin.waitForEvent("download"),
  admin.getByRole("button", { name: /Download all statements/ }).click(),
]);
const allPath = path.join(OUT, "class-results.pdf");
await allPdf.saveAs(allPath);
check("class-wise consolidated PDF downloads", pdfText(allPath).split("STATEMENT OF MARKS").length >= 3);

await admin.locator(".rm-tabs button", { hasText: "Marks ledger" }).click();
await admin.waitForSelector(".rm-ledger tbody tr");
const ledgerRows = await admin.locator(".rm-ledger tbody tr").count();
check("class marks ledger lists every student", ledgerRows >= 2, `rows: ${ledgerRows}`);

const [ledgerPdf] = await Promise.all([
  admin.waitForEvent("download"),
  admin.locator(".rm-panel-head").getByRole("button", { name: /^PDF$/ }).click(),
]);
const ledgerPath = path.join(OUT, "ledger.pdf");
await ledgerPdf.saveAs(ledgerPath);
const ledgerText = pdfText(ledgerPath);
check("ledger PDF contains the same students", /Aarav Sharma/.test(ledgerText) && /Marks Ledger/.test(ledgerText));

const [excel] = await Promise.all([
  admin.waitForEvent("download"),
  admin.locator(".rm-panel-head").getByRole("button", { name: /Excel/ }).click(),
]);
const excelPath = path.join(OUT, "ledger.xlsx");
await excel.saveAs(excelPath);
const sheetRows = XLSX.utils.sheet_to_json(XLSX.readFile(excelPath).Sheets["Marks Ledger"], { header: 1 });
const excelTotal = sheetRows.find((row) => row[1] === "Aarav Sharma");
check("Excel ledger exports the finalized totals", Boolean(excelTotal) && excelTotal.length > 8, JSON.stringify(excelTotal?.slice(0, 6)));

await admin.locator(".rm-tabs button", { hasText: "Analysis" }).click();
await admin.waitForSelector(".rm-stats");
const analysisText = await admin.locator(".rm-panel").innerText();
check("class analysis shows pass statistics", /Total students/.test(analysisText) && /Pass %/.test(analysisText));
check("subject-wise analysis is present", /Subject-wise performance/.test(analysisText));

const [analysisPdf] = await Promise.all([
  admin.waitForEvent("download"),
  admin.getByRole("button", { name: /Analysis PDF/ }).click(),
]);
const analysisPath = path.join(OUT, "analysis.pdf");
await analysisPdf.saveAs(analysisPath);
check("analysis PDF downloads", pdfText(analysisPath).includes("Result Analysis"));

console.log("\nAdmin: correction cycle and audit trail");
await admin.locator(".rm-tabs button", { hasText: "Corrections" }).click();
await admin.waitForSelector(".rm-form");
await admin.locator('.rm-panel select').selectOption({ index: 1 });
await admin.locator('.rm-panel input[placeholder*="marks need to change"]').fill("Internal marks keyed incorrectly for one student.");
await admin.getByRole("button", { name: /^Request$/ }).click();
await admin.waitForTimeout(1200);
const correctionRow = admin.locator(".rm-table tbody tr", { hasText: "Internal marks keyed incorrectly" });
check("correction request recorded as pending", /pending/.test(await correctionRow.innerText()));
await correctionRow.getByRole("button", { name: /Approve/ }).click();
await admin.waitForTimeout(1800);
check("approved correction reopens the examination", /verified/i.test(await admin.locator(".rm-exam-head .rm-status").innerText()));
await admin.locator(".rm-tabs button", { hasText: "Results" }).click();
await admin.waitForTimeout(800);
check("stored results are cleared until the exam is generated again", (await admin.locator(".rm-table tbody tr").count()) === 0);

await admin.locator(".rm-tabs button", { hasText: "Marks entry" }).click();
await admin.waitForSelector(".rm-table tbody tr");
const editableInputs = admin.locator('.rm-table tbody tr').first().locator('input[type="number"]');
check("marks become editable after approval", await editableInputs.first().isEnabled());
await editableInputs.first().fill("15");
await admin.getByRole("button", { name: /Save marks/ }).click();
await admin.waitForTimeout(1000);
await admin.locator(".rm-tabs button", { hasText: "Verify & finalize" }).click();
await admin.getByRole("button", { name: /Verify marks/ }).click();
await admin.waitForTimeout(1000);
await admin.getByRole("button", { name: /Finalize marks/ }).click();
await admin.waitForTimeout(1200);
await admin.locator(".rm-tabs button", { hasText: "Results" }).click();
await admin.getByRole("button", { name: /Generate results/ }).click();
await admin.waitForSelector(".rm-table tbody tr", { timeout: 20000 });
await admin.getByRole("button", { name: /Publish results/ }).click();
await admin.waitForTimeout(1200);
check("regenerated results are published again", /published/i.test(await admin.locator(".rm-exam-head .rm-status").innerText()));

await admin.locator(".rm-viewbar button", { hasText: "Audit trail" }).click();
await admin.waitForSelector(".rm-table tbody tr td", { timeout: 20000 });
await admin.waitForTimeout(1000);
const auditText = await admin.locator(".rm-panel").innerText();
check("audit trail records the correction and publication", /correction/i.test(auditText) && /publish/i.test(auditText), auditText.slice(0, 120));
await admin.screenshot({ path: path.join(OUT, "audit.png") });

await admin.locator(".rm-viewbar button", { hasText: "Examinations" }).click();
await admin.waitForSelector(".rm-exam-head");
await admin.locator(".rm-tabs button", { hasText: "Marks ledger" }).click();
await admin.waitForSelector(".rm-ledger tbody tr");
const correctedCell = await admin.locator(".rm-ledger tbody tr").first().locator("td").nth(4).innerText();
check("ledger reflects the corrected mark", correctedCell.trim() === "15", correctedCell.trim());

console.log("\nAdmin: official PDF template");
const templateFile = path.join(here, "fixtures", "result-template.pdf");
await admin.locator(".rm-viewbar button", { hasText: "Result template" }).click();
await admin.waitForSelector(".rm-canvas, .rm-canvas-empty");
await admin.locator('.rm-upload input[type="file"]').setInputFiles(templateFile);
await admin.waitForSelector("canvas.rm-canvas", { timeout: 20000 });
await admin.waitForTimeout(1200);
const canvasBox = await admin.locator("canvas.rm-canvas").boundingBox();
const placeField = async (key, x, y, options = {}) => {
  await admin.locator(".rm-panel").nth(1).locator("select").first().selectOption(key);
  if (options.size) await admin.locator(".rm-panel").nth(1).locator('label:has-text("Font size") input').fill(String(options.size));
  await admin.locator(".rm-panel").nth(1).locator('label:has-text("Align") select').selectOption(options.align || "left");
  const boldBox = admin.locator(".rm-panel").nth(1).locator('.rm-check input[type="checkbox"]');
  if (options.bold && !(await boldBox.isChecked())) await boldBox.check();
  if (!options.bold && (await boldBox.isChecked())) await boldBox.uncheck();
  await admin.locator("canvas.rm-canvas").click({
    position: {
      x: (x / 595.28) * canvasBox.width,
      y: (y / 841.89) * canvasBox.height,
    },
  });
  await admin.waitForTimeout(120);
};
await placeField("examName", 108, 141, { size: 9, bold: true });
await placeField("studentName", 122, 173, { size: 9 });
await placeField("enrollmentNo", 418, 173, { size: 9 });
await placeField("hallTicket", 130, 195, { size: 9 });
await placeField("className", 358, 195, { size: 9 });
await placeField("col.subject", 48, 289, { size: 8.5 });
await placeField("col.internal", 270, 289, { size: 8.5, align: "center" });
await placeField("col.external", 350, 289, { size: 8.5, align: "center" });
await placeField("col.total", 430, 289, { size: 8.5, align: "center" });
await placeField("col.max", 490, 289, { size: 8.5, align: "center" });
await placeField("col.result", 528, 289, { size: 8.5, align: "center" });
await placeField("total", 120, 443, { size: 9 });
await placeField("percentage", 120, 463, { size: 9 });
await placeField("grade", 320, 443, { size: 9 });
await placeField("division", 320, 463, { size: 9 });
await placeField("resultStatus", 500, 443, { size: 9 });
await placeField("issuedOn", 495, 542, { size: 8 });
const placedCount = await admin.locator(".rm-panel").nth(1).locator("tbody tr").count();
check("template fields placed on the page", placedCount >= 16, `placed: ${placedCount}`);
await admin.getByRole("button", { name: /Save template/ }).click();
await admin.waitForTimeout(1500);
check("template saved", /Active/.test(await admin.locator(".rm-panel-head .rm-status").first().innerText().catch(() => "")) || (await admin.locator(".rm-upload").innerText()).includes("result-template.pdf"));

await admin.locator(".rm-viewbar button", { hasText: "Examinations" }).click();
await admin.waitForSelector(".rm-exam-head");
await admin.locator(".rm-tabs button", { hasText: "Results" }).click();
await admin.waitForSelector(".rm-table tbody tr");
const [templatePdf] = await Promise.all([
  admin.waitForEvent("download"),
  admin.locator(".rm-table tbody tr").first().getByRole("button", { name: /PDF/ }).click(),
]);
const templatePath = path.join(OUT, "template-result.pdf");
await templatePdf.saveAs(templatePath);
const templateText = pdfText(templatePath);
check("template result keeps the official layout", /RIVERDALE ACADEMY/.test(templateText) && /STATEMENT OF MARKS/.test(templateText));
check("template result carries the student values", /Aarav Sharma|Vivaan Mehta/.test(templateText) && /RK2024008/.test(templateText), templateText.slice(0, 120));

const [templateAll] = await Promise.all([
  admin.waitForEvent("download"),
  admin.getByRole("button", { name: /Download all statements/ }).click(),
]);
const templateAllPath = path.join(OUT, "template-results-all.pdf");
await templateAll.saveAs(templateAllPath);
const templatePages = pdfText(templateAllPath).split("\f").filter((page) => page.trim()).length;
check("template produces one page per student", templatePages >= 2, `pages: ${templatePages}`);

console.log("\nTeacher scope");
const teacher = await openResults("teacher");
await teacher.waitForSelector(".rm-report-card", { timeout: 20000 });
const teacherCards = teacher.locator(".rm-report-card", { hasText: EXAM_NAME });
check("teacher sees own class and subject", (await teacherCards.count()) >= 2, `cards: ${await teacherCards.count()}`);
check("teacher does not see other subjects", !/Cell Biology|Ecology|Literature|Science/.test(await teacher.locator(".rm-page").innerText()));
const [teacherLedger] = await Promise.all([
  teacher.waitForEvent("download"),
  teacherCards.first().getByRole("button", { name: /Subject ledger/ }).click(),
]);
const teacherLedgerPath = path.join(OUT, "teacher-ledger.pdf");
await teacherLedger.saveAs(teacherLedgerPath);
check("teacher downloads a subject ledger", pdfText(teacherLedgerPath).includes("subject-scoped copy"));

console.log("\nStudent scope");
const student = await openResults("student");
await student.waitForSelector(".rm-panel", { timeout: 20000 });
const studentCards = student.locator(".rm-panel", { hasText: EXAM_NAME });
const studentTextPage = await studentCards.first().innerText();
check("student sees only their own published result", /Aarav Sharma/.test(studentTextPage) && !/Vivaan Mehta/.test(studentTextPage), studentTextPage.slice(0, 120));
const [ownPdf] = await Promise.all([
  student.waitForEvent("download"),
  studentCards.first().getByRole("button", { name: /Result PDF/ }).click(),
]);
const ownPath = path.join(OUT, "own-result.pdf");
await ownPdf.saveAs(ownPath);
check("student downloads their statement", pdfText(ownPath).includes("Aarav Sharma"));

await browser.close();
console.log(failures.length ? `\n${failures.length} check(s) failed:\n - ${failures.join("\n - ")}` : "\nAll result checks passed.");
process.exit(failures.length ? 1 : 0);
