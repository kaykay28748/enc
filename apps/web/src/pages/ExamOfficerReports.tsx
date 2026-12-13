import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  CalendarClock,
  Download,
  FileWarning,
  GraduationCap,
  ListChecks,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { fetchExamOfficerReports, fetchTerms } from "../lib/api";

function formatGMT(value: string) {
  const formatted = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
  return `${formatted} GMT`;
}

function formatOptionalGMT(value: string | null) {
  return value ? formatGMT(value) : "—";
}

function missingGradeFields(row: {
  totalScore: number | null;
  finalGrade: string | null;
  isComplete: boolean;
}) {
  const fields: string[] = [];
  if (row.totalScore === null) fields.push("Score");
  if (row.finalGrade === null) fields.push("Grade");
  if (!row.isComplete) fields.push("Completion");
  return fields.length ? fields.join(", ") : "Record incomplete";
}

const STATUS_LABEL: Record<string, string> = {
  NOT_SUBMITTED: "Not submitted",
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under review",
  CORRECTION_REQUIRED: "Correction required",
  RESUBMITTED: "Resubmitted",
  APPROVED: "Approved",
  LOCKED: "Locked",
  PUBLISHED: "Published",
  PENDING: "Pending",
  REJECTED: "Rejected",
};

const LOCK_STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  APPROVED_LOCKED: "Approved & locked",
};

export function ExamOfficerReports() {
  const [termId, setTermId] = useState("");
  const terms = useQuery({
    queryKey: ["terms", "exam-reports"],
    queryFn: () => fetchTerms({ page: 1, pageSize: 100, includeArchived: true }),
    staleTime: 60_000,
  });
  const reports = useQuery({
    queryKey: ["exam-officer", "reports", termId],
    queryFn: () => fetchExamOfficerReports(termId || undefined),
  });

  if (reports.isLoading) {
    return (
      <div role="status" aria-label="Loading exam officer reports" className="space-y-6">
        <div className="panel-surface h-24 animate-pulse bg-slate-100" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="panel-surface h-28 animate-pulse bg-slate-100" />
          ))}
        </div>
        <div className="panel-surface h-72 animate-pulse bg-slate-100" />
      </div>
    );
  }

  if (reports.isError) {
    return (
      <div
        role="alert"
        className="panel-surface border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
      >
        Unable to load exam officer reports.
        <button
          type="button"
          onClick={() => void reports.refetch()}
          className="ml-2 font-semibold underline"
        >
          Retry
        </button>
      </div>
    );
  }

  const data = reports.data;
  if (!data) return null;

  const cards = [
    {
      label: "Result submissions",
      value: data.summary.totalSubmissions,
      icon: ListChecks,
      to: "/exam-officer/results-submissions",
    },
    {
      label: "Published results",
      value: data.summary.publishedCount,
      icon: GraduationCap,
      to: "/exam-officer/results-submissions",
    },
    {
      label: "Incomplete records",
      value: data.summary.incompleteRecords,
      icon: FileWarning,
      to: "/exam-officer/final-grades",
    },
    {
      label: "Missing grades",
      value: data.summary.missingGradeCount,
      icon: ShieldCheck,
      to: "/exam-officer/final-grades",
    },
    {
      label: "Scheduled exams",
      value: data.summary.scheduledExamCount,
      icon: CalendarClock,
      to: "/exam-officer/exam-schedule",
    },
    {
      label: "Exam conflicts",
      value: data.summary.conflictExamCount,
      icon: BarChart3,
      to: "/exam-officer/exam-schedule",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-navy-600">Examination governance</p>
          <h2 className="text-2xl font-semibold text-navy-950">Examination reports</h2>
          <p className="mt-1 text-xs text-navy-600">
            Generated {formatGMT(data.generatedAt)}
            {data.filters.termName ? ` · Term: ${data.filters.termName}` : " · All terms"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-navy-300 px-4 py-2.5 text-sm font-semibold text-navy-900"
        >
          <Download aria-hidden="true" className="size-4" /> Export / print
        </button>
      </div>

      <div className="panel-surface flex flex-wrap items-end justify-between gap-4 p-4">
        <label className="block w-full max-w-sm text-sm font-medium text-navy-900">
          Academic session
          <select
            value={termId}
            onChange={(event) => setTermId(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-md border border-navy-300 bg-white px-3"
          >
            <option value="">All terms</option>
            {terms.data?.items.map((term) => (
              <option key={term.id} value={term.id}>
                {term.name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-navy-600">
          Reports include completion, performance, missing grades, schedules, corrections and
          publication records for the selected session.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ label, value, icon: Icon, to }) => (
          <Link key={label} to={to} className="panel-surface p-5 hover:bg-navy-50">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-navy-600">{label}</p>
                <p className="mt-2 text-3xl font-semibold text-navy-950 tabular-nums">{value}</p>
              </div>
              <Icon aria-hidden="true" className="size-5 text-navy-500" />
            </div>
          </Link>
        ))}
      </div>

      <section className="panel-surface">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Examination completion</h3>
          <p className="mt-1 text-sm text-navy-600">
            {data.summary.completionRate}% of submissions are approved, locked or published across{" "}
            {data.summary.totalSubmissions} submission
            {data.summary.totalSubmissions === 1 ? "" : "s"}.
          </p>
        </div>
        <div className="grid gap-3 px-5 py-5 sm:grid-cols-3 xl:grid-cols-5">
          {data.completionBreakdown.map((row) => (
            <div
              key={row.status}
              className="rounded-md border border-navy-200 bg-navy-50 px-3 py-3"
            >
              <p className="text-xs font-semibold tracking-wide text-navy-600 uppercase">
                {STATUS_LABEL[row.status] ?? row.status}
              </p>
              <p className="mt-1 text-xl font-semibold text-navy-950 tabular-nums">{row.count}</p>
              <p className="text-xs text-navy-600 tabular-nums">{row.percentage}%</p>
            </div>
          ))}
        </div>
      </section>

      <section className="panel-surface">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Grade distribution</h3>
          <p className="mt-1 text-sm text-navy-600">
            {data.summary.completeRecords} complete record
            {data.summary.completeRecords === 1 ? "" : "s"} across {data.summary.totalSubmissions}{" "}
            submission
            {data.summary.totalSubmissions === 1 ? "" : "s"}
          </p>
        </div>
        <div className="grid gap-3 px-5 py-5 sm:grid-cols-4 xl:grid-cols-8">
          {data.gradeDistribution.map((g) => (
            <div
              key={g.grade}
              className="rounded-md border border-navy-200 bg-navy-50 px-3 py-3 text-center"
            >
              <p className="text-xs font-semibold tracking-wide text-navy-600 uppercase">
                {g.grade}
              </p>
              <p className="mt-1 text-xl font-semibold text-navy-950 tabular-nums">{g.count}</p>
              <p className="text-xs text-navy-600 tabular-nums">{g.percentage}%</p>
            </div>
          ))}
        </div>
      </section>

      <section className="panel-surface">
        <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Course results summary</h3>
          <Link to="/exam-officer/results-submissions" className="text-sm font-semibold underline">
            Manage submissions
          </Link>
        </div>
        {data.courseBreakdown.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-navy-50 text-left text-xs tracking-wide text-navy-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Term</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Students</th>
                  <th className="px-5 py-3 text-right">Incomplete</th>
                  <th className="px-5 py-3 text-right">Avg score</th>
                  <th className="px-5 py-3 text-right">Pass rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {data.courseBreakdown.map((row) => (
                  <tr key={row.courseId + row.termId} className="hover:bg-navy-50">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-navy-900">{row.courseCode}</p>
                      <p className="text-navy-600">{row.courseTitle}</p>
                    </td>
                    <td className="px-5 py-3 text-navy-700">{row.termName}</td>
                    <td className="px-5 py-3 text-navy-700">
                      {STATUS_LABEL[row.status] ?? row.status}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.totalStudents}</td>
                    <td
                      className={
                        "px-5 py-3 text-right tabular-nums " +
                        (row.incompleteCount > 0 ? "font-semibold text-red-700" : "")
                      }
                    >
                      {row.incompleteCount}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.averageScore ?? "—"}</td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      {row.passRate !== null ? `${row.passRate}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-navy-600">No result submissions recorded yet.</p>
        )}
      </section>

      <section className="panel-surface">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Student performance</h3>
          <p className="mt-1 text-sm text-navy-600">
            Student-level results for the selected session.
          </p>
        </div>
        {data.studentPerformance.length ? (
          <div className="max-h-[32rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-navy-50 text-left text-xs tracking-wide text-navy-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Term</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Score</th>
                  <th className="px-5 py-3 text-right">Grade</th>
                  <th className="px-5 py-3">Record</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {data.studentPerformance.map((row) => (
                  <tr
                    key={`${row.studentId}-${row.courseId}-${row.termId}`}
                    className="hover:bg-navy-50"
                  >
                    <td className="px-5 py-3 font-semibold text-navy-900">{row.studentName}</td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-navy-900">{row.courseCode}</p>
                      <p className="text-navy-600">{row.courseTitle}</p>
                    </td>
                    <td className="px-5 py-3 text-navy-700">{row.termName}</td>
                    <td className="px-5 py-3 text-navy-700">
                      {STATUS_LABEL[row.status] ?? row.status}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.totalScore ?? "—"}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">
                      {row.finalGrade ?? "—"}
                    </td>
                    <td className="px-5 py-3">
                      {row.isComplete ? (
                        <span className="text-emerald-700">Complete</span>
                      ) : (
                        <span className="font-semibold text-red-700">Incomplete</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-navy-600">No student results recorded yet.</p>
        )}
      </section>

      <section className="panel-surface">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Missing grades</h3>
          <p className="mt-1 text-sm text-navy-600">
            Records with missing scores, grades or completion checks.
          </p>
        </div>
        {data.missingGrades.length ? (
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-navy-50 text-left text-xs tracking-wide text-navy-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Term</th>
                  <th className="px-5 py-3">Missing</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {data.missingGrades.map((row) => (
                  <tr
                    key={`${row.studentId}-${row.courseId}-${row.termId}`}
                    className="hover:bg-navy-50"
                  >
                    <td className="px-5 py-3 font-semibold text-navy-900">{row.studentName}</td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-navy-900">{row.courseCode}</p>
                      <p className="text-navy-600">{row.courseTitle}</p>
                    </td>
                    <td className="px-5 py-3 text-navy-700">{row.termName}</td>
                    <td className="px-5 py-3 font-semibold text-red-700">
                      {missingGradeFields(row)}
                    </td>
                    <td className="px-5 py-3 text-navy-700">
                      {STATUS_LABEL[row.status] ?? row.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-navy-600">No missing grades.</p>
        )}
      </section>

      <section className="panel-surface">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Examination schedule</h3>
          <p className="mt-1 text-sm text-navy-600">
            Scheduled assessments, venues and detected conflicts.
          </p>
        </div>
        {data.examScheduleReports.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-navy-50 text-left text-xs tracking-wide text-navy-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Exam</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Window</th>
                  <th className="px-5 py-3">Venue</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {data.examScheduleReports.map((row) => (
                  <tr key={row.id} className="hover:bg-navy-50">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-navy-900">{row.examTitle}</p>
                      <p className="text-navy-600">{row.termName}</p>
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-navy-900">{row.courseCode}</p>
                      <p className="text-navy-600">{row.courseTitle}</p>
                    </td>
                    <td className="px-5 py-3 text-navy-700">
                      <p>{formatGMT(row.startAt)}</p>
                      <p className="text-xs text-navy-600">
                        {row.durationMinutes} minutes · ends {formatGMT(row.endAt)}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-navy-700">{row.venue}</td>
                    <td className="px-5 py-3">
                      <p className="text-navy-700">
                        {LOCK_STATUS_LABEL[row.lockStatus] ?? row.lockStatus}
                      </p>
                      {row.hasConflict ? (
                        <p className="mt-1 font-semibold text-red-700">Conflict</p>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-navy-600">No examination schedules recorded yet.</p>
        )}
      </section>

      <section className="panel-surface">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Grade correction requests</h3>
          <p className="mt-1 text-sm text-navy-600">
            Requested score and grade changes with their review outcome.
          </p>
        </div>
        {data.correctionReports.length ? (
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-navy-50 text-left text-xs tracking-wide text-navy-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Current</th>
                  <th className="px-5 py-3">Requested</th>
                  <th className="px-5 py-3">Requested at</th>
                  <th className="px-5 py-3">Reviewed at</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {data.correctionReports.map((row) => (
                  <tr key={row.id} className="hover:bg-navy-50">
                    <td className="px-5 py-3 font-semibold text-navy-900">{row.studentName}</td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-navy-900">{row.courseCode}</p>
                      <p className="text-navy-600">
                        {row.courseTitle} · {row.termName}
                      </p>
                    </td>
                    <td className="px-5 py-3 text-navy-700">
                      {STATUS_LABEL[row.status] ?? row.status}
                    </td>
                    <td className="px-5 py-3 tabular-nums text-navy-700">
                      {row.currentScore ?? "—"} / {row.currentGrade ?? "—"}
                    </td>
                    <td className="px-5 py-3 tabular-nums text-navy-700">
                      {row.requestedScore ?? "—"} / {row.requestedGrade ?? "—"}
                    </td>
                    <td className="px-5 py-3 text-navy-700">
                      {formatOptionalGMT(row.requestedAt)}
                    </td>
                    <td className="px-5 py-3 text-navy-700">{formatOptionalGMT(row.reviewedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-navy-600">No correction requests recorded yet.</p>
        )}
      </section>

      <section className="panel-surface">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Results publication</h3>
          <p className="mt-1 text-sm text-navy-600">
            Approval, locking and publication timestamps by course.
          </p>
        </div>
        {data.publicationReports.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-navy-50 text-left text-xs tracking-wide text-navy-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Term</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Students</th>
                  <th className="px-5 py-3">Approved</th>
                  <th className="px-5 py-3">Locked</th>
                  <th className="px-5 py-3">Published</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {data.publicationReports.map((row) => (
                  <tr key={row.id} className="hover:bg-navy-50">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-navy-900">{row.courseCode}</p>
                      <p className="text-navy-600">{row.courseTitle}</p>
                    </td>
                    <td className="px-5 py-3 text-navy-700">{row.termName}</td>
                    <td className="px-5 py-3 text-navy-700">
                      {STATUS_LABEL[row.status] ?? row.status}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.totalStudents}</td>
                    <td className="px-5 py-3 text-navy-700">{formatOptionalGMT(row.approvedAt)}</td>
                    <td className="px-5 py-3 text-navy-700">{formatOptionalGMT(row.lockedAt)}</td>
                    <td className="px-5 py-3 text-navy-700">
                      {formatOptionalGMT(row.publishedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-navy-600">No result submissions recorded yet.</p>
        )}
      </section>

      <section className="panel-surface">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Academic session summaries</h3>
          <p className="mt-1 text-sm text-navy-600">
            Performance and completion totals for each training session.
          </p>
        </div>
        {data.sessionSummaries.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-navy-50 text-left text-xs tracking-wide text-navy-600 uppercase">
                <tr>
                  <th className="px-5 py-3">Session</th>
                  <th className="px-5 py-3 text-right">Courses</th>
                  <th className="px-5 py-3 text-right">Submissions</th>
                  <th className="px-5 py-3 text-right">Students</th>
                  <th className="px-5 py-3 text-right">Complete</th>
                  <th className="px-5 py-3 text-right">Incomplete</th>
                  <th className="px-5 py-3 text-right">Avg score</th>
                  <th className="px-5 py-3 text-right">Pass rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {data.sessionSummaries.map((row) => (
                  <tr key={row.termId} className="hover:bg-navy-50">
                    <td className="px-5 py-3 font-semibold text-navy-900">{row.termName}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.courseCount}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.totalSubmissions}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.totalStudents}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.completeRecords}</td>
                    <td
                      className={
                        "px-5 py-3 text-right tabular-nums " +
                        (row.incompleteRecords > 0 ? "font-semibold text-red-700" : "")
                      }
                    >
                      {row.incompleteRecords}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{row.averageScore ?? "—"}</td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      {row.passRate !== null ? `${row.passRate}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-navy-600">No session summaries available.</p>
        )}
      </section>

      <section className="panel-surface">
        <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Outstanding submissions</h3>
          <Link to="/exam-officer/results-submissions" className="text-sm font-semibold underline">
            View all
          </Link>
        </div>
        {data.outstandingSubmissions.length ? (
          <div className="divide-y divide-navy-100">
            {data.outstandingSubmissions.map((s) => (
              <Link
                key={s.id}
                to={`/exam-officer/final-grades?submission=${s.id}`}
                className="flex gap-3 px-5 py-4 hover:bg-navy-50"
              >
                <FileWarning aria-hidden="true" className="mt-0.5 size-4 text-navy-500" />
                <div>
                  <p className="font-semibold text-navy-900">
                    {s.courseCode} - {s.courseTitle}
                  </p>
                  <p className="mt-1 text-sm text-navy-600">
                    {s.termName} - {STATUS_LABEL[s.status] ?? s.status}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-navy-600">No outstanding submissions.</p>
        )}
      </section>
    </div>
  );
}
