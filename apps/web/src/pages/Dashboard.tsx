import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, CheckCircle2, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { fetchCourses, fetchEnrollmentSummary, fetchHealth } from "../lib/api";

export function Dashboard() {
  const { data: user } = useCurrentUser();
  const health = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
  });
  const courses = useQuery({
    queryKey: ["courses", "dashboard"],
    queryFn: () => fetchCourses({ page: 1, pageSize: 1 }),
  });
  const enrollmentSummary = useQuery({
    queryKey: ["enrollments", "summary"],
    queryFn: fetchEnrollmentSummary,
  });
  const firstName = user?.displayName.split(/\s+/)[0] ?? "there";
  const metrics = [
    {
      label: "Courses available",
      value: courses.data ? String(courses.data.total) : "-",
      icon: BookOpen,
    },
    {
      label: "Active enrollments",
      value: enrollmentSummary.data ? String(enrollmentSummary.data.activeEnrollments) : "-",
      icon: Users,
    },
    {
      label: "Service status",
      value: health.isSuccess ? "Online" : health.isError ? "Unavailable" : "Checking",
      icon: CheckCircle2,
    },
  ];
  const shortcuts = [
    { label: "Courses", to: "/courses" },
    { label: "Assignments", to: "/assignments" },
    { label: "Tests & quizzes", to: "/quizzes" },
    { label: "Gradebook", to: "/gradebook" },
  ];

  return (
    <div className="space-y-8">
      <section className="rounded-xl bg-navy-900 px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-medium text-gold-300">Eastern Naval Command</p>
        <h2 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight">
          Welcome back, {firstName}.
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-white/80">
          Access your courses, assessments, and academic progress from one place.
        </p>
      </section>

      <section aria-labelledby="metrics-heading">
        <h2 id="metrics-heading" className="sr-only">
          Platform metrics
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {metrics.map(({ label, value, icon: Icon }) => (
            <div key={label} className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">{label}</p>
                <Icon aria-hidden="true" className="size-4 text-slate-400" />
              </div>
              <p className="mt-3 text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-semibold">System status</h2>
              <p className="mt-1 text-sm text-slate-500">Live connection to the LMS API.</p>
            </div>
            <span
              className={[
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
                health.isSuccess
                  ? "bg-emerald-50 text-emerald-700"
                  : health.isError
                    ? "bg-red-50 text-red-700"
                    : "bg-slate-100 text-slate-600",
              ].join(" ")}
            >
              <span
                className={[
                  "size-1.5 rounded-full",
                  health.isSuccess
                    ? "bg-emerald-500"
                    : health.isError
                      ? "bg-red-500"
                      : "bg-slate-400",
                ].join(" ")}
              />
              {health.isSuccess ? "Operational" : health.isError ? "Unavailable" : "Checking"}
            </span>
          </div>

          <dl className="mt-6 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">API version</dt>
              <dd className="font-medium">{health.data?.version ?? "-"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Last checked</dt>
              <dd className="font-medium">
                {health.data ? new Date(health.data.timestamp).toLocaleTimeString() : "-"}
              </dd>
            </div>
          </dl>

          {health.isError ? (
            <p className="mt-4 text-sm text-red-600">
              Start the API with <code className="font-mono">npm run dev</code> to connect.
            </p>
          ) : null}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="font-semibold">Quick access</h2>
          <ul className="mt-4 divide-y divide-slate-100">
            {shortcuts.map(({ label, to }) => (
              <li key={to}>
                <Link
                  to={to}
                  className="flex items-center justify-between gap-3 py-3 text-sm font-medium text-navy-800 transition-colors hover:text-gold-700"
                >
                  {label}
                  <ArrowRight aria-hidden="true" className="size-4 text-gold-600" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
