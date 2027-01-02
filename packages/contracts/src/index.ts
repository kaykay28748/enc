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
  "auth:pin_reissue",
  "user:manage",
  "role:assign",
  "cohort:read",
  "cohort:manage",
  "candidate:register",
  "term:create",
  "course:structure_manage",
  "enrollment:manage",
  "course:structure_read",
  "instructor:assign",
  "exam:schedule",
  "exam:read",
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
  "results:read",
  "results:submit",
  "results:verify",
  "results:approve",
  "results:publish",
  "results:lock",
  "results:correct",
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
    "auth:pin_reissue",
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
    "results:read",
    "results:verify",
    "results:approve",
    "results:publish",
    "results:lock",
    "results:correct",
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
    "auth:pin_reissue",
    "audit:read",
    "system:health_read",
    "system:backup_trigger",
  ],
  ACADEMIC_REGISTRAR: [
    "candidate:register",
    "auth:pin_reissue",
    "term:create",
    "course:structure_manage",
    "enrollment:manage",
    "course:structure_read",
    "instructor:assign",
    "exam:read",
    "attendance:read",
    "results:read",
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
    "exam:read",
    "exam:schedule",
    "results:read",
    "results:verify",
    "results:approve",
    "results:publish",
    "results:lock",
    "results:correct",
    "audit:read",
  ],
  COMMAND_VIEWER: [
    "course:read",
    "content:read",
    "assessment:read",
    "grade:read",
    "results:read",
    "audit:read",
  ],

  INSTRUCTOR: [
    "course:read",
    "content:read",
    "content:manage",
    "assessment:read",
    "assessment:manage",
    "grade:read",
    "grade:manage",
    "results:read",
    "results:submit",
    "results:correct",
  ],
  STUDENT: ["course:read", "content:read", "assessment:read", "grade:read", "results:read"],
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
  pinIssued: z.boolean().optional(),
  mustChangePassword: z.boolean().optional(),
  lastLoginAt: z.string().nullable(),
});

export type AuthUser = z.infer<typeof authUserSchema>;

export const authConfigSchema = z.object({
  devAuthEnabled: z.boolean(),
  ssoEnabled: z.boolean(),
  passwordAuthEnabled: z.boolean(),
  pinAuthEnabled: z.boolean(),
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

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
    newPassword: z
      .string()
      .min(12, "Use at least 12 characters.")
      .max(200)
      .regex(/[a-z]/, "Include a lowercase letter.")
      .regex(/[A-Z]/, "Include an uppercase letter.")
      .regex(/\d/, "Include a number.")
      .regex(/[^A-Za-z0-9]/, "Include a symbol."),
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    message: "The new password must differ from the current password.",
    path: ["newPassword"],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const pinLoginSchema = z.object({
  serviceNumber: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .transform((value) => value.toUpperCase()),
  pin: z.string().regex(/^\d{5}$/, "PIN must be exactly five digits."),
});
export type PinLoginInput = z.infer<typeof pinLoginSchema>;

export const pinIssueResultSchema = z.object({
  user: authUserSchema,
  pin: z.string().regex(/^\d{5}$/),
  issuanceId: z.string().uuid().optional(),
});
export type PinIssueResult = z.infer<typeof pinIssueResultSchema>;

export const reissuePinSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  identityVerified: z.literal(true),
  verificationReference: z.string().trim().min(1).max(120),
});
export type ReissuePinInput = z.infer<typeof reissuePinSchema>;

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

export const registrarStudentCreateSchema = z
  .object({
    serviceNumber: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .transform((value) => value.toUpperCase()),
    rank: z.string().trim().min(1).max(80),
    displayName: z.string().trim().min(1).max(120),
    email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().max(40).nullable().optional(),
  })
  .strict();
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
  "INSTRUCTOR",
  "STUDENT",
]);

export const adminUserFieldsSchema = z.object({
  serviceNumber: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .transform((value) => value.toUpperCase()),
  rank: z.string().trim().min(1).max(80),
  displayName: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(40).nullable().optional(),
});

export const createAdminUserSchema = adminUserFieldsSchema
  .extend({
    roles: z.array(adminAssignableRoleSchema).min(1).max(6),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((value) => !value.roles.includes("SYSTEM_ADMIN") || Boolean(value.reason), {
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

export const auditLogQuerySchema = z
  .object({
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
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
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
  backupHistory: z.array(
    z.object({
      id: z.string().uuid(),
      triggeredBy: z.string(),
      sizeBytes: z.number().int().nonnegative().nullable(),
      status: z.enum(["RUNNING", "SUCCEEDED", "FAILED"]),
      createdAt: z.string().datetime(),
    }),
  ),
});
export type SystemHealth = z.infer<typeof systemHealthSchema>;

export const systemSummarySchema = z.object({
  activeUsers: z.object({
    total: z.number().int().nonnegative(),
    candidates: z.number().int().nonnegative(),
    staff: z.number().int().nonnegative(),
  }),
  suspendedOrLocked: z.number().int().nonnegative(),
  failedJobs24h: z.number().int().nonnegative().nullable(),
  lastBackup: z
    .object({
      createdAt: z.string().datetime(),
      status: z.enum(["RUNNING", "SUCCEEDED", "FAILED"]),
    })
    .nullable(),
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
  items: z.array(
    z.object({
      user: authUserSchema,
      temporaryPassword: z.string().min(1).optional(),
      pin: z
        .string()
        .regex(/^\d{5}$/)
        .optional(),
      issuanceId: z.string().uuid().optional(),
    }),
  ),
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
export const registrarCourseCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Za-z0-9]+$/, "Use letters and numbers only.")
    .transform((value) => value.toUpperCase()),
  title: z.string().trim().min(1).max(160),
  description: courseDescriptionSchema,
});

export const registrarPromotionalCourseSchema = z.object({
  id: z.string().uuid(),
  code: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullable(),
  archivedAt: z.string().datetime().nullable(),
  subjectCount: z.number().int().nonnegative(),
  offeringCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const registrarPromotionalCourseListSchema = z.object({
  items: z.array(registrarPromotionalCourseSchema),
});

export const registrarPromotionalSubjectSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  position: z.number().int().nonnegative(),
});

export const registrarPromotionalSubjectListSchema = z.object({
  items: z.array(registrarPromotionalSubjectSchema),
});

export const updateCourseDescriptionSchema = z.object({
  description: courseDescriptionSchema,
});
export type UpdateCourseDescriptionInput = z.infer<typeof updateCourseDescriptionSchema>;

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type RegistrarCourseCreateInput = z.infer<typeof registrarCourseCreateSchema>;
export type RegistrarPromotionalCourse = z.infer<typeof registrarPromotionalCourseSchema>;
export type RegistrarPromotionalCourseList = z.infer<typeof registrarPromotionalCourseListSchema>;
export type RegistrarPromotionalSubject = z.infer<typeof registrarPromotionalSubjectSchema>;
export type RegistrarPromotionalSubjectList = z.infer<typeof registrarPromotionalSubjectListSchema>;

export const courseListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  termId: z.string().uuid().optional(),
  isPromotional: z
    .union([z.boolean(), z.enum(["true", "false"]).transform((value) => value === "true")])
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

export const sectionInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  capacity: z.number().int().positive().max(1000).nullable().optional(),
});

export const createSectionSchema = sectionInputSchema;
export const updateSectionSchema = sectionInputSchema;

export type CreateSectionInput = z.infer<typeof createSectionSchema>;
export type UpdateSectionInput = z.infer<typeof updateSectionSchema>;

const offeringPeriodSchema = z
  .object({
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema,
  })
  .refine((value) => new Date(value.endsAt) > new Date(value.startsAt), {
    message: "End date must be after start date.",
    path: ["endsAt"],
  });

export const registrarOfferingCreateSchema = z.object({
  trainingPeriod: offeringPeriodSchema,
  instructorId: z.string().uuid().optional(),
  sections: z.array(sectionInputSchema).max(20).default([]),
});

export type RegistrarOfferingCreateInput = z.infer<typeof registrarOfferingCreateSchema>;

export const sectionSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  name: z.string().min(1),
  capacity: z.number().int().positive().nullable(),
  enrollmentCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Section = z.infer<typeof sectionSchema>;

export const sectionListSchema = z.object({
  items: z.array(sectionSchema),
});

export type SectionList = z.infer<typeof sectionListSchema>;

export const courseSchema = z.object({
  id: z.string().uuid(),
  termId: z.string().uuid(),
  code: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullable(),
  isPromotional: z.boolean(),
  instructorId: z.string().uuid().nullable(),
  archivedAt: z.string().datetime().nullable(),
  promotionalCourseId: z.string().uuid().nullable().optional(),
  offeringYear: z.number().int().nullable().optional(),
  offeringNumber: z.number().int().nullable().optional(),
  term: courseTermSchema,
  instructor: courseInstructorSchema.nullable(),
  sections: z.array(sectionSchema).default([]),
  access: z.object({
    canManageCourse: z.boolean(),
    canViewRoster: z.boolean(),
    canManageEnrollments: z.boolean(),
    canArchiveCourse: z.boolean(),
    canOverseeAssessments: z.boolean(),
    canReadGrades: z.boolean(),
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

export const enrollmentUserSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string().min(1),
  email: z.string().email(),
  serviceNumber: z.string().nullable(),
  rank: z.string().nullable(),
  systemRole: systemRoleSchema,
});

export type EnrollmentUser = z.infer<typeof enrollmentUserSchema>;

export const enrollmentSectionSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  capacity: z.number().int().positive().nullable(),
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

export const bulkEnrollmentCreateSchema = z.object({
  items: z
    .array(
      z.object({
        userId: z.string().uuid(),
        sectionId: z.string().uuid().nullable().optional(),
        role: courseRoleSchema.default("STUDENT"),
      }),
    )
    .min(1)
    .max(200),
});

export type BulkEnrollmentCreateInput = z.infer<typeof bulkEnrollmentCreateSchema>;

export const bulkEnrollmentResultSchema = z.object({
  created: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  enrollments: z.array(enrollmentSchema),
});

export type BulkEnrollmentResult = z.infer<typeof bulkEnrollmentResultSchema>;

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
  serviceNumber: z.string().nullable(),
  rank: z.string().nullable(),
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

export const contentStatusSchema = z.enum(["DRAFT", "PENDING_APPROVAL", "PUBLISHED"]);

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

export const courseAssignmentsSchema = z.object({
  course: z.object({
    id: z.string().uuid(),
    code: z.string().min(1),
    title: z.string().min(1),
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
export type CourseAssignments = z.infer<typeof courseAssignmentsSchema>;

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
  course: z.object({
    id: z.string().uuid(),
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
      status: contentStatusSchema,
      timeLimitMinutes: z.number().int().positive().nullable(),
    }),
  ),
});
export type SchedulableExamList = z.infer<typeof schedulableExamListSchema>;

export const registrarSummarySchema = z.object({
  activeCourseCount: z.number().int().nonnegative(),
  enrolledCandidateCount: z.number().int().nonnegative(),
  pendingCandidateCount: z.number().int().nonnegative(),
  modulesMissingInstructors: z.number().int().nonnegative(),
  examsNext7Days: z.object({
    total: z.number().int().nonnegative(),
    approvedLocked: z.number().int().nonnegative(),
  }),
  activeCourses: z.array(
    z.object({
      id: z.string().uuid(),
      code: z.string().min(1),
      title: z.string().min(1),
      enrollmentCount: z.number().int().nonnegative(),
    }),
  ),
  upcomingExams: z.array(examScheduleSchema).max(6),
});
export type RegistrarSummary = z.infer<typeof registrarSummarySchema>;

export const examOfficerSummarySchema = z.object({
  courseCount: z.number().int().nonnegative(),
  pendingApprovalCount: z.number().int().nonnegative(),
  draftAssessmentCount: z.number().int().nonnegative(),
  publishedAssessmentCount: z.number().int().nonnegative(),
  unscheduledAssessmentCount: z.number().int().nonnegative(),
  upcomingExamCount: z.number().int().nonnegative(),
  lockedExamCount: z.number().int().nonnegative(),
  conflictExamCount: z.number().int().nonnegative(),
  pendingResultsSubmissionCount: z.number().int().nonnegative().default(0),
  resultsAwaitingVerificationCount: z.number().int().nonnegative().default(0),
  resultsAwaitingApprovalCount: z.number().int().nonnegative().default(0),
  publishedResultsCount: z.number().int().nonnegative().default(0),
  correctionsPendingCount: z.number().int().nonnegative().default(0),
  totalRegisteredStudentsCount: z.number().int().nonnegative().default(0),
  incompleteGradeSubmissionCount: z.number().int().nonnegative().default(0),
  outstandingCorrectionCount: z.number().int().nonnegative().default(0),
  resultsAwaitingPublicationCount: z.number().int().nonnegative().default(0),
  pendingAssessments: z
    .array(
      z.object({
        id: z.string().uuid(),
        title: z.string().min(1),
        course: z.object({
          id: z.string().uuid(),
          code: z.string().min(1),
          title: z.string().min(1),
        }),
        updatedAt: z.string().datetime(),
      }),
    )
    .max(6),
  upcomingExams: z.array(examScheduleSchema).max(6),
  pendingResultSubmissions: z
    .array(
      z.object({
        id: z.string().uuid(),
        course: z.object({
          id: z.string().uuid(),
          code: z.string().min(1),
          title: z.string().min(1),
        }),
        term: z.object({ id: z.string().uuid(), name: z.string().min(1) }),
        submittedAt: z.string().datetime().nullable(),
        status: z.string(),
      }),
    )
    .default([]),
  resultsAwaitingVerification: z
    .array(
      z.object({
        id: z.string().uuid(),
        course: z.object({
          id: z.string().uuid(),
          code: z.string().min(1),
          title: z.string().min(1),
        }),
        term: z.object({ id: z.string().uuid(), name: z.string().min(1) }),
        submittedAt: z.string().datetime().nullable(),
        status: z.string(),
      }),
    )
    .default([]),
  recentlyApprovedResults: z
    .array(
      z.object({
        id: z.string().uuid(),
        course: z.object({
          id: z.string().uuid(),
          code: z.string().min(1),
          title: z.string().min(1),
        }),
        term: z.object({ id: z.string().uuid(), name: z.string().min(1) }),
        approvedAt: z.string().datetime().nullable(),
        status: z.string(),
      }),
    )
    .default([]),
  outstandingCorrections: z
    .array(
      z.object({
        id: z.string().uuid(),
        course: z.object({
          id: z.string().uuid(),
          code: z.string().min(1),
          title: z.string().min(1),
        }),
        term: z.object({ id: z.string().uuid(), name: z.string().min(1) }),
        studentName: z.string(),
        requestedAt: z.string().datetime(),
        status: z.string(),
      }),
    )
    .default([]),
});
export type ExamOfficerSummary = z.infer<typeof examOfficerSummarySchema>;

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

export const updateExamLockSchema = z
  .object({
    lockStatus: examLockStatusSchema,
    reason: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((value) => value.lockStatus !== "DRAFT" || Boolean(value.reason?.trim()), {
    message: "A reason is required to unlock an exam schedule.",
    path: ["reason"],
  });
export type UpdateExamLockInput = z.infer<typeof updateExamLockSchema>;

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

export const attachmentSchema = z.object({
  id: z.string().uuid(),
  fileName: z.string().min(1),
  contentType: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  uploadedBy: z
    .object({
      id: z.string().uuid(),
      displayName: z.string().min(1),
    })
    .optional(),
  createdAt: z.string().datetime(),
});

export type Attachment = z.infer<typeof attachmentSchema>;

export const attachmentListSchema = z.object({
  items: z.array(attachmentSchema),
});

export type AttachmentList = z.infer<typeof attachmentListSchema>;

export const assignmentSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  title: z.string().min(1),
  description: z.string().nullable(),
  dueAt: z.string().datetime().nullable(),
  points: z.number().int().positive(),
  submissionCount: z.number().int().nonnegative().optional(),
  gradedCount: z.number().int().nonnegative().optional(),
  attachments: z.array(attachmentSchema).default([]),
  mySubmission: z
    .object({
      id: z.string().uuid(),
      content: z.string().nullable(),
      submittedAt: z.string().datetime(),
      updatedAt: z.string().datetime(),
      attachments: z.array(attachmentSchema).default([]),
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
  attachments: z.array(attachmentSchema).default([]),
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
  sourceBankQuestionId: z.string().uuid().nullable().optional(),
  type: questionTypeSchema,
  prompt: z.string().min(1),
  options: z.array(z.string()).nullable(),
  correctAnswer: z.unknown().nullable().optional(),
  points: z.number().int().positive(),
  position: z.number().int().nonnegative(),
});

export type AssessmentQuestion = z.infer<typeof assessmentQuestionSchema>;

export const assessmentDrawSchema = z.object({
  id: z.string().uuid(),
  assessmentId: z.string().uuid(),
  poolId: z.string().uuid(),
  poolName: z.string().min(1).optional(),
  drawCount: z.number().int().positive(),
  pointsPerQuestion: z.number().int().positive(),
  position: z.number().int().nonnegative(),
});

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
  shuffleQuestions: z.boolean().optional(),
  shuffleOptions: z.boolean().optional(),
  showFeedback: z.boolean().optional(),
  showCorrectAnswers: z.boolean().optional(),
  points: z.number().int().nonnegative(),
  approvedAt: z.string().datetime().nullable().optional(),
  approvalNote: z.string().nullable().optional(),
  approvedBy: z
    .object({ id: z.string().uuid(), displayName: z.string().min(1) })
    .nullable()
    .optional(),
  questionCount: z.number().int().nonnegative().optional(),
  drawCount: z.number().int().nonnegative().optional(),
  attemptCount: z.number().int().nonnegative().optional(),
  myBestScore: z.number().nullable().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Assessment = z.infer<typeof assessmentSchema>;

export const assessmentDetailSchema = assessmentSchema.extend({
  questions: z.array(assessmentQuestionSchema),
  draws: z.array(assessmentDrawSchema).default([]),
});

export type AssessmentDetail = z.infer<typeof assessmentDetailSchema>;

export const assessmentListSchema = z.object({ items: z.array(assessmentSchema) });
export type AssessmentList = z.infer<typeof assessmentListSchema>;

export const examOfficerAssessmentSchema = assessmentSchema.extend({
  course: z.object({
    id: z.string().uuid(),
    code: z.string().min(1),
    title: z.string().min(1),
  }),
});
export type ExamOfficerAssessment = z.infer<typeof examOfficerAssessmentSchema>;

export const examOfficerAssessmentListSchema = z.object({
  items: z.array(examOfficerAssessmentSchema),
});
export type ExamOfficerAssessmentList = z.infer<typeof examOfficerAssessmentListSchema>;

const questionInputSchema = z.object({
  type: questionTypeSchema,
  prompt: z.string().trim().min(1).max(5000),
  options: z.array(z.string().trim().min(1).max(500)).max(10).optional(),
  correctAnswer: z.unknown().optional(),
  points: z.coerce.number().int().min(1).max(1000).default(1),
  explanation: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().trim().max(5000).nullable().optional(),
  ),
  sourceBankQuestionId: z.string().uuid().optional(),
});

export const createQuestionPoolSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().trim().max(2000).nullable().optional(),
  ),
  parentPoolId: z.string().uuid().nullable().optional(),
});
export type CreateQuestionPoolInput = z.infer<typeof createQuestionPoolSchema>;
export const updateQuestionPoolSchema = createQuestionPoolSchema;
export type UpdateQuestionPoolInput = z.infer<typeof updateQuestionPoolSchema>;

export const questionPoolSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  parentPoolId: z.string().uuid().nullable().optional(),
  name: z.string().min(1),
  description: z.string().nullable().optional(),
  questionCount: z.number().int().nonnegative(),
  subPoolCount: z.number().int().nonnegative().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type QuestionPool = z.infer<typeof questionPoolSchema>;

export const questionPoolListSchema = z.object({ items: z.array(questionPoolSchema) });
export type QuestionPoolList = z.infer<typeof questionPoolListSchema>;

export const questionBankQuestionSchema = z.object({
  id: z.string().uuid(),
  poolId: z.string().uuid(),
  poolName: z.string().min(1).optional(),
  type: questionTypeSchema,
  prompt: z.string().min(1),
  options: z.array(z.string()).nullable(),
  correctAnswer: z.unknown().nullable().optional(),
  points: z.number().int().positive(),
  explanation: z.string().nullable().optional(),
  isArchived: z.boolean().optional(),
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
export const updateQuestionBankQuestionSchema = questionInputSchema.extend({
  isArchived: z.boolean().optional(),
});
export type UpdateQuestionBankQuestionInput = z.infer<typeof updateQuestionBankQuestionSchema>;
export const copyQuestionToPoolSchema = z.object({
  targetPoolId: z.string().uuid(),
});
export type CopyQuestionToPoolInput = z.infer<typeof copyQuestionToPoolSchema>;

export const assessmentDrawInputSchema = z.object({
  poolId: z.string().uuid(),
  drawCount: z.coerce.number().int().min(1).max(200),
  pointsPerQuestion: z.coerce.number().int().min(1).max(1000).default(1),
});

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
  shuffleQuestions: z.boolean().default(false),
  shuffleOptions: z.boolean().default(false),
  showFeedback: z.boolean().default(true),
  showCorrectAnswers: z.boolean().default(false),
  questions: z.array(questionInputSchema).default([]),
  draws: z.array(assessmentDrawInputSchema).default([]),
});
export type CreateAssessmentInput = z.infer<typeof createAssessmentSchema>;

export const updateAssessmentSchema = createAssessmentSchema;
export type UpdateAssessmentInput = z.infer<typeof updateAssessmentSchema>;

export const reviewAssessmentSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT", "UNPUBLISH"]),
    note: z.string().trim().max(2000).optional(),
  })
  .strict()
  .refine((value) => value.decision === "APPROVE" || Boolean(value.note?.trim()), {
    message: "A note is required when rejecting or unpublishing an assessment.",
    path: ["note"],
  });
export type ReviewAssessmentInput = z.infer<typeof reviewAssessmentSchema>;

export const attemptAnswerInputSchema = z.object({
  questionId: z.string().uuid(),
  answer: z.unknown(),
});
export type AttemptAnswerInput = z.infer<typeof attemptAnswerInputSchema>;

export const submitAttemptSchema = z.object({
  answers: z.array(attemptAnswerInputSchema),
});
export type SubmitAttemptInput = z.infer<typeof submitAttemptSchema>;

export const attemptQuestionSchema = z.object({
  id: z.string().uuid(),
  attemptId: z.string().uuid(),
  sourceBankQuestionId: z.string().uuid().nullable().optional(),
  type: questionTypeSchema,
  prompt: z.string().min(1),
  options: z.array(z.string()).nullable(),
  correctAnswer: z.unknown().nullable().optional(),
  points: z.number().int().positive(),
  position: z.number().int().nonnegative(),
});
export type AttemptQuestion = z.infer<typeof attemptQuestionSchema>;

export const attemptAnswerSchema = z.object({
  id: z.string().uuid(),
  questionId: z.string().uuid().nullable(),
  attemptQuestionId: z.string().uuid().nullable().optional(),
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
  selectedQuestionIds: z.array(z.string().uuid()).optional(),
  questions: z.array(attemptQuestionSchema).optional(),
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
  overrideReason: z.string().nullable().optional(),
  overriddenAt: z.string().datetime().nullable().optional(),
  overriddenBy: z
    .object({ id: z.string().uuid(), displayName: z.string().min(1) })
    .nullable()
    .optional(),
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

export const overrideGradeSchema = z.object({
  score: z.coerce.number().min(0),
  feedback: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(10000).nullable().optional(),
  ),
  reason: z.string().trim().min(3).max(2000),
});
export type OverrideGradeInput = z.infer<typeof overrideGradeSchema>;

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
export const resultSubmissionStatusSchema = z.enum([
  "NOT_SUBMITTED",
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "CORRECTION_REQUIRED",
  "RESUBMITTED",
  "APPROVED",
  "LOCKED",
  "PUBLISHED",
]);
export type ResultSubmissionStatus = z.infer<typeof resultSubmissionStatusSchema>;

export const courseResultSubmissionSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  termId: z.string().uuid(),
  course: z.object({ id: z.string().uuid(), code: z.string(), title: z.string() }).optional(),
  term: z.object({ id: z.string().uuid(), name: z.string() }).optional(),
  submittedBy: z.object({ id: z.string().uuid(), displayName: z.string() }).nullable().optional(),
  reviewedBy: z.object({ id: z.string().uuid(), displayName: z.string() }).nullable().optional(),
  approvedBy: z.object({ id: z.string().uuid(), displayName: z.string() }).nullable().optional(),
  status: resultSubmissionStatusSchema,
  version: z.number().int().positive(),
  submittedAt: z.string().datetime().nullable(),
  reviewedAt: z.string().datetime().nullable(),
  approvedAt: z.string().datetime().nullable(),
  lockedAt: z.string().datetime().nullable(),
  publishedAt: z.string().datetime().nullable(),
  reviewNote: z.string().nullable().optional(),
  approvalNote: z.string().nullable().optional(),
  totalStudents: z.number().int().nonnegative().optional(),
  completeCount: z.number().int().nonnegative().optional(),
  missingCount: z.number().int().nonnegative().optional(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
});
export type CourseResultSubmission = z.infer<typeof courseResultSubmissionSchema>;

export const courseResultSubmissionListSchema = z.object({
  items: z.array(courseResultSubmissionSchema),
});
export type CourseResultSubmissionList = z.infer<typeof courseResultSubmissionListSchema>;

export const studentResultRecordSchema = z.object({
  id: z.string().uuid(),
  studentId: z.string().uuid(),
  student: z.object({
    id: z.string().uuid(),
    displayName: z.string(),
    email: z.string().email().optional(),
  }),
  totalScore: z.number().nullable(),
  finalGrade: z.string().nullable(),
  gradePoints: z.number().nullable(),
  remark: z.string().nullable().optional(),
  isComplete: z.boolean(),
  componentSnapshot: z.unknown().optional(),
});
export type StudentResultRecord = z.infer<typeof studentResultRecordSchema>;

export const courseResultDetailSchema = courseResultSubmissionSchema.extend({
  records: z.array(studentResultRecordSchema),
});
export type CourseResultDetail = z.infer<typeof courseResultDetailSchema>;

export const resultActionSchema = z.object({
  note: z.string().trim().max(2000).optional(),
  reason: z.string().trim().max(2000).optional(),
});
export type ResultActionInput = z.infer<typeof resultActionSchema>;

export const correctionRequestStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);
export type CorrectionRequestStatus = z.infer<typeof correctionRequestStatusSchema>;

export const resultCorrectionRequestSchema = z.object({
  id: z.string().uuid(),
  submissionId: z.string().uuid(),
  studentId: z.string().uuid(),
  student: z.object({ id: z.string().uuid(), displayName: z.string() }).optional(),
  course: z.object({ id: z.string().uuid(), code: z.string(), title: z.string() }).optional(),
  term: z.object({ id: z.string().uuid(), name: z.string() }).optional(),
  requestedBy: z.object({ id: z.string().uuid(), displayName: z.string() }).optional(),
  status: correctionRequestStatusSchema,
  currentScore: z.number().nullable(),
  currentGrade: z.string().nullable(),
  requestedScore: z.number().nullable().optional(),
  requestedGrade: z.string().nullable().optional(),
  reason: z.string(),
  reviewNote: z.string().nullable().optional(),
  requestedAt: z.string().datetime(),
  reviewedAt: z.string().datetime().nullable().optional(),
});
export type ResultCorrectionRequest = z.infer<typeof resultCorrectionRequestSchema>;
export const resultCorrectionRequestListSchema = z.object({
  items: z.array(resultCorrectionRequestSchema),
});
export type ResultCorrectionRequestList = z.infer<typeof resultCorrectionRequestListSchema>;

export const createCorrectionRequestSchema = z.object({
  studentId: z.string().uuid(),
  requestedScore: z.coerce.number().min(0).max(100).optional(),
  requestedGrade: z.string().trim().max(10).optional(),
  reason: z.string().trim().min(3).max(2000),
});
export type CreateCorrectionRequestInput = z.infer<typeof createCorrectionRequestSchema>;

export const reviewCorrectionRequestSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT"]),
    note: z.string().trim().max(2000).optional(),
  })
  .refine((v) => v.decision === "APPROVE" || Boolean(v.note?.trim()), {
    message: "A note is required when rejecting a correction.",
    path: ["note"],
  });
export type ReviewCorrectionRequestInput = z.infer<typeof reviewCorrectionRequestSchema>;
export const submitCourseResultsSchema = z.object({
  note: z.string().trim().max(2000).optional(),
});
export type SubmitCourseResultsInput = z.infer<typeof submitCourseResultsSchema>;

export const verifyResultsSchema = z.object({ note: z.string().trim().max(2000).optional() });
export type VerifyResultsInput = z.infer<typeof verifyResultsSchema>;

export const returnResultsSchema = z.object({ note: z.string().trim().min(3).max(2000) });
export type ReturnResultsInput = z.infer<typeof returnResultsSchema>;

export const approveResultsSchema = z.object({ note: z.string().trim().max(2000).optional() });
export type ApproveResultsInput = z.infer<typeof approveResultsSchema>;

export const publishResultsSchema = z.object({ note: z.string().trim().max(2000).optional() });
export type PublishResultsInput = z.infer<typeof publishResultsSchema>;

export const reopenResultsSchema = z.object({ reason: z.string().trim().min(3).max(2000) });
export type ReopenResultsInput = z.infer<typeof reopenResultsSchema>;

export const adjustFinalGradeSchema = z.object({
  totalScore: z.coerce.number().min(0).max(100).nullable().optional(),
  finalGrade: z.string().trim().max(10).nullable().optional(),
  reason: z.string().trim().min(3).max(2000),
});
export type AdjustFinalGradeInput = z.infer<typeof adjustFinalGradeSchema>;

// ─── Exam Officer Reports ────────────────────────────────────────────────────

export const examOfficerReportFiltersSchema = z.object({
  termId: z.string().uuid().optional(),
});
export type ExamOfficerReportFilters = z.infer<typeof examOfficerReportFiltersSchema>;

export const examOfficerReportGradeDistributionRowSchema = z.object({
  grade: z.string(),
  count: z.number().int().nonnegative(),
  percentage: z.number().min(0).max(100),
});
export type ExamOfficerReportGradeDistributionRow = z.infer<
  typeof examOfficerReportGradeDistributionRowSchema
>;

export const examOfficerReportCourseRowSchema = z.object({
  courseId: z.string().uuid(),
  courseCode: z.string().min(1),
  courseTitle: z.string().min(1),
  termId: z.string().uuid(),
  termName: z.string().min(1),
  status: resultSubmissionStatusSchema,
  totalStudents: z.number().int().nonnegative(),
  completeCount: z.number().int().nonnegative(),
  incompleteCount: z.number().int().nonnegative(),
  averageScore: z.number().nullable(),
  passRate: z.number().min(0).max(100).nullable(),
  publishedAt: z.string().datetime().nullable(),
});
export type ExamOfficerReportCourseRow = z.infer<typeof examOfficerReportCourseRowSchema>;

export const examOfficerReportOutstandingRowSchema = z.object({
  id: z.string().uuid(),
  courseCode: z.string().min(1),
  courseTitle: z.string().min(1),
  termName: z.string().min(1),
  status: resultSubmissionStatusSchema,
  updatedAt: z.string().datetime(),
});
export type ExamOfficerReportOutstandingRow = z.infer<typeof examOfficerReportOutstandingRowSchema>;

export const examOfficerReportCorrectionRowSchema = z.object({
  id: z.string().uuid(),
  studentName: z.string().min(1),
  courseCode: z.string().min(1),
  status: correctionRequestStatusSchema,
  requestedAt: z.string().datetime(),
});
export type ExamOfficerReportCorrectionRow = z.infer<typeof examOfficerReportCorrectionRowSchema>;

export const examOfficerReportStudentResultRowSchema = z.object({
  studentId: z.string().uuid(),
  studentName: z.string().min(1),
  courseId: z.string().uuid(),
  courseCode: z.string().min(1),
  courseTitle: z.string().min(1),
  termId: z.string().uuid(),
  termName: z.string().min(1),
  status: resultSubmissionStatusSchema,
  totalScore: z.number().nullable(),
  finalGrade: z.string().nullable(),
  isComplete: z.boolean(),
});
export type ExamOfficerReportStudentResultRow = z.infer<
  typeof examOfficerReportStudentResultRowSchema
>;

export const examOfficerReportExamScheduleRowSchema = z.object({
  id: z.string().uuid(),
  assessmentId: z.string().uuid(),
  examTitle: z.string().min(1),
  courseId: z.string().uuid(),
  courseCode: z.string().min(1),
  courseTitle: z.string().min(1),
  termId: z.string().uuid(),
  termName: z.string().min(1),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  durationMinutes: z.number().int().positive(),
  venue: z.string().min(1),
  lockStatus: examLockStatusSchema,
  hasConflict: z.boolean(),
  conflictsWith: z.array(z.string().uuid()),
});
export type ExamOfficerReportExamScheduleRow = z.infer<
  typeof examOfficerReportExamScheduleRowSchema
>;

export const examOfficerReportCorrectionDetailRowSchema = z.object({
  id: z.string().uuid(),
  studentName: z.string().min(1),
  courseId: z.string().uuid(),
  courseCode: z.string().min(1),
  courseTitle: z.string().min(1),
  termId: z.string().uuid(),
  termName: z.string().min(1),
  status: correctionRequestStatusSchema,
  currentScore: z.number().nullable(),
  currentGrade: z.string().nullable(),
  requestedScore: z.number().nullable(),
  requestedGrade: z.string().nullable(),
  requestedAt: z.string().datetime(),
  reviewedAt: z.string().datetime().nullable(),
  reason: z.string(),
  reviewNote: z.string().nullable(),
});
export type ExamOfficerReportCorrectionDetailRow = z.infer<
  typeof examOfficerReportCorrectionDetailRowSchema
>;

export const examOfficerReportPublicationRowSchema = z.object({
  id: z.string().uuid(),
  courseId: z.string().uuid(),
  courseCode: z.string().min(1),
  courseTitle: z.string().min(1),
  termId: z.string().uuid(),
  termName: z.string().min(1),
  status: resultSubmissionStatusSchema,
  totalStudents: z.number().int().nonnegative(),
  approvedAt: z.string().datetime().nullable(),
  lockedAt: z.string().datetime().nullable(),
  publishedAt: z.string().datetime().nullable(),
});
export type ExamOfficerReportPublicationRow = z.infer<typeof examOfficerReportPublicationRowSchema>;

export const examOfficerReportSessionSummaryRowSchema = z.object({
  termId: z.string().uuid(),
  termName: z.string().min(1),
  courseCount: z.number().int().nonnegative(),
  totalSubmissions: z.number().int().nonnegative(),
  totalStudents: z.number().int().nonnegative(),
  completeRecords: z.number().int().nonnegative(),
  incompleteRecords: z.number().int().nonnegative(),
  scoredRecords: z.number().int().nonnegative(),
  publishedCount: z.number().int().nonnegative(),
  averageScore: z.number().nullable(),
  passRate: z.number().min(0).max(100).nullable(),
});
export type ExamOfficerReportSessionSummaryRow = z.infer<
  typeof examOfficerReportSessionSummaryRowSchema
>;

export const examOfficerReportsSchema = z.object({
  generatedAt: z.string().datetime(),
  filters: z.object({
    termId: z.string().uuid().nullable(),
    termName: z.string().nullable(),
  }),
  summary: z.object({
    totalSubmissions: z.number().int().nonnegative(),
    byStatus: z.partialRecord(resultSubmissionStatusSchema, z.number().int().nonnegative()),
    totalStudents: z.number().int().nonnegative(),
    completeRecords: z.number().int().nonnegative(),
    incompleteRecords: z.number().int().nonnegative(),
    missingGradeCount: z.number().int().nonnegative(),
    publishedCount: z.number().int().nonnegative(),
    pendingCorrections: z.number().int().nonnegative(),
    scheduledExamCount: z.number().int().nonnegative(),
    conflictExamCount: z.number().int().nonnegative(),
    completionRate: z.number().min(0).max(100),
  }),
  completionBreakdown: z.array(
    z.object({
      status: resultSubmissionStatusSchema,
      count: z.number().int().nonnegative(),
      percentage: z.number().min(0).max(100),
    }),
  ),
  gradeDistribution: z.array(examOfficerReportGradeDistributionRowSchema),
  courseBreakdown: z.array(examOfficerReportCourseRowSchema),
  studentPerformance: z.array(examOfficerReportStudentResultRowSchema),
  missingGrades: z.array(examOfficerReportStudentResultRowSchema),
  outstandingSubmissions: z.array(examOfficerReportOutstandingRowSchema),
  examScheduleReports: z.array(examOfficerReportExamScheduleRowSchema),
  correctionReports: z.array(examOfficerReportCorrectionDetailRowSchema),
  publicationReports: z.array(examOfficerReportPublicationRowSchema),
  sessionSummaries: z.array(examOfficerReportSessionSummaryRowSchema),
  recentCorrections: z.array(examOfficerReportCorrectionRowSchema),
});
export type ExamOfficerReports = z.infer<typeof examOfficerReportsSchema>;
