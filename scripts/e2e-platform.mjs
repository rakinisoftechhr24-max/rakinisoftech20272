// End-to-end regression for the Code Lab platform: personal projects for both
// roles, review workflow, shared assignments, PDF export, and handwriting.
// Requires the dev servers (web on :12000, API on :8787) and Chromium.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));
const handwritingSample = path.join(here, "fixtures", "handwriting-sample.png");

const WEB = process.env.WEB_ORIGIN || "http://localhost:12000";
const stamp = Date.now().toString().slice(-5);
const projectTitle = `Capstone Demo ${stamp}`;
const sharedTitle = `Sorting Demo ${stamp}`;

const failures = [];
const check = (name, condition, detail = "") => {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    console.log(`  FAIL ${name} ${detail}`);
    failures.push(name);
  }
};

const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });

async function openCodeLab(app) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1300 }, acceptDownloads: true });
  page.on("pageerror", (error) => failures.push(`${app} pageerror: ${error.message}`));
  await page.goto(`${WEB}/?app=${app}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Code Lab/ }).click();
  await page.waitForSelector(".monaco-editor");
  return page;
}

console.log("Student: own project, run, autosave, PDF, submit");
const student = await openCodeLab("student");
await student.getByRole("button", { name: /My projects/ }).click();
await student.getByRole("button", { name: /^New$/ }).click();
await student.locator(".cl-project-form input").first().fill(projectTitle);
await student.locator(".cl-project-form textarea").fill("Independent capstone project.");
await student.locator(".cl-project-form select").selectOption("python");
await student.getByRole("button", { name: /Create and open/ }).click();
await student.waitForSelector(".cl-project-banner");
check("student project opens in the compiler", (await student.locator(".cl-project-banner").innerText()).includes(projectTitle));

await student.locator(".monaco-editor").first().click();
await student.keyboard.press("ControlOrMeta+a");
await student.keyboard.press("Delete");
await student.keyboard.insertText('total = sum(range(1, 11))\nprint("Total:", total)\nprint("Average:", total / 10)\n');
await student.getByRole("button", { name: /^Run/ }).click();
await student.waitForSelector(".cl-run-summary");
const runText = await student.locator(".cl-console-body").innerText();
check("student code runs", runText.includes("Total: 55"), runText.slice(0, 80));

await student.waitForTimeout(2500);
check("autosave reaches the server", (await student.locator(".cl-project-banner .cl-save-state").innerText()).includes("saved"));

const [studentPdf] = await Promise.all([
  student.waitForEvent("download"),
  student.locator(".cl-project-banner").getByRole("button", { name: /PDF/ }).click(),
]);
await studentPdf.saveAs("/tmp/e2e-student-report.pdf");
check("PDF downloads", studentPdf.suggestedFilename().endsWith(".pdf"));

await student.getByRole("button", { name: /My projects/ }).click();
await student.locator(".cl-project-card", { hasText: projectTitle }).first().click();
await student.waitForSelector(".cl-detail-section");
check("saved output shown on the project", (await student.locator(".cl-detail-section pre").first().innerText()).includes("Total: 55"));

await student.getByRole("button", { name: /Edit details/ }).click();
await student.locator(".cl-inline-panel textarea").fill("Updated description for the report.");
await student.getByRole("button", { name: /Save details/ }).click();
await student.waitForTimeout(900);
check("project details can be edited", (await student.locator(".cl-project-description").innerText()).includes("Updated description"));

await student.getByRole("button", { name: /Submit for review/ }).click();
await student.locator(".cl-inline-panel select").selectOption({ index: 1 });
await student.locator(".cl-inline-panel textarea").fill("Please review the totals.");
await student.getByRole("button", { name: /Send for review/ }).click();
await student.waitForTimeout(1200);
check("submission appears in the student list", (await student.locator(".cl-review-chip").first().innerText()).includes(projectTitle));

console.log("Teacher: review, own project, share, PDF");
const teacher = await openCodeLab("teacher");
await teacher.getByRole("button", { name: /My projects/ }).click();
await teacher.waitForSelector(".cl-review-chip");
await teacher.locator(".cl-review-chip", { hasText: projectTitle }).first().click();
await teacher.waitForSelector(".cl-grade");
let reviewCode = "";
for (let attempt = 0; attempt < 20 && !reviewCode.includes("sum(range(1, 11))"); attempt += 1) {
  await teacher.waitForTimeout(300);
  reviewCode = (await teacher.locator(".cl-editor-review").innerText().catch(() => "")).replace(/\u00a0/g, " ");
}
check("teacher sees the student's code", reviewCode.includes("sum(range(1, 11))"), reviewCode.slice(0, 80).replace(/\n/g, " | "));
await teacher.locator(".cl-grade input[type=number]").fill("94");
await teacher.locator(".cl-grade input").nth(1).fill("A+");
await teacher.locator(".cl-grade textarea").fill("Textbook solution. Keep it up.");
await teacher.getByRole("button", { name: /Save review/ }).click();
await teacher.waitForTimeout(1200);
check("review is saved", (await teacher.locator(".cl-review-chip").first().innerText()).includes("94/100"));

await teacher.getByRole("button", { name: /^New$/ }).click();
await teacher.locator(".cl-project-form input").first().fill(sharedTitle);
await teacher.locator(".cl-project-form textarea").fill("Shared reference implementation.");
await teacher.locator(".cl-project-form select").selectOption("python");
await teacher.getByRole("button", { name: /Create and open/ }).click();
await teacher.waitForSelector(".cl-project-banner");
await teacher.locator(".monaco-editor").first().click();
await teacher.keyboard.press("ControlOrMeta+a");
await teacher.keyboard.press("Delete");
await teacher.keyboard.insertText('values = [5, 1, 4, 2, 8]\nprint(sorted(values))\n');
await teacher.getByRole("button", { name: /^Run/ }).click();
await teacher.waitForSelector(".cl-run-summary");
check("teacher code runs", (await teacher.locator(".cl-console-body").innerText()).includes("[1, 2, 4, 5, 8]"));
await teacher.waitForTimeout(2500);

await teacher.getByRole("button", { name: /My projects/ }).click();
await teacher.locator(".cl-project-card", { hasText: sharedTitle }).first().click();
await teacher.getByRole("button", { name: /Share with students/ }).click();
await teacher.locator(".cl-inline-panel .cl-choice input").first().check();
await teacher.getByRole("button", { name: /Share as assignment/ }).click();
await teacher.waitForTimeout(1500);

const [teacherPdf] = await Promise.all([
  teacher.waitForEvent("download"),
  teacher.getByRole("button", { name: /^PDF$/ }).click(),
]);
await teacherPdf.saveAs("/tmp/e2e-teacher-report.pdf");
check("teacher PDF downloads", teacherPdf.suggestedFilename().endsWith(".pdf"));

console.log("Student: grade and shared assignment");
await student.reload({ waitUntil: "networkidle" });
await student.getByRole("button", { name: /Code Lab/ }).click();
await student.waitForSelector(".monaco-editor");
await student.getByRole("button", { name: /My projects/ }).click();
await student.waitForSelector(".cl-review-chip");
check("student sees the grade", (await student.locator(".cl-review-chip").first().innerText()).includes("94/100"));

await student.getByRole("button", { name: /Assigned/ }).click();
await student.locator(".cl-project-card", { hasText: sharedTitle }).first().click();
await student.getByRole("button", { name: /Start in compiler|Continue in compiler/ }).click();
await student.waitForSelector(".cl-project-banner");
let starterCode = "";
for (let attempt = 0; attempt < 20 && !starterCode.includes("sorted(values)"); attempt += 1) {
  await student.waitForTimeout(300);
  starterCode = (await student.locator(".monaco-editor").first().innerText().catch(() => "")).replace(/\u00a0/g, " ");
}
check("shared starter code loads", starterCode.includes("sorted(values)"), starterCode.slice(0, 80).replace(/\n/g, " | "));

console.log("Handwriting: image recognition and insertion");
await student.getByRole("button", { name: /Playground/ }).click();
await student.waitForSelector(".cl-board");
await student.locator(".cl-board").scrollIntoViewIfNeeded();
await student.locator('.cl-board input[type="file"]').setInputFiles(handwritingSample);
await student.waitForFunction(() => document.querySelectorAll(".hw-line").length > 0, null, { timeout: 120000 });
const recognised = await student.locator(".hw-line-input").evaluateAll((nodes) => nodes.map((node) => node.value));
check("handwriting image is recognised", recognised.join(" ").includes("print"), JSON.stringify(recognised));
await student.locator(".hw-review").getByRole("button", { name: /Insert into editor/ }).click();
await student.waitForTimeout(800);
check("recognised code reaches the editor", (await student.locator(".monaco-editor").first().innerText()).includes("print"));

console.log("Handwriting: pen input");
await student.locator(".cl-board-canvas").scrollIntoViewIfNeeded();
await student.getByTitle("Pen 5px").click();
const box = await student.locator(".cl-board-canvas").boundingBox();
const stroke = async (points) => {
  await student.mouse.move(box.x + points[0][0], box.y + points[0][1]);
  await student.mouse.down();
  for (const [x, y] of points.slice(1)) await student.mouse.move(box.x + x, box.y + y, { steps: 10 });
  await student.mouse.up();
  await student.waitForTimeout(60);
};
const circle = [];
for (let angle = 0; angle <= 360; angle += 12) {
  circle.push([320 + 60 * Math.cos((angle * Math.PI) / 180), 170 + 75 * Math.sin((angle * Math.PI) / 180)]);
}
await stroke(circle);
await student.waitForFunction(() => document.querySelectorAll(".hw-line").length > 0, null, { timeout: 60000 });
const drawn = await student.locator(".hw-line-input").evaluateAll((nodes) => nodes.map((node) => node.value));
check("drawn ink is recognised", /[0OoQ]/.test(drawn.join("")), JSON.stringify(drawn));

await student.screenshot({ path: "/tmp/e2e-handwriting.png" });
await browser.close();

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("\nAll checks passed.");
