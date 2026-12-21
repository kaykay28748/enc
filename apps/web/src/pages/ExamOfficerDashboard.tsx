import { useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  FileWarning,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import { fetchExamOfficerSummary } from "../lib/api";

function formatGMT(value: string) {
  const formatted = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
  return `${formatted} GMT`;
}

export function ExamOfficerDashboard() {
  const summary = useQuery({
    queryKey: ["exam-officer", "summary"],
    queryFn: fetchExamOfficerSummary,
  });
  if (summary.isLoading)
    return (
      <div
        role="status"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Loading exam officer dashboard"
      >
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} className="panel-surface h-28 skeleton bg-navy-100" />
        ))}
      </div>
    );
  if (summary.isError)
    return (
      <div role="alert" className="notice notice-danger">
        Unable to load exam officer summary.{" "}
        <button
          type="button"
          onClick={() => void summary.refetch()}
          className="ml-2 font-semibold underline"
        >
          Retry
        </button>
      </div>
    );
  const data = summary.data;
  if (!data) return null;
  const cards = [
    {
      label: "Assessments awaiting approval",
      value: data.pendingApprovalCount,
      icon: ClipboardCheck,
      to: "/exam-officer/approvals",
    },
    {
      label: "Result submissions awaiting verification",
      value: data.resultsAwaitingVerificationCount,
      icon: ClipboardList,
      to: "/exam-officer/results-approval",
    },
    {
      label: "Verified awaiting final approval",
      value: data.resultsAwaitingApprovalCount,
      icon: ShieldCheck,
      to: "/exam-officer/results-approval",
    },
    {
      label: "Published/locked results",
      value: data.publishedResultsCount,
      icon: CheckCircle2,
      to: "/exam-officer/results-submissions",
    },
  ];
  const secondary = [
    { label: "Upcoming exams", value: data.upcomingExamCount },
    { label: "Approved & locked exams", value: data.lockedExamCount },
    { label: "Exam conflicts", value: data.conflictExamCount },
    { label: "Corrections pending", value: data.correctionsPendingCount },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="page-title">Exam officer overview</h2>
        </div>
        <div className="flex gap-2">
          <Link
            to="/exam-officer/approvals"
            className="min-h-11 rounded-sm bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white"
          >
            Assessment approvals
          </Link>
          <Link
            to="/exam-officer/results-approval"
            className="min-h-11 rounded-sm border border-navy-300 px-4 py-2.5 text-sm font-semibold text-navy-900"
          >
            Results approval
          </Link>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {secondary.map(({ label, value }) => (
          <section key={label} className="panel-surface px-5 py-4">
            <p className="text-xs font-medium text-navy-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-navy-900 tabular-nums">{value}</p>
          </section>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel-surface">
          <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">Pending result submissions</h3>
            <Link
              to="/exam-officer/results-submissions"
              className="text-sm font-semibold underline"
            >
              View all
            </Link>
          </div>
          {data.pendingResultSubmissions.length ? (
            <div className="divide-y divide-navy-100">
              {data.pendingResultSubmissions.map((s: any) => (
                <Link
                  key={s.id}
                  to={`/exam-officer/final-grades?submission=${s.id}`}
                  className="flex gap-3 px-5 py-4 hover:bg-navy-50"
                >
                  <ClipboardList aria-hidden="true" className="mt-0.5 size-4 text-navy-500" />
                  <div>
                    <p className="font-semibold">
                      {s.course.code} {s.course.title}
                    </p>
                    <p className="mt-1 text-sm text-navy-600">
                      {s.term.name}, {s.status}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="px-5 py-8 text-sm text-navy-600">No pending result submissions.</p>
          )}
        </section>
        <section className="panel-surface">
          <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">Upcoming exams</h3>
            <Link to="/exam-officer/exam-schedule" className="text-sm font-semibold underline">
              Exam schedule
            </Link>
          </div>
          {data.upcomingExams.length ? (
            <div className="divide-y divide-navy-100">
              {data.upcomingExams.map((exam) => (
                <div key={exam.id} className="flex gap-3 px-5 py-4">
                  <CalendarClock aria-hidden="true" className="mt-0.5 size-4 text-navy-500" />
                  <div>
                    <p className="font-semibold">{exam.examTitle}</p>
                    <p className="mt-1 text-sm text-navy-600">
                      {exam.course.code}, {formatGMT(exam.startAt)}, {exam.venue}
                    </p>
                    <p className="mt-1 text-xs font-semibold">
                      {exam.lockStatus === "APPROVED_LOCKED" ? "Locked" : "Draft"}
                      {exam.hasConflict ? ", Conflict" : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-5 py-8 text-sm text-navy-600">
              <FileWarning aria-hidden="true" className="mr-1 inline size-4" />
              No exams scheduled.
            </p>
          )}
        </section>
      </div>
      <section className="panel-surface">
        <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Outstanding grade corrections</h3>
          <Link to="/exam-officer/corrections" className="text-sm font-semibold underline">
            Review corrections
          </Link>
        </div>
        {data.outstandingCorrections.length ? (
          <div className="divide-y divide-navy-100">
            {data.outstandingCorrections.map((c: any) => (
              <div key={c.id} className="px-5 py-4 text-sm">
                <p className="font-semibold text-navy-900">
                  {c.studentName}, {c.course.code}
                </p>
                <p className="mt-1 text-navy-600">{c.reason ?? c.status}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-navy-600">No outstanding correction requests.</p>
        )}
      </section>
    </div>
  );
}
