import { z } from "zod";

export const apiHealthSchema = z.object({
  status: z.literal("ok"),
  version: z.string().min(1),
  timestamp: z.string().min(1),
});

export type ApiHealth = z.infer<typeof apiHealthSchema>;

export const notificationJobSchema = z.object({
  type: z.literal("email"),
  to: z.string().email(),
  subject: z.string().min(1),
  body: z.string().min(1),
});

export type NotificationJob = z.infer<typeof notificationJobSchema>;

export const systemRoleSchema = z.enum([
  "ADMIN", // legacy alias for SYSTEM_ADMIN (migration compatibility)
  "SYSTEM_ADMIN",
  "ACADEMIC_REGISTRAR",
  "EXAM_OFFICER",
  "COMMAND_VIEWER",
  "INSTRUCTOR",
  "STUDENT",
]);

export type SystemRole = z.infer<typeof systemRoleSchema>;

export const permissionSchema = z.enum([
  "user:read",
  "user:create",
  "user:update",
  "user:role_assign",
  "user:status_change",
  "auth:reset_credentials",
  "user:manage",
  "role:assign",
  "cohort:read",
  "cohort:manage",
  "candidate:register",
  "term:create",
  "intake:read",
  "intake:create",
  "intake:update",
  "course:structure_manage",
  "enrollment:manage",
  "course:structure_read",
  "instructor:assign",
  "exam:schedule",
  "attendance:read",
  "course:read",
  "course:manage",
  "content:read",
  "content:manage",
  "assessment:read",
  "assessment:manage",
  "assessment:approve",
  "grade:read",
  "grade:manage",
  "grade:override",
  "audit:read",
  "system:health_read",
  "system:backup_trigger",
  "system:configure",
]);

export type Permission = z.infer<typeof permissionSchema>;

export const rolePermissions: Record<SystemRole, readonly Permission[]> = {
  ADMIN: [
    "user:read",
    "user:create",
    "user:update",
    "user:role_assign",
    "user:status_change",
    "auth:reset_credentials",
    "user:manage",
    "role:assign",
    "cohort:read",
    "cohort:manage",
    "enrollment:manage",
    "course:read",
    "course:manage",
    "content:read",
    "content:manage",
    "assessment:read",
    "assessment:manage",
    "assessment:approve",
    "grade:read",
    "grade:manage",
    "grade:override",
    "audit:read",
    "system:health_read",
    "system:backup_trigger",
    "system:configure",
  ], // legacy bootstrap alias; treated as SYSTEM_ADMIN during migration
  SYSTEM_ADMIN: [
    "user:read",
    "user:create",
    "user:update",
    "user:role_assign",
    "user:status_change",
    "auth:reset_credentials",
    "audit:read",
    "system:health_read",
    "system:backup_trigger",
  ],
  ACADEMIC_REGISTRAR: [
    "candidate:register",
    "term:create",
    "intake:read",
    "intake:create",
    "intake:update",
    "course:structure_manage",
    "enrollment:manage",
    "course:structure_read",
    "instructor:assign",
    "exam:schedule",
    "attendance:read",
  ],
  EXAM_OFFICER: [
    "course:read",
    "content:read",
    "assessment:read",
    "assessment:manage",
    "assessment:approve",
    "grade:read",
    "grade:manage",
    "grade:override",
    "audit:read",
  ],
  COMMAND_VIEWER: ["cohort:read", "course:read", "assessment:read", "grade:read", "audit:read"],
  INSTRUCTOR: ["course:read", "content:read", "content:manage", "assessment:read", "assessment:manage", "grade:read", "grade:manage"],
  STUDENT: ["course:read", "content:read", "assessment:read", "grade:read"],
};

export function normalizeSystemRole(role: SystemRole): Exclude<SystemRole, "ADMIN"> {
  return role === "ADMIN" ? "SYSTEM_ADMIN" : role;
}

export function permissionsForRoles(roles: readonly SystemRole[]): Permission[] {
  const set = new Set<Permission>();
  for (const role of roles) {
    for (const permission of rolePermissions[role] ?? []) set.add(permission);
  }
  return [...set];
}

export function hasPermission(
  roles: readonly SystemRole[] | SystemRole | undefined,
  permission: Permission,
): boolean {
  if (!roles) return false;
  const list = Array.isArray(roles) ? roles : [roles];
  return permissionsForRoles(list).includes(permission);
}

export const authUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string().min(1),
  systemRole: systemRoleSchema,
  roles: z.array(systemRoleSchema).default([]),
  permissions: z.array(permissionSchema).default([]),
  isActive: z.boolean(),
  serviceNumber: z.string().nullable().optional(),
  rank: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "TRANSFERRED"]).optional(),
  locked: z.boolean().optional(),
  lastLoginAt: z.string().nullable(),
});

export type AuthUser = z.infer<typeof authUserSchema>;

export const authConfigSchema = z.object({
  devAuthEnabled: z.boolean(),
  ssoEnabled: z.boolean(),
  passwordAuthEnabled: z.boolean(),
});

export type AuthConfig = z.infer<typeof authConfigSchema>;

export const devLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  displayName: z.string().trim().min(1).max(120),
  role: systemRoleSchema.default("STUDENT"),
});

export type DevLoginInput = z.infer<typeof devLoginSchema>;

export const passwordLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});
export type PasswordLoginInput = z.infer<typeof passwordLoginSchema>;

export const userListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  role: systemRoleSchema.optional(),
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "TRANSFERRED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type UserListQuery = z.infer<typeof userListQuerySchema>;

export const userListSchema = z.object({
  items: z.array(authUserSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export type UserList = z.infer<typeof userListSchema>;

export const registrarStudentListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type RegistrarStudentListQuery = z.infer<typeof registrarStudentListQuerySchema>;

export const registrarStudentCreateSchema = z.object({
  serviceNumber: z.string().trim().min(1).max(40).transform((value) => value.toUpperCase()),
  rank: z.string().trim().min(1).max(80),
  displayName: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(40).nullable().optional(),
}).strict();
export type RegistrarStudentCreateInput = z.infer<typeof registrarStudentCreateSchema>;

export const updateUserRoleSchema = z.object({
  role: systemRoleSchema,
});

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;

export const accountStatusSchema = z.enum(["PENDING", "ACTIVE", "SUSPENDED", "TRANSFERRED"]);
export type AccountStatus = z.infer<typeof accountStatusSchema>;

export const adminAssignableRoleSchema = z.enum([
  "SYSTEM_ADMIN",
  "ACADEMIC_REGISTRAR",
  "EXAM_OFFICER",
  "COMMAND_VIEWER",
  "INSTRUCTOR",
  "STUDENT",
]);

export const adminUserFieldsSchema = z.object({
  serviceNumber: z.string().trim().min(1).max(40).transform((value) => value.toUpperCase()),
  rank: z.string().trim().min(1).max(80),
  displayName: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(40).nullable().optional(),
});

export const createAdminUserSchema = adminUserFieldsSchema.extend({
  roles: z.array(adminAssignableRoleSchema).min(1).max(6),
  reason: z.string().trim().max(500).optional(),
}).refine((value) => !value.roles.includes("SYSTEM_ADMIN") || Boolean(value.reason), {
  message: "A reason is required when assigning a System Admin role.",
  path: ["reason"],
});
export type CreateAdminUserInput = z.infer<typeof createAdminUserSchema>;

export const adminUserImportSchema = z.object({
  users: z.array(createAdminUserSchema).min(1).max(500),
});
export type AdminUserImportInput = z.infer<typeof adminUserImportSchema>;

export const adminUserImportValidationSchema = z.object({
  valid: z.boolean(),
  errors: z.array(z.object({ row: z.number().int().positive(), message: z.string() })),
});
export type AdminUserImportValidation = z.infer<typeof adminUserImportValidationSchema>;

export const updateAdminUserSchema = adminUserFieldsSchema.partial();
export type UpdateAdminUserInput = z.infer<typeof updateAdminUserSchema>;

export const replaceAdminUserRolesSchema = z.object({
  roles: z.array(adminAssignableRoleSchema).min(1).max(6),
  reason: z.string().trim().max(500).optional(),
});
export type ReplaceAdminUserRolesInput = z.infer<typeof replaceAdminUserRolesSchema>;

export const changeAdminUserStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED", "TRANSFERRED"]),
  reason: z.string().trim().min(1).max(500),
});
export type ChangeAdminUserStatusInput = z.infer<typeof changeAdminUserStatusSchema>;

export const resetCredentialsSchema = z.object({
  reason: z.string().trim().min(1).max(500),
});
export type ResetCredentialsInput = z.infer<typeof resetCredentialsSchema>;

export const adminUserListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  role: adminAssignableRoleSchema.optional(),
  status: accountStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;

export const auditLogQuerySchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  actor: z.string().trim().max(120).optional(),
  action: z.preprocess(
    (value) => (typeof value === "string" ? [value] : value),
    z.array(z.string().trim().min(1).max(120)).optional(),
  ),
  targetId: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).refine((value) => !value.from || !value.to || value.from <= value.to, {
  message: "The start time must be before the end time.",
  path: ["to"],
});
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;

export const auditLogSchema = z.object({
  id: z.string().uuid(),
  timestamp: z.string().datetime(),
  actor: z.object({
    id: z.string().uuid().nullable(),
    displayName: z.string().nullable(),
    email: z.string().nullable(),
    rank: z.string().nullable(),
    role: z.string().nullable(),
  }),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  summary: z.string(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  reason: z.string().nullable(),
  beforeState: z.unknown().nullable(),
  afterState: z.unknown().nullable(),
});
export type AuditLog = z.infer<typeof auditLogSchema>;

export const auditLogListSchema = z.object({
  items: z.array(auditLogSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type AuditLogList = z.infer<typeof auditLogListSchema>;

export const serviceHealthSchema = z.object({
  name: z.string(),
  status: z.enum(["ONLINE", "DEGRADED", "OFFLINE", "UNAVAILABLE"]),
  latencyMs: z.number().nonnegative().nullable(),
  uptimeSeconds: z.number().nonnegative().nullable(),
  detail: z.string().nullable(),
});
export type ServiceHealth = z.infer<typeof serviceHealthSchema>;

export const systemHealthSchema = z.object({
  services: z.array(serviceHealthSchema),
  failedJobs24h: z.number().int().nonnegative().nullable(),
  backupHistory: z.array(z.object({
    id: z.string().uuid(),
    triggeredBy: z.string(),
    sizeBytes: z.number().int().nonnegative().nullable(),
    status: z.enum(["RUNNING", "SUCCEEDED", "FAILED"]),
    createdAt: z.string().datetime(),
  })),
});
export type SystemHealth = z.infer<typeof systemHealthSchema>;

export const systemSummarySchema = z.object({
  activeUsers: z.object({ total: z.number().int().nonnegative(), candidates: z.number().int().nonnegative(), staff: z.number().int().nonnegative() }),
  suspendedOrLocked: z.number().int().nonnegative(),
  failedJobs24h: z.number().int().nonnegative().nullable(),
  lastBackup: z.object({ createdAt: z.string().datetime(), status: z.enum(["RUNNING", "SUCCEEDED", "FAILED"]) }).nullable(),
  recentEvents: z.array(auditLogSchema).max(8),
  services: z.array(serviceHealthSchema),
});
export type SystemSummary = z.infer<typeof systemSummarySchema>;

export const backupSchema = z.object({
  id: z.string().uuid(),
  triggeredBy: z.string(),
  sizeBytes: z.number().int().nonnegative().nullable(),
  status: z.enum(["RUNNING", "SUCCEEDED", "FAILED"]),
  createdAt: z.string().datetime(),
});
export type Backup = z.infer<typeof backupSchema>;

export const backupListSchema = z.object({ items: z.array(backupSchema) });
export type BackupList = z.infer<typeof backupListSchema>;

export const adminUserCreateResultSchema = z.object({
  items: z.array(z.object({ user: authUserSchema, temporaryPassword: z.string().min(1) })),
});

export const adminCredentialResetResultSchema = z.object({
  user: authUserSchema,
  temporaryPassword: z.string().min(1),
});

export const auditCsvExportSchema = z.object({ csv: z.string() });

const isoDateTimeSchema = z.string().datetime({ offset: true });

export const termInputSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema,
  })
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: "End date must be after start date.",
    path: ["endsAt"],
  });

export const createTermSchema = termInputSchema;
export const updateTermSchema = termInputSchema;

export type CreateTermInput = z.infer<typeof createTermSchema>;
export type UpdateTermInput = z.infer<typeof updateTermSchema>;

export const termListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  includeArchived: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type TermListQuery = z.infer<typeof termListQuerySchema>;

export const termSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  archivedAt: z.string().datetime().nullable(),
  courseCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Term = z.infer<typeof termSchema>;

export const termListSchema = z.object({
  items: z.array(termSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export type TermList = z.infer<typeof termListSchema>;

const courseDescriptionSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.string().trim().max(5000).nullable().optional(),
);

export const courseInputSchema = z.object({
  termId: z.string().uuid(),
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers, and hyphens only.")
    .transform((value) => value.toUpperCase()),
  title: z.string().trim().min(1).max(160),
  description: courseDescriptionSchema,
  instructorId: z.string().uuid().optional(),
});

export const createCourseSchema = courseInputSchema;
export const updateCourseSchema = courseInputSchema;
export const registrarCourseCreateSchema = courseInputSchema.omit({ termId: true }).extend({
  instructorId: z.string().uuid(),
  trainingPeriod: termInputSchema,
});

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type RegistrarCourseCreateInput = z.infer<typeof registrarCourseCreateSchema>;

export const courseListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  termId: z.string().uuid().optional(),
  isPromotional: z
    .union([
      z.boolean(),
      z.enum(["true", "false"]).transform((value) => value === "true"),
    ])
    .optional(),
  includeArchived: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type CourseListQuery = z.infer<typeof courseListQuerySchema>;

export const courseTermSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
});

export type CourseTerm = z.infer<typeof courseTermSchema>;

export const courseInstructorSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().min(1),
  email: z.string().email(),
});

export type CourseInstructor = z.infer<typeof courseInstructorSchema>;

export const courseSchema = z.object({
  id: z.string().uuid(),
  termId: z.string().uuid(),
  code: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullable(),
  isPromotional: z.boolean(),
  instructorId: z.string().uuid(),
  archivedAt: z.string().datetime().nullable(),
  term: courseTermSchema,
  instructor: courseInstructorSchema,
  access: z.object({
    canManageCourse: z.boolean(),
    canViewRoster: z.boolean(),
    canManageEnrollments: z.boolean(),
    canArchiveCourse: z.boolean(),
  }),
  sectionCount: z.number().int().nonnegative(),
  enrollmentCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Course = z.infer<typeof courseSchema>;

export const courseListSchema = z.object({
  items: z.array(courseSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export type CourseList = z.infer<typeof courseListSchema>;

export const courseRoleSchema = z.enum(["INSTRUCTOR", "STUDENT"]);

export type CourseRole = z.infer<typeof courseRoleSchema>;

export const enrollmentStatusSchema = z.enum(["ACTIVE", "INACTIVE"]);

export type EnrollmentStatus = z.infer<typeof enrollmentStatusSchema>;

export const sectionInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export const createSectionSchema = sectionInputSchema;
export const updateSectionSchema = sectionInputSchema;

export type CreateSectionInput = z.infer<typeof createSectionSchema>;
export type UpdateSectionInput = z.infer<typeof updateSectionSchema>;

export const sectionSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  name: z.string().min(1),
  enrollmentCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Section = z.infer<typeof sectionSchema>;

export const sectionListSchema = z.object({
  items: z.array(sectionSchema),
});

export type SectionList = z.infer<typeof sectionListSchema>;

export const enrollmentUserSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().min(1),
  email: z.string().email(),
  systemRole: systemRoleSchema,
});

export type EnrollmentUser = z.infer<typeof enrollmentUserSchema>;

export const enrollmentSectionSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
});

export type EnrollmentSection = z.infer<typeof enrollmentSectionSchema>;

export const enrollmentSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  userId: z.string().uuid(),
  sectionId: z.string().uuid().nullable(),
  role: courseRoleSchema,
  status: enrollmentStatusSchema,
  user: enrollmentUserSchema,
  section: enrollmentSectionSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Enrollment = z.infer<typeof enrollmentSchema>;

export const enrollmentListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: enrollmentStatusSchema.optional(),
  role: courseRoleSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type EnrollmentListQuery = z.infer<typeof enrollmentListQuerySchema>;

export const enrollmentListSchema = z.object({
  items: z.array(enrollmentSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export type EnrollmentList = z.infer<typeof enrollmentListSchema>;

export const createEnrollmentSchema = z.object({
  userId: z.string().uuid(),
  sectionId: z.string().uuid().nullable().optional(),
  role: courseRoleSchema.default("STUDENT"),
});

export type CreateEnrollmentInput = z.infer<typeof createEnrollmentSchema>;

export const updateEnrollmentSchema = z.object({
  sectionId: z.string().uuid().nullable(),
  role: courseRoleSchema,
  status: enrollmentStatusSchema,
});

export type UpdateEnrollmentInput = z.infer<typeof updateEnrollmentSchema>;

export const enrollmentCandidateSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().min(1),
  email: z.string().email(),
  systemRole: systemRoleSchema,
});

export type EnrollmentCandidate = z.infer<typeof enrollmentCandidateSchema>;

export const enrollmentCandidateQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
});

export type EnrollmentCandidateQuery = z.infer<typeof enrollmentCandidateQuerySchema>;

export const enrollmentCandidateListSchema = z.object({
  items: z.array(enrollmentCandidateSchema),
});

export type EnrollmentCandidateList = z.infer<typeof enrollmentCandidateListSchema>;

export const enrollmentSummarySchema = z.object({
  activeEnrollments: z.number().int().nonnegative(),
});

export type EnrollmentSummary = z.infer<typeof enrollmentSummarySchema>;

export const contentStatusSchema = z.enum(["DRAFT", "PUBLISHED"]);

export type ContentStatus = z.infer<typeof contentStatusSchema>;

const lessonContentSchema = z.string().trim().max(50000);

export const lessonSchema = z.object({
  id: z.string().uuid(),
  moduleId: z.string().uuid(),
  title: z.string().min(1),
  content: z.string(),
  status: contentStatusSchema,
  position: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Lesson = z.infer<typeof lessonSchema>;

export const moduleSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  title: z.string().min(1),
  position: z.number().int().nonnegative(),
  lessons: z.array(lessonSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Module = z.infer<typeof moduleSchema>;

export const moduleListSchema = z.object({
  items: z.array(moduleSchema),
});

export type ModuleList = z.infer<typeof moduleListSchema>;

export const registrarCourseSubjectSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  title: z.string().min(1),
  position: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type RegistrarCourseSubject = z.infer<typeof registrarCourseSubjectSchema>;

export const registrarCourseSubjectListSchema = z.object({
  items: z.array(registrarCourseSubjectSchema),
});
export type RegistrarCourseSubjectList = z.infer<typeof registrarCourseSubjectListSchema>;

export const intakeStatusSchema = z.enum(["UPCOMING", "ACTIVE", "COMPLETED", "ARCHIVED"]);
export type IntakeStatus = z.infer<typeof intakeStatusSchema>;

export const intakeSchema = z.object({
  id: z.string().uuid(),
  code: z.string().min(1),
  name: z.string().min(1),
  status: intakeStatusSchema,
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  capacity: z.number().int().positive(),
  enrollmentCount: z.number().int().nonnegative(),
  assignedInstructorsCount: z.number().int().nonnegative(),
  course: z.object({
    id: z.string().uuid(),
    code: z.string().min(1),
    title: z.string().min(1),
  }),
  coordinator: z
    .object({ id: z.string().uuid(), displayName: z.string().min(1) })
    .nullable(),
});
export type Intake = z.infer<typeof intakeSchema>;

export const intakeListQuerySchema = z.object({
  status: intakeStatusSchema.optional(),
  courseTrack: z.string().trim().max(80).optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type IntakeListQuery = z.infer<typeof intakeListQuerySchema>;

export const intakeListSchema = z.object({
  items: z.array(intakeSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type IntakeList = z.infer<typeof intakeListSchema>;

const intakeInputFields = {
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(120),
  courseId: z.string().uuid(),
  startsAt: isoDateTimeSchema,
  endsAt: isoDateTimeSchema,
  capacity: z.coerce.number().int().min(1).max(10000),
  coordinatorId: z.string().uuid().nullable().optional(),
};

export const createIntakeSchema = z
  .object(intakeInputFields)
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: "End date must be after start date.",
    path: ["endsAt"],
  });
export type CreateIntakeInput = z.infer<typeof createIntakeSchema>;

export const updateIntakeSchema = z
  .object({
    code: intakeInputFields.code.optional(),
    name: intakeInputFields.name.optional(),
    courseId: intakeInputFields.courseId.optional(),
    startsAt: intakeInputFields.startsAt.optional(),
    endsAt: intakeInputFields.endsAt.optional(),
    capacity: intakeInputFields.capacity.optional(),
    coordinatorId: intakeInputFields.coordinatorId,
    status: z.enum(["UPCOMING", "ACTIVE", "COMPLETED"]).optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "Provide at least one intake field to update.",
  })
  .refine(
    (value) =>
      !value.startsAt || !value.endsAt || new Date(value.endsAt) > new Date(value.startsAt),
    { message: "End date must be after start date.", path: ["endsAt"] },
  );
export type UpdateIntakeInput = z.infer<typeof updateIntakeSchema>;

export const intakeEnrollmentStatusSchema = z.enum([
  "ENROLLED",
  "DEFERRED",
  "WITHDRAWN",
  "COMPLETED",
]);
export type IntakeEnrollmentStatus = z.infer<typeof intakeEnrollmentStatusSchema>;

export const intakeEnrollmentSchema = z.object({
  id: z.string().uuid(),
  intakeId: z.string().uuid(),
  userId: z.string().uuid(),
  status: intakeEnrollmentStatusSchema,
  enrolledAt: z.string().datetime(),
  statusReason: z.string().nullable(),
  candidate: z.object({
    displayName: z.string().min(1),
    rank: z.string().nullable(),
    serviceNumber: z.string().nullable(),
    email: z.string().email(),
  }),
  moduleProgressPct: z.number().min(0).max(100).nullable(),
});
export type IntakeEnrollment = z.infer<typeof intakeEnrollmentSchema>;

export const intakeEnrollmentListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: intakeEnrollmentStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type IntakeEnrollmentListQuery = z.infer<typeof intakeEnrollmentListQuerySchema>;

export const intakeEnrollmentListSchema = z.object({
  items: z.array(intakeEnrollmentSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type IntakeEnrollmentList = z.infer<typeof intakeEnrollmentListSchema>;

export const createIntakeEnrollmentsSchema = z
  .object({
    candidateIds: z.array(z.string().uuid()).max(200).default([]),
    serviceNumbers: z.array(z.string().trim().min(1).max(40)).max(200).default([]),
  })
  .strict()
  .refine(
    (value) => value.candidateIds.length > 0 || value.serviceNumbers.length > 0,
    { message: "Provide candidate IDs or service numbers." },
  )
  .refine(
    (value) =>
      new Set(value.candidateIds).size === value.candidateIds.length &&
      new Set(value.serviceNumbers.map((number) => number.toUpperCase())).size ===
        value.serviceNumbers.length,
    { message: "Candidate references must be unique." },
  );
export type CreateIntakeEnrollmentsInput = z.infer<typeof createIntakeEnrollmentsSchema>;

export const validateIntakeServiceNumbersSchema = z.object({
  serviceNumbers: z.array(z.string().trim().min(1).max(40)).min(1).max(200),
});
export type ValidateIntakeServiceNumbersInput = z.infer<
  typeof validateIntakeServiceNumbersSchema
>;

export const intakeServiceNumberValidationSchema = z.object({
  serviceNumber: z.string().min(1),
  valid: z.boolean(),
  reason: z.string().nullable(),
  candidate: z
    .object({
      id: z.string().uuid(),
      displayName: z.string().min(1),
      rank: z.string().nullable(),
      serviceNumber: z.string().nullable(),
    })
    .nullable(),
});
export type IntakeServiceNumberValidation = z.infer<
  typeof intakeServiceNumberValidationSchema
>;

export const intakeServiceNumberValidationListSchema = z.object({
  items: z.array(intakeServiceNumberValidationSchema),
});
export type IntakeServiceNumberValidationList = z.infer<
  typeof intakeServiceNumberValidationListSchema
>;

export const updateIntakeEnrollmentSchema = z
  .object({
    targetIntakeId: z.string().uuid().optional(),
    status: intakeEnrollmentStatusSchema.optional(),
    reason: z.string().trim().min(1).max(1000).optional(),
  })
  .strict()
  .refine((value) => value.targetIntakeId !== undefined || value.status !== undefined, {
    message: "Provide a new intake or enrollment status.",
  })
  .refine((value) => !(value.targetIntakeId && value.status), {
    message: "Transfer an enrollment or change its status, not both at once.",
  })
  .refine(
    (value) =>
      !(value.targetIntakeId || value.status === "DEFERRED" || value.status === "WITHDRAWN") ||
      Boolean(value.reason),
    {
      message: "A reason is required for transfers, deferrals, and withdrawals.",
      path: ["reason"],
    },
  );
export type UpdateIntakeEnrollmentInput = z.infer<typeof updateIntakeEnrollmentSchema>;

export const eligibleCandidateSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().min(1),
  rank: z.string().nullable(),
  serviceNumber: z.string().nullable(),
  email: z.string().email(),
});
export type EligibleCandidate = z.infer<typeof eligibleCandidateSchema>;

export const eligibleCandidateListSchema = z.object({
  items: z.array(eligibleCandidateSchema),
});
export type EligibleCandidateList = z.infer<typeof eligibleCandidateListSchema>;

export const eligibleCandidateQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
});
export type EligibleCandidateQuery = z.infer<typeof eligibleCandidateQuerySchema>;

export const eligibleInstructorQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
});
export type EligibleInstructorQuery = z.infer<typeof eligibleInstructorQuerySchema>;

export const eligibleInstructorListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().uuid(),
      displayName: z.string().min(1),
      rank: z.string().nullable(),
      serviceNumber: z.string().nullable(),
      activeModuleCount: z.number().int().nonnegative(),
    }),
  ),
});
export type EligibleInstructorList = z.infer<typeof eligibleInstructorListSchema>;

export const intakeAssignmentsSchema = z.object({
  intake: z.object({
    id: z.string().uuid(),
    code: z.string().min(1),
    name: z.string().min(1),
    status: intakeStatusSchema,
    course: z.object({
      id: z.string().uuid(),
      code: z.string().min(1),
      title: z.string().min(1),
    }),
  }),
  modules: z.array(
    z.object({
      id: z.string().uuid(),
      title: z.string().min(1),
      position: z.number().int().nonnegative(),
      instructors: z.array(
        z.object({
          id: z.string().uuid(),
          displayName: z.string().min(1),
          rank: z.string().nullable(),
          serviceNumber: z.string().nullable(),
        }),
      ),
    }),
  ),
});
export type IntakeAssignments = z.infer<typeof intakeAssignmentsSchema>;

export const replaceModuleInstructorsSchema = z
  .object({
    instructorIds: z.array(z.string().uuid()).max(20),
  })
  .strict()
  .refine((value) => new Set(value.instructorIds).size === value.instructorIds.length, {
    message: "Instructor IDs must be unique.",
    path: ["instructorIds"],
  });
export type ReplaceModuleInstructorsInput = z.infer<typeof replaceModuleInstructorsSchema>;

export const examLockStatusSchema = z.enum(["DRAFT", "APPROVED_LOCKED"]);
export type ExamLockStatus = z.infer<typeof examLockStatusSchema>;

export const examScheduleSchema = z.object({
  id: z.string().uuid(),
  assessmentId: z.string().uuid(),
  examTitle: z.string().min(1),
  intake: z.object({
    id: z.string().uuid(),
    code: z.string().min(1),
    name: z.string().min(1),
    status: intakeStatusSchema,
  }),
  course: z.object({
    code: z.string().min(1),
    title: z.string().min(1),
  }),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  durationMinutes: z.number().int().positive(),
  venue: z.string().min(1),
  lockStatus: examLockStatusSchema,
  hasConflict: z.boolean(),
  conflictsWith: z.array(z.string().uuid()),
});
export type ExamSchedule = z.infer<typeof examScheduleSchema>;

export const examScheduleListSchema = z.object({ items: z.array(examScheduleSchema) });
export type ExamScheduleList = z.infer<typeof examScheduleListSchema>;

export const schedulableExamListSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().uuid(),
      title: z.string().min(1),
      status: z.enum(["DRAFT", "PUBLISHED"]),
      timeLimitMinutes: z.number().int().positive().nullable(),
    }),
  ),
});
export type SchedulableExamList = z.infer<typeof schedulableExamListSchema>;

export const registrarSummarySchema = z.object({
  activeIntakeCount: z.number().int().nonnegative(),
  enrolledCandidateCount: z.number().int().nonnegative(),
  pendingCandidateCount: z.number().int().nonnegative(),
  modulesMissingInstructors: z.number().int().nonnegative(),
  examsNext7Days: z.object({
    total: z.number().int().nonnegative(),
    approvedLocked: z.number().int().nonnegative(),
  }),
  activeIntakes: z.array(intakeSchema),
  upcomingExams: z.array(examScheduleSchema).max(6),
});
export type RegistrarSummary = z.infer<typeof registrarSummarySchema>;

export const createExamScheduleSchema = z
  .object({
    assessmentId: z.string().uuid(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    durationMinutes: z.coerce.number().int().min(1).max(1440),
    venue: z.string().trim().min(1).max(200),
  })
  .strict()
  .refine((value) => new Date(value.endAt) > new Date(value.startAt), {
    message: "End date must be after start date.",
    path: ["endAt"],
  });
export type CreateExamScheduleInput = z.infer<typeof createExamScheduleSchema>;

export const updateExamScheduleSchema = z
  .object({
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    durationMinutes: z.coerce.number().int().min(1).max(1440),
    venue: z.string().trim().min(1).max(200),
    reason: z.string().trim().min(1).max(1000).optional(),
  })
  .strict()
  .refine((value) => new Date(value.endAt) > new Date(value.startAt), {
    message: "End date must be after start date.",
    path: ["endAt"],
  });
export type UpdateExamScheduleInput = z.infer<typeof updateExamScheduleSchema>;

export const createModuleSchema = z.object({
  title: z.string().trim().min(1).max(160),
});

export type CreateModuleInput = z.infer<typeof createModuleSchema>;

export const updateModuleSchema = z.object({
  title: z.string().trim().min(1).max(160),
});

export type UpdateModuleInput = z.infer<typeof updateModuleSchema>;

export const reorderModulesSchema = z.object({
  moduleIds: z.array(z.string().uuid()).min(1),
});

export type ReorderModulesInput = z.infer<typeof reorderModulesSchema>;

export const createLessonSchema = z.object({
  title: z.string().trim().min(1).max(160),
  content: lessonContentSchema.default(""),
  status: contentStatusSchema.default("DRAFT"),
});

export type CreateLessonInput = z.infer<typeof createLessonSchema>;

export const updateLessonSchema = z.object({
  title: z.string().trim().min(1).max(160),
  content: lessonContentSchema,
  status: contentStatusSchema,
});

export type UpdateLessonInput = z.infer<typeof updateLessonSchema>;

export const reorderLessonsSchema = z.object({
  lessonIds: z.array(z.string().uuid()).min(1),
});

export type ReorderLessonsInput = z.infer<typeof reorderLessonsSchema>;

export const assignmentSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  title: z.string().min(1),
  description: z.string().nullable(),
  dueAt: z.string().datetime().nullable(),
  points: z.number().int().positive(),
  submissionCount: z.number().int().nonnegative().optional(),
  gradedCount: z.number().int().nonnegative().optional(),
  mySubmission: z
    .object({
      id: z.string().uuid(),
      content: z.string().nullable(),
      submittedAt: z.string().datetime(),
      updatedAt: z.string().datetime(),
      grade: z
        .object({
          score: z.number(),
          feedback: z.string().nullable(),
          gradedAt: z.string().datetime(),
        })
        .nullable(),
    })
    .nullable()
    .optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Assignment = z.infer<typeof assignmentSchema>;

export const assignmentListSchema = z.object({
  items: z.array(assignmentSchema),
});

export type AssignmentList = z.infer<typeof assignmentListSchema>;

export const createAssignmentSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(10000).nullable().optional(),
  ),
  dueAt: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().datetime({ offset: true }).nullable().optional(),
  ),
  points: z.coerce.number().int().min(1).max(10000).default(100),
});

export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;

export const updateAssignmentSchema = createAssignmentSchema;
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;

export const submissionSchema = z.object({
  id: z.string().uuid(),
  assignmentId: z.string().uuid(),
  studentId: z.string().uuid(),
  content: z.string().nullable(),
  submittedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  student: z.object({
    id: z.string().uuid(),
    displayName: z.string().min(1),
    email: z.string().email(),
  }),
  grade: z
    .object({
      score: z.number(),
      feedback: z.string().nullable(),
      gradedAt: z.string().datetime(),
      gradedBy: z.object({ id: z.string().uuid(), displayName: z.string().min(1) }),
    })
    .nullable(),
});

export type Submission = z.infer<typeof submissionSchema>;

export const submissionListSchema = z.object({
  items: z.array(submissionSchema),
});

export type SubmissionList = z.infer<typeof submissionListSchema>;

export const upsertSubmissionSchema = z.object({
  content: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(50000).nullable().optional(),
  ),
});

export type UpsertSubmissionInput = z.infer<typeof upsertSubmissionSchema>;

export const gradeSubmissionSchema = z.object({
  score: z.coerce.number().min(0),
  feedback: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(10000).nullable().optional(),
  ),
});

export type GradeSubmissionInput = z.infer<typeof gradeSubmissionSchema>;

export const questionTypeSchema = z.enum([
  "MCQ_SINGLE",
  "MCQ_MULTI",
  "TRUE_FALSE",
  "FILL_IN_BLANK",
  "SHORT_ANSWER",
]);
export type QuestionType = z.infer<typeof questionTypeSchema>;

export function countFillInBlankMarkers(prompt: string): number {
  return [...prompt.matchAll(/_{2,}|\[\s*blank\s*\]|\{\{\s*blank\s*\}\}/gi)].length;
}

export const attemptStatusSchema = z.enum(["IN_PROGRESS", "SUBMITTED", "GRADED"]);
export type AttemptStatus = z.infer<typeof attemptStatusSchema>;

export const assessmentQuestionSchema = z.object({
  id: z.string().uuid(),
  assessmentId: z.string().uuid(),
  type: questionTypeSchema,
  prompt: z.string().min(1),
  options: z.array(z.string()).nullable(),
  correctAnswer: z.unknown().nullable().optional(),
  points: z.number().int().positive(),
  position: z.number().int().nonnegative(),
});

export type AssessmentQuestion = z.infer<typeof assessmentQuestionSchema>;

export const assessmentSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  title: z.string().min(1),
  instructions: z.string().nullable(),
  status: contentStatusSchema,
  availableAt: z.string().datetime().nullable(),
  dueAt: z.string().datetime().nullable(),
  timeLimitMinutes: z.number().int().positive().nullable(),
  attemptsAllowed: z.number().int().positive(),
  points: z.number().int().nonnegative(),
  questionCount: z.number().int().nonnegative().optional(),
  attemptCount: z.number().int().nonnegative().optional(),
  myBestScore: z.number().nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Assessment = z.infer<typeof assessmentSchema>;

export const assessmentDetailSchema = assessmentSchema.extend({
  questions: z.array(assessmentQuestionSchema),
});

export type AssessmentDetail = z.infer<typeof assessmentDetailSchema>;

export const assessmentListSchema = z.object({ items: z.array(assessmentSchema) });
export type AssessmentList = z.infer<typeof assessmentListSchema>;

const questionInputSchema = z.object({
  type: questionTypeSchema,
  prompt: z.string().trim().min(1).max(5000),
  options: z.array(z.string().trim().min(1).max(500)).max(10).optional(),
  correctAnswer: z.unknown().optional(),
  points: z.coerce.number().int().min(1).max(1000).default(1),
});

export const createQuestionPoolSchema = z.object({
  name: z.string().trim().min(1).max(120),
});
export type CreateQuestionPoolInput = z.infer<typeof createQuestionPoolSchema>;

export const questionPoolSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  name: z.string().min(1),
  questionCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type QuestionPool = z.infer<typeof questionPoolSchema>;

export const questionPoolListSchema = z.object({ items: z.array(questionPoolSchema) });
export type QuestionPoolList = z.infer<typeof questionPoolListSchema>;

export const questionBankQuestionSchema = z.object({
  id: z.string().uuid(),
  poolId: z.string().uuid(),
  type: questionTypeSchema,
  prompt: z.string().min(1),
  options: z.array(z.string()).nullable(),
  correctAnswer: z.unknown().nullable().optional(),
  points: z.number().int().positive(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type QuestionBankQuestion = z.infer<typeof questionBankQuestionSchema>;

export const questionBankQuestionListSchema = z.object({
  items: z.array(questionBankQuestionSchema),
});
export type QuestionBankQuestionList = z.infer<typeof questionBankQuestionListSchema>;

export const addQuestionBankQuestionsSchema = z.object({
  questions: z.array(questionInputSchema).min(1).max(100),
});
export type AddQuestionBankQuestionsInput = z.infer<typeof addQuestionBankQuestionsSchema>;

export const createAssessmentSchema = z.object({
  title: z.string().trim().min(1).max(160),
  instructions: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().trim().max(20000).nullable().optional(),
  ),
  status: contentStatusSchema.default("DRAFT"),
  availableAt: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().datetime({ offset: true }).nullable().optional(),
  ),
  dueAt: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().datetime({ offset: true }).nullable().optional(),
  ),
  timeLimitMinutes: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : v),
    z.coerce.number().int().min(1).max(600).nullable().optional(),
  ),
  attemptsAllowed: z.coerce.number().int().min(1).max(20).default(1),
  questions: z.array(questionInputSchema).default([]),
});
export type CreateAssessmentInput = z.infer<typeof createAssessmentSchema>;

export const updateAssessmentSchema = createAssessmentSchema;
export type UpdateAssessmentInput = z.infer<typeof updateAssessmentSchema>;

export const attemptAnswerInputSchema = z.object({
  questionId: z.string().uuid(),
  answer: z.unknown(),
});
export type AttemptAnswerInput = z.infer<typeof attemptAnswerInputSchema>;

export const submitAttemptSchema = z.object({
  answers: z.array(attemptAnswerInputSchema),
});
export type SubmitAttemptInput = z.infer<typeof submitAttemptSchema>;

export const attemptAnswerSchema = z.object({
  id: z.string().uuid(),
  questionId: z.string().uuid(),
  answer: z.unknown().nullable(),
  score: z.number().nullable(),
  feedback: z.string().nullable(),
});
export type AttemptAnswer = z.infer<typeof attemptAnswerSchema>;

export const assessmentAttemptSchema = z.object({
  id: z.string().uuid(),
  assessmentId: z.string().uuid(),
  studentId: z.string().uuid(),
  attemptNo: z.number().int().positive(),
  status: attemptStatusSchema,
  startedAt: z.string().datetime(),
  submittedAt: z.string().datetime().nullable(),
  score: z.number().nullable(),
  answers: z.array(attemptAnswerSchema),
  student: z
    .object({ id: z.string().uuid(), displayName: z.string().min(1), email: z.string().email() })
    .optional(),
});
export type AssessmentAttempt = z.infer<typeof assessmentAttemptSchema>;

export const attemptListSchema = z.object({ items: z.array(assessmentAttemptSchema) });
export type AttemptList = z.infer<typeof attemptListSchema>;

export const gradeAttemptSchema = z.object({
  answers: z.array(
    z.object({
      questionId: z.string().uuid(),
      score: z.coerce.number().min(0),
      feedback: z.preprocess(
        (v) => (typeof v === "string" && v.trim() === "" ? null : v),
        z.string().trim().max(5000).nullable().optional(),
      ),
    }),
  ),
});
export type GradeAttemptInput = z.infer<typeof gradeAttemptSchema>;

export const gradebookGradeSchema = z.object({
  id: z.string().uuid(),
  itemId: z.string().uuid(),
  studentId: z.string().uuid(),
  score: z.number(),
  feedback: z.string().nullable(),
  gradedAt: z.string().datetime(),
});

export type GradebookGrade = z.infer<typeof gradebookGradeSchema>;

export const gradebookItemSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  assignmentId: z.string().uuid().nullable(),
  assessmentId: z.string().uuid().nullable().optional(),
  title: z.string().min(1),
  points: z.number().int().positive(),
  position: z.number().int().nonnegative(),
  releasedToStudents: z.boolean(),
  grades: z.array(gradebookGradeSchema),
});

export type GradebookItem = z.infer<typeof gradebookItemSchema>;

export const gradebookVisibilityInputSchema = z.object({
  releasedToStudents: z.boolean(),
});
export type GradebookVisibilityInput = z.infer<typeof gradebookVisibilityInputSchema>;

export const studentGradebookItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  points: z.number().int().positive(),
  dueAt: z.string().datetime().nullable(),
  score: z.number().nullable(),
  feedback: z.string().nullable(),
  gradedAt: z.string().datetime().nullable(),
});
export type StudentGradebookItem = z.infer<typeof studentGradebookItemSchema>;

export const studentGradebookSchema = z.object({
  items: z.array(studentGradebookItemSchema),
});
export type StudentGradebook = z.infer<typeof studentGradebookSchema>;

export const gradebookStudentSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().min(1),
  email: z.string().email(),
});

export type GradebookStudent = z.infer<typeof gradebookStudentSchema>;

export const gradebookSchema = z.object({
  items: z.array(gradebookItemSchema),
  students: z.array(gradebookStudentSchema),
});

export type Gradebook = z.infer<typeof gradebookSchema>;

export const apiErrorSchema = z.object({
  statusCode: z.number().int(),
  message: z.union([z.string(), z.array(z.string())]),
  error: z.string().optional(),
});

export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
