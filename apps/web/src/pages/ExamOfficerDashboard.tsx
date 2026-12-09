import { useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  FileWarning,
  Lock,
  TriangleAlert,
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

  if (summary.isLoading) {
    return (
      <div
        role="status"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Loading exam officer dashboard"
      >
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="panel-surface h-28 animate-pulse bg-slate-100" />
        ))}
      </div>
    );
  }
  if (summary.isError) {
    return (
      <div
        role="alert"
        className="panel-surface border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
      >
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
  }

  const data = summary.data;
  if (!data) return null;
  const cards = [
    { label: "Awaiting approval", value: data.pendingApprovalCount, icon: ClipboardCheck },
    { label: "Upcoming exams", value: data.upcomingExamCount, icon: CalendarClock },
    { label: "Approved & locked", value: data.lockedExamCount, icon: Lock },
    { label: "Schedule conflicts", value: data.conflictExamCount, icon: TriangleAlert },
  ];
  const secondary = [
    { label: "Active courses", value: data.courseCount },
    { label: "Draft assessments", value: data.draftAssessmentCount },
    { label: "Published assessments", value: data.publishedAssessmentCount },
    { label: "Published but unscheduled", value: data.unscheduledAssessmentCount },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-navy-600">Assessment governance</p>
          <h2 className="text-2xl font-semibold text-navy-950">Exam officer overview</h2>
        </div>
        <Link
          to="/exam-officer/approvals"
          className="min-h-11 rounded-md bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          Review assessments
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon }) => (
          <section key={label} className="panel-surface p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-navy-600">{label}</p>
                <p className="mt-2 text-3xl font-semibold text-navy-950 tabular-nums">{value}</p>
              </div>
              <Icon aria-hidden="true" className="size-5 text-navy-500" />
            </div>
          </section>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {secondary.map(({ label, value }) => (
          <section key={label} className="panel-surface px-5 py-4">
            <p className="text-xs font-medium tracking-wide text-navy-500 uppercase">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-navy-900 tabular-nums">{value}</p>
          </section>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel-surface">
          <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">Awaiting approval</h3>
            <Link to="/exam-officer/approvals" className="text-sm font-semibold underline">
              View all
            </Link>
          </div>
          {data.pendingAssessments.length ? (
            <div className="divide-y divide-navy-100">
              {data.pendingAssessments.map((assessment) => (
                <Link
                  key={assessment.id}
                  to="/exam-officer/approvals"
                  className="flex gap-3 px-5 py-4 hover:bg-navy-50"
                >
                  <ClipboardList aria-hidden="true" className="mt-0.5 size-4 text-navy-500" />
                  <div>
                    <p className="font-semibold">{assessment.title}</p>
                    <p className="mt-1 text-sm text-navy-600">
                      {assessment.course.code} &middot; {assessment.course.title}
                    </p>
                    <p className="mt-1 text-xs text-navy-500">
                      Submitted {formatGMT(assessment.updatedAt)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="px-5 py-8 text-sm text-navy-600">No assessments are awaiting approval.</p>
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
                      {exam.course.code} &middot; {formatGMT(exam.startAt)} &middot; {exam.venue}
                    </p>
                    <p className="mt-1 text-xs font-semibold">
                      {exam.lockStatus === "APPROVED_LOCKED" ? "Locked" : "Draft"}
                      {exam.hasConflict ? " \u00b7 Conflict" : ""}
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
    </div>
  );
}
