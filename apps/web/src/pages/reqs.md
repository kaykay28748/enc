# COMPREHENSIVE LMS RBAC UPDATE: EXAM OFFICER, FINAL GRADES AND ROLE GOVERNANCE

## 1. PROJECT OBJECTIVE

We are upgrading the Learning Management System (LMS) for the Leadership Training School, Eastern Naval Command.

The current Exam Officer implementation focuses primarily on assessment approvals and examination scheduling. This is insufficient for the intended institutional responsibilities of the Examination Office.

The Exam Officer must become the central authority responsible for examination administration, examination governance, final grade processing, results verification, approval, locking and publication.

Use the University of Ghana MIS Web as a functional reference for centralized academic results administration, but design the implementation around the existing LMS architecture and the institution's requirements.

IMPORTANT:
- Do not rebuild the LMS.
- Do not discard existing working functionality.
- Do not introduce duplicate modules or parallel workflows.
- Reuse existing API services, contracts, components and database models wherever possible.
- Inspect the existing implementation before making architectural decisions.
- Preserve existing data and migration history.
- Do not weaken existing authentication or authorization controls.

---

# 2. CRITICAL AUDIT OF EXISTING RBAC

Before implementing changes, conduct a comprehensive audit of all existing roles, permissions, route protection and navigation visibility.

Inspect at least:

- apps/api/src/auth/
- apps/api/src/auth/role-permissions.ts (or the actual permission definition file)
- apps/api/src/auth/role-permissions.test.ts
- apps/api/prisma/schema.prisma
- apps/api/src/app.module.ts
- apps/web/src/App.tsx
- apps/web/src/components/AppShell.tsx
- packages/contracts/src/index.ts

Also inspect the Registrar, Instructor, Student and Administrator modules.

Identify:
1. Existing roles and their responsibilities.
2. Existing permissions assigned to each role.
3. Permissions that overlap unnecessarily.
4. Missing permissions.
5. Backend endpoints that lack appropriate authorization.
6. Frontend routes and navigation that expose unauthorized functionality.
7. Whether the Instructor can modify results after submission.
8. Whether published results can be modified without authorization.
9. Whether the Exam Officer has sufficient access to examination and academic results information.
10. Whether the Administrator has excessive academic privileges.

Produce a clear role-permission assessment before changing the implementation.

## Proposed role responsibilities

### A. Administrator

Responsible for technical and institutional platform administration.

Permissions should include:
- User account management.
- Role and permission assignment.
- Academic session configuration.
- Programme and course configuration.
- Institutional settings.
- System-wide monitoring and reports.
- Account security and access management.

The Administrator should not routinely perform academic grading, assessment approval or official results processing.

Any exceptional academic override must use an explicitly authorized, audited process.

### B. Instructor

Responsible for teaching, course delivery and student assessment.

Permissions should include:
- Access assigned courses.
- Upload and manage course materials.
- Create assignments, quizzes and assessments.
- Submit assessments for Exam Officer approval.
- Grade students.
- Manage assigned course gradebooks.
- Provide student feedback.
- View course performance reports.
- Submit consolidated course results.
- Respond to Exam Officer requests for corrections.
- View the status of submitted results.

Restrictions:
- Cannot approve their own assessments.
- Cannot publish official final results.
- Cannot modify locked final results.
- Cannot access unrelated course gradebooks.
- Cannot silently change submitted results.
- Cannot override Exam Officer decisions.

### C. Exam Officer

Responsible for examination administration and official academic results processing.

Permissions should include:
- Institution-wide examination visibility.
- Assessment review and approval.
- Examination scheduling and venue management.
- Examination conflict monitoring.
- Course results submission monitoring.
- Access to submitted course grade information.
- Final grade verification.
- Authorized final grade adjustments.
- Results approval.
- Results locking.
- Official results publication.
- Results correction management.
- Examination reports.
- Academic performance reports.
- Examination audit history.

The Exam Officer should have the necessary cross-course access to perform examination duties without receiving unrestricted access to unrelated administrative operations.

### D. Registrar

Responsible for student academic records and registration administration.

Permissions should include:
- Student registration records.
- Student programme and course enrollment records.
- Academic record management.
- Student progression records.
- Authorized transcript administration.
- Student academic status.
- Registration reports.

The Registrar should not automatically receive authority to change examination marks or approve assessments.

The Registrar and Exam Officer should cooperate through controlled workflows without silently modifying each other's records.

### E. Student/Trainee

Permissions should include:
- View registered courses.
- Access learning materials.
- Submit assignments.
- Participate in quizzes and examinations.
- View released assessment feedback.
- View officially published results.
- Access academic performance history.
- View authorized academic records.

Students must not access provisional, unpublished or locked internal examination records.

IMPORTANT: Verify actual role names and existing role structures before implementing these responsibilities. Do not introduce duplicate roles if equivalent roles already exist.

---

# 3. EXAM OFFICER MODULE REDESIGN

Expand the current Exam Officer module into a complete Examination Office workspace.

The navigation should contain the following sections:

1. Dashboard
2. Assessment Approvals
3. Examination Schedule
4. Course Results Submissions
5. Final Grade Management
6. Results Verification and Approval
7. Examination Reports
8. Audit Trail

Keep the existing route conventions and application design system.

## A. Exam Officer Dashboard

Redesign the dashboard to represent the full examination workflow.

Primary statistics:

- Pending Assessment Approvals.
- Upcoming Examinations.
- Approved and Locked Examinations.
- Examination Schedule Conflicts.
- Pending Course Results Submissions.
- Results Awaiting Verification.
- Results Awaiting Approval.
- Published Results.

Secondary statistics:

- Active Courses.
- Total Students Registered.
- Completed Course Results Submissions.
- Incomplete Grade Submissions.
- Outstanding Grade Corrections.
- Results Awaiting Publication.

Dashboard sections:

1. Pending Assessment Approvals.
2. Upcoming Examinations.
3. Pending Course Results Submissions.
4. Results Awaiting Verification.
5. Recently Approved Results.
6. Outstanding Grade Corrections.

Each section should link to the relevant management page.

Use real API data. Do not introduce hardcoded dashboard statistics.

Ensure proper loading, empty, error and retry states.

---

# 4. ASSESSMENT APPROVAL WORKFLOW

Retain the existing Assessment Approvals module, but improve its logic.

The workflow should be:

Instructor creates assessment
→ Instructor submits assessment
→ Exam Officer reviews assessment
→ Exam Officer approves or rejects
→ Approved assessment becomes available for publication according to the existing publication rules.

Required actions:

- Approve assessment.
- Reject assessment with a mandatory explanation.
- View assessment details.
- View course and instructor information.
- View submission history.
- View previous review notes.

Important corrections to existing implementation:

1. Only assessments with PENDING_APPROVAL status should display the Approve & Publish action.
2. DRAFT assessments must not be directly approved.
3. Rejection and unpublishing must be separate operations.
4. Unpublishing must require an explanation and appropriate authorization.
5. All approval and rejection actions must be audited.
6. Invalidate the appropriate React Query caches after successful actions.

Do not allow the Exam Officer to approve an assessment that has not been submitted for review.

---

# 5. COURSE RESULTS SUBMISSION WORKFLOW

This is one of the most important new features.

The Instructor must continue grading students through the existing gradebook.

Do not duplicate the grading process.

Introduce a formal course results submission process.

### Instructor workflow

1. Instructor opens an assigned course.
2. Instructor completes grading for assignments, quizzes, practicals and examinations.
3. Instructor reviews the consolidated gradebook.
4. Instructor checks missing marks and incomplete student records.
5. Instructor submits the course results to the Examination Office.
6. The system records the submission date, instructor and academic session.
7. Instructor can track the submission status.
8. If the Exam Officer requests corrections, the Instructor receives the request and can make the necessary changes.
9. Instructor resubmits the corrected results.

Suggested statuses:

- NOT_SUBMITTED
- DRAFT
- SUBMITTED
- UNDER_REVIEW
- CORRECTION_REQUIRED
- RESUBMITTED
- APPROVED
- LOCKED
- PUBLISHED

Adapt these statuses to existing conventions where possible.

A course submission must be associated with:
- Course.
- Academic session.
- Instructor.
- Student result records.
- Submission timestamp.
- Submission version.
- Current status.

Prevent duplicate submissions for the same course and academic session unless the existing business rules explicitly support multiple submissions.

---

# 6. FINAL GRADE MANAGEMENT

Create a dedicated Final Grade Management module for the Exam Officer.

This must not be confused with the Instructor's existing gradebook.

The Instructor's gradebook remains the source of submitted assessment marks.

The Exam Officer receives those marks in a centralized results workspace.

### Required interface

Provide:

- Academic session selector.
- Course selector.
- Programme selector where applicable.
- Student list.
- Student identification number.
- Student name.
- Assessment component marks.
- Total score.
- Final grade.
- Grade status.
- Instructor submission status.
- Verification status.

Allow the Exam Officer to inspect individual student records.

The Exam Officer should be able to:

1. Review submitted grades.
2. Identify missing marks.
3. Identify invalid calculations.
4. Identify students with incomplete assessment records.
5. Verify the final grade calculation.
6. Enter or adjust official grades where authorized.
7. Record a mandatory explanation for every grade adjustment.
8. Compare original submitted grades with adjusted grades.
9. Save work as a draft where appropriate.
10. Submit verified results for approval.

### Grade calculation

Inspect the existing grade calculation and assessment weighting logic before implementation.

Reuse the established grading formula.

Do not invent a new grading scale or assessment weighting system.

If the institution's official grading policy is not represented in the existing application, identify this as a configuration requirement instead of hardcoding assumptions.

The system should support configurable grading policies where appropriate.

### Grade adjustment audit

Every adjustment must preserve:

- Original submitted score.
- Original calculated grade.
- Adjusted score or grade.
- Reason for adjustment.
- User responsible.
- Timestamp.
- Related course.
- Academic session.
- Student record.
- Approval status.

Never silently overwrite an instructor's original marks.

---

# 7. RESULTS VERIFICATION AND APPROVAL

Create a separate Results Verification and Approval module.

The Exam Officer should be able to inspect a complete course results submission before approving it.

Verification checks should include:

- All enrolled students accounted for.
- Missing grades identified.
- Invalid marks identified.
- Assessment components accounted for.
- Grade calculations consistent with the configured policy.
- Duplicate student result records identified.
- Course and academic session verified.
- Outstanding correction requests resolved.

The Exam Officer should be able to:

- Accept verified results.
- Return results for correction.
- Record approval notes.
- Review adjustment history.
- Approve final results.
- Lock approved results.

Where institutional policy requires a second approver, support that as a configurable approval stage rather than assuming the Exam Officer can approve everything alone.

### Result locking

Once results are locked:

- Instructors cannot modify the submitted marks.
- Students cannot access unpublished results.
- Ordinary users cannot edit the locked records.
- Every attempted unauthorized modification must be rejected by the backend.

Reopening locked results must require explicit authorization, a reason and an audit record.

### Publication

Results must only become visible to students after the required approval and publication steps are completed.

Do not automatically publish results immediately after an instructor submits them.

---

# 8. RESULTS CORRECTION MANAGEMENT

Introduce a controlled correction workflow.

The Instructor should be able to request a correction after results have been submitted.

The Exam Officer should be able to review the request.

Each request should include:

- Student.
- Course.
- Academic session.
- Existing grade.
- Requested grade or correction.
- Explanation.
- Requesting instructor.
- Request date.
- Review status.
- Decision and review notes.

Approved changes must be recorded in the audit trail.

If a result has already been published, follow the controlled reopening and republication process.

Never delete historical grade records to implement corrections.

---

# 9. EXAMINATION REPORTS

The Exam Officer should have access to reports including:

- Course results summary.
- Student performance reports.
- Course grade distribution.
- Examination completion reports.
- Outstanding results submissions.
- Missing grades reports.
- Examination schedule reports.
- Grade correction reports.
- Results publication reports.
- Academic session performance summaries.

Reuse existing reporting and export functionality where available.

Ensure report access follows role permissions.

---

# 10. AUDIT TRAIL

Create or extend the audit system to record important examination operations.

Record:

- Assessment approvals.
- Assessment rejections.
- Assessment unpublishing.
- Course result submissions.
- Result verification.
- Grade adjustments.
- Result approvals.
- Result locking.
- Result reopening.
- Results publication.
- Result correction requests.
- Correction approvals and rejections.

Each audit record should contain:

- Acting user.
- Action.
- Affected record.
- Previous value where applicable.
- New value where applicable.
- Reason or note.
- Timestamp.

Audit records must not be editable through ordinary application operations.

---

# 11. FRONTEND AND USER EXPERIENCE

Use the existing design system and component conventions.

Maintain consistency with the current LMS.

Requirements:

- Responsive desktop and mobile layouts.
- Clear status indicators.
- Search and filtering.
- Pagination for large student lists.
- Confirmation dialogs for sensitive actions.
- Clear success and error messages.
- Loading and empty states.
- Accessible forms and buttons.
- Proper table layouts.
- No unnecessary duplication of information.

Use React Query consistently for data fetching, caching and invalidation.

Use existing API helpers and shared contracts.

Do not create mock data to simulate successful operations.

---

# 12. BACKEND AND DATABASE REQUIREMENTS

Inspect existing Prisma models before introducing new models.

Reuse existing entities where possible.

If new data structures are required, design them around:

- Course result submissions.
- Student final result records.
- Result approval history.
- Grade adjustments.
- Result correction requests.
- Result publication records.

Maintain proper relations to users, courses, students and academic sessions.

Requirements:

1. Use database transactions for operations that must succeed or fail together.
2. Validate all incoming data.
3. Enforce role permissions in backend services and controllers.
4. Never rely on frontend visibility as an authorization mechanism.
5. Prevent unauthorized modification of locked results.
6. Maintain historical records.
7. Prevent duplicate or conflicting result submissions.
8. Preserve data integrity.
9. Follow existing pagination and response conventions.
10. Add appropriate database indexes and uniqueness constraints.

Only create migrations when actual schema changes are necessary.

Never edit previously applied migrations.

Never run destructive database resets.

---

# 13. TESTING REQUIREMENTS

Update existing tests and introduce additional tests.

### RBAC tests

Verify that:

- Instructors can only access assigned courses.
- Instructors cannot approve their own assessments.
- Instructors cannot publish official results.
- Exam Officers can review submitted results.
- Exam Officers cannot access unrelated administrator functionality.
- Students cannot access unpublished results.
- Registrar permissions remain appropriately restricted.
- Unauthorized API requests return the correct HTTP errors.

### Examination workflow tests

Test:

- Assessment submission.
- Assessment approval.
- Assessment rejection.
- Invalid draft approval attempts.
- Assessment unpublishing.
- Course results submission.
- Results verification.
- Grade adjustments.
- Results approval.
- Results locking.
- Unauthorized changes to locked results.
- Controlled reopening.
- Results publication.
- Grade correction requests.
- Audit record creation.

### Frontend tests

Test the new Exam Officer dashboard, course results submissions, final grade management and results verification interfaces.

Do not break existing tests.

---

# 14. IMPLEMENTATION STRATEGY

Work systematically.

PHASE 1: Audit existing RBAC, Prisma schema, backend modules, contracts, frontend routes and navigation.

PHASE 2: Identify existing functionality that can be reused and document architectural gaps.

PHASE 3: Implement missing role permissions and backend authorization.

PHASE 4: Implement course results submission by Instructors.

PHASE 5: Implement Exam Officer final grade management.

PHASE 6: Implement results verification, approval, locking and publication.

PHASE 7: Update the Exam Officer dashboard and navigation.

PHASE 8: Implement reports, corrections and audit functionality.

PHASE 9: Run database validation, migration status, API build, backend tests, frontend build and relevant integration tests.

Do not skip phases or introduce unnecessary changes to unrelated modules.

Before creating a new migration, determine whether the existing database structure already supports the functionality.

---

# 15. FINAL DELIVERABLE

When implementation is complete, provide:

1. Summary of existing RBAC problems identified.
2. Updated role-permission matrix.
3. New and modified backend files.
4. New and modified frontend files.
5. Prisma schema changes, if any.
6. Migration names, if any.
7. New API endpoints.
8. Updated frontend routes.
9. New examination workflows.
10. Tests executed and their results.
11. Remaining limitations or decisions requiring institutional confirmation.

IMPORTANT FINAL INSTRUCTION:

The goal is not merely to make the Exam Officer dashboard look better.

The goal is to establish a proper institutional examination management and final results administration system while preserving the existing LMS architecture, Instructor grading workflow, Registrar functionality and strict role-based access control.

Inspect before modifying. Reuse before creating. Preserve historical records. Test every important workflow. Do not report an implementation as complete unless the actual code and relevant tests support that claim.