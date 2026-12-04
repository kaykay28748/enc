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

export const systemRoleSchema = z.enum(["ADMIN", "INSTRUCTOR", "STUDENT"]);

export type SystemRole = z.infer<typeof systemRoleSchema>;

export const authUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string().min(1),
  systemRole: systemRoleSchema,
  isActive: z.boolean(),
  lastLoginAt: z.string().nullable(),
});

export type AuthUser = z.infer<typeof authUserSchema>;

export const authConfigSchema = z.object({
  devAuthEnabled: z.boolean(),
  ssoEnabled: z.boolean(),
});

export type AuthConfig = z.infer<typeof authConfigSchema>;

export const devLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  displayName: z.string().trim().min(1).max(120),
  role: systemRoleSchema.default("STUDENT"),
});

export type DevLoginInput = z.infer<typeof devLoginSchema>;

export const userListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  role: systemRoleSchema.optional(),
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

export const updateUserRoleSchema = z.object({
  role: systemRoleSchema,
});

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;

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

export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;

export const courseListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  termId: z.string().uuid().optional(),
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
  title: z.string().min(1),
  points: z.number().int().positive(),
  position: z.number().int().nonnegative(),
  grades: z.array(gradebookGradeSchema),
});

export type GradebookItem = z.infer<typeof gradebookItemSchema>;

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
