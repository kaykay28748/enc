import { useQuery } from "@tanstack/react-query";
import { CalendarDays, GraduationCap, Layers3, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { fetchRegistrarSummary } from "../lib/api";

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function RegistrarDashboard() {
  const summary = useQuery({ queryKey: ["registrar", "summary"], queryFn: fetchRegistrarSummary });

  if (summary.isLoading) {
    return (
      <div
        role="status"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Loading registrar dashboard"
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
        Unable to load registrar summary.{" "}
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
  const data = summary.data!;
  const cards = [
    { label: "Active courses", value: data.activeCourseCount, icon: Layers3 },
    { label: "Enrolled candidates", value: data.enrolledCandidateCount, icon: Users },
    { label: "Pending candidates", value: data.pendingCandidateCount, icon: GraduationCap },
    { label: "Subjects missing instructors", value: data.modulesMissingInstructors, icon: Users },
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-navy-600">Academic operations</p>
          <h2 className="text-2xl font-semibold text-navy-950">Registrar overview</h2>
        </div>
        <Link
          to="/registrar/courses"
          className="min-h-11 rounded-md bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          Manage courses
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
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel-surface">
          <div className="border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">Active course overview</h3>
          </div>
          {data.activeCourses.length ? (
            <div className="divide-y divide-navy-100">
              {data.activeCourses.map((course) => (
                <Link
                  key={course.id}
                  to="/registrar/enrollments"
                  className="block px-5 py-4 hover:bg-navy-50"
                >
                  <div className="flex justify-between gap-3">
                    <div>
                      <p className="font-semibold">
                        {course.code} · {course.title}
                      </p>
                      <p className="mt-1 text-sm text-navy-600">
                        {course.enrollmentCount} enrolled
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700">ACTIVE</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="px-5 py-8 text-sm text-navy-600">No active courses.</p>
          )}
        </section>
        <section className="panel-surface">
          <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">Upcoming exam timeline</h3>
            <span className="text-xs text-navy-600">{data.examsNext7Days.total} in 7 days</span>
          </div>
          {data.upcomingExams.length ? (
            <div className="divide-y divide-navy-100">
              {data.upcomingExams.map((exam) => (
                <div key={exam.id} className="flex gap-3 px-5 py-4">
                  <CalendarDays aria-hidden="true" className="mt-0.5 size-4 text-navy-500" />
                  <div>
                    <p className="font-semibold">{exam.examTitle}</p>
                    <p className="mt-1 text-sm text-navy-600">
                      {exam.course.code} · {formatDate(exam.startAt)} GMT · {exam.venue}
                    </p>
                    <p className="mt-1 text-xs font-semibold">
                      {exam.lockStatus === "APPROVED_LOCKED" ? "Locked" : "Draft"}
                      {exam.hasConflict ? " · Conflict" : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-5 py-8 text-sm text-navy-600">No upcoming exams.</p>
          )}
        </section>
      </div>
    </div>
  );
}
