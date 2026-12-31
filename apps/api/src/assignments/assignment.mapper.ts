import type { Assignment, Gradebook, Submission } from "@enc/contracts";
import type { Prisma } from "@prisma/client";
import { attachmentInclude, toAttachment } from "../files/attachment.mapper.js";

export const assignmentInclude = (userId?: string) =>
  ({
    _count: { select: { submissions: true } },
    gradebookItem: { select: { id: true, _count: { select: { grades: true } } } },
    attachments: { include: attachmentInclude, orderBy: { createdAt: "asc" as const } },
    submissions: {
      where: userId ? { studentId: userId } : { id: { in: [] } },
      take: 1,
      include: {
        assignment: { select: { gradebookItem: { select: { id: true } } } },
        attachments: { include: attachmentInclude, orderBy: { createdAt: "asc" as const } },
      },
    },
  }) satisfies Prisma.AssignmentInclude;

type AssignmentRow = Prisma.AssignmentGetPayload<{
  include: ReturnType<typeof assignmentInclude>;
}>;

export function toAssignment(
  assignment: AssignmentRow,
  myGrade?: { score: number; feedback: string | null; gradedAt: Date } | null,
): Assignment {
  const mine = Array.isArray(assignment.submissions) ? assignment.submissions[0] : undefined;
  return {
    id: assignment.id,
    courseId: assignment.courseId,
    title: assignment.title,
    description: assignment.description,
    dueAt: assignment.dueAt ? assignment.dueAt.toISOString() : null,
    points: assignment.points,
    submissionCount: assignment._count?.submissions,
    gradedCount: assignment.gradebookItem?._count?.grades,
    attachments: (assignment.attachments ?? []).map(toAttachment),
    mySubmission: mine
      ? {
          id: mine.id,
          content: mine.content,
          submittedAt: mine.submittedAt.toISOString(),
          updatedAt: mine.updatedAt.toISOString(),
          attachments: (mine.attachments ?? []).map(toAttachment),
          grade: myGrade
            ? {
                score: myGrade.score,
                feedback: myGrade.feedback,
                gradedAt: myGrade.gradedAt.toISOString(),
              }
            : null,
        }
      : mine === undefined
        ? undefined
        : null,
    createdAt: assignment.createdAt.toISOString(),
    updatedAt: assignment.updatedAt.toISOString(),
  };
}

export const submissionInclude = {
  student: { select: { id: true, displayName: true, email: true } },
  assignment: { select: { gradebookItem: { select: { id: true } }, points: true } },
  attachments: { include: attachmentInclude, orderBy: { createdAt: "asc" as const } },
} satisfies Prisma.SubmissionInclude;

type SubmissionRow = Prisma.SubmissionGetPayload<{ include: typeof submissionInclude }>;

export function toSubmission(
  submission: SubmissionRow,
  grade: {
    score: number;
    feedback: string | null;
    updatedAt: Date;
    gradedBy: { id: string; displayName: string };
  } | null,
): Submission {
  return {
    id: submission.id,
    assignmentId: submission.assignmentId,
    studentId: submission.studentId,
    content: submission.content,
    submittedAt: submission.submittedAt.toISOString(),
    updatedAt: submission.updatedAt.toISOString(),
    attachments: (submission.attachments ?? []).map(toAttachment),
    student: submission.student,
    grade: grade
      ? {
          score: grade.score,
          feedback: grade.feedback,
          gradedAt: grade.updatedAt.toISOString(),
          gradedBy: grade.gradedBy,
        }
      : null,
  };
}

export function toGradebook(data: {
  items: Array<{
    id: string;
    courseId: string;
    assignmentId: string | null;
    assessmentId?: string | null;
    title: string;
    points: number;
    position: number;
    releasedToStudents: boolean;
    grades: Array<{
      id: string;
      itemId: string;
      studentId: string;
      score: number;
      feedback: string | null;
      updatedAt: Date;
      overrideReason?: string | null;
      overriddenAt?: Date | null;
      overriddenBy?: { id: string; displayName: string } | null;
    }>;
  }>;
  students: Array<{ id: string; displayName: string; email: string }>;
}): Gradebook {
  return {
    items: data.items.map((item) => ({
      id: item.id,
      courseId: item.courseId,
      assignmentId: item.assignmentId,
      assessmentId: item.assessmentId ?? null,
      title: item.title,
      points: item.points,
      position: item.position,
      releasedToStudents: item.releasedToStudents,
      grades: item.grades.map((g) => ({
        id: g.id,
        itemId: g.itemId,
        studentId: g.studentId,
        score: g.score,
        feedback: g.feedback,
        gradedAt: g.updatedAt.toISOString(),
        overrideReason: g.overrideReason ?? null,
        overriddenAt: g.overriddenAt?.toISOString() ?? null,
        overriddenBy: g.overriddenBy ?? null,
      })),
    })),
    students: data.students,
  };
}
