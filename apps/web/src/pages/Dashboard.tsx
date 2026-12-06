import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import {
  fetchAssessments,
  fetchAssignments,
  fetchCourses,
  fetchEnrollmentSummary,
  fetchHealth,
} from "../lib/api";
import { roleLabels } from "../lib/roles";

type DashboardAssessment = {
  id: string;
  title: string;
  dueAt: string | null;
  courseCode: string;
  courseTitle: string;
  courseId: string;
};

type DashboardAssignment = {
  id: string;
  title: string;
  dueAt: string | null;
  courseCode: string;
  courseTitle: string;
  courseId: string;
};

function formatDue(value: string | null) {
  if (!value) return "No due date";
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function dueTone(value: string | null) {
  if (!value) return "bg-navy-50 text-navy-700 border-navy-200";
  const ms = new Date(value).getTime() - Date.now();
  if (ms < 0) return "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]";
  if (ms < 1000 * 60 * 60 * 48) return "bg-[#fffbeb] text-[#92400e] border-[#fde68a]";
  return "bg-navy-50 text-navy-700 border-navy-200";
}

function dueLabel(value: string | null) {
  if (!value) return "Scheduled";
  const ms = new Date(value).getTime() - Date.now();
  if (ms < 0) return "Overdue";
  if (ms < 1000 * 60 * 60 * 48) return "Due soon";
  return "Upcoming";
}

export function Dashboard() {
  const { data: user } = useCurrentUser();
  const isStudent = user?.systemRole === "STUDENT";
  const isInstructor = user?.systemRole === "INSTRUCTOR";
  const isAdmin = user?.systemRole === "ADMIN";

  const health = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
  });
  const courses = useQuery({
    queryKey: ["courses", "dashboard", user?.id],
    queryFn: () => fetchCourses({ page: 1, pageSize: 8 }),
  });
  const enrollmentSummary = useQuery({
    queryKey: ["enrollments", "summary"],
    queryFn: fetchEnrollmentSummary,
    enabled: isAdmin,
  });

  const courseItems = courses.data?.items ?? [];
  const courseIds = courseItems.map((c) => c.id).join(",");

  const upcoming = useQuery({
    queryKey: ["dashboard", "upcoming", courseIds, user?.systemRole],
    enabled: courseItems.length > 0,
    queryFn: async () => {
      const results = await Promise.all(
        courseItems.slice(0, 6).map(async (course) => {
          const [assignments, assessments] = await Promise.all([
            fetchAssignments(course.id).catch(() => ({ items: [] as never[] })),
            fetchAssessments(course.id).catch(() => ({ items: [] as never[] })),
          ]);
          return {
            course,
            assignments: (assignments.items ?? []) as Array<{
              id: string;
              title: string;
              dueAt: string | null;
            }>,
            assessments: (assessments.items ?? []) as Array<{
              id: string;
              title: string;
              dueAt: string | null;
              status?: string;
            }>,
          };
        }),
      );

      const assignmentItems: DashboardAssignment[] = results.flatMap((r) =>
        r.assignments.map((a) => ({
          id: a.id,
          title: a.title,
          dueAt: a.dueAt,
          courseCode: r.course.code,
          courseTitle: r.course.title,
          courseId: r.course.id,
        })),
      );
      const assessmentItems: DashboardAssessment[] = results.flatMap((r) =>
        r.assessments
          .filter((a) => (isStudent ? a.status === "PUBLISHED" : true))
          .map((a) => ({
            id: a.id,
            title: a.title,
            dueAt: a.dueAt,
            courseCode: r.course.code,
            courseTitle: r.course.title,
            courseId: r.course.id,
          })),
      );

      const byDue = (a: { dueAt: string | null }, b: { dueAt: string | null }) => {
        if (!a.dueAt && !b.dueAt) return 0;
        if (!a.dueAt) return 1;
        if (!b.dueAt) return -1;
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      };

      return {
        assignments: assignmentItems.sort(byDue).slice(0, 5),
        assessments: assessmentItems.sort(byDue).slice(0, 5),
      };
    },
  });

  const firstName = user?.displayName.split(/\s+/)[0] ?? "there";
  const resumeCourse = courseItems[0] ?? null;

  const metrics = [
    {
      label: isAdmin ? "Courses in catalog" : "Active courses",
      value: courses.data ? String(courses.data.total) : "—",
      icon: BookOpen,
    },
    {
      label: isAdmin ? "Active enrollments" : "Assignments due",
      value: isAdmin
        ? enrollmentSummary.data
          ? String(enrollmentSummary.data.activeEnrollments)
          : "—"
        : upcoming.data
          ? String(upcoming.data.assignments.length)
          : "—",
      icon: isAdmin ? Users : ClipboardList,
    },
    {
      label: isAdmin ? "System status" : "Assessments queued",
      value: isAdmin
        ? health.isSuccess
          ? "Operational"
          : health.isError
            ? "Degraded"
            : "Checking"
        : upcoming.data
          ? String(upcoming.data.assessments.length)
          : "—",
      icon: isAdmin ? CheckCircle2 : ClipboardCheck,
    },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-lg bg-navy-900 px-6 py-6 text-white sm:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold tracking-[0.14em] text-gold-300 uppercase">
              Eastern Naval Command
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Welcome back, {firstName}.
            </h2>
            <p className="mt-2 max-w-[70ch] text-sm leading-6 text-white/78">
              {isStudent
                ? "Your training workspace. Resume where you left off and keep upcoming work in view."
                : isInstructor
                  ? "Your course workspace. Review active courses and keep grading and assessments on track."
                  : "Administrative workspace. Monitor the catalog, enrollment, and system readiness."}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 font-medium text-white/85">
                {user ? roleLabels[user.systemRole] : "Workspace"}
              </span>
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 font-medium text-white/85">
                LSPC / POPC Term
              </span>
              <span
                className={[
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium",
                  health.isSuccess
                    ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-100"
                    : health.isError
                      ? "border-red-300/30 bg-red-400/10 text-red-100"
                      : "border-white/15 bg-white/5 text-white/80",
                ].join(" ")}
              >
                <span
                  aria-hidden="true"
                  className={[
                    "size-1.5 rounded-full",
                    health.isSuccess
                      ? "bg-emerald-300"
                      : health.isError
                        ? "bg-red-300"
                        : "bg-white/50",
                  ].join(" ")}
                />
                System {health.isSuccess ? "Operational" : health.isError ? "Degraded" : "Checking"}
              </span>
            </div>
          </div>
          {resumeCourse ? (
            <Link
              to={`/courses/${resumeCourse.id}`}
              className="inline-flex items-center justify-center gap-2 self-start rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-navy-900 hover:bg-navy-50"
            >
              {isStudent ? "Continue training" : "Open course workspace"}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="metrics-heading">
        <h2 id="metrics-heading" className="sr-only">
          Workspace summary
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {metrics.map(({ label, value, icon: Icon }) => (
            <div key={label} className="panel-surface p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-navy-600">{label}</p>
                <Icon aria-hidden="true" className="size-4 text-navy-400" />
              </div>
              <p className="mt-3 text-2xl font-semibold tracking-tight text-navy-900 tabular-nums">
                {value}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="panel-surface overflow-hidden">
          <div className="border-b border-navy-200 px-5 py-4">
            <h2 className="text-base font-semibold text-navy-900">
              {isStudent ? "Resume training" : "Active courses"}
            </h2>
            <p className="mt-1 text-sm text-navy-600">
              {isStudent
                ? "Pick up your current course and stay on sequence."
                : "Courses you can access and manage right now."}
            </p>
          </div>
          {courses.isPending ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-md bg-navy-100" />
              ))}
            </div>
          ) : courses.isError ? (
            <div className="px-5 py-8 text-sm text-[#991b1b]">
              Could not load courses.{" "}
              <button
                type="button"
                onClick={() => void courses.refetch()}
                className="font-medium underline"
              >
                Try again
              </button>
            </div>
          ) : courseItems.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-navy-900">No courses available yet</p>
              <p className="mt-1 text-sm text-navy-600">
                {isAdmin
                  ? "Create a term and course to begin provisioning training."
                  : "Courses assigned to you will appear here."}
              </p>
              <Link
                to="/courses"
                className="mt-4 inline-flex items-center gap-2 rounded-md border border-navy-300 px-3 py-2 text-sm font-medium text-navy-800 hover:bg-navy-50"
              >
                Go to courses
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-navy-100">
              {courseItems.slice(0, 5).map((course, index) => (
                <li key={course.id} className="px-5 py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-gold-100 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-gold-700">
                          {course.code}
                        </span>
                        {index === 0 && isStudent ? (
                          <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[11px] font-medium text-navy-700">
                            Current focus
                          </span>
                        ) : null}
                      </div>
                      <Link
                        to={`/courses/${course.id}`}
                        className="mt-2 block text-sm font-semibold text-navy-900 hover:text-navy-700 hover:underline"
                      >
                        {course.title}
                      </Link>
                      <p className="mt-1 text-xs text-navy-500">
                        {course.instructor.displayName} · {course.term.name}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 sm:shrink-0">
                      <div className="text-right">
                        <p className="text-xs text-navy-500">Sections</p>
                        <p className="text-sm font-medium text-navy-900 tabular-nums">
                          {course.sectionCount}
                        </p>
                      </div>
                      <Link
                        to={`/courses/${course.id}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-navy-300 px-3 py-2 text-sm font-medium text-navy-800 hover:bg-navy-50"
                      >
                        Open
                        <ArrowRight aria-hidden="true" className="size-4" />
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className="panel-surface overflow-hidden">
            <div className="border-b border-navy-200 px-5 py-4">
              <h2 className="text-base font-semibold text-navy-900">Upcoming deadlines</h2>
              <p className="mt-1 text-sm text-navy-600">
                Assignments and assessments that need attention.
              </p>
            </div>
            {upcoming.isPending && courseItems.length > 0 ? (
              <div className="space-y-3 p-5">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-md bg-navy-100" />
                ))}
              </div>
            ) : upcoming.isError ? (
              <div className="px-5 py-6 text-sm text-[#991b1b]">
                Could not load upcoming work.
              </div>
            ) : (upcoming.data?.assignments.length ?? 0) +
                (upcoming.data?.assessments.length ?? 0) ===
              0 ? (
              <div className="px-5 py-8 text-sm text-navy-600">
                <p className="font-medium text-navy-900">No upcoming deadlines</p>
                <p className="mt-1">New due dates will appear here when work is scheduled.</p>
              </div>
            ) : (
              <ul className="divide-y divide-navy-100">
                {(upcoming.data?.assessments ?? []).slice(0, 3).map((item) => (
                  <li key={`a-${item.id}`} className="flex items-start gap-3 px-5 py-3">
                    <span className="mt-0.5 grid size-8 place-items-center rounded-md bg-navy-50 text-navy-700">
                      <ClipboardCheck aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-navy-900">{item.title}</p>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${dueTone(item.dueAt)}`}
                        >
                          {dueLabel(item.dueAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-navy-500">
                        <span className="tabular-nums">{item.courseCode}</span> · {formatDue(item.dueAt)}
                      </p>
                    </div>
                  </li>
                ))}
                {(upcoming.data?.assignments ?? []).slice(0, 3).map((item) => (
                  <li key={`s-${item.id}`} className="flex items-start gap-3 px-5 py-3">
                    <span className="mt-0.5 grid size-8 place-items-center rounded-md bg-navy-50 text-navy-700">
                      <ClipboardList aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-navy-900">{item.title}</p>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${dueTone(item.dueAt)}`}
                        >
                          {dueLabel(item.dueAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-navy-500">
                        <span className="tabular-nums">{item.courseCode}</span> · {formatDue(item.dueAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-navy-200 px-5 py-3">
              <Link
                to="/assignments"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-800 hover:text-gold-700"
              >
                View all assignments
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </section>

          <section className="panel-surface p-5">
            <h2 className="text-base font-semibold text-navy-900">Quick access</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {[
                { label: "Courses", to: "/courses", icon: BookOpen },
                { label: "Assignments", to: "/assignments", icon: ClipboardList },
                { label: "Tests & quizzes", to: "/quizzes", icon: ClipboardCheck },
                { label: "Gradebook", to: "/gradebook", icon: GraduationCap },
              ].map(({ label, to, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  className="flex items-center gap-3 rounded-md border border-navy-200 px-3 py-3 text-sm font-medium text-navy-800 hover:bg-navy-50"
                >
                  <Icon aria-hidden="true" className="size-4 text-navy-500" />
                  <span className="flex-1">{label}</span>
                  <ArrowRight aria-hidden="true" className="size-4 text-gold-600" />
                </Link>
              ))}
            </div>
            {health.isError ? (
              <p className="mt-4 rounded-md border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm text-[#991b1b]">
                API unavailable. Start the API with <code className="font-mono">npm run dev</code>.
              </p>
            ) : null}
          </section>
        </div>
      </div>

      <p className="text-xs text-navy-500">
        {health.data ? (
          <>
            API <span className="tabular-nums">{health.data.version}</span> · checked{" "}
            <span className="tabular-nums">
              {new Date(health.data.timestamp).toLocaleTimeString()}
            </span>
          </>
        ) : (
          "Checking service status…"
        )}
      </p>
    </div>
  );
}
