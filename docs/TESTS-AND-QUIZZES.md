# Tests and Quizzes

This guide covers the current instructor and student workflow for course assessments, including building a reusable question pool from a Word document or PDF.

## Where to find it

Sign in as an instructor or administrator, open **Tests & quizzes** in the main navigation, and select a course. Students use **Tests & quizzes** to choose a course and take published assessments. Tests and quizzes are managed independently from course content.

Instructors can create assessments, manage question pools, review student attempts, and grade written answers. Students can take published assessments and review their own attempts.

## Create a question pool from a document

A question pool is a named, course-specific collection of reusable questions. It is stored in the LMS database; it is not a downloadable file.

1. In the selected course, open **Question bank**.
2. Enter a pool name, such as `Midterm review`, and select **Create**. Pool names must be unique within that course.
3. Choose a `.docx` Word document or a text-based `.pdf`. The file is read locally in the browser; it is not uploaded to the API.
4. Review the extracted questions and warnings. Up to 100 questions are accepted per file and shown 10 at a time; use **Previous** and **Next** to review them all. Correct prompts, types, options, answers, and points before saving.
5. Select **Save questions to pool**. The saved questions can now be reused in quizzes for that course.

To delete a pool, select it and choose **Delete** next to the pool selector. Confirming deletes the pool and its bank questions. Questions already copied into quizzes are not affected.

The importer accepts files up to 10 MB. It does not support legacy `.doc` files or scanned/image-only PDFs. Scanned PDFs require OCR, which is not part of the current system.

### Recommended document format

Use a numbered heading for each question. Put each answer option on its own line. Include an `Answer:` line for automatically graded questions.

```text
Question 1: Which planet is known as the Red Planet?
A. Venus
B. Mars
C. Jupiter
Answer: B
Points: 2

Question 2: Select both prime numbers.
A) 7
B) 9
C) 11
Type: MCQ_MULTI
Answer: A, C
Points: 2

Question 3: Water freezes at 0 degrees Celsius.
Type: TRUE_FALSE
Answer: True
Points: 1

Question 4: Explain why evidence matters in a scientific argument.
Type: SHORT_ANSWER
Points: 5

Question 5: The chemical symbol for water is _____.
Type: FILL_IN_BLANK
Answer: H2O | H₂O
Points: 1

Question 6: _____ is the largest planet, and _____ is closest to the Sun.
Type: FILL_IN_BLANK
Answer: Jupiter; Mercury | the planet Mercury
Points: 2
```

Supported question headings include `Question 1: ...`, `Q1. ...`, and `1. ...`. Options use labels `A` through `J` followed by `.`, `)`, `:`, or `-`. An answer can be an option label (such as `B`) or the exact option text. For multiple-answer questions, separate answers with commas, semicolons, or `|`.

The importer detects single-choice questions from option lines and select-all questions when the answer key lists multiple options. It recognizes true/false answer keys, fill-in-the-blank markers (`_____`, `[blank]`, or `{{blank}}`), and written-response questions. Unsupported explicit types are left for the instructor to choose in the review screen. Supported type labels are `MCQ_SINGLE`, `MCQ_MULTI`, `TRUE_FALSE`, `FILL_IN_BLANK`, and `SHORT_ANSWER`. Points default to 1 if omitted.

For fill-in-the-blank questions, use one blank marker per answer field. Add one answer group per blank, separated by semicolons; alternatives for a blank are separated by `|`. For example, `Answer: Jupiter; Mercury | the planet Mercury`. Fill-in answers are auto-graded without regard to case or extra surrounding/repeated spaces. Written responses remain manually graded.

The importer is rule-based, not AI-based. Complex layouts, scanned pages, inline choices, or unusual formatting may not extract as intended. It identifies select-all questions from multiple correct option labels; when the source does not express this clearly, confirm the type and answers in the preview. Always review the preview. Missing or invalid answer keys, duplicate options, invalid point values, and other constraints are shown before saving. A pool save accepts up to 100 questions at a time.

## Build a quiz using pool questions

1. In **Tests & quizzes**, select **Create quiz**.
2. Enter a title and optional instructions. Set availability, due date, time limit, attempts allowed, and status as needed.
3. Under **Add questions from the course bank**, select a pool and check the questions to include.
4. Select **Add selected**, then review the copied questions and point values. You can also add or edit questions directly in the quiz editor.
5. Save as a draft or publish when ready. A published assessment must have at least one valid question.

Questions added from a pool are copied into the quiz. Later changes to the pool do not change existing quizzes.

## Assessment question types and grading

| Type | Student response | Grading |
|---|---|---|
| Multiple choice (one answer) | Select one option | Automatically graded |
| Multiple choice (select all) | Select all applicable options | Automatically graded |
| True / false | Select true or false | Automatically graded |
| Fill in the blank | Type an answer for each blank | Automatically graded; accepted alternatives supported |
| Short answer | Enter a written response | Instructor grades the response |

Question prompts support up to 5,000 characters. Objective questions require 2–10 unique options, and each option can contain up to 500 characters. A quiz question can be worth 1–1,000 points.

Instructors can review attempts from the assessment list and grade short-answer responses. Automatically graded and instructor-entered scores sync to the course gradebook. Students can start or continue an attempt, submit responses, and review their own attempts. The API restricts students to published assessments and does not expose correct-answer keys to them.

## Releasing scores to students

Assessment scores continue syncing to the instructor's Gradebook, whether or not they are released. In **Gradebook**, instructors can choose **Release to students** or **Hide from students** for each item. Hidden items and scores remain available to instructors but are omitted from the student's Gradebook. Assignments remain released by default; newly created assessment items start hidden until an instructor releases them.

This is separate from hiding a column in an instructor's own Gradebook view, and it does not change feedback shown in the Tests & quizzes attempt experience. Students see released assignment and assessment items together on the Gradebook page.

Sakai's Gradebook follows the same distinction: **Release item to students?** controls student visibility, while instructor-only column hiding does not change the student view. See the [Sakai Gradebook item guide](https://sakai.screenstepslive.com/s/sakai_help/m/127913/l/1916901-how-do-i-add-items-to-gradebook), the [instructor display guide](https://sakai.screenstepslive.com/s/sakai_help/m/127913/l/1916906-how-can-instructors-customize-their-gradebook-display), and the [student Gradebook guide](https://sakai.screenstepslive.com/s/sakai_help/m/127913/l/1916965-how-do-students-view-their-grades-in-gradebook).

## API and implementation

All assessment and question-pool endpoints are course-scoped. Question-pool endpoints require an administrator or instructor who can manage the course.

| Endpoint | Function |
|---|---|
| `GET /api/v1/courses/:courseId/assessments` | List assessments visible to the current user |
| `POST /api/v1/courses/:courseId/assessments` | Create an assessment; course manager only |
| `GET /api/v1/courses/:courseId/assessments/:assessmentId` | Get assessment details; answer keys are withheld from students |
| `PATCH /api/v1/courses/:courseId/assessments/:assessmentId` | Update an assessment before attempts start; course manager only |
| `DELETE /api/v1/courses/:courseId/assessments/:assessmentId` | Delete an assessment and its attempts; course manager only |
| `GET /api/v1/courses/:courseId/question-pools` | List course question pools; course manager only |
| `POST /api/v1/courses/:courseId/question-pools` | Create a question pool; course manager only |
| `DELETE /api/v1/courses/:courseId/question-pools/:poolId` | Delete a pool and its bank questions; course manager only |
| `GET /api/v1/courses/:courseId/question-pools/:poolId/questions` | List pool questions; course manager only |
| `POST /api/v1/courses/:courseId/question-pools/:poolId/questions` | Add reviewed questions to a pool; course manager only |
| `POST /api/v1/courses/:courseId/assessments/:assessmentId/attempts` | Start or resume a student attempt |
| `GET /api/v1/courses/:courseId/assessments/:assessmentId/attempts` | List attempts for a course manager or the current student |
| `PUT /api/v1/courses/:courseId/assessments/:assessmentId/attempts/:attemptId/submit` | Submit a student attempt |
| `PUT /api/v1/courses/:courseId/assessments/:assessmentId/attempts/:attemptId/grade` | Grade short-answer responses; course manager only |
| `GET /api/v1/courses/:courseId/gradebook` | Instructor gradebook, including hidden items and all student scores |
| `GET /api/v1/courses/:courseId/gradebook/student` | Current student's released gradebook items only |
| `PATCH /api/v1/courses/:courseId/gradebook/items/:itemId/visibility` | Release or hide an item from students; course manager only |

The web implementation is in `apps/web/src/components/assessments/` and the local document parser is `apps/web/src/lib/assessment-import.ts`. Shared request/response validation lives in `packages/contracts/src/index.ts`; API authorization and persistence are handled in `apps/api/src/content/`.

## Current limitations

- There is no question-pool download/export feature or downloadable template yet. The sample above can be copied into a `.docx` or text-based PDF as a starting point.
- Imports support `.docx` and text-based PDFs only; OCR, QTI import/export, and legacy `.doc` files are not supported. Question type detection uses document structure and answer keys, not AI.
- Questions are copied into quizzes rather than linked live to a pool.
- The optional time-limit value is saved and shown to students, but a running countdown and automatic timeout submission are not currently enforced.
- Short-answer responses are manually graded.
