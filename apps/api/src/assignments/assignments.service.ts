import type {
  Assignment,
  AssignmentList,
  AuthUser,
  CreateAssignmentInput,
  Gradebook,
  GradebookVisibilityInput,
  GradeSubmissionInput,
  OverrideGradeInput,
  StudentGradebook,
  SubmissionList,
  UpdateAssignmentInput,
  UpsertSubmissionInput,
} from "@enc/contracts";
import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { writeAuditEvent } from "../common/audit-event.js";
import { CourseAccessService } from "../courses/course-access.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  assignmentInclude,
  submissionInclude,
  toAssignment,
  toGradebook,
  toSubmission,
} from "./assignment.mapper.js";

@Injectable()
export class AssignmentsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CourseAccessService) private readonly courseAccess: CourseAccessService,
  ) {}

  private async assertResultsNotLocked(courseId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { termId: true },
    });
    if (!course) return;
    const sub = await (this.prisma as any).courseResultSubmission
      .findUnique({
        where: { courseId_termId: { courseId, termId: course.termId } },
        select: { status: true },
      })
      .catch(() => null);
    if (sub && ["APPROVED", "LOCKED", "PUBLISHED"].includes(sub.status)) {
      throw new BadRequestException(
        "Results are approved/locked/published for this course term. Request a controlled reopen before making changes.",
      );
    }
  }

  async list(actor: AuthUser, courseId: string): Promise<AssignmentList> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    const canManage = await this.canManage(actor, courseId);
    const assignments = await this.prisma.assignment.findMany({
      where: { courseId },
      include: assignmentInclude(canManage ? undefined : actor.id),
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
    });

    if (canManage) {
      return { items: assignments.map((a) => toAssignment(a)) };
    }

    // attach own grades
    const items = await Promise.all(
      assignments.map(async (a) => {
        const mine = (a.submissions as Array<{ id: string }> | undefined)?.[0];
        let grade: { score: number; feedback: string | null; gradedAt: Date } | null = null;
        if (mine && a.gradebookItem) {
          const g = await this.prisma.grade.findUnique({
            where: { itemId_studentId: { itemId: a.gradebookItem.id, studentId: actor.id } },
            select: { score: true, feedback: true, updatedAt: true },
          });
          if (g) grade = { score: g.score, feedback: g.feedback, gradedAt: g.updatedAt };
        }
        return toAssignment(a as never, grade);
      }),
    );
    return { items };
  }

  async create(
    actor: AuthUser,
    courseId: string,
    input: CreateAssignmentInput,
  ): Promise<Assignment> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    await this.assertResultsNotLocked(courseId);
    return this.prisma.$transaction(async (tx) => {
      const last = await tx.gradebookItem.findFirst({
        where: { courseId },
        orderBy: { position: "desc" },
        select: { position: true },
      });
      const assignment = await tx.assignment.create({
        data: {
          courseId,
          title: input.title,
          description: input.description ?? null,
          dueAt: input.dueAt ? new Date(input.dueAt) : null,
          points: input.points,
          gradebookItem: {
            create: {
              courseId,
              title: input.title,
              points: input.points,
              position: (last?.position ?? -1) + 1,
            },
          },
        },
        include: assignmentInclude(undefined),
      });
      await writeAuditEvent(tx, actor.id, "assignment.created", "Assignment", assignment.id, {
        courseId,
        courseCode: course.code,
        title: assignment.title,
        points: assignment.points,
      });
      return toAssignment(assignment as never);
    });
  }

  async update(
    actor: AuthUser,
    courseId: string,
    assignmentId: string,
    input: UpdateAssignmentInput,
  ): Promise<Assignment> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    const existing = await this.findAssignment(courseId, assignmentId);
    await this.assertResultsNotLocked(courseId);
    return this.prisma.$transaction(async (tx) => {
      const assignment = await tx.assignment.update({
        where: { id: assignmentId },
        data: {
          title: input.title,
          description: input.description ?? null,
          dueAt: input.dueAt ? new Date(input.dueAt) : null,
          points: input.points,
        },
        include: assignmentInclude(undefined),
      });
      if (existing.gradebookItem) {
        await tx.gradebookItem.update({
          where: { id: existing.gradebookItem.id },
          data: { title: input.title, points: input.points },
        });
      }
      await writeAuditEvent(tx, actor.id, "assignment.updated", "Assignment", assignmentId, {
        courseId,
        courseCode: course.code,
        before: { title: existing.title, points: existing.points },
        after: { title: input.title, points: input.points },
      });
      return toAssignment(assignment as never);
    });
  }

  async remove(actor: AuthUser, courseId: string, assignmentId: string): Promise<void> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    const existing = await this.findAssignment(courseId, assignmentId);
    await this.assertResultsNotLocked(courseId);
    await this.prisma.$transaction(async (tx) => {
      if (existing.gradebookItem) {
        await tx.grade.deleteMany({ where: { itemId: existing.gradebookItem.id } });
        await tx.gradebookItem.delete({ where: { id: existing.gradebookItem.id } });
      }
      await tx.submission.deleteMany({ where: { assignmentId } });
      await tx.assignment.delete({ where: { id: assignmentId } });
      await this.reindexGradebook(tx, courseId);
      await writeAuditEvent(tx, actor.id, "assignment.deleted", "Assignment", assignmentId, {
        courseId,
        courseCode: course.code,
        title: existing.title,
      });
    });
  }

  async upsertMySubmission(
    actor: AuthUser,
    courseId: string,
    assignmentId: string,
    input: UpsertSubmissionInput,
  ): Promise<{ id: string }> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    await this.courseAccess.assertCanSubmit(actor, courseId);
    const assignment = await this.findAssignment(courseId, assignmentId);
    if (assignment.dueAt && assignment.dueAt.getTime() < Date.now()) {
      throw new BadRequestException("The submission deadline for this assignment has passed.");
    }
    const submission = await this.prisma.submission.upsert({
      where: { assignmentId_studentId: { assignmentId, studentId: actor.id } },
      create: { assignmentId, studentId: actor.id, content: input.content ?? null },
      update: { content: input.content ?? null },
      select: { id: true },
    });
    await this.prisma.auditEvent.create({
      data: {
        actorId: actor.id,
        action: "submission.upserted",
        entityType: "Submission",
        entityId: submission.id,
        metadata: { courseId, assignmentId: assignment.id },
      },
    });
    return submission;
  }

  async listSubmissions(
    actor: AuthUser,
    courseId: string,
    assignmentId: string,
  ): Promise<SubmissionList> {
    await this.courseAccess.assertCanManage(actor, courseId);
    const assignment = await this.findAssignment(courseId, assignmentId);
    const submissions = await this.prisma.submission.findMany({
      where: { assignmentId },
      include: submissionInclude,
      orderBy: { submittedAt: "desc" },
    });
    const itemId = assignment.gradebookItem?.id;
    const grades = itemId
      ? await this.prisma.grade.findMany({
          where: { itemId },
          include: { gradedBy: { select: { id: true, displayName: true } } },
        })
      : [];
    const gradeByStudent = new Map(grades.map((g) => [g.studentId, g]));
    return {
      items: submissions.map((s) =>
        toSubmission(s as never, (gradeByStudent.get(s.studentId) as never) ?? null),
      ),
    };
  }

  async gradeSubmission(
    actor: AuthUser,
    courseId: string,
    assignmentId: string,
    studentId: string,
    input: GradeSubmissionInput,
  ): Promise<void> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    const assignment = await this.findAssignment(courseId, assignmentId);
    await this.assertResultsNotLocked(courseId);
    if (input.score > assignment.points) {
      throw new BadRequestException(`Score cannot exceed ${assignment.points} points.`);
    }
    const submission = await this.prisma.submission.findUnique({
      where: { assignmentId_studentId: { assignmentId, studentId } },
      select: { id: true },
    });
    if (!submission) {
      throw new NotFoundException("Submission not found.");
    }
    const itemId = assignment.gradebookItem?.id;
    if (!itemId) throw new NotFoundException("Gradebook item not found.");

    await this.prisma.$transaction(async (tx) => {
      await tx.grade.upsert({
        where: { itemId_studentId: { itemId, studentId } },
        create: {
          itemId,
          studentId,
          gradedById: actor.id,
          score: input.score,
          feedback: input.feedback ?? null,
        },
        update: { gradedById: actor.id, score: input.score, feedback: input.feedback ?? null },
      });
      await writeAuditEvent(tx, actor.id, "submission.graded", "Submission", submission.id, {
        courseId,
        courseCode: course.code,
        assignmentId,
        studentId,
        score: input.score,
      });
    });
  }

  async gradebook(actor: AuthUser, courseId: string): Promise<Gradebook> {
    await this.courseAccess.assertCanReadGrades(actor, courseId);
    const [items, enrollments] = await Promise.all([
      this.prisma.gradebookItem.findMany({
        where: { courseId },
        orderBy: { position: "asc" },
        include: {
          grades: {
            include: { overriddenBy: { select: { id: true, displayName: true } } },
          },
        },
      }),
      this.prisma.enrollment.findMany({
        where: { courseId, status: "ACTIVE", role: "STUDENT" },
        include: { user: { select: { id: true, displayName: true, email: true } } },
        orderBy: { user: { displayName: "asc" } },
      }),
    ]);
    return toGradebook({
      items: items as never,
      students: enrollments.map((e) => e.user),
    });
  }

  async overrideGrade(
    actor: AuthUser,
    courseId: string,
    itemId: string,
    studentId: string,
    input: OverrideGradeInput,
  ): Promise<void> {
    const course = await this.courseAccess.assertCanOverrideGrades(actor, courseId);
    await this.assertResultsNotLocked(courseId);
    const item = await this.prisma.gradebookItem.findFirst({
      where: { id: itemId, courseId },
      select: { id: true, title: true, points: true },
    });
    if (!item) {
      throw new NotFoundException("Gradebook item not found.");
    }
    if (input.score > item.points) {
      throw new BadRequestException(`Score cannot exceed ${item.points} points.`);
    }
    const enrolled = await this.prisma.enrollment.findFirst({
      where: { courseId, studentId, status: "ACTIVE", role: "STUDENT" },
      select: { id: true },
    });
    if (!enrolled) {
      throw new NotFoundException("Student is not enrolled in this course.");
    }

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.grade.findUnique({
        where: { itemId_studentId: { itemId, studentId } },
        select: { score: true },
      });
      await tx.grade.upsert({
        where: { itemId_studentId: { itemId, studentId } },
        create: {
          itemId,
          studentId,
          gradedById: actor.id,
          score: input.score,
          feedback: input.feedback ?? null,
          overrideReason: input.reason,
          overriddenById: actor.id,
          overriddenAt: new Date(),
        },
        update: {
          score: input.score,
          feedback: input.feedback ?? null,
          overrideReason: input.reason,
          overriddenById: actor.id,
          overriddenAt: new Date(),
        },
      });
      await writeAuditEvent(tx, actor.id, "grade.overridden", "Grade", `${itemId}:${studentId}`, {
        courseId,
        courseCode: course.code,
        itemId,
        itemTitle: item.title,
        studentId,
        before: existing?.score ?? null,
        after: input.score,
        reason: input.reason,
      });
    });
  }

  async studentGradebook(actor: AuthUser, courseId: string): Promise<StudentGradebook> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    const items = await this.prisma.gradebookItem.findMany({
      where: { courseId, releasedToStudents: true },
      orderBy: { position: "asc" },
      include: {
        assignment: { select: { dueAt: true } },
        grades: {
          where: { studentId: actor.id },
          select: { score: true, feedback: true, updatedAt: true },
        },
      },
    });

    return {
      items: items.map((item) => {
        const grade = item.grades[0];
        return {
          id: item.id,
          title: item.title,
          points: item.points,
          dueAt: item.assignment?.dueAt?.toISOString() ?? null,
          score: grade?.score ?? null,
          feedback: grade?.feedback ?? null,
          gradedAt: grade?.updatedAt.toISOString() ?? null,
        };
      }),
    };
  }

  async updateGradebookItemVisibility(
    actor: AuthUser,
    courseId: string,
    itemId: string,
    input: GradebookVisibilityInput,
  ): Promise<void> {
    const course = await this.courseAccess.assertCanManageGrades(actor, courseId);
    const item = await this.prisma.gradebookItem.findFirst({
      where: { id: itemId, courseId },
      select: { id: true, title: true },
    });
    if (!item) {
      throw new NotFoundException("Gradebook item not found.");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.gradebookItem.update({
        where: { id: item.id },
        data: { releasedToStudents: input.releasedToStudents },
      });
      await writeAuditEvent(
        tx,
        actor.id,
        "gradebook_item.visibility_updated",
        "GradebookItem",
        item.id,
        {
          courseId,
          courseCode: course.code,
          title: item.title,
          releasedToStudents: input.releasedToStudents,
        },
      );
    });
  }

  private async findAssignment(courseId: string, assignmentId: string) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        gradebookItem: { select: { id: true } },
        _count: { select: { submissions: true } },
      },
    });
    if (!assignment || assignment.courseId !== courseId) {
      throw new NotFoundException("Assignment not found.");
    }
    return assignment;
  }

  private async canManage(actor: AuthUser, courseId: string): Promise<boolean> {
    if (actor.systemRole === "ADMIN") return true;
    if (actor.systemRole !== "INSTRUCTOR") return false;
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        OR: [
          { instructorId: actor.id },
          { enrollments: { some: { userId: actor.id, status: "ACTIVE", role: "INSTRUCTOR" } } },
          { modules: { some: { moduleInstructors: { some: { instructorId: actor.id } } } } },
        ],
      },
      select: { id: true },
    });
    return Boolean(course);
  }

  private async reindexGradebook(tx: Prisma.TransactionClient, courseId: string): Promise<void> {
    const items = await tx.gradebookItem.findMany({
      where: { courseId },
      orderBy: { position: "asc" },
      select: { id: true },
    });
    for (const [index, row] of items.entries()) {
      await tx.gradebookItem.update({ where: { id: row.id }, data: { position: index + 100000 } });
    }
    for (const [index, row] of items.entries()) {
      await tx.gradebookItem.update({ where: { id: row.id }, data: { position: index } });
    }
  }

  async getCourseResultSubmission(actor: AuthUser, courseId: string) {
    await this.courseAccess.assertCanAccess(actor, courseId);
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        code: true,
        title: true,
        termId: true,
        term: { select: { id: true, name: true } },
      },
    });
    if (!course) throw new NotFoundException("Course not found.");
    const sub = await (this.prisma as any).courseResultSubmission
      .findUnique({
        where: { courseId_termId: { courseId, termId: course.termId } },
        include: {
          records: {
            include: { student: { select: { id: true, displayName: true, email: true } } },
            orderBy: { student: { displayName: "asc" } },
          },
          submittedBy: { select: { id: true, displayName: true } },
        },
      })
      .catch(() => null);
    const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
    const isPrivileged = roles.some((r: string) =>
      [
        "ADMIN",
        "SYSTEM_ADMIN",
        "EXAM_OFFICER",
        "ACADEMIC_REGISTRAR",
        "COMMAND_VIEWER",
        "INSTRUCTOR",
      ].includes(r),
    );
    if (!isPrivileged) {
      const mine = sub?.records?.find((r: any) => r.studentId === actor.id) ?? null;
      const published = sub?.status === "PUBLISHED";
      return {
        course: { id: course.id, code: course.code, title: course.title },
        term: course.term,
        submission: sub
          ? {
              id: sub.id,
              status: sub.status,
              version: sub.version,
              publishedAt: sub.publishedAt?.toISOString() ?? null,
              myRecord:
                published && mine
                  ? {
                      totalScore: mine.totalScore,
                      finalGrade: mine.finalGrade,
                      remark: mine.remark ?? null,
                      isComplete: mine.isComplete,
                    }
                  : null,
            }
          : null,
      };
    }
    return {
      course: { id: course.id, code: course.code, title: course.title },
      term: course.term,
      submission: sub
        ? {
            id: sub.id,
            status: sub.status,
            version: sub.version,
            submittedAt: sub.submittedAt?.toISOString() ?? null,
            reviewNote: sub.reviewNote ?? null,
            approvalNote: sub.approvalNote ?? null,
            publishedAt: sub.publishedAt?.toISOString() ?? null,
            records: sub.records.map((r: any) => ({
              id: r.id,
              studentId: r.studentId,
              student: r.student,
              totalScore: r.totalScore,
              finalGrade: r.finalGrade,
              isComplete: r.isComplete,
              remark: r.remark ?? null,
            })),
          }
        : null,
    };
  }

  async submitCourseResults(actor: AuthUser, courseId: string) {
    await this.courseAccess.assertCanManage(actor, courseId);
    const full = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { termId: true, code: true },
    });
    if (!full) throw new NotFoundException("Course not found.");
    const enrollments = await this.prisma.enrollment.findMany({
      where: { courseId, status: "ACTIVE", role: "STUDENT" },
      select: { userId: true },
    });
    const items = await this.prisma.gradebookItem.findMany({
      where: { courseId },
      include: { grades: true },
      orderBy: { position: "asc" },
    });
    return this.prisma.$transaction(async (tx: any) => {
      let submission = await tx.courseResultSubmission.findUnique({
        where: { courseId_termId: { courseId, termId: full.termId } },
      });
      if (
        submission &&
        ["LOCKED", "PUBLISHED", "APPROVED", "UNDER_REVIEW"].includes(submission.status)
      )
        throw new BadRequestException("Results cannot be submitted in current status.");
      if (!submission)
        submission = await tx.courseResultSubmission.create({
          data: { courseId, termId: full.termId, status: "DRAFT", submittedById: actor.id },
        });
      const ug = (score: number | null) =>
        score === null
          ? { finalGrade: null, gradePoints: null, remark: "Incomplete" }
          : score >= 80
            ? { finalGrade: "A", gradePoints: 4, remark: "Excellent" }
            : score >= 75
              ? { finalGrade: "B+", gradePoints: 3.5, remark: "Very Good" }
              : score >= 70
                ? { finalGrade: "B", gradePoints: 3.0, remark: "Good" }
                : score >= 65
                  ? { finalGrade: "C+", gradePoints: 2.5, remark: "Fairly Good" }
                  : score >= 60
                    ? { finalGrade: "C", gradePoints: 2.0, remark: "Average" }
                    : score >= 55
                      ? { finalGrade: "D+", gradePoints: 1.5, remark: "Below Average" }
                      : score >= 50
                        ? { finalGrade: "D", gradePoints: 1.0, remark: "Marginal Pass" }
                        : { finalGrade: "F", gradePoints: 0, remark: "Fail" };
      for (const e of enrollments) {
        const componentSnapshot = items.map((it: any) => {
          const g = it.grades.find((x: any) => x.studentId === e.userId);
          return { itemId: it.id, title: it.title, points: it.points, score: g?.score ?? null };
        });
        const scored = componentSnapshot.filter(
          (c: any) => c.score !== null && c.score !== undefined,
        );
        const max = componentSnapshot.reduce((n: number, c: any) => n + c.points, 0);
        const got = scored.reduce((n: number, c: any) => n + Number(c.score), 0);
        const totalScore =
          max > 0 && scored.length === componentSnapshot.length
            ? Number(((got / max) * 100).toFixed(2))
            : null;
        const g = ug(totalScore);
        const isComplete =
          componentSnapshot.length > 0 && scored.length === componentSnapshot.length;
        await tx.studentResultRecord.upsert({
          where: { submissionId_studentId: { submissionId: submission.id, studentId: e.userId } },
          create: {
            submissionId: submission.id,
            studentId: e.userId,
            totalScore,
            finalGrade: g.finalGrade,
            gradePoints: g.gradePoints,
            remark: g.remark,
            componentSnapshot,
            isComplete,
          },
          update: {
            totalScore,
            finalGrade: g.finalGrade,
            gradePoints: g.gradePoints,
            remark: g.remark,
            componentSnapshot,
            isComplete,
          },
        });
      }
      const refreshed = await tx.courseResultSubmission.findUnique({
        where: { id: submission.id },
        include: { records: true },
      });
      const missing = refreshed.records.filter((r: any) => !r.isComplete).length;
      if (missing > 0)
        throw new BadRequestException(
          "Cannot submit: " + missing + " student record(s) have missing marks.",
        );
      const nextStatus = submission.status === "CORRECTION_REQUIRED" ? "RESUBMITTED" : "SUBMITTED";
      const updated = await tx.courseResultSubmission.update({
        where: { id: submission.id },
        data: {
          status: nextStatus,
          submittedById: actor.id,
          submittedAt: new Date(),
          version:
            submission.status === "CORRECTION_REQUIRED"
              ? submission.version + 1
              : submission.version,
        },
      });
      await writeAuditEvent(
        tx,
        actor.id,
        "results.submitted",
        "CourseResultSubmission",
        updated.id,
        { courseId, courseCode: full.code, termId: full.termId, status: nextStatus },
      );
      return { id: updated.id, status: updated.status };
    });
  }

  async requestGradeCorrection(
    actor: AuthUser,
    courseId: string,
    input: { studentId: string; requestedScore?: number; requestedGrade?: string; reason: string },
  ) {
    await this.courseAccess.assertCanManage(actor, courseId);
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { termId: true, code: true },
    });
    if (!course) throw new NotFoundException("Course not found.");
    const sub = await (this.prisma as any).courseResultSubmission.findUnique({
      where: { courseId_termId: { courseId, termId: course.termId } },
    });
    if (!sub) throw new BadRequestException("No result submission exists for this course term.");
    const record = await (this.prisma as any).studentResultRecord.findFirst({
      where: { submissionId: sub.id, studentId: input.studentId },
    });
    if (!record) throw new NotFoundException("Student result record not found.");
    return this.prisma.$transaction(async (tx: any) => {
      const req = await tx.resultCorrectionRequest.create({
        data: {
          submissionId: sub.id,
          studentId: input.studentId,
          requestedById: actor.id,
          currentScore: record.totalScore,
          currentGrade: record.finalGrade,
          requestedScore: input.requestedScore ?? null,
          requestedGrade: input.requestedGrade ?? null,
          reason: input.reason,
        },
      });
      await writeAuditEvent(
        tx,
        actor.id,
        "results.correction_requested",
        "ResultCorrectionRequest",
        req.id,
        { courseId, courseCode: course.code, studentId: input.studentId, reason: input.reason },
      );
      return { id: req.id, status: req.status };
    });
  }
}
