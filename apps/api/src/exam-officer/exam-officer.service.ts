import type {
  Assessment,
  ExamOfficerAssessment,
  ExamOfficerAssessmentList,
  ExamOfficerReports,
  ExamOfficerSummary,
  ExamSchedule,
} from "@enc/contracts";
import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { writeAuditEvent } from "../common/audit-event.js";

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const PASS_MARK = 50; // UG-style baseline; configurable later
// UG (Legon) grade scale — placeholder until the institution's official
// policy is confirmed. Keep in sync with `ugGrade()` below.
const GRADE_ORDER = ["A", "B+", "B", "C+", "C", "D+", "D", "F"] as const;

type AssessmentStatusFilter = "DRAFT" | "PENDING_APPROVAL" | "PUBLISHED" | "ALL";

function ugGrade(score: number | null) {
  if (score === null || Number.isNaN(score)) return { finalGrade: null as string | null, gradePoints: null as number | null, remark: "Incomplete" };
  if (score >= 80) return { finalGrade: "A", gradePoints: 4.0, remark: "Excellent" };
  if (score >= 75) return { finalGrade: "B+", gradePoints: 3.5, remark: "Very Good" };
  if (score >= 70) return { finalGrade: "B", gradePoints: 3.0, remark: "Good" };
  if (score >= 65) return { finalGrade: "C+", gradePoints: 2.5, remark: "Fairly Good" };
  if (score >= 60) return { finalGrade: "C", gradePoints: 2.0, remark: "Average" };
  if (score >= 55) return { finalGrade: "D+", gradePoints: 1.5, remark: "Below Average" };
  if (score >= 50) return { finalGrade: "D", gradePoints: 1.0, remark: "Marginal Pass" };
  return { finalGrade: "F", gradePoints: 0, remark: "Fail" };
}

@Injectable()
export class ExamOfficerService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async assessments(status: AssessmentStatusFilter = "PENDING_APPROVAL"): Promise<ExamOfficerAssessmentList> {
    const assessments = await this.prisma.assessment.findMany({
      where: status === "ALL" ? {} : { status },
      include: {
        course: { select: { id: true, code: true, title: true } },
        approvedBy: { select: { id: true, displayName: true } },
        _count: { select: { questions: true, attempts: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    return { items: assessments.map((assessment) => this.toExamOfficerAssessment(assessment)) };
  }

  async summary(): Promise<ExamOfficerSummary> {
    const now = new Date();
    const [courseCount, pendingApprovalCount, draftAssessmentCount, publishedAssessmentCount, unscheduledAssessmentCount, lockedExamCount, pendingAssessments, allSchedules, pendingResultsSubmissionCount, resultsAwaitingVerificationCount, resultsAwaitingApprovalCount, publishedResultsCount, totalRegisteredStudentsCount, incompleteGradeSubmissionCount, outstandingCorrectionCount, resultsAwaitingPublicationCount, pendingResultSubmissions, resultsAwaitingVerification, recentlyApprovedResults, outstandingCorrections] = await Promise.all([
      this.prisma.course.count({ where: { archivedAt: null } }),
      this.prisma.assessment.count({ where: { status: "PENDING_APPROVAL" } }),
      this.prisma.assessment.count({ where: { status: "DRAFT" } }),
      this.prisma.assessment.count({ where: { status: "PUBLISHED" } }),
      this.prisma.assessment.count({ where: { status: "PUBLISHED", examSchedules: { none: {} } } }),
      this.prisma.examSchedule.count({ where: { lockStatus: "APPROVED_LOCKED" } }),
      this.prisma.assessment.findMany({
        where: { status: "PENDING_APPROVAL" },
        select: { id: true, title: true, updatedAt: true, course: { select: { id: true, code: true, title: true } } },
        orderBy: { updatedAt: "desc" },
        take: 6,
      }),
      this.prisma.examSchedule.findMany({
        include: { course: { select: { id: true, code: true, title: true } }, assessment: { select: { id: true, title: true, course: { select: { id: true, code: true, title: true } } } } },
        orderBy: [{ startAt: "asc" }, { id: "asc" }],
      }),
      (this.prisma as any).courseResultSubmission.count({ where: { status: { in: ["SUBMITTED", "RESUBMITTED"] } } }).catch(() => 0),
      (this.prisma as any).courseResultSubmission.count({ where: { status: "UNDER_REVIEW" } }).catch(() => 0),
      (this.prisma as any).courseResultSubmission.count({ where: { status: "APPROVED" } }).catch(() => 0),
      (this.prisma as any).courseResultSubmission.count({ where: { status: "PUBLISHED" } }).catch(() => 0),
      this.prisma.enrollment.count({ where: { status: "ACTIVE", role: "STUDENT" } }),
      (this.prisma as any).courseResultSubmission.count({ where: { status: { in: ["NOT_SUBMITTED", "DRAFT", "CORRECTION_REQUIRED"] } } }).catch(() => 0),
      (this.prisma as any).resultCorrectionRequest.count({ where: { status: "PENDING" } }).catch(() => 0),
      (this.prisma as any).courseResultSubmission.count({ where: { status: { in: ["APPROVED", "LOCKED"] } } }).catch(() => 0),
      (this.prisma as any).courseResultSubmission.findMany({ where: { status: { in: ["SUBMITTED", "RESUBMITTED", "CORRECTION_REQUIRED"] } }, include: { course: { select: { id: true, code: true, title: true } }, term: { select: { id: true, name: true } } }, orderBy: { updatedAt: "desc" }, take: 6 }).catch(() => []),
      (this.prisma as any).courseResultSubmission.findMany({ where: { status: "UNDER_REVIEW" }, include: { course: { select: { id: true, code: true, title: true } }, term: { select: { id: true, name: true } } }, orderBy: { updatedAt: "desc" }, take: 6 }).catch(() => []),
      (this.prisma as any).courseResultSubmission.findMany({ where: { status: { in: ["APPROVED", "LOCKED", "PUBLISHED"] } }, include: { course: { select: { id: true, code: true, title: true } }, term: { select: { id: true, name: true } } }, orderBy: { updatedAt: "desc" }, take: 6 }).catch(() => []),
      (this.prisma as any).resultCorrectionRequest.findMany({ where: { status: "PENDING" }, include: { submission: { include: { course: { select: { id: true, code: true, title: true } }, term: { select: { id: true, name: true } } } }, student: { select: { id: true, displayName: true } } }, orderBy: { requestedAt: "desc" }, take: 6 }).catch(() => []),
    ]);

    const upcoming = allSchedules.filter((schedule) => schedule.startAt.getTime() >= now.getTime());
    const mapped = allSchedules.map((schedule) => this.toExamSchedule(schedule, allSchedules));
    const upcomingExams = mapped.filter((schedule) => new Date(schedule.startAt).getTime() >= now.getTime()).slice(0, 6);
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
      pendingResultsSubmissionCount,
      resultsAwaitingVerificationCount,
      resultsAwaitingApprovalCount,
      publishedResultsCount,
      correctionsPendingCount: outstandingCorrectionCount,
      totalRegisteredStudentsCount,
      incompleteGradeSubmissionCount,
      outstandingCorrectionCount,
      resultsAwaitingPublicationCount,
      pendingAssessments: pendingAssessments.map((assessment) => ({ id: assessment.id, title: assessment.title, course: assessment.course, updatedAt: assessment.updatedAt.toISOString() })),
      upcomingExams,
      pendingResultSubmissions: pendingResultSubmissions.map((s: any) => ({ id: s.id, course: s.course, term: s.term, submittedAt: s.submittedAt?.toISOString() ?? null, status: s.status })),
      resultsAwaitingVerification: resultsAwaitingVerification.map((s: any) => ({ id: s.id, course: s.course, term: s.term, submittedAt: s.submittedAt?.toISOString() ?? null, status: s.status })),
      recentlyApprovedResults: recentlyApprovedResults.map((s: any) => ({ id: s.id, course: s.course, term: s.term, approvedAt: s.approvedAt?.toISOString() ?? null, status: s.status })),
      outstandingCorrections: outstandingCorrections.map((c: any) => ({ id: c.id, course: c.submission.course, term: c.submission.term, studentName: c.student.displayName, requestedAt: c.requestedAt.toISOString(), status: c.status })),
    };
  }

  async reports(termId?: string): Promise<ExamOfficerReports> {
    const where = termId ? { termId } : {};

    const [submissions, term] = await Promise.all([
      (this.prisma as any).courseResultSubmission.findMany({
        where,
        include: {
          course: { select: { id: true, code: true, title: true } },
          term: { select: { id: true, name: true } },
          records: { select: { totalScore: true, finalGrade: true, isComplete: true } },
        },
        orderBy: { updatedAt: "desc" },
      }),
      termId
        ? this.prisma.term.findUnique({ where: { id: termId }, select: { id: true, name: true } })
        : Promise.resolve(null),
    ]);

    const byStatus: Record<string, number> = {};
    const gradeCounts: Record<string, number> = {};
    let totalStudents = 0;
    let completeRecords = 0;
    let incompleteRecords = 0;

    const courseBreakdown = submissions.map((s: any) => {
      byStatus[s.status] = (byStatus[s.status] ?? 0) + 1;
      totalStudents += s.records.length;

      const complete = s.records.filter((r: any) => r.isComplete).length;
      completeRecords += complete;
      incompleteRecords += s.records.length - complete;

      const scored = s.records.filter((r: any) => r.totalScore !== null);
      for (const r of scored) {
        if (r.finalGrade) gradeCounts[r.finalGrade] = (gradeCounts[r.finalGrade] ?? 0) + 1;
      }

      const averageScore = scored.length
        ? Number(
            (
              scored.reduce((n: number, r: any) => n + Number(r.totalScore), 0) / scored.length
            ).toFixed(2),
          )
        : null;

      const passed = scored.filter((r: any) => r.totalScore >= PASS_MARK).length;
      const passRate = scored.length ? Number(((passed / scored.length) * 100).toFixed(1)) : null;

      return {
        courseId: s.courseId,
        courseCode: s.course.code,
        courseTitle: s.course.title,
        termId: s.termId,
        termName: s.term.name,
        status: s.status,
        totalStudents: s.records.length,
        completeCount: complete,
        incompleteCount: s.records.length - complete,
        averageScore,
        passRate,
        publishedAt: s.publishedAt?.toISOString() ?? null,
      };
    });

    const totalGraded = Object.values(gradeCounts).reduce((a, b) => a + b, 0);
    const gradeDistribution = GRADE_ORDER.map((grade) => {
      const count = gradeCounts[grade] ?? 0;
      return {
        grade,
        count,
        percentage: totalGraded ? Number(((count / totalGraded) * 100).toFixed(1)) : 0,
      };
    });

    const outstandingSubmissions = submissions
      .filter((s: any) =>
        [
          "NOT_SUBMITTED",
          "DRAFT",
          "SUBMITTED",
          "RESUBMITTED",
          "CORRECTION_REQUIRED",
          "UNDER_REVIEW",
        ].includes(s.status),
      )
      .slice(0, 20)
      .map((s: any) => ({
        id: s.id,
        courseCode: s.course.code,
        courseTitle: s.course.title,
        termName: s.term.name,
        status: s.status,
        updatedAt: s.updatedAt.toISOString(),
      }));

    const corrections = await (this.prisma as any).resultCorrectionRequest.findMany({
      where: { status: "PENDING" },
      include: {
        submission: { include: { course: { select: { code: true } } } },
        student: { select: { displayName: true } },
      },
      orderBy: { requestedAt: "desc" },
      take: 10,
    });

    return {
      generatedAt: new Date().toISOString(),
      filters: {
        termId: term?.id ?? null,
        termName: term?.name ?? null,
      },
      summary: {
        totalSubmissions: submissions.length,
        byStatus: byStatus as any,
        totalStudents,
        completeRecords,
        incompleteRecords,
        publishedCount: byStatus["PUBLISHED"] ?? 0,
        pendingCorrections: corrections.length,
      },
      gradeDistribution,
      courseBreakdown,
      outstandingSubmissions,
      recentCorrections: corrections.map((c: any) => ({
        id: c.id,
        studentName: c.student.displayName,
        courseCode: c.submission.course.code,
        status: c.status,
        requestedAt: c.requestedAt.toISOString(),
      })),
    };
  }

  async listResultSubmissions(status?: string) {
    const where = status && status !== "ALL" ? { status } : {};
    const items = await (this.prisma as any).courseResultSubmission.findMany({
      where,
      include: { course: { select: { id: true, code: true, title: true } }, term: { select: { id: true, name: true } }, submittedBy: { select: { id: true, displayName: true } }, records: { select: { isComplete: true } }, _count: { select: { records: true, corrections: true } } },
      orderBy: { updatedAt: "desc" },
    });
    return { items: items.map((s: any) => ({ id: s.id, courseId: s.courseId, termId: s.termId, course: s.course, term: s.term, submittedBy: s.submittedBy, status: s.status, version: s.version, submittedAt: s.submittedAt?.toISOString() ?? null, reviewedAt: s.reviewedAt?.toISOString() ?? null, approvedAt: s.approvedAt?.toISOString() ?? null, lockedAt: s.lockedAt?.toISOString() ?? null, publishedAt: s.publishedAt?.toISOString() ?? null, reviewNote: s.reviewNote, approvalNote: s.approvalNote, totalStudents: s._count.records, missingCount: (s.records?.filter((r:any)=>!r.isComplete).length) ?? 0, createdAt: s.createdAt.toISOString(), updatedAt: s.updatedAt.toISOString() })) };
  }

  async getResultSubmission(id: string) {
    const s = await (this.prisma as any).courseResultSubmission.findUnique({
      where: { id },
      include: { course: { select: { id: true, code: true, title: true } }, term: { select: { id: true, name: true } }, submittedBy: { select: { id: true, displayName: true } }, reviewedBy: { select: { id: true, displayName: true } }, approvedBy: { select: { id: true, displayName: true } }, records: { include: { student: { select: { id: true, displayName: true, email: true } } }, orderBy: { student: { displayName: "asc" } } } },
    });
    if (!s) throw new NotFoundException("Result submission not found.");
    return { id: s.id, courseId: s.courseId, termId: s.termId, course: s.course, term: s.term, submittedBy: s.submittedBy, reviewedBy: s.reviewedBy, approvedBy: s.approvedBy, status: s.status, version: s.version, submittedAt: s.submittedAt?.toISOString() ?? null, reviewedAt: s.reviewedAt?.toISOString() ?? null, approvedAt: s.approvedAt?.toISOString() ?? null, lockedAt: s.lockedAt?.toISOString() ?? null, publishedAt: s.publishedAt?.toISOString() ?? null, reviewNote: s.reviewNote, approvalNote: s.approvalNote, records: s.records.map((r: any) => ({ id: r.id, studentId: r.studentId, student: r.student, totalScore: r.totalScore, finalGrade: r.finalGrade, gradePoints: r.gradePoints, remark: r.remark, isComplete: r.isComplete, componentSnapshot: r.componentSnapshot })) };
  }

  async createOrRefreshSubmission(actorId: string, courseId: string, termId: string) {
    const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true, code: true, title: true } });
    if (!course) throw new NotFoundException("Course not found.");
    const term = await this.prisma.term.findUnique({ where: { id: termId }, select: { id: true, name: true } });
    if (!term) throw new NotFoundException("Term not found.");
    const enrollments = await this.prisma.enrollment.findMany({ where: { courseId, status: "ACTIVE", role: "STUDENT" }, include: { user: { select: { id: true, displayName: true, email: true } } }, orderBy: { user: { displayName: "asc" } } });
    const items = await this.prisma.gradebookItem.findMany({ where: { courseId }, include: { grades: true }, orderBy: { position: "asc" } });

    return this.prisma.$transaction(async (tx: any) => {
      let submission = await tx.courseResultSubmission.findUnique({ where: { courseId_termId: { courseId, termId } } });
      if (submission && ["LOCKED", "PUBLISHED", "APPROVED"].includes(submission.status)) {
        throw new BadRequestException("Approved/locked/published results cannot be regenerated. Request a controlled reopen.");
      }
      if (!submission) {
        submission = await tx.courseResultSubmission.create({ data: { courseId, termId, status: "DRAFT", submittedById: actorId } });
      } else {
        submission = await tx.courseResultSubmission.update({ where: { id: submission.id }, data: { status: submission.status === "CORRECTION_REQUIRED" ? "CORRECTION_REQUIRED" : "DRAFT" } });
      }
      for (const e of enrollments) {
        const componentSnapshot = items.map((it) => {
          const g = it.grades.find((x: any) => x.studentId === e.userId);
          return { itemId: it.id, title: it.title, points: it.points, score: g?.score ?? null };
        });
        const scored = componentSnapshot.filter((c: any) => c.score !== null && c.score !== undefined);
        const max = componentSnapshot.reduce((n: number, c: any) => n + c.points, 0);
        const got = scored.reduce((n: number, c: any) => n + Number(c.score), 0);
        const totalScore = max > 0 && scored.length === componentSnapshot.length ? Number(((got / max) * 100).toFixed(2)) : null;
        const g = ugGrade(totalScore);
        const isComplete = componentSnapshot.length > 0 && scored.length === componentSnapshot.length;
        await tx.studentResultRecord.upsert({
          where: { submissionId_studentId: { submissionId: submission.id, studentId: e.userId } },
          create: { submissionId: submission.id, studentId: e.userId, totalScore, finalGrade: g.finalGrade, gradePoints: g.gradePoints, remark: g.remark, componentSnapshot, isComplete },
          update: { totalScore, finalGrade: g.finalGrade, gradePoints: g.gradePoints, remark: g.remark, componentSnapshot, isComplete },
        });
      }
      await writeAuditEvent(tx, actorId, "results.submission.prepared", "CourseResultSubmission", submission.id, { courseId, courseCode: course.code, termId, termName: term.name });
      return { id: submission.id };
    });
  }

  async submitResults(actorId: string, courseId: string, termId: string, note?: string) {
    await this.createOrRefreshSubmission(actorId, courseId, termId);
    const existing = await (this.prisma as any).courseResultSubmission.findUnique({ where: { courseId_termId: { courseId, termId } }, include: { records: true, course: { select: { code: true } } } });
    if (!existing) throw new NotFoundException("Result submission not found.");
    if (["LOCKED", "PUBLISHED", "APPROVED"].includes(existing.status)) throw new BadRequestException("Locked/approved/published results cannot be submitted.");
    const missing = existing.records.filter((r: any) => !r.isComplete);
    if (missing.length > 0) throw new BadRequestException(`Cannot submit: ${missing.length} student record(s) have missing marks.`);
    const nextStatus = existing.status === "CORRECTION_REQUIRED" ? "RESUBMITTED" : "SUBMITTED";
    return this.prisma.$transaction(async (tx: any) => {
      const s = await tx.courseResultSubmission.update({ where: { id: existing.id }, data: { status: nextStatus, submittedById: actorId, submittedAt: new Date(), version: existing.status === "CORRECTION_REQUIRED" ? existing.version + 1 : existing.version, reviewNote: note ?? existing.reviewNote } });
      await writeAuditEvent(tx, actorId, "results.submitted", "CourseResultSubmission", s.id, { courseId, courseCode: existing.course.code, termId, status: nextStatus, note: note ?? null });
      return this.getResultSubmission(s.id);
    });
  }

  async reviewSubmission(actorId: string, id: string, action: "VERIFY" | "RETURN" | "APPROVE" | "LOCK" | "PUBLISH" | "REOPEN", note?: string) {
    const s = await (this.prisma as any).courseResultSubmission.findUnique({ where: { id }, include: { course: { select: { code: true } } } });
    if (!s) throw new NotFoundException("Result submission not found.");
    const now = new Date();
    let data: any = {};
    let audit = "";
    switch (action) {
      case "VERIFY":
        if (!["SUBMITTED", "RESUBMITTED", "UNDER_REVIEW"].includes(s.status)) throw new BadRequestException("Only submitted results can be verified.");
        data = { status: "UNDER_REVIEW", reviewedById: actorId, reviewedAt: now, reviewNote: note ?? s.reviewNote }; audit = "results.verified"; break;
      case "RETURN":
        if (!["SUBMITTED", "RESUBMITTED", "UNDER_REVIEW"].includes(s.status)) throw new BadRequestException("Only submitted/under-review results can be returned.");
        if (!note?.trim()) throw new BadRequestException("A note is required when returning results for correction.");
        data = { status: "CORRECTION_REQUIRED", reviewedById: actorId, reviewedAt: now, reviewNote: note }; audit = "results.returned_for_correction"; break;
      case "APPROVE":
        if (s.status !== "UNDER_REVIEW") throw new BadRequestException("Only verified (under review) results can be approved.");
        data = { status: "APPROVED", approvedById: actorId, approvedAt: now, approvalNote: note ?? s.approvalNote }; audit = "results.approved"; break;
      case "LOCK":
        if (s.status !== "APPROVED") throw new BadRequestException("Only approved results can be locked.");
        data = { status: "LOCKED", lockedAt: now }; audit = "results.locked"; break;
      case "PUBLISH":
        if (!["APPROVED", "LOCKED"].includes(s.status)) throw new BadRequestException("Only approved/locked results can be published.");
        data = { status: "PUBLISHED", publishedAt: now, lockedAt: s.lockedAt ?? now }; audit = "results.published"; break;
      case "REOPEN":
        if (!["APPROVED", "LOCKED", "PUBLISHED"].includes(s.status)) throw new BadRequestException("Only approved/locked/published results can be reopened.");
        if (!note?.trim()) throw new BadRequestException("A reason is required to reopen results.");
        data = { status: "CORRECTION_REQUIRED", reviewNote: note, approvedAt: null, lockedAt: null, publishedAt: null }; audit = "results.reopened"; break;
    }
    return this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.courseResultSubmission.update({ where: { id }, data });
      await writeAuditEvent(tx, actorId, audit, "CourseResultSubmission", id, { courseId: s.courseId, courseCode: s.course.code, termId: s.termId, before: s.status, after: updated.status, note: note ?? null });
      return this.getResultSubmission(id);
    });
  }

  async adjustResultRecord(actorId: string, submissionId: string, recordId: string, input: { totalScore?: number | null; finalGrade?: string | null; reason: string }) {
    const s = await (this.prisma as any).courseResultSubmission.findUnique({ where: { id: submissionId }, include: { course: { select: { code: true } } } });
    if (!s) throw new NotFoundException("Result submission not found.");
    if (["LOCKED", "PUBLISHED"].includes(s.status)) throw new BadRequestException("Locked/published results must be reopened before adjustment.");
    if (!["SUBMITTED", "RESUBMITTED", "UNDER_REVIEW", "CORRECTION_REQUIRED", "DRAFT"].includes(s.status)) throw new BadRequestException("Results cannot be adjusted in current state.");
    const r = await (this.prisma as any).studentResultRecord.findUnique({ where: { id: recordId } });
    if (!r || r.submissionId !== submissionId) throw new NotFoundException("Result record not found.");
    const nextScore = input.totalScore === undefined ? r.totalScore : input.totalScore;
    const derived = ugGrade(nextScore);
    const nextGrade = input.finalGrade === undefined ? derived.finalGrade : input.finalGrade;
    return this.prisma.$transaction(async (tx: any) => {
      await tx.gradeAdjustment.create({ data: { resultRecordId: r.id, adjustedById: actorId, previousScore: r.totalScore, previousGrade: r.finalGrade, newScore: nextScore, newGrade: nextGrade, reason: input.reason } });
      await tx.studentResultRecord.update({ where: { id: r.id }, data: { totalScore: nextScore, finalGrade: nextGrade, gradePoints: derived.gradePoints, remark: derived.remark, isComplete: nextScore !== null } });
      await writeAuditEvent(tx, actorId, "results.grade_adjusted", "StudentResultRecord", r.id, { submissionId, courseId: s.courseId, courseCode: s.course.code, studentId: r.studentId, before: { totalScore: r.totalScore, finalGrade: r.finalGrade }, after: { totalScore: nextScore, finalGrade: nextGrade }, reason: input.reason });
      return this.getResultSubmission(submissionId);
    });
  }

  async listCorrections(status?: string) {
    const where = status && status !== "ALL" ? { status } : {};
    const items = await (this.prisma as any).resultCorrectionRequest.findMany({ where, include: { submission: { include: { course: { select: { id: true, code: true, title: true } }, term: { select: { id: true, name: true } } } }, student: { select: { id: true, displayName: true } }, requestedBy: { select: { id: true, displayName: true } } }, orderBy: { requestedAt: "desc" } });
    return { items: items.map((c: any) => ({ id: c.id, submissionId: c.submissionId, studentId: c.studentId, student: c.student, course: c.submission.course, term: c.submission.term, requestedBy: c.requestedBy, status: c.status, currentScore: c.currentScore, currentGrade: c.currentGrade, requestedScore: c.requestedScore, requestedGrade: c.requestedGrade, reason: c.reason, reviewNote: c.reviewNote, requestedAt: c.requestedAt.toISOString(), reviewedAt: c.reviewedAt?.toISOString() ?? null })) };
  }

  async reviewCorrection(actorId: string, id: string, decision: "APPROVE" | "REJECT", note?: string) {
    const c = await (this.prisma as any).resultCorrectionRequest.findUnique({ where: { id }, include: { submission: true } });
    if (!c) throw new NotFoundException("Correction request not found.");
    if (c.status !== "PENDING") throw new BadRequestException("Correction request already reviewed.");
    if (decision === "REJECT" && !note?.trim()) throw new BadRequestException("A note is required when rejecting a correction.");
    return this.prisma.$transaction(async (tx: any) => {
      const updated = await tx.resultCorrectionRequest.update({ where: { id }, data: { status: decision === "APPROVE" ? "APPROVED" : "REJECTED", reviewedById: actorId, reviewedAt: new Date(), reviewNote: note ?? null } });
      if (decision === "APPROVE") {
        await tx.courseResultSubmission.update({ where: { id: c.submissionId }, data: { status: "CORRECTION_REQUIRED", reviewNote: c.reason } });
      }
      await writeAuditEvent(tx, actorId, decision === "APPROVE" ? "results.correction_approved" : "results.correction_rejected", "ResultCorrectionRequest", id, { submissionId: c.submissionId, studentId: c.studentId, note: note ?? null });
      return updated;
    });
  }

  async listAudit() {
    const items = await this.prisma.auditEvent.findMany({ where: { OR: [{ action: { startsWith: "results." } }, { action: { startsWith: "assessment." } }, { action: { startsWith: "grade." } }] }, include: { actor: { select: { id: true, displayName: true, email: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
    return { items: items.map((e) => ({ id: e.id, action: e.action, entityType: e.entityType, entityId: e.entityId, actor: e.actor, actorRole: e.actorRole, metadata: e.metadata, createdAt: e.createdAt.toISOString() })) };
  }

  private toExamOfficerAssessment(assessment: any): ExamOfficerAssessment {
    const mapped: Assessment = {
      id: assessment.id, courseId: assessment.courseId, title: assessment.title, instructions: assessment.instructions, status: assessment.status, availableAt: assessment.availableAt?.toISOString() ?? null, dueAt: assessment.dueAt?.toISOString() ?? null, timeLimitMinutes: assessment.timeLimitMinutes, attemptsAllowed: assessment.attemptsAllowed, points: assessment.points, approvedAt: assessment.approvedAt?.toISOString() ?? null, approvalNote: assessment.approvalNote, approvedBy: assessment.approvedBy, questionCount: assessment._count.questions, attemptCount: assessment._count.attempts, createdAt: assessment.createdAt.toISOString(), updatedAt: assessment.updatedAt.toISOString(),
    };
    return { ...mapped, course: assessment.course };
  }

  private toExamSchedule(schedule: any, all: any[]): ExamSchedule {
    const conflictsWith = all.filter((other) => other.id !== schedule.id && other.courseId === schedule.courseId && other.startAt.getTime() <= schedule.endAt.getTime() + FOUR_HOURS_MS && other.endAt.getTime() >= schedule.startAt.getTime() - FOUR_HOURS_MS).map(({ id }) => id);
    return { id: schedule.id, assessmentId: schedule.assessmentId, examTitle: schedule.assessment.title, course: schedule.course, startAt: schedule.startAt.toISOString(), endAt: schedule.endAt.toISOString(), durationMinutes: schedule.durationMinutes, venue: schedule.venue, lockStatus: schedule.lockStatus, hasConflict: conflictsWith.length > 0, conflictsWith };
  }
}