import type {
  Assignment,
  AssignmentList,
  AuthUser,
  CreateAssignmentInput,
  Gradebook,
  StudentGradebook,
  GradebookVisibilityInput,
  GradeSubmissionInput,
  OverrideGradeInput,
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
}
