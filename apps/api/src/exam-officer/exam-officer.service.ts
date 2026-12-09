import type {
  Assessment,
  ExamOfficerAssessment,
  ExamOfficerAssessmentList,
  ExamOfficerSummary,
  ExamSchedule,
} from "@enc/contracts";
import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

type AssessmentStatusFilter = "DRAFT" | "PENDING_APPROVAL" | "PUBLISHED" | "ALL";

@Injectable()
export class ExamOfficerService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async assessments(
    status: AssessmentStatusFilter = "PENDING_APPROVAL",
  ): Promise<ExamOfficerAssessmentList> {
    const assessments = await this.prisma.assessment.findMany({
      where: status === "ALL" ? {} : { status },
      include: {
        course: { select: { id: true, code: true, title: true } },
        approvedBy: { select: { id: true, displayName: true } },
        _count: { select: { questions: true, attempts: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    return {
      items: assessments.map((assessment) => this.toExamOfficerAssessment(assessment)),
    };
  }

  async summary(): Promise<ExamOfficerSummary> {
    const now = new Date();
    const [
      courseCount,
      pendingApprovalCount,
      draftAssessmentCount,
      publishedAssessmentCount,
      unscheduledAssessmentCount,
      lockedExamCount,
      pendingAssessments,
      allSchedules,
    ] = await Promise.all([
      this.prisma.course.count({ where: { archivedAt: null } }),
      this.prisma.assessment.count({ where: { status: "PENDING_APPROVAL" } }),
      this.prisma.assessment.count({ where: { status: "DRAFT" } }),
      this.prisma.assessment.count({ where: { status: "PUBLISHED" } }),
      this.prisma.assessment.count({
        where: { status: "PUBLISHED", examSchedules: { none: {} } },
      }),
      this.prisma.examSchedule.count({ where: { lockStatus: "APPROVED_LOCKED" } }),
      this.prisma.assessment.findMany({
        where: { status: "PENDING_APPROVAL" },
        select: {
          id: true,
          title: true,
          updatedAt: true,
          course: { select: { id: true, code: true, title: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 6,
      }),
      this.prisma.examSchedule.findMany({
        include: {
          course: { select: { id: true, code: true, title: true } },
          assessment: {
            select: {
              id: true,
              title: true,
              course: { select: { id: true, code: true, title: true } },
            },
          },
        },
        orderBy: [{ startAt: "asc" }, { id: "asc" }],
      }),
    ]);

    const upcoming = allSchedules.filter((schedule) => schedule.startAt.getTime() >= now.getTime());
    const mapped = allSchedules.map((schedule) => this.toExamSchedule(schedule, allSchedules));
    const upcomingExams = mapped
      .filter((schedule) => new Date(schedule.startAt).getTime() >= now.getTime())
      .slice(0, 6);
    const conflictExamCount = mapped.filter((schedule) => schedule.hasConflict).length;

    return {
      courseCount,
      pendingApprovalCount,
      draftAssessmentCount,
      publishedAssessmentCount,
      unscheduledAssessmentCount,
      upcomingExamCount: upcoming.length,
      lockedExamCount,
      conflictExamCount,
      pendingAssessments: pendingAssessments.map((assessment) => ({
        id: assessment.id,
        title: assessment.title,
        course: assessment.course,
        updatedAt: assessment.updatedAt.toISOString(),
      })),
      upcomingExams,
    };
  }

  private toExamOfficerAssessment(assessment: {
    id: string;
    courseId: string;
    title: string;
    instructions: string | null;
    status: "DRAFT" | "PENDING_APPROVAL" | "PUBLISHED";
    availableAt: Date | null;
    dueAt: Date | null;
    timeLimitMinutes: number | null;
    attemptsAllowed: number;
    points: number;
    approvedAt: Date | null;
    approvalNote: string | null;
    createdAt: Date;
    updatedAt: Date;
    course: { id: string; code: string; title: string };
    approvedBy: { id: string; displayName: string } | null;
    _count: { questions: number; attempts: number };
  }): ExamOfficerAssessment {
    const mapped: Assessment = {
      id: assessment.id,
      courseId: assessment.courseId,
      title: assessment.title,
      instructions: assessment.instructions,
      status: assessment.status,
      availableAt: assessment.availableAt?.toISOString() ?? null,
      dueAt: assessment.dueAt?.toISOString() ?? null,
      timeLimitMinutes: assessment.timeLimitMinutes,
      attemptsAllowed: assessment.attemptsAllowed,
      points: assessment.points,
      approvedAt: assessment.approvedAt?.toISOString() ?? null,
      approvalNote: assessment.approvalNote,
      approvedBy: assessment.approvedBy,
      questionCount: assessment._count.questions,
      attemptCount: assessment._count.attempts,
      createdAt: assessment.createdAt.toISOString(),
      updatedAt: assessment.updatedAt.toISOString(),
    };
    return { ...mapped, course: assessment.course };
  }

  private toExamSchedule(
    schedule: {
      id: string;
      assessmentId: string;
      courseId: string;
      startAt: Date;
      endAt: Date;
      durationMinutes: number;
      venue: string;
      lockStatus: "DRAFT" | "APPROVED_LOCKED";
      course: { id: string; code: string; title: string };
      assessment: { title: string };
    },
    all: Array<{ id: string; courseId: string; startAt: Date; endAt: Date }>,
  ): ExamSchedule {
    const conflictsWith = all
      .filter(
        (other) =>
          other.id !== schedule.id &&
          other.courseId === schedule.courseId &&
          other.startAt.getTime() <= schedule.endAt.getTime() + FOUR_HOURS_MS &&
          other.endAt.getTime() >= schedule.startAt.getTime() - FOUR_HOURS_MS,
      )
      .map(({ id }) => id);

    return {
      id: schedule.id,
      assessmentId: schedule.assessmentId,
      examTitle: schedule.assessment.title,
      course: schedule.course,
      startAt: schedule.startAt.toISOString(),
      endAt: schedule.endAt.toISOString(),
      durationMinutes: schedule.durationMinutes,
      venue: schedule.venue,
      lockStatus: schedule.lockStatus,
      hasConflict: conflictsWith.length > 0,
      conflictsWith,
    };
  }
}
