# Rakini Smart Education

A responsive React and Vite front-end prototype for the Rakini Smart Education
ecosystem. The workspace switcher includes an Admin Web dashboard, a Teacher
App with teaching workflows, and a Student App with learning workflows. It also
includes student records, attendance, timetable, admissions, courses,
examinations, fees, analytics, and an AI teacher that becomes the right subject
specialist for each question.
The Admin Panel lists Admissions before Students and Staff. Student records can
be filtered by class, and completing an admission adds the applicant and their
guardian contact details to the corresponding class in the student directory.
The Admin Panel also provides a course catalog with editable active and archived
courses, course-wise enrollment counts, student rosters, and admission history.
Only active courses are offered for enrollment, and each student can be enrolled
in one course at a time. The Timetable Panel provides a separate Monday-to-
Saturday schedule for each course, with editable subject, teacher, day, time,
and room details. Conflicting sessions for the same course or teacher are
rejected.
The Staff section provides a teacher directory, editable multi-class
assignments, class-wise rosters, and teacher views limited to their assigned
classes. Student-to-teacher mapping is derived from each student's class.
The Teacher App also includes a virtual-classroom flow with scheduled or
instant demo meetings, an automatically opened interactive whiteboard,
autosaved multi-page notes, and student note sharing with PDF export.
The Student App includes subject-wise digital notebooks that can be used
alongside the read-only teacher board during a live class.
It also includes a board-, class-, and subject-filtered digital book library,
with chapter previews, reading progress, bookmarks, highlights, personal
reading notes, and notebook links. Teachers can add and assign sample learning
resources from the Teacher App.
The Teacher and Student Apps also include a database-backed assignment workflow
for publishing class assignments, writing individual notebook answers, submitting
work, and returning question-level grades and feedback.

## Run locally

```bash
npm install
npm run setup:ocr   # handwriting OCR assets, copied out of node_modules
npm run dev
```

`npm run dev` serves the frontend on http://localhost:12000 and the API on port
8787, which Vite proxies under `/api`. Without provider configuration, the
classroom and assignment demos remain available.

The examination and result modules use a file-backed store under
`server/data/` that is created on first run and is not committed. Opening
Admin → Results once syncs the class roster that the teacher and student views
scope their data to, so do that before signing in as a teacher (`?app=teacher`)
or student (`?app=student`). Handwriting recognition stays unavailable until
`npm run setup:ocr` has run; the Code Lab board says so in its status pill.

## Digital assignments

The assignment workflow uses Supabase Auth and PostgreSQL; it does not require
LiveKit. To enable it, set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and the
server-only `SUPABASE_SERVICE_ROLE_KEY` in `.env`, and set the matching
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` browser variables. Apply all
three SQL migrations in `supabase/migrations/` to the Supabase project.

Assign teachers and students server-managed Supabase `app_metadata` containing
their role and class IDs, for example
`{"role":"teacher","class_ids":["grade10-a"]}` and
`{"role":"student","class_ids":["grade10-a"]}`. Teachers can publish assignments
for their classes; students receive individual submissions, autosave typed and
handwritten answers, and can view marks after the teacher publishes results.
The API must be reachable at the same origin as the frontend or `/api` must be
proxied to it. Set `APP_ORIGIN` to the frontend origin.

## Code Lab

The Code Lab runs code for 19 languages on the API server itself: C, C++, Java,
Python, JavaScript, TypeScript, Kotlin, PHP, C#, Go, Rust, Ruby, Bash, SQL,
Lua, Perl, Swift, Dart, and R. Nothing is sent to a third-party compiler service.

The page (`src/CodeLab.jsx`) pairs a Monaco editor with a run console:

- **Language detection.** The editor detects the language from what you type, so
  `package main` switches to Go and `#include <iostream>` switches to C++.
  Pick a language explicitly to pin it.
- **Run.** `POST /api/code/run` compiles (when needed) and executes the program
  with optional standard input, returning stdout, stderr, compiler output,
  timings, and parsed diagnostics that are shown as editor markers.
- **Diagnostics.** Compiler and runtime errors are listed with line numbers, and
  a short plain-language hint explains the common cause.
- **Debug.** `POST /api/code/debug` traces Python line by line and returns the
  variables at every step, so the page can replay the program forwards and
  backwards.
- **Handwriting and screenshot OCR.** The board below the editor converts pen,
  finger, or mouse writing to code. Ink is smoothed, deskewed, split into lines
  and words, and each word is recognised on its own, because word-level
  recognition reads pen strokes far more accurately than whole-line recognition.
  Recognised code is repaired for common symbol mistakes (`/` for `{`, `f` for
  `}`), gets indentation inferred from stroke positions, and lands in an editable
  review list where every line can be corrected before it is inserted into the
  editor. You can also upload a photo or screenshot of code. Recognition runs
  entirely in the browser through Tesseract.js.

`GET /api/code/languages` reports which toolchains the server can find, and the
page marks any language that is missing.

### Projects, submissions, and grading

The Code Lab also carries project-based work between teachers and students.
Teachers open **Class projects** inside the Code Lab to assign a project with a theme,
title, description, objectives, development requirements, instructions,
programming language, and deadline, targeting the whole batch, selected classes,
or individual students. Students are notified inside their own Code Lab, read
the full brief, start the project in the editor, and submit or resubmit it.

- Drafts save to the browser on every keystroke and to the server a moment
  later, so work survives a refresh or a lost connection.
- When the browser is offline, drafts and submissions queue in `localStorage`
  and flush automatically when the connection returns. The page shows an offline
  chip, the pending count, and a manual **Sync** button.
- Teachers see each participant's state (not started, in progress, submitted,
  graded), open a submission in a read-only editor, run it in the sandbox, and
  record marks, grade, feedback, and improvement suggestions. Requesting changes
  notifies the student, who can revise and resubmit. Submission versions are kept
  so both sides can compare revisions.

### Personal projects, review, and PDF reports

Every teacher and student also has a **My projects** tab for their own work,
independent of class assignments.

- Create a project with a name, description, and language. It opens straight in
  the compiler, and the code, language, and last run output save automatically.
- Rename or re-describe a project at any time, or delete it when it is no longer
  needed.
- A student sends a project to a teacher for review. The teacher opens the exact
  code that was submitted in a read-only editor, records marks, a letter grade,
  and feedback, and the student is notified.
- **PDF** and **Print** turn the open project into a report: project details, the
  numbered source code, the last execution output or the error report, and a
  footer with the author and page numbers. Reports are generated in the browser
  with jsPDF, so nothing is uploaded.
- Teachers can share one of their projects with a class. It appears in the
  students' **Assigned** tab with the teacher's code as the starting point.

Personal projects live in `server/data/code-workspace.json`, reviewed with the
same identity rules as class projects.

Project records live in `server/data/code-projects.json`, a small file-backed
store keyed by `collegeId` so one college never reads another college's
projects. This is the prototype store: for production, move the same shapes into
Postgres or Supabase tables with row-level security and take the identity from
Supabase `app_metadata` instead of the demo headers described below.

Requests carry either a Supabase bearer token (when `SUPABASE_URL` and its keys
are set) or, in demo workspaces, `x-rakini-role`, `x-rakini-user`,
`x-rakini-name`, `x-rakini-college`, and `x-rakini-classes` headers that
describe the persona the browser is showing. The demo headers are for local
prototypes only; enable Supabase before exposing the API to real students.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/code/projects` | Projects visible to the caller |
| `POST /api/code/projects` | Teacher assigns a project |
| `GET /api/code/projects/:id` | Brief plus participants and submissions |
| `PATCH /api/code/projects/:id` | Edit or close/reopen a project |
| `PUT /api/code/projects/:id/workspace` | Autosave a student draft |
| `POST /api/code/projects/:id/submit` | Submit or resubmit |
| `POST /api/code/projects/:id/submissions/:submissionId/review` | Marks and feedback |
| `GET /api/code/notifications` | Notifications for the caller |
| `POST /api/code/notifications/read` | Mark notifications as read |

Projects hold one source file per student. Multi-file projects would need the
workspace payload to carry a file map; the editor and the review view currently
work on a single buffer.

### Toolchains

| Language | Command used | Debian package |
| --- | --- | --- |
| C, C++ | `gcc`, `g++` | `build-essential` |
| Java | `javac`, `java` | `default-jdk-headless` |
| Python | `python3` | `python3` |
| JavaScript, TypeScript | `node`, `esbuild` | `nodejs` |
| Kotlin | `kotlinc` | Kotlin compiler in `~/.local/kotlinc` |
| PHP | `php` | `php-cli` |
| C# | `mcs`, `mono` | `mono-mcs` |
| Go | `go` | `golang-go` |
| Rust | `rustc` | `rustc` |
| Ruby | `ruby` | `ruby` |
| Bash | `bash` | `bash` |
| SQL | `sqlite3` | `sqlite3` |
| Lua | `lua5.4` | `lua5.4` |
| Perl | `perl` | `perl` |
| Swift | `swiftc` | `swiftly init --assume-yes && swiftly install --use latest` |
| Dart | `dart` | Dart SDK unpacked in `/opt/dart-sdk` |
| R | `Rscript` | `r-base-core` |

Swift and Dart build before they run, so their limits are larger: Swift gets 60
seconds to compile and 20 seconds to execute, Dart 30 seconds in total. The
runner looks for `swiftc` in `~/.local/share/swiftly/bin`, `/usr/local/bin`, and
`/opt/swift/usr/bin`, and `SWIFTC_PATH` overrides the search. Missing toolchains
are reported as `available: false` by `GET /api/code/languages` instead of
failing at run time.

Each run is limited to 15 seconds, 64 KB of captured output, three concurrent
programs, and 40 requests per minute per client. Programs run in a fresh
temporary directory under `prlimit` caps on processes and file size. This is a
teaching sandbox, not a security boundary: it does not isolate the network, so
expose the API only to trusted users.

### Handwriting assets

The OCR engine and its English language data are served from `public/tesseract`
so recognition works offline. Regenerate that folder after a fresh clone:

```bash
npm run setup:ocr
```

The script copies the Tesseract worker and WebAssembly core out of
`node_modules` and downloads `eng.traineddata.gz` (about 11 MB). The folder is
git-ignored because it is generated.

## Results

The **Results** module turns entered marks into official result statements,
class-wise marks ledgers, and subject analysis. Open **Results** in the Admin
Web, the Teacher App, or the Student App depending on the role.

### Result preparation, stage by stage

1. **Sync register** publishes the classes, students, teachers, enrollment
   numbers, and hall tickets from the workspace to the API, which owns the
   result data from then on.
2. **Classes & subjects** keeps a separate subject list per class: subject
   name, code, the teacher assigned to it, and the internal, external, and
   practical maximum marks. *Seed from timetable* fills it from the existing
   class-wise and subject-wise teacher assignment. Grading rules (pass mark,
   distinction, first/second/third class boundaries, allowed backlogs, whether
   a theory pass is required) and the institution heading are configured here
   too and apply to every class.
3. **New examination** creates one examination per selected class, so an exam
   never mixes students or subjects from another class. Record the completion
   date and the 15-day preparation window starts.
4. **Marks entry** validates every value against the configured subject
   structure before saving. Teachers enter marks for their own subjects from
   **Results → Marks entry** in the Teacher App; the admin grid can enter any
   subject. A student can be marked absent.
5. **Verify & finalize** shows exactly how many entries are missing. Verification
   is refused while any are outstanding. Finalizing locks the marks: the API
   rejects every later marks write for that examination.
6. **Generate results** computes student results, the class ledger, the class
   analysis, and the subject analysis in one transaction and stores them as
   snapshots. The PDF, the ledger, the Excel export, the analysis, and the
   teacher reports all read those same finalized numbers.
7. **Publish** releases the results. Students can then download their own
   statements, and teachers keep access to their subject reports.

The **Stages** tab shows the ten preparation stages, the target date, and the
days remaining, so an administrator can see where each exam stands.

### Result statements

Each student result is one page: institution name and address, academic year,
examination name, student name, enrollment number, hall ticket, class, a
subject table with internal, external, practical and total marks, maximum
marks, overall total, percentage, grade, division, and result status.

The statement is produced in one of two ways:

- **Default layout** – a built-in official statement drawn with jsPDF.
- **Admin template** – upload the examination office's PDF in **Result
  template**, choose a field, and click the page where the value should print.
  Scalar fields (student name, hall ticket, totals, grade, and so on) and the
  marks table columns are both placed this way, with a font size, alignment,
  bold flag, and row height. Result PDFs then copy the uploaded page once per
  student and draw the values on top, so the original layout, fonts, and
  artwork are preserved exactly. *Download sample* renders a preview with
  sample data before the template is saved.

*Download all statements* produces a single PDF with one template page per
student.

### Marks ledger and analysis

The class ledger lists serial number, student name, enrollment number, hall
ticket, subject-wise internal, external, practical internal, practical
external, and subject totals, then the overall total, maximum marks,
percentage, result, and division. It downloads as **PDF** and as a real
**xlsx** workbook (generated on the server, so both formats carry identical
marks), and can be printed.

Class analysis reports total students, appeared, passed, failed, distinction,
first, second, and third class counts, students with backlogs, pass percentage,
result percentage, and grade averages. Subject analysis reports per subject:
students appeared, passed and failed, highest, lowest, average, pass
percentage, distinction count, and the top three students.

### Teacher distribution

Teacher reports are derived automatically when results are generated. A teacher
sees one card per subject they are assigned to, for each class they teach, with
their subject's statistics and a downloadable subject-scoped ledger.

While an examination is still open, the same page shows **Marks entry**: the
examinations in the teacher's classes, a subject picker limited to their own
subjects, and a per-student grid with the configured maxima as hints. Saving
writes only their subject. The API
enforces the scope: a teacher receives only their own subject's marks, cannot
read another class, and cannot enter another teacher's marks.

### Corrections and audit

Finalized marks cannot be changed directly. A teacher or the administrator
raises a correction for a subject with a reason; an administrator approves or
rejects it. Approval reopens the examination for that subject, clears the
generated results, and requires verification, finalization, and generation
again. Every action — registry sync, subject changes, marks saved, verification,
finalization, generation, publication, and corrections — is written to the
audit trail with the actor, role, and timestamp.

Result data lives in `server/data/exam-results.json`, which is git ignored. To
start from a clean examination office, stop the API, delete that file, and
start it again.

## Examination office

The **Examinations** page in the Admin Web runs the examination office and the
student **Exams** page is where a student applies. A "course" here always means
a class.

1. **Class subjects.** Subject Management (Results → Classes & subjects) is the
   single source of subjects. Each subject carries theory maxima and, when it
   has a practical, practical maxima. Examination forms refuse to save a class
   that has no subjects.
2. **Examination forms.** An administrator creates one form per examination
   with the academic year, theory/practical type, fee, application window, and
   the classes it applies to. Creating a form also creates the examination in
   the results store (one examination per class), so marks entry keeps working
   unchanged.
3. **Student applications.** A student only sees forms for their own class, plus
   a notification. The form lists the theory and practical subjects, collects
   the fee (UPI, card, net banking, or counter), and locks after submission.
   The examination office can reopen it once with a reason.
4. **Verification and fees.** Applications are approved or rejected. Only
   approved, paid applications receive a hall ticket. The Fees tab totals what
   was collected per form and lists every payment with its gateway reference.
5. **Timetables.** Generating a class timetable schedules every practical
   subject first, skips Sundays and configured holidays, then starts theory
   after a 10-day minimum (15 days preferred) gap. Validation blocks publication
   when a rule fails; the published timetable feeds hall tickets.
6. **Hall tickets.** Generated automatically ten days after the application
   deadline, or on demand. Numbers are class-wise and sequential
   (`HT-GRADE10A-001`). A ticket carries only the student's eligible subjects
   and lists backlog papers separately. Upload the examination office PDF in the
   Hall tickets tab to print on their format instead of the built-in layout.
7. **Backlogs.** When an earlier examination of the same class has a published
   failing subject, the next examination shows it as a backlog. Backlog papers
   are scheduled separately and appear on the hall ticket under their own
   heading.

Run the regression with the dev server up:

```bash
npm run test:exams
```

The suites assume first-run data, so `npm run test:all` clears
`server/data/`, starts its own API for each suite, and reports the three
results together.

## Live audio/video classroom

The LiveKit integration uses authenticated Supabase accounts, a server-issued
short-lived room token, and a Supabase `classroom_sessions` table. To enable it:

1. Copy `.env.example` to `.env` and set the Supabase project URL, anon key,
   server-only service role key, and LiveKit API credentials. LiveKit settings
   are only required for the live classroom. Set
   `LIVEKIT_SERVER_URL` to the LiveKit HTTPS API endpoint and both public URL
   fields to the LiveKit WSS endpoint. Also set `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`, and `VITE_LIVEKIT_URL` to the corresponding public
   project and WSS values. The `VITE_` variables are public browser settings;
   never put the service role key or LiveKit API secret in a `VITE_` variable.
2. Apply all three SQL migrations in `supabase/migrations/` to the Supabase project.
3. Assign users server-managed Supabase `app_metadata`: teachers need
   `{"role":"teacher","class_ids":["grade10-a"]}` and students need
   `{"role":"student","class_ids":["grade10-a"]}` for the matching class.
   The teacher who creates a meeting is its host. The class IDs are
   `grade10-a`, `grade9-b`, and `grade8-c`. Do not trust client-editable user
   metadata for roles or enrollment.
4. Create Supabase Auth email/password accounts for teachers and students,
   then sign in from Smart Classroom. Deploy the API behind the same origin as
   the frontend (or proxy `/api` to it) and set `APP_ORIGIN` to the frontend
   origin.

Live sessions use browser echo cancellation, noise suppression, and automatic
gain control; LiveKit Opus audio, adaptive video, and reconnection behavior;
and a pre-join camera/microphone preview plus speaker test. Students join with
camera access and control their own camera; microphone publishing is disabled
until the student raises a hand and the teacher approves them. The server keeps
an ordered, database-backed hand queue and allows only one approved student
microphone at a time. Teachers can stop the active speaker, dismiss raised
hands, share a screen, and use class chat; they control only their own camera.
Teachers see the full participant list, while students see only the teacher's
video/name and the current student count. Rooms allow up to 100 students plus
the teacher. Meeting links are listed for enrolled users in the app.

For production, deploy LiveKit with its SFU/TURN configuration, HTTPS/WSS,
firewall/media ports, monitoring, and capacity appropriate to the institution.
This workspace has no provider credentials, so multi-network, multi-device,
load, and recovery testing against a real LiveKit deployment has not been run.
Recording and server-generated attendance reports are not enabled. The
whiteboard, published lecture-note metadata, and personal notebooks still use
browser storage and are not synchronized across devices by this integration.

Create a production build with `npm run build`. The result module has its own
regression suite: `npm run test:results` (needs the dev server and Chromium).
`npm run test:all` runs the result, examination and Code Lab suites in sequence,
each against a freshly started API with an empty store.

## AI Teacher

`AI Tutor` in the sidebar opens Rakini AI: one assistant that routes each question
to one of sixteen specialist teacher agents and answers in the mode you choose
(simple, step-by-step, exam, research, and six more).

What the module actually does:

- **Routing** — subject, topic, level, intent and language are detected from the
  question itself. A second teacher joins when a question genuinely spans two
  subjects.
- **Verified answers** — 68 curated teaching entries across all twelve subjects
  (definitions, formulas, method, worked example, common mistakes, self-checks,
  named textbook sources) answer questions with no model configured at all.
- **Checked mathematics** — equations, derivatives and integrals are computed by
  SymPy in a sandboxed process and shown alongside the explanation.
- **Your own documents** — upload a PDF or paste notes; answers quote them with
  `[source: title, page N]` citations and never quote an unrelated chapter.
- **Honest gaps** — when nothing verifies an answer, the reply says so instead of
  inventing a citation, and the answer is labelled `Unverified`.
- **Practice** — 22 curated multiple-choice items mark themselves, update
  per-topic accuracy, and feed weak topics back into later explanations.
- **Optional model** — set `AI_PROVIDER` and `AI_API_KEY` to write answers with a
  language model over the same evidence, checks and citations. Any
  OpenAI-compatible endpoint works, including a local Ollama.

```bash
pip install sympy        # symbolic verifier (already in the Docker image)
pip install edge-tts     # key-free neural voices for Read aloud (already in the Docker image)
npm run dev              # http://localhost:12000/?app=student → AI Tutor
npm run test:ai          # routing, maths, citations, quizzes, access control, UI
```

API: `GET /api/ai/status`, `POST /api/ai/chat` (SSE stream or `stream: false`),
`POST /api/ai/classify`, `/api/ai/documents`, `/api/ai/quiz`, `/api/ai/progress`.
Full reference in `docs/AI-API.md`; design and roadmap in
`docs/AI-ARCHITECTURE.md`; configuration in `docs/AI-SETUP.md`; production schema in
`docs/DATABASE.sql`. Containers: `docker compose up --build`; Kubernetes manifests
in `deploy/k8s.yaml`.

Without a model key, answers are limited to the curated entries and the documents
you upload. That limit is stated in the interface and in every offline answer.

## Prototype scope

This is a frontend MVP using sample institution, teacher, and student data.
Admission applications, student records, course catalogs, enrollments, and
timetables update the in-memory demo workspace; they are not persisted after a
reload.
Teacher profiles and class assignments are also held in memory and are not
server-synced; a production deployment needs a backend with role-based
authorization for these records. The AI teacher answers from verified notes, symbolic mathematics and uploaded
documents; full-subject breadth needs a configured language model. Payment
processing and the Java/MySQL backend are not connected in this prototype. Supabase authentication and class-session APIs are
used only when their environment settings are provided.
Student notebooks are initialized from the sample subject list and save locally
in the browser, so they remain usable offline on that device. Cross-device
notebook synchronization, server-side student/course assignments, OCR search,
page rename/delete, and cloud backups are not implemented in this frontend.
The digital library uses original sample reading content rather than official
textbooks. Teacher uploads retain only file metadata in browser storage; the
file itself is not uploaded or delivered. Production authentication, licensing
checks and PDF/e-book rendering require additional backend services. The
assignment API uses Supabase when configured; without it, the assignment page
uses browser-local demo data.
Without provider settings, classroom links, board pages, and shared-note
metadata use browser storage. Image upload is supported; email/push
notifications, recording, and cross-device whiteboard/notebook sync are not
implemented. PDF export is supported, but importing PDFs, infinite-canvas
manipulation, and object-level selection/resizing are not included yet.
