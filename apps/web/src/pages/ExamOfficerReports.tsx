import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Download,
  FileWarning,
  GraduationCap,
  ListChecks,
} from "lucide-react";
import { Link } from "react-router-dom";
import { fetchExamOfficerReports } from "../lib/api";

function formatGMT(value: string) {
  const formatted = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
  return `${formatted} GMT`;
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
};

export function ExamOfficerReports() {
  const reports = useQuery({
    queryKey: ["exam-officer", "reports"],
    queryFn: () => fetchExamOfficerReports(),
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
      label: "Pending corrections",
      value: data.summary.pendingCorrections,
      icon: BarChart3,
      to: "/exam-officer/corrections",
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, to }) => (
          <Link key={label} to={to} className="panel-surface p-5 hover:bg-navy-50">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-navy-600">{label}</p>
                <p className="mt-2 text-3xl font-semibold text-navy-950 tabular-nums">
                  {value}
                </p>
              </div>
              <Icon aria-hidden="true" className="size-5 text-navy-500" />
            </div>
          </Link>
        ))}
      </div>

      <section className="panel-surface">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Grade distribution</h3>
          <p className="mt-1 text-sm text-navy-600">
            {data.summary.completeRecords} complete record
            {data.summary.completeRecords === 1 ? "" : "s"} across{" "}
            {data.summary.totalSubmissions} submission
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
              <p className="mt-1 text-xl font-semibold text-navy-950 tabular-nums">
                {g.count}
              </p>
              <p className="text-xs text-navy-600 tabular-nums">{g.percentage}%</p>
            </div>
          ))}
        </div>
      </section>

      <section className="panel-surface">
        <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Course results summary</h3>
          <Link
            to="/exam-officer/results-submissions"
            className="text-sm font-semibold underline"
          >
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
                    <td className="px-5 py-3 text-right tabular-nums">
                      {row.totalStudents}
                    </td>
                    <td
                      className={
                        "px-5 py-3 text-right tabular-nums " +
                        (row.incompleteCount > 0 ? "font-semibold text-red-700" : "")
                      }
                    >
                      {row.incompleteCount}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      {row.averageScore ?? "—"}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      {row.passRate !== null ? `${row.passRate}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-8 text-sm text-navy-600">
            No result submissions recorded yet.
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel-surface">
          <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">Outstanding submissions</h3>
            <Link
              to="/exam-officer/results-submissions"
              className="text-sm font-semibold underline"
            >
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
                  <FileWarning
                    aria-hidden="true"
                    className="mt-0.5 size-4 text-navy-500"
                  />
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

        <section className="panel-surface">
          <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">Recent correction requests</h3>
            <Link
              to="/exam-officer/corrections"
              className="text-sm font-semibold underline"
            >
              Review corrections
            </Link>
          </div>
          {data.recentCorrections.length ? (
            <div className="divide-y divide-navy-100">
              {data.recentCorrections.map((c) => (
                <div key={c.id} className="px-5 py-4 text-sm">
                  <p className="font-semibold text-navy-900">
                    {c.studentName} - {c.courseCode}
                  </p>
                  <p className="mt-1 text-navy-600">
                    {STATUS_LABEL[c.status] ?? c.status} - requested {formatGMT(c.requestedAt)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-5 py-8 text-sm text-navy-600">
              No pending correction requests.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
