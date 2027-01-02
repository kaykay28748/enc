import {
  type AddQuestionBankQuestionsInput,
  type AdminUserImportInput,
  type AdminUserImportValidation,
  type AdminUserListQuery,
  type ApiHealth,
  type AssessmentAttempt,
  type AssessmentDetail,
  type AssessmentList,
  type Assignment,
  type AssignmentList,
  type AttachmentList,
  type AttemptList,
  type AuditLogList,
  type AuditLogQuery,
  type AuthConfig,
  type AuthUser,
  adminCredentialResetResultSchema,
  adminUserCreateResultSchema,
  adminUserImportValidationSchema,
  apiErrorSchema,
  apiHealthSchema,
  assessmentAttemptSchema,
  assessmentDetailSchema,
  assessmentListSchema,
  assignmentListSchema,
  assignmentSchema,
  attachmentListSchema,
  attemptListSchema,
  auditCsvExportSchema,
  auditLogListSchema,
  authConfigSchema,
  authUserSchema,
  type Backup,
  type BulkEnrollmentCreateInput,
  type BulkEnrollmentResult,
  backupSchema,
  bulkEnrollmentResultSchema,
  type ChangeAdminUserStatusInput,
  type ChangePasswordInput,
  type CopyQuestionToPoolInput,
  type Course,
  type CourseList,
  type CourseListQuery,
  type CreateAdminUserInput,
  type CreateAssessmentInput,
  type CreateAssignmentInput,
  type CreateCourseInput,
  type CreateEnrollmentInput,
  type CreateExamScheduleInput,
  type CreateLessonInput,
  type CreateModuleInput,
  type CreateQuestionPoolInput,
  type CreateSectionInput,
  type CreateTermInput,
  courseAssignmentsSchema,
  courseListSchema,
  courseSchema,
  type DevLoginInput,
  type Enrollment,
  type EnrollmentCandidateList,
  type EnrollmentList,
  type EnrollmentListQuery,
  type EnrollmentSummary,
  type ExamOfficerAssessmentList,
  type ExamOfficerReports,
  type ExamOfficerSummary,
  eligibleInstructorListSchema,
  enrollmentCandidateListSchema,
  enrollmentListSchema,
  enrollmentSchema,
  enrollmentSummarySchema,
  examOfficerAssessmentListSchema,
  examOfficerReportsSchema,
  examOfficerSummarySchema,
  examScheduleListSchema,
  examScheduleSchema,
  type GradeAttemptInput,
  type Gradebook,
  type GradebookVisibilityInput,
  type GradeSubmissionInput,
  gradebookSchema,
  type Lesson,
  lessonSchema,
  type Module,
  type ModuleList,
  moduleListSchema,
  moduleSchema,
  type OverrideGradeInput,
  type PinIssueResult,
  pinIssueResultSchema,
  type QuestionBankQuestion,
  type QuestionBankQuestionList,
  type QuestionPool,
  type QuestionPoolList,
  questionBankQuestionListSchema,
  questionBankQuestionSchema,
  questionPoolListSchema,
  questionPoolSchema,
  type RegistrarCourseCreateInput,
  type RegistrarOfferingCreateInput,
  type RegistrarPromotionalCourse,
  type RegistrarPromotionalCourseList,
  type RegistrarPromotionalSubject,
  type RegistrarPromotionalSubjectList,
  type RegistrarStudentCreateInput,
  type RegistrarStudentListQuery,
  type ReissuePinInput,
  type ReorderLessonsInput,
  type ReorderModulesInput,
  type ReplaceAdminUserRolesInput,
  type ReplaceModuleInstructorsInput,
  type ResetCredentialsInput,
  type ReviewAssessmentInput,
  registrarCourseSubjectListSchema,
  registrarPromotionalCourseListSchema,
  registrarPromotionalCourseSchema,
  registrarPromotionalSubjectListSchema,
  registrarPromotionalSubjectSchema,
  registrarSummarySchema,
  type Section,
  type SectionList,
  type StudentGradebook,
  type SubmissionList,
  type SubmitAttemptInput,
  type SystemHealth,
  type SystemRole,
  type SystemSummary,
  schedulableExamListSchema,
  sectionListSchema,
  sectionSchema,
  studentGradebookSchema,
  submissionListSchema,
  systemHealthSchema,
  systemSummarySchema,
  type Term,
  type TermList,
  type TermListQuery,
  termListSchema,
  termSchema,
  type UpdateAdminUserInput,
  type UpdateAssessmentInput,
  type UpdateAssignmentInput,
  type UpdateCourseInput,
  type UpdateEnrollmentInput,
  type UpdateExamLockInput,
  type UpdateExamScheduleInput,
  type UpdateLessonInput,
  type UpdateModuleInput,
  type UpdateQuestionBankQuestionInput,
  type UpdateQuestionPoolInput,
  type UpdateSectionInput,
  type UpdateTermInput,
  type UpsertSubmissionInput,
  type UserList,
  type UserListQuery,
  userListSchema,
} from "@enc/contracts";
import { z } from "zod";

interface Parser<T> {
  parse(value: unknown): T;
}

export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function throwApiError(response: Response): Promise<never> {
  let body: unknown = null;

  try {
    body = await response.json();
  } catch {
    body = null;
  }

  const parsed = apiErrorSchema.safeParse(body);

  if (parsed.success) {
    const message = Array.isArray(parsed.data.message)
      ? parsed.data.message.join(", ")
      : parsed.data.message;
    throw new ApiError(response.status, message);
  }

  throw new ApiError(response.status, `Request failed with status ${response.status}.`);
}

async function request<T>(path: string, init: RequestInit, parser: Parser<T>): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");

  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    return throwApiError(response);
  }

  return parser.parse(await response.json());
}

async function requestVoid(path: string, init: RequestInit): Promise<void> {
  const headers = new Headers(init.headers);

  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    return throwApiError(response);
  }
}

async function uploadFiles<T>(path: string, files: File[], parser: Parser<T>): Promise<T> {
  const formData = new FormData();
  for (const file of files) {
    formData.append("files", file);
  }

  const response = await fetch(path, {
    method: "POST",
    body: formData,
    credentials: "include",
  });

  if (!response.ok) {
    return throwApiError(response);
  }

  return parser.parse(await response.json());
}

export function fetchHealth(): Promise<ApiHealth> {
  return request("/api/v1/health", { method: "GET" }, apiHealthSchema);
}

export function fetchAuthConfig(): Promise<AuthConfig> {
  return request("/api/v1/auth/config", { method: "GET" }, authConfigSchema);
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    return await request("/api/v1/auth/me", { method: "GET" }, authUserSchema);
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 401) {
      return null;
    }

    throw error;
  }
}

export function devLogin(input: DevLoginInput): Promise<AuthUser> {
  return request(
    "/api/v1/auth/dev-login",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    authUserSchema,
  );
}

export function passwordLogin(input: { email: string; password: string }): Promise<AuthUser> {
  return request(
    "/api/v1/auth/password-login",
    { method: "POST", body: JSON.stringify(input) },
    authUserSchema,
  );
}

export function pinLogin(input: { serviceNumber: string; pin: string }): Promise<AuthUser> {
  return request(
    "/api/v1/auth/pin-login",
    { method: "POST", body: JSON.stringify(input) },
    authUserSchema,
  );
}

export function changePassword(input: ChangePasswordInput): Promise<AuthUser> {
  return request(
    "/api/v1/auth/change-password",
    { method: "POST", body: JSON.stringify(input) },
    authUserSchema,
  );
}

export function logout(): Promise<void> {
  return requestVoid("/api/v1/auth/logout", { method: "POST" });
}

export function fetchUsers(query: UserListQuery): Promise<UserList> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });

  if (query.q) {
    params.set("q", query.q);
  }
  if (query.role) {
    params.set("role", query.role);
  }

  return request(`/api/v1/users?${params.toString()}`, { method: "GET" }, userListSchema);
}

function adminQueryParams(query: AdminUserListQuery | AuditLogQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === "") continue;
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, String(item));
    } else {
      params.set(key, String(value));
    }
  }
  return params;
}

export function fetchSystemSummary(): Promise<SystemSummary> {
  return request("/api/v1/admin/system/summary", { method: "GET" }, systemSummarySchema);
}

export function fetchAdminUsers(query: AdminUserListQuery) {
  return request(
    `/api/v1/admin/users?${adminQueryParams(query).toString()}`,
    { method: "GET" },
    userListSchema,
  );
}

export function createAdminUser(input: CreateAdminUserInput) {
  return request(
    "/api/v1/admin/users",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    adminUserCreateResultSchema,
  );
}

export function validateAdminImport(
  input: AdminUserImportInput,
): Promise<AdminUserImportValidation> {
  return request(
    "/api/v1/admin/users/import/validate",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    adminUserImportValidationSchema,
  );
}

export function importAdminUsers(input: AdminUserImportInput) {
  return request(
    "/api/v1/admin/users/import",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    adminUserCreateResultSchema,
  );
}

export function updateAdminUser(userId: string, input: UpdateAdminUserInput): Promise<AuthUser> {
  return request(
    `/api/v1/admin/users/${userId}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    authUserSchema,
  );
}

export function replaceAdminUserRoles(
  userId: string,
  input: ReplaceAdminUserRolesInput,
): Promise<AuthUser> {
  return request(
    `/api/v1/admin/users/${userId}/roles`,
    {
      method: "PUT",
      body: JSON.stringify(input),
    },
    authUserSchema,
  );
}

export function changeAdminUserStatus(
  userId: string,
  input: ChangeAdminUserStatusInput,
): Promise<AuthUser> {
  return request(
    `/api/v1/admin/users/${userId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    authUserSchema,
  );
}

export function resetAdminCredentials(userId: string, input: ResetCredentialsInput) {
  return request(
    `/api/v1/admin/users/${userId}/reset-credentials`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    adminCredentialResetResultSchema,
  );
}

export function reissueStudentPin(userId: string, input: ReissuePinInput) {
  return request(
    `/api/v1/admin/users/${userId}/reissue-pin`,
    { method: "POST", body: JSON.stringify(input) },
    pinIssueResultSchema,
  );
}

export function acknowledgePinIssuance(issuanceId: string): Promise<void> {
  return requestVoid(`/api/v1/admin/pin-issuances/${issuanceId}/acknowledge`, {
    method: "POST",
  });
}

export function fetchAuditLogs(query: AuditLogQuery): Promise<AuditLogList> {
  return request(
    `/api/v1/admin/audit-logs?${adminQueryParams(query).toString()}`,
    { method: "GET" },
    auditLogListSchema,
  );
}

export function exportAuditLogs(query: AuditLogQuery): Promise<{ csv: string }> {
  return request(
    "/api/v1/admin/audit-logs/export",
    {
      method: "POST",
      body: JSON.stringify(query),
    },
    auditCsvExportSchema,
  );
}

export function fetchSystemHealth(): Promise<SystemHealth> {
  return request("/api/v1/admin/system/health", { method: "GET" }, systemHealthSchema);
}

export function triggerSystemBackup(): Promise<Backup> {
  return request("/api/v1/admin/system/backups", { method: "POST" }, backupSchema);
}

export function updateUserRole(userId: string, role: SystemRole): Promise<AuthUser> {
  return request(
    `/api/v1/users/${userId}/role`,
    {
      method: "PATCH",
      body: JSON.stringify({ role }),
    },
    authUserSchema,
  );
}

export function updateUserStatus(userId: string, isActive: boolean): Promise<AuthUser> {
  return request(
    `/api/v1/users/${userId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ isActive }),
    },
    authUserSchema,
  );
}

export function fetchTerms(query: TermListQuery): Promise<TermList> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });

  if (query.q) {
    params.set("q", query.q);
  }

  if (query.includeArchived) {
    params.set("includeArchived", "true");
  }

  return request(`/api/v1/terms?${params.toString()}`, { method: "GET" }, termListSchema);
}

export function createTerm(input: CreateTermInput): Promise<Term> {
  return request(
    "/api/v1/terms",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    termSchema,
  );
}

export function updateTerm(termId: string, input: UpdateTermInput): Promise<Term> {
  return request(
    `/api/v1/terms/${termId}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    termSchema,
  );
}

export function archiveTerm(termId: string): Promise<Term> {
  return request(`/api/v1/terms/${termId}/archive`, { method: "POST" }, termSchema);
}

export function restoreTerm(termId: string): Promise<Term> {
  return request(`/api/v1/terms/${termId}/restore`, { method: "POST" }, termSchema);
}

export function fetchCourses(query: CourseListQuery): Promise<CourseList> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });

  if (query.q) {
    params.set("q", query.q);
  }

  if (query.termId) {
    params.set("termId", query.termId);
  }

  if (query.isPromotional !== undefined) {
    params.set("isPromotional", String(query.isPromotional));
  }

  if (query.includeArchived) {
    params.set("includeArchived", "true");
  }

  return request(`/api/v1/courses?${params.toString()}`, { method: "GET" }, courseListSchema);
}

export function fetchCourse(courseId: string): Promise<Course> {
  return request(`/api/v1/courses/${courseId}`, { method: "GET" }, courseSchema);
}

export function createCourse(input: CreateCourseInput): Promise<Course> {
  return request(
    "/api/v1/courses",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    courseSchema,
  );
}

export function updateCourse(courseId: string, input: UpdateCourseInput): Promise<Course> {
  return request(
    `/api/v1/courses/${courseId}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    courseSchema,
  );
}

export function updateCourseDescription(
  courseId: string,
  description: string | null,
): Promise<Course> {
  return request(
    `/api/v1/courses/${courseId}/description`,
    {
      method: "PATCH",
      body: JSON.stringify({ description }),
    },
    courseSchema,
  );
}

export function archiveCourse(courseId: string): Promise<Course> {
  return request(`/api/v1/courses/${courseId}/archive`, { method: "POST" }, courseSchema);
}

export function restoreCourse(courseId: string): Promise<Course> {
  return request(`/api/v1/courses/${courseId}/restore`, { method: "POST" }, courseSchema);
}

export function fetchSections(courseId: string): Promise<SectionList> {
  return request(`/api/v1/courses/${courseId}/sections`, { method: "GET" }, sectionListSchema);
}

export function createSection(courseId: string, input: CreateSectionInput): Promise<Section> {
  return request(
    `/api/v1/courses/${courseId}/sections`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    sectionSchema,
  );
}

export function updateSection(
  courseId: string,
  sectionId: string,
  input: UpdateSectionInput,
): Promise<Section> {
  return request(
    `/api/v1/courses/${courseId}/sections/${sectionId}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    sectionSchema,
  );
}

export function deleteSection(courseId: string, sectionId: string): Promise<void> {
  return requestVoid(`/api/v1/courses/${courseId}/sections/${sectionId}`, {
    method: "DELETE",
  });
}

export function fetchEnrollments(
  courseId: string,
  query: EnrollmentListQuery,
): Promise<EnrollmentList> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });

  if (query.q) {
    params.set("q", query.q);
  }

  if (query.status) {
    params.set("status", query.status);
  }

  if (query.role) {
    params.set("role", query.role);
  }

  return request(
    `/api/v1/courses/${courseId}/enrollments?${params.toString()}`,
    { method: "GET" },
    enrollmentListSchema,
  );
}

export function fetchEnrollmentCandidates(
  courseId: string,
  q?: string,
): Promise<EnrollmentCandidateList> {
  const search = q?.trim();
  const suffix = search ? `?${new URLSearchParams({ q: search }).toString()}` : "";

  return request(
    `/api/v1/courses/${courseId}/enrollments/candidates${suffix}`,
    { method: "GET" },
    enrollmentCandidateListSchema,
  );
}

export function createEnrollment(
  courseId: string,
  input: CreateEnrollmentInput,
): Promise<Enrollment> {
  return request(
    `/api/v1/courses/${courseId}/enrollments`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    enrollmentSchema,
  );
}

export function bulkCreateEnrollments(
  courseId: string,
  input: BulkEnrollmentCreateInput,
): Promise<BulkEnrollmentResult> {
  return request(
    `/api/v1/courses/${courseId}/enrollments/bulk`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    bulkEnrollmentResultSchema,
  );
}

export function updateEnrollment(
  courseId: string,
  enrollmentId: string,
  input: UpdateEnrollmentInput,
): Promise<Enrollment> {
  return request(
    `/api/v1/courses/${courseId}/enrollments/${enrollmentId}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    enrollmentSchema,
  );
}

export function fetchEnrollmentSummary(): Promise<EnrollmentSummary> {
  return request("/api/v1/enrollments/summary", { method: "GET" }, enrollmentSummarySchema);
}

export function fetchModules(courseId: string): Promise<ModuleList> {
  return request(`/api/v1/courses/${courseId}/modules`, { method: "GET" }, moduleListSchema);
}

export function createModule(courseId: string, input: CreateModuleInput): Promise<Module> {
  return request(
    `/api/v1/courses/${courseId}/modules`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    moduleSchema,
  );
}

export function updateModule(
  courseId: string,
  moduleId: string,
  input: UpdateModuleInput,
): Promise<Module> {
  return request(
    `/api/v1/courses/${courseId}/modules/${moduleId}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    moduleSchema,
  );
}

export function reorderModules(courseId: string, input: ReorderModulesInput): Promise<ModuleList> {
  return request(
    `/api/v1/courses/${courseId}/modules/reorder`,
    {
      method: "PUT",
      body: JSON.stringify(input),
    },
    moduleListSchema,
  );
}

export function deleteModule(courseId: string, moduleId: string): Promise<void> {
  return requestVoid(`/api/v1/courses/${courseId}/modules/${moduleId}`, { method: "DELETE" });
}

export function createLesson(
  courseId: string,
  moduleId: string,
  input: CreateLessonInput,
): Promise<Lesson> {
  return request(
    `/api/v1/courses/${courseId}/modules/${moduleId}/lessons`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    lessonSchema,
  );
}

export function updateLesson(
  courseId: string,
  moduleId: string,
  lessonId: string,
  input: UpdateLessonInput,
): Promise<Lesson> {
  return request(
    `/api/v1/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    lessonSchema,
  );
}

export function reorderLessons(
  courseId: string,
  moduleId: string,
  input: ReorderLessonsInput,
): Promise<ModuleList> {
  return request(
    `/api/v1/courses/${courseId}/modules/${moduleId}/lessons/reorder`,
    {
      method: "PUT",
      body: JSON.stringify(input),
    },
    moduleListSchema,
  );
}

export function deleteLesson(courseId: string, moduleId: string, lessonId: string): Promise<void> {
  return requestVoid(`/api/v1/courses/${courseId}/modules/${moduleId}/lessons/${lessonId}`, {
    method: "DELETE",
  });
}

export function fetchAssessments(courseId: string): Promise<AssessmentList> {
  return request(
    `/api/v1/courses/${courseId}/assessments`,
    { method: "GET" },
    assessmentListSchema,
  );
}

export function fetchAssessment(courseId: string, assessmentId: string): Promise<AssessmentDetail> {
  return request(
    `/api/v1/courses/${courseId}/assessments/${assessmentId}`,
    { method: "GET" },
    assessmentDetailSchema,
  );
}

export function fetchQuestionPools(courseId: string): Promise<QuestionPoolList> {
  return request(
    `/api/v1/courses/${courseId}/question-pools`,
    { method: "GET" },
    questionPoolListSchema,
  );
}

export function createQuestionPool(
  courseId: string,
  input: CreateQuestionPoolInput,
): Promise<QuestionPool> {
  return request(
    `/api/v1/courses/${courseId}/question-pools`,
    { method: "POST", body: JSON.stringify(input) },
    questionPoolSchema,
  );
}

export function updateQuestionPool(
  courseId: string,
  poolId: string,
  input: UpdateQuestionPoolInput,
): Promise<QuestionPool> {
  return request(
    `/api/v1/courses/${courseId}/question-pools/${poolId}`,
    { method: "PATCH", body: JSON.stringify(input) },
    questionPoolSchema,
  );
}

export function deleteQuestionPool(courseId: string, poolId: string, force = false): Promise<void> {
  return requestVoid(
    `/api/v1/courses/${courseId}/question-pools/${poolId}${force ? "?force=true" : ""}`,
    {
      method: "DELETE",
    },
  );
}

export function fetchQuestionBankQuestions(
  courseId: string,
  poolId: string,
  filters: {
    q?: string;
    type?: string;
    includeSubPools?: boolean;
    includeArchived?: boolean;
  } = {},
): Promise<QuestionBankQuestionList> {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.type) query.set("type", filters.type);
  if (filters.includeSubPools) query.set("includeSubPools", "true");
  if (filters.includeArchived) query.set("includeArchived", "true");
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(
    `/api/v1/courses/${courseId}/question-pools/${poolId}/questions${suffix}`,
    { method: "GET" },
    questionBankQuestionListSchema,
  );
}

export function addQuestionBankQuestions(
  courseId: string,
  poolId: string,
  input: AddQuestionBankQuestionsInput,
): Promise<QuestionBankQuestionList> {
  return request(
    `/api/v1/courses/${courseId}/question-pools/${poolId}/questions`,
    { method: "POST", body: JSON.stringify(input) },
    questionBankQuestionListSchema,
  );
}

export function updateQuestionBankQuestion(
  courseId: string,
  poolId: string,
  questionId: string,
  input: UpdateQuestionBankQuestionInput,
): Promise<QuestionBankQuestion> {
  return request(
    `/api/v1/courses/${courseId}/question-pools/${poolId}/questions/${questionId}`,
    { method: "PATCH", body: JSON.stringify(input) },
    questionBankQuestionSchema,
  );
}

export function copyQuestionToPool(
  courseId: string,
  poolId: string,
  questionId: string,
  input: CopyQuestionToPoolInput,
): Promise<QuestionBankQuestion> {
  return request(
    `/api/v1/courses/${courseId}/question-pools/${poolId}/questions/${questionId}/copy`,
    { method: "POST", body: JSON.stringify(input) },
    questionBankQuestionSchema,
  );
}

export function deleteQuestionBankQuestion(
  courseId: string,
  poolId: string,
  questionId: string,
): Promise<void> {
  return requestVoid(
    `/api/v1/courses/${courseId}/question-pools/${poolId}/questions/${questionId}`,
    { method: "DELETE" },
  );
}

export function searchQuestionBank(
  courseId: string,
  filters: { q?: string; type?: string; poolId?: string; archived?: boolean } = {},
): Promise<QuestionBankQuestionList> {
  const query = new URLSearchParams();
  if (filters.q) query.set("q", filters.q);
  if (filters.type) query.set("type", filters.type);
  if (filters.poolId) query.set("poolId", filters.poolId);
  if (filters.archived !== undefined) query.set("archived", String(filters.archived));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(
    `/api/v1/courses/${courseId}/question-pools/search/questions${suffix}`,
    { method: "GET" },
    questionBankQuestionListSchema,
  );
}

export function createAssessment(
  courseId: string,
  input: CreateAssessmentInput,
): Promise<AssessmentDetail> {
  return request(
    `/api/v1/courses/${courseId}/assessments`,
    { method: "POST", body: JSON.stringify(input) },
    assessmentDetailSchema,
  );
}

export function updateAssessment(
  courseId: string,
  assessmentId: string,
  input: UpdateAssessmentInput,
): Promise<AssessmentDetail> {
  return request(
    `/api/v1/courses/${courseId}/assessments/${assessmentId}`,
    { method: "PATCH", body: JSON.stringify(input) },
    assessmentDetailSchema,
  );
}

export function deleteAssessment(courseId: string, assessmentId: string): Promise<void> {
  return requestVoid(`/api/v1/courses/${courseId}/assessments/${assessmentId}`, {
    method: "DELETE",
  });
}

export function startAssessmentAttempt(
  courseId: string,
  assessmentId: string,
): Promise<AssessmentAttempt> {
  return request(
    `/api/v1/courses/${courseId}/assessments/${assessmentId}/attempts`,
    { method: "POST" },
    assessmentAttemptSchema,
  );
}

export function fetchAssessmentAttempts(
  courseId: string,
  assessmentId: string,
): Promise<AttemptList> {
  return request(
    `/api/v1/courses/${courseId}/assessments/${assessmentId}/attempts`,
    { method: "GET" },
    attemptListSchema,
  );
}

export function saveAssessmentAttemptProgress(
  courseId: string,
  assessmentId: string,
  attemptId: string,
  input: SubmitAttemptInput,
): Promise<AssessmentAttempt> {
  return request(
    `/api/v1/courses/${courseId}/assessments/${assessmentId}/attempts/${attemptId}/save`,
    { method: "PUT", body: JSON.stringify(input) },
    assessmentAttemptSchema,
  );
}

export function submitAssessmentAttempt(
  courseId: string,
  assessmentId: string,
  attemptId: string,
  input: SubmitAttemptInput,
): Promise<AssessmentAttempt> {
  return request(
    `/api/v1/courses/${courseId}/assessments/${assessmentId}/attempts/${attemptId}/submit`,
    { method: "PUT", body: JSON.stringify(input) },
    assessmentAttemptSchema,
  );
}

export function gradeAssessmentAttempt(
  courseId: string,
  assessmentId: string,
  attemptId: string,
  input: GradeAttemptInput,
): Promise<AssessmentAttempt> {
  return request(
    `/api/v1/courses/${courseId}/assessments/${assessmentId}/attempts/${attemptId}/grade`,
    { method: "PUT", body: JSON.stringify(input) },
    assessmentAttemptSchema,
  );
}

export function fetchAssignments(courseId: string): Promise<AssignmentList> {
  return request(
    `/api/v1/courses/${courseId}/assignments`,
    { method: "GET" },
    assignmentListSchema,
  );
}

export function createAssignment(
  courseId: string,
  input: CreateAssignmentInput,
): Promise<Assignment> {
  return request(
    `/api/v1/courses/${courseId}/assignments`,
    { method: "POST", body: JSON.stringify(input) },
    assignmentSchema,
  );
}

export function updateAssignment(
  courseId: string,
  assignmentId: string,
  input: UpdateAssignmentInput,
): Promise<Assignment> {
  return request(
    `/api/v1/courses/${courseId}/assignments/${assignmentId}`,
    { method: "PATCH", body: JSON.stringify(input) },
    assignmentSchema,
  );
}

export function deleteAssignment(courseId: string, assignmentId: string): Promise<void> {
  return requestVoid(`/api/v1/courses/${courseId}/assignments/${assignmentId}`, {
    method: "DELETE",
  });
}

export function submitAssignment(
  courseId: string,
  assignmentId: string,
  input: UpsertSubmissionInput,
): Promise<{ id: string }> {
  return request(
    `/api/v1/courses/${courseId}/assignments/${assignmentId}/submission`,
    { method: "PUT", body: JSON.stringify(input) },
    { parse: (v: unknown) => v as { id: string } },
  );
}

export function uploadAssignmentAttachments(
  courseId: string,
  assignmentId: string,
  files: File[],
): Promise<AttachmentList> {
  return uploadFiles(
    `/api/v1/courses/${courseId}/assignments/${assignmentId}/attachments`,
    files,
    attachmentListSchema,
  );
}

export async function deleteAssignmentAttachment(
  courseId: string,
  assignmentId: string,
  attachmentId: string,
): Promise<void> {
  try {
    await requestVoid(
      `/api/v1/courses/${courseId}/assignments/${assignmentId}/attachments/${attachmentId}`,
      { method: "DELETE" },
    );
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) return;
    throw error;
  }
}

export function uploadSubmissionAttachments(
  courseId: string,
  assignmentId: string,
  files: File[],
): Promise<AttachmentList> {
  return uploadFiles(
    `/api/v1/courses/${courseId}/assignments/${assignmentId}/submission/attachments`,
    files,
    attachmentListSchema,
  );
}

export async function deleteSubmissionAttachment(
  courseId: string,
  assignmentId: string,
  attachmentId: string,
): Promise<void> {
  try {
    await requestVoid(
      `/api/v1/courses/${courseId}/assignments/${assignmentId}/submission/attachments/${attachmentId}`,
      { method: "DELETE" },
    );
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) return;
    throw error;
  }
}

export function attachmentDownloadUrl(courseId: string, attachmentId: string): string {
  return `/api/v1/courses/${courseId}/attachments/${attachmentId}/download`;
}

export function fetchSubmissions(courseId: string, assignmentId: string): Promise<SubmissionList> {
  return request(
    `/api/v1/courses/${courseId}/assignments/${assignmentId}/submissions`,
    { method: "GET" },
    submissionListSchema,
  );
}

export function gradeSubmission(
  courseId: string,
  assignmentId: string,
  studentId: string,
  input: GradeSubmissionInput,
): Promise<void> {
  return requestVoid(
    `/api/v1/courses/${courseId}/assignments/${assignmentId}/submissions/${studentId}/grade`,
    { method: "PUT", body: JSON.stringify(input) },
  );
}

export function fetchGradebook(courseId: string): Promise<Gradebook> {
  return request(`/api/v1/courses/${courseId}/gradebook`, { method: "GET" }, gradebookSchema);
}

export function fetchStudentGradebook(courseId: string): Promise<StudentGradebook> {
  return request(
    `/api/v1/courses/${courseId}/gradebook/student`,
    { method: "GET" },
    studentGradebookSchema,
  );
}

export function updateGradebookItemVisibility(
  courseId: string,
  itemId: string,
  input: GradebookVisibilityInput,
): Promise<void> {
  return requestVoid(`/api/v1/courses/${courseId}/gradebook/items/${itemId}/visibility`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function fetchRegistrarSummary() {
  return request("/api/v1/registrar/summary", { method: "GET" }, registrarSummarySchema);
}

export function fetchRegistrarStudents(query: RegistrarStudentListQuery) {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.q) params.set("q", query.q);
  return request(
    `/api/v1/registrar/students?${params.toString()}`,
    { method: "GET" },
    userListSchema,
  );
}

export function registerRegistrarStudent(
  input: RegistrarStudentCreateInput,
): Promise<PinIssueResult> {
  return request(
    "/api/v1/registrar/students",
    { method: "POST", body: JSON.stringify(input) },
    pinIssueResultSchema,
  );
}

export function createRegistrarTerm(input: CreateTermInput) {
  return request(
    "/api/v1/registrar/terms",
    { method: "POST", body: JSON.stringify(input) },
    termSchema,
  );
}

export function fetchRegistrarPromotionalCourses(): Promise<RegistrarPromotionalCourseList> {
  return request(
    "/api/v1/registrar/promotional-courses",
    { method: "GET" },
    registrarPromotionalCourseListSchema,
  );
}

export function createRegistrarPromotionalCourse(
  input: RegistrarCourseCreateInput,
): Promise<RegistrarPromotionalCourse> {
  return request(
    "/api/v1/registrar/promotional-courses",
    { method: "POST", body: JSON.stringify(input) },
    registrarPromotionalCourseSchema,
  );
}

export function fetchRegistrarPromotionalSubjects(
  promotionalCourseId: string,
): Promise<RegistrarPromotionalSubjectList> {
  return request(
    `/api/v1/registrar/promotional-courses/${promotionalCourseId}/subjects`,
    { method: "GET" },
    registrarPromotionalSubjectListSchema,
  );
}

export function createRegistrarPromotionalSubject(
  promotionalCourseId: string,
  input: CreateModuleInput,
): Promise<RegistrarPromotionalSubject> {
  return request(
    `/api/v1/registrar/promotional-courses/${promotionalCourseId}/subjects`,
    { method: "POST", body: JSON.stringify(input) },
    registrarPromotionalSubjectSchema,
  );
}

export function createRegistrarCourseOffering(
  promotionalCourseId: string,
  input: RegistrarOfferingCreateInput,
): Promise<Course> {
  return request(
    `/api/v1/registrar/promotional-courses/${promotionalCourseId}/offerings`,
    { method: "POST", body: JSON.stringify(input) },
    courseSchema,
  );
}

export function fetchRegistrarCourseSubjects(courseId: string) {
  return request(
    `/api/v1/registrar/courses/${courseId}/subjects`,
    { method: "GET" },
    registrarCourseSubjectListSchema,
  );
}

export function fetchCourseAssignments(courseId: string) {
  return request(
    `/api/v1/registrar/courses/${courseId}/assignments`,
    { method: "GET" },
    courseAssignmentsSchema,
  );
}

export function replaceModuleInstructors(
  courseId: string,
  moduleId: string,
  input: ReplaceModuleInstructorsInput,
) {
  return request(
    `/api/v1/registrar/courses/${courseId}/modules/${moduleId}/instructors`,
    { method: "PUT", body: JSON.stringify(input) },
    courseAssignmentsSchema,
  );
}

export function fetchEligibleInstructors(q?: string) {
  const suffix = q?.trim() ? `?${new URLSearchParams({ q: q.trim() }).toString()}` : "";
  return request(
    `/api/v1/registrar/instructors${suffix}`,
    { method: "GET" },
    eligibleInstructorListSchema,
  );
}

export function fetchExamSchedules() {
  return request("/api/v1/registrar/exam-schedules", { method: "GET" }, examScheduleListSchema);
}

export function fetchSchedulableExams(courseId: string) {
  return request(
    `/api/v1/registrar/courses/${courseId}/schedulable-exams`,
    { method: "GET" },
    schedulableExamListSchema,
  );
}

export function createExamSchedule(courseId: string, input: CreateExamScheduleInput) {
  return request(
    `/api/v1/registrar/courses/${courseId}/exam-schedules`,
    { method: "POST", body: JSON.stringify(input) },
    examScheduleSchema,
  );
}

export function updateExamSchedule(examId: string, input: UpdateExamScheduleInput) {
  return request(
    `/api/v1/registrar/exams/${examId}/schedule`,
    { method: "PATCH", body: JSON.stringify(input) },
    examScheduleSchema,
  );
}

export function updateExamLock(examId: string, input: UpdateExamLockInput) {
  return request(
    `/api/v1/registrar/exams/${examId}/lock`,
    { method: "PATCH", body: JSON.stringify(input) },
    examScheduleSchema,
  );
}

export function fetchExamOfficerSummary(): Promise<ExamOfficerSummary> {
  return request("/api/v1/exam-officer/summary", { method: "GET" }, examOfficerSummarySchema);
}

export function fetchExamOfficerAssessments(
  status: "DRAFT" | "PENDING_APPROVAL" | "PUBLISHED" | "ALL" = "PENDING_APPROVAL",
): Promise<ExamOfficerAssessmentList> {
  return request(
    `/api/v1/exam-officer/assessments?status=${status}`,
    { method: "GET" },
    examOfficerAssessmentListSchema,
  );
}

export function submitAssessmentForApproval(
  courseId: string,
  assessmentId: string,
): Promise<AssessmentDetail> {
  return request(
    `/api/v1/courses/${courseId}/assessments/${assessmentId}/submit`,
    { method: "PUT" },
    assessmentDetailSchema,
  );
}

export function reviewAssessment(
  courseId: string,
  assessmentId: string,
  input: ReviewAssessmentInput,
): Promise<AssessmentDetail> {
  return request(
    `/api/v1/courses/${courseId}/assessments/${assessmentId}/review`,
    { method: "PUT", body: JSON.stringify(input) },
    assessmentDetailSchema,
  );
}

export function overrideGrade(
  courseId: string,
  itemId: string,
  studentId: string,
  input: OverrideGradeInput,
): Promise<void> {
  return requestVoid(
    `/api/v1/courses/${courseId}/gradebook/items/${itemId}/students/${studentId}/override`,
    { method: "PUT", body: JSON.stringify(input) },
  );
}

// ─── Exam Officer reports ───────────────────────────────────────────────────

export function fetchExamOfficerReports(termId?: string): Promise<ExamOfficerReports> {
  const suffix = termId ? `?${new URLSearchParams({ termId }).toString()}` : "";
  return request(
    `/api/v1/exam-officer/reports${suffix}`,
    { method: "GET" },
    examOfficerReportsSchema,
  );
}

// ─── Exam Officer result submissions / corrections / audit ─────────────────

export function fetchExamOfficerResultSubmissions(status = "ALL") {
  return request(
    `/api/v1/exam-officer/result-submissions?status=${encodeURIComponent(status)}`,
    { method: "GET" },
    z.object({ items: z.array(z.any()) }) as any,
  );
}
export function fetchExamOfficerResultSubmission(id: string) {
  return request(
    `/api/v1/exam-officer/result-submissions/${id}`,
    { method: "GET" },
    z.any() as any,
  );
}
export function prepareExamOfficerResultSubmission(input: { courseId: string; termId: string }) {
  return request(
    `/api/v1/exam-officer/result-submissions/prepare`,
    { method: "POST", body: JSON.stringify(input) },
    z.any() as any,
  );
}
export function verifyExamOfficerResultSubmission(id: string, note?: string) {
  return request(
    `/api/v1/exam-officer/result-submissions/${id}/verify`,
    { method: "PUT", body: JSON.stringify({ note }) },
    z.any() as any,
  );
}
export function returnExamOfficerResultSubmission(id: string, note: string) {
  return request(
    `/api/v1/exam-officer/result-submissions/${id}/return`,
    { method: "PUT", body: JSON.stringify({ note }) },
    z.any() as any,
  );
}
export function approveExamOfficerResultSubmission(id: string, note?: string) {
  return request(
    `/api/v1/exam-officer/result-submissions/${id}/approve`,
    { method: "PUT", body: JSON.stringify({ note }) },
    z.any() as any,
  );
}
export function lockExamOfficerResultSubmission(id: string) {
  return request(
    `/api/v1/exam-officer/result-submissions/${id}/lock`,
    { method: "PUT", body: JSON.stringify({}) },
    z.any() as any,
  );
}
export function publishExamOfficerResultSubmission(id: string) {
  return request(
    `/api/v1/exam-officer/result-submissions/${id}/publish`,
    { method: "PUT", body: JSON.stringify({}) },
    z.any() as any,
  );
}
export function reopenExamOfficerResultSubmission(id: string, note: string) {
  return request(
    `/api/v1/exam-officer/result-submissions/${id}/reopen`,
    { method: "PUT", body: JSON.stringify({ note }) },
    z.any() as any,
  );
}
export function adjustExamOfficerResultRecord(
  id: string,
  recordId: string,
  input: { totalScore?: number | null; finalGrade?: string | null; reason: string },
) {
  return request(
    `/api/v1/exam-officer/result-submissions/${id}/records/${recordId}/adjust`,
    { method: "PUT", body: JSON.stringify(input) },
    z.any() as any,
  );
}
export function fetchExamOfficerCorrections(status = "PENDING") {
  return request(
    `/api/v1/exam-officer/corrections?status=${encodeURIComponent(status)}`,
    { method: "GET" },
    z.object({ items: z.array(z.any()) }) as any,
  );
}
export function reviewExamOfficerCorrection(
  id: string,
  input: { decision: "APPROVE" | "REJECT"; note?: string },
) {
  return request(
    `/api/v1/exam-officer/corrections/${id}/review`,
    { method: "PUT", body: JSON.stringify(input) },
    z.any() as any,
  );
}
export function fetchExamOfficerAudit() {
  return request(
    `/api/v1/exam-officer/audit`,
    { method: "GET" },
    z.object({ items: z.array(z.any()) }) as any,
  );
}
export function fetchCourseResultSubmission(courseId: string) {
  return request(
    `/api/v1/courses/${courseId}/results/submission`,
    { method: "GET" },
    z.any() as any,
  );
}
export function submitCourseResults(courseId: string) {
  return request(
    `/api/v1/courses/${courseId}/results/submission/submit`,
    { method: "POST" },
    z.any() as any,
  );
}
export function requestCourseResultCorrection(
  courseId: string,
  input: { studentId: string; requestedScore?: number; requestedGrade?: string; reason: string },
) {
  return request(
    `/api/v1/courses/${courseId}/results/corrections`,
    { method: "POST", body: JSON.stringify(input) },
    z.any() as any,
  );
}
