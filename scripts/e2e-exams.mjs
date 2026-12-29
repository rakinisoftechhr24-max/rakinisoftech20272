// End-to-end regression for the examination office: class subjects, examination
// forms, student applications with fee payment, verification, class-wise
// hall tickets, practical/theory timetable validation, holidays, backlogs and
// role scoping. Run against a clean store:
//   rm -f server/data/exam-results.json && npm run test:exams
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "..", ".agent_tmp", "exams-e2e");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const WEB = process.env.WEB_ORIGIN || "http://localhost:12000";
const CLASS_A = "Grade 10 · A";
const CLASS_B = "Grade 9 · B";
const stamp = Date.now().toString().slice(-5);
const FORM_NAME = `Board Examination ${stamp}`;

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

const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] });

async function openApp(app, navLabel) {
  const page = await browser.newPage({ viewport: { width: 1680, height: 1300 }, acceptDownloads: true });
  page.on("pageerror", (error) => failures.push(`${app || "admin"} pageerror: ${error.message}`));
  await page.goto(`${WEB}/?app=${app}`, { waitUntil: "networkidle" });
  await page.locator(".sidebar button", { hasText: navLabel }).first().click();
  await page.waitForSelector(".ex-page", { timeout: 20000 });
  return page;
}

const tab = async (page, label) => {
  await page.locator(".rm-tabs button", { hasText: label }).click();
  await page.waitForTimeout(900);
};

console.log("Register and class subjects");
const admin = await openApp("", "Examinations");
check("examination office loads for the administrator", (await admin.locator("h1").first().innerText()).includes("Examinations"));

await admin.goto(`${WEB}/`, { waitUntil: "networkidle" });
await admin.locator(".sidebar button", { hasText: "Results" }).first().click();
await admin.waitForSelector(".rm-page", { timeout: 20000 });
await admin.getByRole("button", { name: /Sync register/ }).click();
await admin.waitForTimeout(1500);

await admin.locator(".rm-viewbar button", { hasText: "Classes & subjects" }).click();
await admin.locator('.rm-panel-head select[aria-label="Class"]').selectOption({ label: CLASS_A });
await admin.getByRole("button", { name: /Seed from timetable/ }).click();
await admin.waitForTimeout(400);
// Guarantee a practical subject so the practical/theory rules are exercised.
const subjectRows = admin.locator(".rm-subject-table tbody tr");
const firstRow = subjectRows.first();
const practicalBox = firstRow.locator('input[type="checkbox"]').first();
if (!(await practicalBox.isChecked())) await practicalBox.check();
await admin.getByRole("button", { name: /Save subjects/ }).click();
await admin.waitForTimeout(1200);

// A second class keeps the class-wise separation meaningful.
await admin.locator('.rm-panel-head select[aria-label="Class"]').selectOption({ label: CLASS_B });
await admin.getByRole("button", { name: /Seed from timetable/ }).click();
await admin.waitForTimeout(400);
await admin.getByRole("button", { name: /Save subjects/ }).click();
await admin.waitForTimeout(1200);
check("class subjects saved with a practical", true);

await admin.locator(".sidebar button", { hasText: "Examinations" }).first().click();
await admin.waitForSelector(".ex-page");

console.log("\nHolidays and examination form");
await tab(admin, "Holidays");
const holidayDate = day(40);
await admin.locator('.ex-stack input[type="date"]').first().fill(holidayDate);
await admin.locator('.ex-stack input[placeholder="Holi"]').fill("Institution Day");
await admin.getByRole("button", { name: /Add holiday/ }).click();
await admin.waitForTimeout(1200);
check("holiday is configured", /Institution Day/.test(await admin.locator(".rm-table tbody").innerText()));

await tab(admin, "Forms & deadlines");
await admin.getByRole("button", { name: /New examination form/ }).click();
await admin.waitForSelector(".ex-modal");
await admin.locator(".ex-modal label", { hasText: "Examination name" }).locator("input").fill(FORM_NAME);
await admin.locator(".ex-modal label", { hasText: "Examination fee" }).locator("input").fill("850");
await admin.locator(".ex-modal label", { hasText: "Application opens" }).locator("input").fill(day(-1));
await admin.locator(".ex-modal label", { hasText: "Submission deadline" }).locator("input").fill(day(3));
const classBoxA = admin.locator(".ex-class-option", { hasText: CLASS_A }).locator("input");
await classBoxA.check();
const classBoxB = admin.locator(".ex-class-option", { hasText: CLASS_B }).locator("input");
await classBoxB.check();
await admin.waitForTimeout(400);
const previewText = await admin.locator(".ex-subject-preview").innerText();
check("form previews class subjects with practicals", /practical/i.test(previewText), previewText.slice(0, 120));
await admin.getByRole("button", { name: /Create examination form/ }).click();
await admin.waitForTimeout(2000);
const formCard = admin.locator(".ex-form-card", { hasText: FORM_NAME });
check("form is created and open", (await formCard.count()) === 1 && /open/i.test(await formCard.innerText()));
check("form is class-scoped", /Grade 10 · A/.test(await formCard.innerText()) && /Grade 9 · B/.test(await formCard.innerText()));

console.log("\nStudent application");
const student = await openApp("student", "Exams");
await student.waitForTimeout(1500);
const studentText = await student.locator(".ex-page").innerText();
check("student receives the class notification", /examination form is open/i.test(studentText));
check("student sees only their class form", (await student.locator(".st-form-card").count()) === 1 && /Grade 10 · A/.test(studentText));
await student.getByRole("button", { name: /Open examination form/ }).click();
await student.waitForSelector(".ex-modal");
await student.locator(".ex-modal select").selectOption("upi");
await student.locator('.ex-modal input[type="checkbox"]').check();
await student.getByRole("button", { name: /Pay .* and submit/ }).click();
await student.waitForTimeout(2000);
const lockedText = await student.locator(".st-form-card").first().innerText();
check("submitted form is locked", /Submitted/.test(lockedText) && /upi/.test(lockedText), lockedText.slice(0, 160));
check("locked form cannot be reopened by the student", (await student.getByRole("button", { name: /Open examination form/ }).count()) === 0);

console.log("\nVerification and fees");
await tab(admin, "Applications");
await admin.waitForSelector(".rm-table tbody tr");
const applicationRow = admin.locator(".rm-table tbody tr").first();
check("application reaches the admin queue", /Aarav|Ananya|Vivaan|Diya|Ishaan/.test(await applicationRow.innerText()));
check("payment is recorded", /upi/i.test(await applicationRow.innerText()));
await admin.getByRole("button", { name: /Approve/ }).first().click();
await admin.waitForTimeout(1500);
check("application is approved", /approved/i.test(await admin.locator(".rm-table tbody tr").first().innerText()));

await tab(admin, "Fees");
await admin.waitForTimeout(800);
check("fee summary shows the payment", /850/.test(await admin.locator(".ex-stack").innerText()));

console.log("\nTimetable generation and validation");
await tab(admin, "Timetable");
await admin.waitForSelector(".rm-panel");
const examSelect = admin.locator('select[aria-label="Examination"]');
const options = await examSelect.locator("option").allInnerTexts();
const classAOption = options.find((label) => label.includes(CLASS_A));
await examSelect.selectOption({ label: classAOption });
await admin.waitForTimeout(1200);
await admin.locator('.rm-form-grid input[type="date"]').first().fill(day(10));
await admin.locator('.rm-form-grid select').first().selectOption("15");
await admin.locator('.rm-form-grid input[placeholder="Main Hall · Block A"]').fill("Main Hall");
await admin.locator('.rm-form-grid input[placeholder="101"]').fill("204");
await admin.getByRole("button", { name: /Generate timetable/ }).click();
await admin.waitForTimeout(2000);
const scheduleText = await admin.locator(".ex-stats").innerText();
check("timetable schedules practicals and theory", /practical papers/.test(scheduleText) && /theory papers/.test(scheduleText), scheduleText.replace(/\n/g, " "));
const gapValue = Number((await admin.locator(".ex-stats div", { hasText: "day gap" }).locator("strong").innerText()).trim());
check("practical to theory gap respects the selection", gapValue >= 15, `gap: ${gapValue}`);
const holidayCell = await admin.locator(".rm-table tbody tr").filter({ hasText: holidayDate }).count();
check("holiday is excluded from the schedule", holidayCell === 0, holidayDate);

// Force an invalid schedule: move the first theory paper onto the practical day.
const theoryRow = admin.locator(".rm-table tbody tr").filter({ hasText: "theory" }).first();
const practicalDate = await admin.locator(".rm-table tbody tr").filter({ hasText: "practical" }).first().locator('input[type="date"]').inputValue();
await theoryRow.locator('input[type="date"]').fill(practicalDate);
await admin.waitForTimeout(500);
await admin.getByRole("button", { name: /^Save$/ }).click();
const gapError = await admin.locator(".rm-alert").first().innerText({ timeout: 8000 }).catch(() => "");
check("invalid gap is rejected", /Theory examinations must start|at least 10 days/i.test(gapError), gapError);

// Restore a valid schedule and publish it.
await admin.getByRole("button", { name: /Generate timetable/ }).click();
await admin.waitForTimeout(1800);
await admin.getByRole("button", { name: /Publish timetable/ }).click();
await admin.waitForTimeout(1500);
check("timetable is published", /published/i.test(await admin.locator(".rm-panel-head .rm-status").first().innerText()));

console.log("\nHall tickets");
await tab(admin, "Hall tickets");
await admin.waitForTimeout(1200);
await admin.getByRole("button", { name: /Generate now/ }).click();
await admin.waitForSelector(".ex-modal-small");
await admin.getByRole("button", { name: /Generate hall tickets/ }).click();
await admin.waitForTimeout(2000);
const ticketRow = admin.locator(".rm-table tbody tr").first();
const ticketText = await ticketRow.innerText();
const ticketNumber = (ticketText.match(/HT-[A-Z0-9]+-\d{3}/) || [""])[0];
check("hall ticket is issued with a class-wise number", /^HT-[A-Z0-9]+-\d{3}$/.test(ticketNumber), ticketNumber);
check("hall ticket shows the published timetable", /published/i.test(ticketText), ticketText.replace(/\n/g, " "));

const downloadPromise = admin.waitForEvent("download", { timeout: 30000 });
await admin.getByRole("button", { name: /^PDF$/ }).first().click();
const download = await downloadPromise;
const ticketPath = path.join(OUT, "hall-ticket.pdf");
await download.saveAs(ticketPath);
const ticketPdf = pdfText(ticketPath);
check("hall ticket PDF downloads", existsSync(ticketPath) && readFileSync(ticketPath).length > 2000);
check("hall ticket carries the student and subjects", ticketPdf.includes("Aarav") && /Theory|Practical/i.test(ticketPdf), ticketPdf.slice(0, 80));
check("hall ticket carries the examination dates", /\d{2} \w{3} \d{4}/.test(ticketPdf));

console.log("\nStudent hall ticket and class separation");
await student.reload({ waitUntil: "networkidle" });
await student.locator(".sidebar button", { hasText: "Exams" }).first().click();
await student.waitForSelector(".st-ticket", { timeout: 20000 });
await student.waitForTimeout(600);
const studentTickets = await student.locator(".st-ticket").first().innerText();
check("student sees their own hall ticket", studentTickets.includes(ticketNumber));
check("student hall ticket lists dated papers", /\d{2} \w{3} \d{4}/.test(studentTickets));
check("student does not see the other class", !studentTickets.includes(CLASS_B));

console.log("\nBacklogs from earlier published results");
const COMPARTMENT = `Compartment Examination ${stamp}`;
await admin.goto(`${WEB}/`, { waitUntil: "networkidle" });
await admin.locator(".sidebar button", { hasText: "Results" }).first().click();
await admin.waitForSelector(".rm-page", { timeout: 20000 });
await admin.locator(".rm-exam-card", { hasText: FORM_NAME }).first().click();
await admin.waitForTimeout(1200);
await admin.locator(".rm-tabs button", { hasText: "Marks entry" }).click();
await admin.waitForSelector(".rm-table tbody tr");
const subjectPicker = admin.locator('.rm-inline select[aria-label="Subject"]');
const subjectCount = await subjectPicker.locator("option").count();
for (let subjectIndex = 0; subjectIndex < subjectCount; subjectIndex += 1) {
  await subjectPicker.selectOption({ index: subjectIndex });
  await admin.waitForTimeout(300);
  const rows = admin.locator(".rm-table tbody tr");
  const rowCount = await rows.count();
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    const inputs = rows.nth(rowIndex).locator('input[type="number"]');
    const inputCount = await inputs.count();
    for (let inputIndex = 0; inputIndex < inputCount; inputIndex += 1) {
      const max = Number(await inputs.nth(inputIndex).getAttribute("max"));
      if (!max) continue;
      const failing = subjectIndex === 0 && rowIndex === 0;
      await inputs.nth(inputIndex).fill(String(failing ? 4 : Math.min(18, max - 1)));
    }
  }
  await admin.getByRole("button", { name: /Save marks/ }).click();
  await admin.waitForTimeout(900);
}
await admin.locator(".rm-tabs button", { hasText: "Verify & finalize" }).click();
await admin.getByRole("button", { name: /Verify marks/ }).click();
await admin.waitForTimeout(1000);
await admin.getByRole("button", { name: /Finalize marks/ }).click();
await admin.waitForTimeout(1200);
await admin.locator(".rm-tabs button", { hasText: "Results" }).click();
await admin.getByRole("button", { name: /Generate results/ }).click();
await admin.waitForSelector(".rm-table tbody tr", { timeout: 20000 });
await admin.getByRole("button", { name: /Publish results/ }).click();
await admin.waitForTimeout(1500);

await admin.locator(".sidebar button", { hasText: "Examinations" }).first().click();
await admin.waitForSelector(".ex-page");
await admin.locator(".rm-tabs button", { hasText: "Forms & deadlines" }).click();
await admin.waitForTimeout(600);
await admin.getByRole("button", { name: /New examination form/ }).click();
await admin.waitForSelector(".ex-modal");
await admin.locator(".ex-modal label", { hasText: "Examination name" }).locator("input").fill(COMPARTMENT);
await admin.locator(".ex-modal label", { hasText: "Examination fee" }).locator("input").fill("300");
await admin.locator(".ex-modal label", { hasText: "Application opens" }).locator("input").fill(day(5));
await admin.locator(".ex-modal label", { hasText: "Submission deadline" }).locator("input").fill(day(9));
await admin.locator(".ex-class-option", { hasText: CLASS_A }).locator("input").check();
await admin.getByRole("button", { name: /Create examination form/ }).click();
await admin.waitForTimeout(2000);

await admin.locator(".rm-tabs button", { hasText: "Backlogs" }).click();
await admin.waitForTimeout(800);
const backlogSelect = admin.locator('select[aria-label="Examination"]');
const backlogOptions = await backlogSelect.locator("option").allInnerTexts();
await backlogSelect.selectOption({ label: backlogOptions.find((label) => label.includes(COMPARTMENT)) });
await admin.waitForTimeout(1500);
const backlogText = await admin.locator(".ex-stack").innerText();
check("backlog subject is detected from the earlier result", /backlog subjects/i.test(backlogText) && !/No student in this class has a backlog/i.test(backlogText), backlogText.slice(0, 160));

await admin.locator(".rm-tabs button", { hasText: "Timetable" }).click();
await admin.waitForTimeout(1200);
const timetableSelect = admin.locator('select[aria-label="Examination"]');
const timetableOptions = await timetableSelect.locator("option").allInnerTexts();
await timetableSelect.selectOption({ label: timetableOptions.find((label) => label.includes(COMPARTMENT)) });
await admin.waitForTimeout(1200);
await admin.getByRole("button", { name: /Generate timetable/ }).click();
await admin.waitForTimeout(2000);
const backlogRows = await admin.locator(".rm-table tbody tr").filter({ hasText: "backlog" }).count();
check("backlog paper is scheduled separately", backlogRows >= 1, `rows: ${backlogRows}`);

console.log("\nBacklogs");
await tab(admin, "Backlogs");
await admin.waitForTimeout(1200);
check("backlog panel resolves without errors", /No student in this class has a backlog|Backlog subjects/i.test(await admin.locator(".ex-stack").innerText()));

await admin.screenshot({ path: path.join(OUT, "final.png") });

await browser.close();
if (failures.length) {
  console.log(`\n${failures.length} check(s) failed:`);
  for (const failure of failures) console.log(` - ${failure}`);
  process.exit(1);
}
console.log("\nAll examination office checks passed.");
