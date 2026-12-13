import { examOfficerReportsSchema } from "@enc/contracts";
import { describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../prisma/prisma.service.js";
import { ExamOfficerService } from "./exam-officer.service.js";

const termId = "11111111-1111-4111-8111-111111111111";
const courseId = "22222222-2222-4222-8222-222222222222";
const studentOne = "33333333-3333-4333-8333-333333333333";
const studentTwo = "44444444-4444-4444-8444-444444444444";
const assessmentId = "55555555-5555-4555-8555-555555555555";
const scheduleId = "66666666-6666-4666-8666-666666666666";
const correctionId = "77777777-7777-4777-8777-777777777777";
const requestedAt = new Date("2026-01-09T10:00:00.000Z");

function createService() {
  const courseResultSubmission = {
    findMany: vi.fn().mockResolvedValue([
      {
        id: "88888888-8888-4888-8888-888888888888",
        courseId,
        termId,
        status: "PUBLISHED",
        approvedAt: new Date("2026-01-11T09:00:00.000Z"),
        lockedAt: new Date("2026-01-11T10:00:00.000Z"),
        publishedAt: new Date("2026-01-11T11:00:00.000Z"),
        updatedAt: new Date("2026-01-11T11:00:00.000Z"),
        course: { id: courseId, code: "ENC-101", title: "Leadership" },
        term: { id: termId, name: "Intake 2026" },
        records: [
          {
            studentId: studentOne,
            totalScore: 80,
            finalGrade: "A",
            isComplete: true,
            student: { displayName: "Ama Mensah" },
          },
          {
            studentId: studentTwo,
            totalScore: null,
            finalGrade: null,
            isComplete: false,
            student: { displayName: "Kofi Boateng" },
          },
        ],
      },
    ]),
  };
  const examSchedule = {
    findMany: vi.fn().mockResolvedValue([
      {
        id: scheduleId,
        assessmentId,
        startAt: new Date("2026-01-12T09:00:00.000Z"),
        endAt: new Date("2026-01-12T11:00:00.000Z"),
        durationMinutes: 120,
        venue: "Lecture Hall A",
        lockStatus: "APPROVED_LOCKED",
        course: {
          id: courseId,
          code: "ENC-101",
          title: "Leadership",
          term: { id: termId, name: "Intake 2026" },
        },
        assessment: { id: assessmentId, title: "Final Examination" },
      },
    ]),
  };
  const resultCorrectionRequest = {
    findMany: vi.fn().mockResolvedValue([
      {
        id: correctionId,
        currentScore: 45,
        currentGrade: "F",
        requestedScore: 50,
        requestedGrade: "D",
        reason: "Arithmetic review",
        reviewNote: null,
        status: "PENDING",
        requestedAt,
        reviewedAt: null,
        student: { displayName: "Kofi Boateng" },
        submission: {
          course: { id: courseId, code: "ENC-101", title: "Leadership" },
          term: { id: termId, name: "Intake 2026" },
        },
      },
    ]),
  };
  const term = {
    findUnique: vi.fn().mockResolvedValue({ id: termId, name: "Intake 2026" }),
  };
  const prisma = {
    courseResultSubmission,
    examSchedule,
    resultCorrectionRequest,
    term,
  } as unknown as PrismaService;

  return {
    service: new ExamOfficerService(prisma),
    courseResultSubmission,
    examSchedule,
    resultCorrectionRequest,
    term,
  };
}

describe("ExamOfficerService reports", () => {
  it("returns complete reporting aggregates and applies the term filter", async () => {
    const { service, courseResultSubmission, examSchedule, resultCorrectionRequest } =
      createService();

    const result = await service.reports(termId);

    expect(courseResultSubmission.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { termId } }),
    );
    expect(examSchedule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { course: { termId } } }),
    );
    expect(resultCorrectionRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { submission: { termId } } }),
    );

    expect(result.summary.byStatus).toEqual({ PUBLISHED: 1 });
    expect(result.summary.totalStudents).toBe(2);
    expect(result.summary.completeRecords).toBe(1);
    expect(result.summary.incompleteRecords).toBe(1);
    expect(result.summary.missingGradeCount).toBe(1);
    expect(result.summary.completionRate).toBe(100);

    expect(result.completionBreakdown.find((row) => row.status === "PUBLISHED")).toMatchObject({
      count: 1,
      percentage: 100,
    });
    expect(result.studentPerformance).toHaveLength(2);
    expect(result.missingGrades).toHaveLength(1);
    expect(result.missingGrades[0].studentName).toBe("Kofi Boateng");
    expect(result.sessionSummaries).toEqual([
      expect.objectContaining({
        termId,
        termName: "Intake 2026",
        courseCount: 1,
        totalSubmissions: 1,
        totalStudents: 2,
        completeRecords: 1,
        incompleteRecords: 1,
        scoredRecords: 1,
        publishedCount: 1,
        averageScore: 80,
        passRate: 100,
      }),
    ]);
    expect(result.examScheduleReports).toEqual([
      expect.objectContaining({
        id: scheduleId,
        examTitle: "Final Examination",
        termId,
        termName: "Intake 2026",
        hasConflict: false,
      }),
    ]);
    expect(result.correctionReports).toHaveLength(1);
    expect(result.recentCorrections).toHaveLength(1);
    expect(result.publicationReports[0]).toMatchObject({
      courseCode: "ENC-101",
      status: "PUBLISHED",
      totalStudents: 2,
    });

    expect(examOfficerReportsSchema.safeParse(result).success).toBe(true);
  });
});
