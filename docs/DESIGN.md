# ENC Learning Management System Design

**Product:** Leadership Training School, Eastern Naval Command  
**Document status:** Current design and functionality reference  
**Scope:** The web application as currently implemented; planned work is identified separately.

## 1. Product and design intent

The LMS supports course delivery and training administration for the Leadership Training School within Eastern Naval Command. The interface should feel institutional, calm, and practical rather than decorative.

### Design principles

- Use the Eastern Naval Command identity and its navy, white, and restrained gold palette.
- Prefer clear hierarchy, useful spacing, and readable content over decoration.
- Use solid colors only: **no gradients**, glow effects, or ornamental patterns.
- Use cards only to group related information. Do not wrap every heading, form, or table in extra boxes.
- Keep actions and navigation predictable across roles and sections.
- Preserve visible loading, empty, error, and success states.
- Keep development-only sign-in and controls clearly identified as development functionality.

## 2. Brand and visual system

### Logo and identity

- The application represents the **Leadership Training School, Eastern Naval Command**.
- Use the original Eastern Naval Command logo at [`apps/web/public/images/eastern-naval-command-logo.png`](../apps/web/public/images/eastern-naval-command-logo.png).
- Keep the logo's original colors. Its black wordmark needs a solid white backing with modest padding when placed on the deep-navy sidebar or login panel.
- Use the school name as the primary product label and Eastern Naval Command as its organizational context.

### Color palette

The shared Tailwind theme is defined in [`apps/web/src/styles.css`](../apps/web/src/styles.css).

| Token | Hex | Intended use |
|---|---|---|
| `navy-50` | `#f5f7fa` | Quiet page canvas |
| `navy-100` | `#e8edf3` | Soft emphasis and focus backgrounds |
| `navy-200` | `#d3dce7` | Standard panel borders |
| `navy-300` | `#b1c0d0` | Secondary borders |
| `navy-400` | `#849bb2` | Muted interface accents |
| `navy-500` | `#5c7692` | Secondary navy text and icons |
| `navy-600` | `#3d5a78` | Focus and active-control accents |
| `navy-700` | `#29445f` | Active navigation surface |
| `navy-800` | `#1a344e` | Hover surface on dark navigation |
| `navy-900` | `#10263d` | Primary actions and strong headings |
| `navy-950` | `#081a2c` | Main navigation and login identity panel |
| `gold-50` | `#faf8f1` | Very light gold background |
| `gold-100` | `#f1ead7` | Subtle gold emphasis |
| `gold-200` | `#e3d3a9` | Soft gold border/accent |
| `gold-300` | `#d2b96f` | Muted highlight on dark backgrounds |
| `gold-400` | `#bea054` | Primary restrained gold accent |
| `gold-500` | `#a88942` | Stronger gold accent |
| `gold-600` | `#887037` | Gold text on light surfaces |
| `gold-700` | `#6d592f` | Dark gold text |

Use white and neutral slate tones for content and supporting text. Reserve red and green for meaningful error and success states rather than decoration.

### Typography

- Use the existing Inter/system sans-serif stack.
- Use sentence case for headings and controls; reserve uppercase for short, secondary labels.
- Keep body copy readable and concise. Avoid long paragraphs inside compact panels.
- Use a clear heading order: page title, section title, then supporting labels.

### Layout and navigation

- The authenticated layout uses a deep-navy navigation panel and a light content canvas. On wide screens, the navigation is a 240px sidebar; on narrow screens, it becomes a horizontal, scrollable navigation row.
- Keep page content centered and readable, with responsive widths and spacing.
- The main navigation is permission-driven: **Dashboard**, academic areas the user can access, and System Admin tools when the user has the corresponding permissions.
- The selected navigation item uses a solid navy fill. Hover uses a different solid navy shade. There is no selected-item left stripe or gradient.
- Keep course-level tools inside their course context while preserving their independent top-level areas where provided.

### Panels and cards

The shared `.panel-surface` style in [`apps/web/src/styles.css`](../apps/web/src/styles.css) is the standard surface for major panels:

- White background.
- 1px `navy-200` border.
- 8px corner radius.
- No drop shadow or gradient.
- Use about 20–24px internal padding for content cards; tables and dense controls may use tighter padding.
- Use spacing and typography to separate content inside a panel instead of nesting additional cards.
- Use a plain page section for forms or content that does not need a separate surface.
- Keep tables in one clipped panel; use row dividers and headers for structure.
- Do not make a whole panel clickable unless it has one clear destination. Interactive controls need a visible keyboard-focus state.

### Buttons, controls, and states

- Use solid navy for the primary action, white with a subtle border for secondary actions, and restrained red for destructive actions.
- Keep focus indicators visible. Inputs use navy focus borders/rings.
- Use gold as a limited brand accent, not as the background for every card or action.
- Provide clear disabled, pending, loading, empty, and error states. Do not present failed requests as successful empty data.
- Avoid unnecessary hover motion and color fades; use simple, solid state changes.

### Responsive and accessible behavior

- Reflow grids and forms for mobile widths; avoid horizontal page overflow.
- Preserve keyboard operation and visible focus.
- Use semantic headings, buttons, links, labels, and tables. Decorative icons should be hidden from assistive technology; meaningful controls need accessible names.
- Keep text and controls legible against their surfaces. Status must not be conveyed by color alone.
- This document describes design intent; it is not a claim that the application has completed a formal accessibility audit.

## 3. Page design

### Sign-in: `/login`

Implemented in [`apps/web/src/pages/Login.tsx`](../apps/web/src/pages/Login.tsx).

- A responsive split layout pairs a solid deep-navy school identity panel with a simple white sign-in area.
- The Eastern Naval Command logo appears on a white backing so its black wordmark remains legible.
- The school name and command context are stated once and clearly.
- Institution SSO is the primary option when enabled.
- Development sign-in is separate and only displayed when enabled; it is not available in production.
- Sign-in errors, loading state, and unavailable sign-in configuration are shown explicitly.
- Authentication behavior and return-to-page routing are independent of the visual treatment.

### Authenticated application shell

Implemented in [`apps/web/src/components/AppShell.tsx`](../apps/web/src/components/AppShell.tsx).

- Provides permission-aware navigation, the current user's name and role, and sign-out.
- System Admin navigation items are rendered from the current user's permission array.
- The logo and school identity are presented consistently with the login page.
- The selected route is shown with a flat navy surface; hover is also flat.

### Dashboard: `/`

Implemented in [`apps/web/src/pages/Dashboard.tsx`](../apps/web/src/pages/Dashboard.tsx).

- Shows available course count, active enrollment count, and API service status.
- Provides direct links to Courses, Assignments, Tests & quizzes, and Gradebook.
- Uses one solid navy welcome area and simple white metric/content panels.
- Status values distinguish operational, unavailable, and checking states.

### Courses: `/courses` and `/courses/:courseId`

Implemented in [`apps/web/src/pages/Courses.tsx`](../apps/web/src/pages/Courses.tsx) and [`apps/web/src/pages/CourseDetail.tsx`](../apps/web/src/pages/CourseDetail.tsx).

- Lists courses with search, term filtering, pagination, and archived-course controls.
- Academic registrars and permitted instructors can create and edit courses; System Admin has no academic course permissions.
- Course details show term, instructor, course code, sections, and enrollment counts.
- Course managers can manage modules and lessons, sections, and roster access according to their permissions.
- Course content supports draft/published lessons and ordering of modules and lessons.
- Sections can be created, renamed, and deleted when empty.
- Enrollment controls support user search, course roles, sections, and active/inactive status, subject to role permissions.

### Assignments: `/assignments`

Implemented in [`apps/web/src/pages/Assignments.tsx`](../apps/web/src/pages/Assignments.tsx) and [`apps/web/src/components/assignments/CourseAssignmentsManager.tsx`](../apps/web/src/components/assignments/CourseAssignmentsManager.tsx).

- This is a separate navigation area, not nested under course content.
- Users select a course and see assignments available to them.
- Instructors/course managers can create, edit, and delete assignments and review submissions.
- Students can submit or edit written work and see returned grades and feedback.
- Instructors can enter scores and optional feedback for submissions.
- Assignment scores are represented in the course gradebook.

### Tests & quizzes: `/quizzes`

Implemented in the assessment components and documented in [`docs/TESTS-AND-QUIZZES.md`](./TESTS-AND-QUIZZES.md).

- This is an independent navigation area. Assessment management does not depend on course-content navigation.
- Instructors/course managers can create, edit, publish, and delete assessments; review attempts; and grade written responses.
- Supported question types are single-answer multiple choice, multiple-answer choice, true/false, fill-in-the-blank, and short answer.
- Instructors can create reusable course question pools, add questions manually, or import `.docx` and text-based `.pdf` files.
- The document importer is rule-based, processes files locally in the browser, and accepts up to 100 questions per file. Instructors review extracted questions before saving.
- Students can take published assessments and review their own attempts. Correct-answer keys are not exposed to students.
- Objective questions are auto-graded; short answers require instructor grading.
- Assessment scores sync to the gradebook. Instructors control whether each item is released to students.

Known assessment limitations: no OCR for scanned PDFs, no legacy `.doc` or QTI import/export, no question-pool export, and no enforced countdown/automatic timeout submission.

### Gradebook: `/gradebook`

Implemented in [`apps/web/src/pages/Gradebook.tsx`](../apps/web/src/pages/Gradebook.tsx) and the assignment gradebook components.

- Instructors/course managers can view course scores, change item visibility for students, and export a CSV.
- Hidden scores remain available to instructors but are excluded from the student Gradebook.
- Students see only released grade items, with scores and instructor feedback where available.
- This release control is distinct from hiding a column in an instructor's own view.

### System administration: `/`, `/admin/users`, `/admin/audit-logs`, `/admin/system-health`

Implemented in [`apps/web/src/pages/SystemAdminDashboard.tsx`](../apps/web/src/pages/SystemAdminDashboard.tsx), [`apps/web/src/pages/AdminUsers.tsx`](../apps/web/src/pages/AdminUsers.tsx), [`apps/web/src/pages/AdminAuditLogs.tsx`](../apps/web/src/pages/AdminAuditLogs.tsx), and [`apps/web/src/pages/AdminSystemHealth.tsx`](../apps/web/src/pages/AdminSystemHealth.tsx).

- Dashboard shows system KPIs, recent security activity, service health, and backup actions.
- User management supports profile updates, role assignment, status changes, credential resets, and CSV import.
- Audit logs are read-only, filterable, and exportable; database triggers prevent updating, deleting, or truncating audit events.
- Health and backup screens report unavailable integrations as unavailable; they do not present unsupported storage or offline-sync checks as healthy.
- Sidebar items and routes require the relevant permission, and API authorization independently enforces the same boundary.
- `SYSTEM_ADMIN` cannot access questions, candidate answers, grades, enrollments, exam schedules, or other academic management functions.

## 4. Current functionality and permissions

The application supports **SYSTEM_ADMIN**, **ACADEMIC_REGISTRAR**, **EXAM_OFFICER**, **COMMAND_VIEWER**, **INSTRUCTOR**, and **STUDENT** roles. The legacy **ADMIN** role remains a migration-era super-role. Course-level permissions further restrict which instructors can manage a particular course and which users can view its roster.

| Area | SYSTEM_ADMIN | Academic roles | Instructor/course manager | Student |
|---|---|---|---|---|
| Sign-in | Institution SSO or admin-issued password | Institution SSO or password as configured | Institution SSO or password as configured | Institution SSO or password as configured |
| Dashboard | System health, security activity, user counts, backups | Relevant academic metrics and links | Course metrics and links | Course metrics and links |
| Courses, exams, enrollment, and grades | No access | According to academic permissions | Course-scoped permissions | Enrolled/published records only |
| Users, roles, credentials | Granted user/auth permissions only | Not available unless separately granted | Not available unless separately granted | Not available |
| Audit, health, backups | Granted audit/system permissions only | Not available unless separately granted | Not available unless separately granted | Not available |

The API is the authority for access checks. The browser routes and navigation provide the matching user experience.

## 5. Explicitly out of current scope

Do not present these as implemented capabilities unless separately verified and delivered:

- Announcements, discussion boards, calendar, attendance, certificates, and training-history transcripts.
- AI-based question extraction, OCR, QTI import/export, or downloadable question-pool exports.
- Enforced quiz countdown timers and automatic timeout submission.
- Intake/batch identity fields, milestone qualification badges, sequenced module locks, and downloadable course study packs.
- Command notices, module-progress recommendations, and a deadlines/exams dashboard.
- Weighted grade categories and promotional-board outcomes such as Pass, Referred, or Pending.
- A mobile drawer navigation pattern. The current narrow-screen navigation is horizontally scrollable.
- Full commercial LMS/Sakai feature parity.

The assessment-specific limitations are described in more detail in [`docs/TESTS-AND-QUIZZES.md`](./TESTS-AND-QUIZZES.md). Product planning and broader future scope live in [`docs/PLAN.md`](./PLAN.md).

## 6. Proposed future enhancements

The following are design proposals, not current functionality. Confirm requirements, data ownership, and authorization rules before implementing them.

### 6.1 Military identity and promotional context

- The admin directory supports service number and rank fields. A future candidate-facing profile could also show **Rank/Rate** and **Intake/Batch**.
- Confirm the authoritative source for intake data, who may view or edit it, and how it is kept current before exposing it in the header.
- Use the `gold-100` background and `gold-700` text pairing specifically for verified qualification or cohort milestones, such as **Qualified for Board Exam**, **Distinction**, or **Active Cohort**. Avoid using that badge treatment for generic navigation or status.
- Keep the logo on a solid white backing with a 6–8px radius.

### 6.2 Command Readiness dashboard

The dashboard should help a candidate answer, “What do I need to do today to progress in my course?”

- Put Directing Staff notices near the top in a clear **Routine / Command Notices** panel. This depends on an announcements feature and an authorized publishing workflow.
- Add a **Continue Current Module** action only after module completion and progress tracking rules exist.
- Add an **Upcoming Deadlines & Exams** table with exact local date/time and useful time-to-deadline information. Define the authoritative timezone and how overdue or changed dates are represented.
- Move API health telemetry off the trainee's primary dashboard and into an admin/technical diagnostics area; keep service health available to support staff.

### 6.3 Sequential promotional syllabi and offline study packs

- Show each module as **Completed**, **Current**, or **Locked / Upcoming**, using text and icons as well as color.
- Before locking content, define the completion evidence, prerequisite rules, instructor override, and handling of learners who join late or need remediation.
- Add a **Course Precis & Reference PDFs** area to course details. Show filenames and file sizes before download so learners can make informed choices on mobile data.
- This requires managed file storage, upload/download authorization, file-size/type limits, and a decision about whether packs can be accessed offline. None of these should be implied by the current module/lesson interface.

### 6.4 Promotional assessments and grade reporting

- For timed assessments, provide a persistent, high-contrast countdown and a clear connection/sync warning. Timing and final submission must be enforced by the server, not only by the browser.
- Design answer recovery so a network interruption does not silently discard work. Define when answers are saved locally, when they sync, how conflicts are handled, and when local copies are cleared. Show the candidate whether the latest answer is saved.
- Expand the instructor Gradebook to support approved weighted components such as **Continuous Assessment (CA)**, **Syndicate / Practical Exercises**, and **Final Written Exam**.
- Show outcome labels such as **Pass**, **Referred**, or **Pending** only after the school approves their calculation rules, rounding, missing-grade behavior, and instructor override/audit policy.
- Current assessments can store and show a time limit, but do not enforce a running countdown or automatic timeout submission. The current Gradebook is points-based and does not calculate weighted categories or promotional-board outcomes.

### 6.5 Small-screen navigation

- The current navigation becomes a horizontally scrollable row below the desktop breakpoint; on narrow phones, some destinations may be off-screen.
- Evaluate an accessible slide-over drawer triggered by a clearly labeled **Menu** button. Keep the school logo/name visible in the top bar and list every route available to the current role in the drawer.
- Preserve keyboard operation, focus management, escape-to-close behavior, and the administrator-only visibility rule.
- Confirm the final mobile interaction before implementation; do not rely on horizontal scrolling as the only way to discover top-level sections.

## 7. Source of truth

- Global palette, typography, and panel surface: [`apps/web/src/styles.css`](../apps/web/src/styles.css)
- Application shell and navigation: [`apps/web/src/components/AppShell.tsx`](../apps/web/src/components/AppShell.tsx)
- Routes and role gates: [`apps/web/src/App.tsx`](../apps/web/src/App.tsx)
- Login: [`apps/web/src/pages/Login.tsx`](../apps/web/src/pages/Login.tsx)
- Feature routes and components: `apps/web/src/pages/` and `apps/web/src/components/`
- Assessment workflow and limitations: [`docs/TESTS-AND-QUIZZES.md`](./TESTS-AND-QUIZZES.md)
