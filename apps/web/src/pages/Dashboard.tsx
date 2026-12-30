import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Users } from "lucide-react";
import { LayoutGroup } from "motion/react";
import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { SharedElementCard, SharedElementDrawer } from "../components/motion";
import {
  fetchAssessments,
  fetchAssignments,
  fetchCourses,
  fetchEnrollmentSummary,
  fetchHealth,
  fetchSubmissions,
  fetchTerms,
  fetchUsers,
} from "../lib/api";
import { SystemAdminDashboard } from "./SystemAdminDashboard";

type DashboardAssessment = {
  id: string;
  title: string;
  dueAt: string | null;
  courseCode: string;
  courseId: string;
};

type DashboardAssignment = {
  id: string;
  title: string;
  dueAt: string | null;
  courseCode: string;
  courseId: string;
};

function formatDue(value: string | null) {
  if (!value) return "No due date";
  return new Date(value).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function dueStatus(value: string | null) {
  if (!value) return { label: "Scheduled", className: "border-navy-200 bg-navy-50 text-navy-700" };
  const ms = new Date(value).getTime() - Date.now();
  if (ms < 0) return { label: "Overdue", className: "border-red-200 bg-red-50 text-red-800" };
  if (ms < 1000 * 60 * 60 * 48)
    return { label: "Due soon", className: "border-amber-200 bg-amber-50 text-amber-900" };
  return { label: "Upcoming", className: "border-navy-200 bg-navy-50 text-navy-700" };
}

export function Dashboard() {
  const { data: user } = useCurrentUser();
  const [previewCourseId, setPreviewCourseId] = useState<string | null>(null);
  const roles = user?.roles?.length ? user.roles : user?.systemRole ? [user.systemRole] : [];
  const hasRole = (
    ...wanted: Array<
      "SYSTEM_ADMIN" | "ACADEMIC_REGISTRAR" | "EXAM_OFFICER" | "INSTRUCTOR" | "STUDENT" | "ADMIN"
    >
  ) =>
    wanted.some(
      (r) =>
        roles.includes(r) ||
        (r === "SYSTEM_ADMIN" && roles.includes("ADMIN")) ||
        (r === "ADMIN" && roles.includes("SYSTEM_ADMIN")),
    );
  const isSystemAdmin = hasRole("SYSTEM_ADMIN", "ADMIN");
  const isRegistrar = hasRole("ACADEMIC_REGISTRAR");
  const isExamOfficer = hasRole("EXAM_OFFICER");
  const isInstructor = hasRole("INSTRUCTOR");
  const isStudent =
    hasRole("STUDENT") &&
    !hasRole("INSTRUCTOR", "EXAM_OFFICER", "ACADEMIC_REGISTRAR", "SYSTEM_ADMIN", "ADMIN");
  const isAdmin = isSystemAdmin || isRegistrar;

  const health = useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
  });
  const courses = useQuery({
    queryKey: ["courses", "dashboard", user?.id],
    queryFn: () =>
      fetchCourses({
        page: 1,
        pageSize: 8,
        ...(isRegistrar ? { isPromotional: true } : {}),
      }),
    enabled: !isSystemAdmin,
  });
  const enrollmentSummary = useQuery({
    queryKey: ["enrollments", "summary"],
    queryFn: fetchEnrollmentSummary,
    enabled: hasRole("ACADEMIC_REGISTRAR"),
  });
  const users = useQuery({
    queryKey: ["users", "dashboard-count"],
    queryFn: () => fetchUsers({ page: 1, pageSize: 1 }),
    enabled: isSystemAdmin,
  });
  const terms = useQuery({
    queryKey: ["terms", "dashboard-count"],
    queryFn: () => fetchTerms({ page: 1, pageSize: 1, includeArchived: false }),
    enabled: isRegistrar,
  });

  const courseItems = courses.data?.items ?? [];
  const previewCourse = courseItems.find((c) => c.id === previewCourseId) ?? null;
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
            courseId: r.course.id,
          })),
      );

      const byDue = (a: { dueAt: string | null }, b: { dueAt: string | null }) => {
        if (!a.dueAt && !b.dueAt) return 0;
        if (!a.dueAt) return 1;
        if (!b.dueAt) return -1;
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      };

      const publishedAssessments = results.flatMap((r) =>
        (r.assessments ?? [])
          .filter((a) => a.status === "PUBLISHED")
          .map((a) => ({ ...a, courseCode: r.course.code, courseId: r.course.id })),
      );

      let pendingGrading = 0;
      if (isInstructor) {
        const checks = await Promise.all(
          results.flatMap((r) =>
            (r.assignments ?? []).slice(0, 4).map(async (a) => {
              const subs = await fetchSubmissions(r.course.id, a.id).catch(() => ({
                items: [] as Array<{ status?: string }>,
              }));
              return (subs.items ?? []).filter((s: any) => s.status === "SUBMITTED").length;
            }),
          ),
        );
        pendingGrading = checks.reduce((n: number, v: number) => n + v, 0);
      }

      return {
        assignments: assignmentItems.sort(byDue).slice(0, 6),
        assessments: assessmentItems.sort(byDue).slice(0, 6),
        activeQuizzes: publishedAssessments.length,
        pendingGrading,
      };
    },
  });

  const resumeCourse = courseItems[0] ?? null;
  const firstName = user?.displayName.split(/\s+/)[0] ?? "there";

  const systemStatus = health.isSuccess
    ? {
        label: "Operational",
        valueClass: "text-emerald-800",
        dot: "bg-emerald-600",
        banner: "notice notice-success",
      }
    : health.isError
      ? {
          label: "Unavailable",
          valueClass: "text-red-800",
          dot: "bg-red-600",
          banner: "notice notice-danger",
        }
      : {
          label: "Checking",
          valueClass: "text-navy-700",
          dot: "bg-navy-400",
          banner: "notice notice-info",
        };

  const summary = isSystemAdmin
    ? [
        {
          label: "System",
          value: systemStatus.label,
          valueClass: systemStatus.valueClass,
          dot: systemStatus.dot as string | null,
        },
        {
          label: "Users",
          value: users.data ? String(users.data.total) : "-",
          valueClass: "text-navy-900",
          dot: null as string | null,
        },
        {
          label: "Active enrollments",
          value: enrollmentSummary.data ? String(enrollmentSummary.data.activeEnrollments) : "-",
          valueClass: "text-navy-900",
          dot: null as string | null,
        },
      ]
    : isRegistrar
      ? [
          {
            label: "Active terms",
            value: terms.data ? String(terms.data.total) : "-",
            valueClass: "text-navy-900",
            dot: null as string | null,
          },
          {
            label: "Courses",
            value: courses.data ? String(courses.data.total) : "-",
            valueClass: "text-navy-900",
            dot: null as string | null,
          },
          {
            label: "Active enrollments",
            value: enrollmentSummary.data ? String(enrollmentSummary.data.activeEnrollments) : "-",
            valueClass: "text-navy-900",
            dot: null as string | null,
          },
        ]
      : isExamOfficer
        ? [
            {
              label: "Courses in scope",
              value: courses.data ? String(courses.data.total) : "-",
              valueClass: "text-navy-900",
              dot: null as string | null,
            },
            {
              label: "Assessments",
              value: upcoming.data ? String(upcoming.data.assessments.length) : "-",
              valueClass: "text-navy-900",
              dot: null as string | null,
            },
            {
              label: "System",
              value: systemStatus.label,
              valueClass: systemStatus.valueClass,
              dot: systemStatus.dot as string | null,
            },
          ]
        : isInstructor
          ? [
              {
                label: "My courses",
                value: courses.data ? String(courses.data.total) : "-",
                valueClass: "text-navy-900",
                dot: null as string | null,
              },
              {
                label: "Pending grading",
                value: upcoming.data ? String(upcoming.data.pendingGrading ?? 0) : "-",
                valueClass: "text-navy-900",
                dot: null as string | null,
              },
              {
                label: "Active quizzes",
                value: upcoming.data ? String(upcoming.data.activeQuizzes ?? 0) : "-",
                valueClass: "text-navy-900",
                dot: null as string | null,
              },
            ]
          : [
              {
                label: "My courses",
                value: courses.data ? String(courses.data.total) : "-",
                valueClass: "text-navy-900",
                dot: null as string | null,
              },
              {
                label: "Assignments due",
                value: upcoming.data ? String(upcoming.data.assignments.length) : "-",
                valueClass: "text-navy-900",
                dot: null as string | null,
              },
              {
                label: "Assessments",
                value: upcoming.data ? String(upcoming.data.assessments.length) : "-",
                valueClass: "text-navy-900",
                dot: null as string | null,
              },
            ];

  const workItems = [
    ...(upcoming.data?.assessments ?? []).map((item) => ({ ...item, kind: "Assessment" as const })),
    ...(upcoming.data?.assignments ?? []).map((item) => ({ ...item, kind: "Assignment" as const })),
  ]
    .sort((a, b) => {
      if (!a.dueAt && !b.dueAt) return 0;
      if (!a.dueAt) return 1;
      if (!b.dueAt) return -1;
      return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
    })
    .slice(0, 6);

  const subhead = isSystemAdmin
    ? "Monitor platform access and account readiness. Academic content and grades remain outside this role."
    : isRegistrar
      ? "Set up terms/courses, manage enrollments, and keep delivery schedules on track."
      : isExamOfficer
        ? "Review assessment activity and grading outcomes across assigned courses."
        : isInstructor
          ? "Manage course delivery, assessments, and grading from your assigned courses."
          : resumeCourse
            ? `Pick up where you left off in ${resumeCourse.title}.`
            : "Your enrolled courses, pending work, and published results will appear here.";

  if (isSystemAdmin) {
    return <SystemAdminDashboard />;
  }
  if (isRegistrar) {
    return <Navigate to="/registrar" replace />;
  }
  if (isExamOfficer) {
    return <Navigate to="/exam-officer" replace />;
  }

  return (
    <div className="space-y-6">
      <section className="panel-surface overflow-hidden">
        <div className="flex flex-col gap-5 px-5 py-6 sm:flex-row sm:items-start sm:justify-between sm:px-6">
          <div className="min-w-0">
            <h2 className="page-title">
              {resumeCourse && !isSystemAdmin
                ? isStudent
                  ? `Continue: ${resumeCourse.title}`
                  : resumeCourse.title
                : `Welcome, ${firstName}`}
            </h2>
            <p className="page-lede mt-2 max-w-[68ch]">
              {resumeCourse && !isSystemAdmin ? (
                <>
                  <span className="font-mono text-xs text-navy-700 tabular-nums">
                    {resumeCourse.code}
                  </span>
                  <span className="text-navy-500"> — </span>
                  {resumeCourse.term.name}
                  <span className="text-navy-500"> — </span>
                  {resumeCourse.instructor?.displayName ?? "Unassigned"}
                  <span className="mt-1 block">{subhead}</span>
                </>
              ) : (
                subhead
              )}
            </p>
          </div>
          {isSystemAdmin ? (
            <Link to="/admin" className="btn btn-primary shrink-0">
              Manage users <Users aria-hidden="true" className="size-4" />
            </Link>
          ) : resumeCourse ? (
            <Link to={`/courses/${resumeCourse.id}`} className="btn btn-primary shrink-0">
              {isStudent ? "Continue" : "Open course"}{" "}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          ) : (
            <Link to="/courses" className="btn btn-primary shrink-0">
              Go to courses <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          )}
        </div>
      </section>
      <section className="panel-surface">
        <dl className="grid divide-y divide-navy-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {summary.map((item) => (
            <div key={item.label} className="px-5 py-4">
              <dt className="text-xs font-medium text-navy-500">{item.label}</dt>
              <dd
                className={[
                  "mt-2 flex items-center gap-2 text-2xl font-semibold tracking-tight tabular-nums",
                  item.valueClass,
                ].join(" ")}
              >
                {item.dot ? <span aria-hidden="true" className={`size-2 ${item.dot}`} /> : null}
                <span>{item.value}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {!isAdmin ? (
        <div className={`flex items-center gap-2 ${systemStatus.banner}`}>
          <span aria-hidden="true" className={`size-2 ${systemStatus.dot}`} />
          <span className="font-medium">System {systemStatus.label.toLowerCase()}</span>
          {health.isError ? (
            <span className="text-red-800/80">Check that the API is running.</span>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section className="panel-surface overflow-hidden">
          <div className="flex items-end justify-between gap-4 border-b border-navy-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-navy-900">
                {isStudent ? "Pending work & deadlines" : "Deadlines"}
              </h2>
              <p className="mt-1 text-sm text-navy-600">
                {isStudent
                  ? "Assignments and quizzes coming up in your enrolled courses."
                  : "Upcoming work across assigned courses."}
              </p>
            </div>
            <Link
              to={isRegistrar || isExamOfficer ? "/quizzes" : "/assignments"}
              className="text-sm font-medium text-navy-700 hover:text-navy-900 hover:underline"
            >
              {isRegistrar || isExamOfficer ? "All assessments" : "All assignments"}
            </Link>
          </div>

          {upcoming.isPending && courseItems.length > 0 ? (
            <div className="p-5">
              <div className="space-y-3">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-10 skeleton bg-navy-100" />
                ))}
              </div>
            </div>
          ) : upcoming.isError ? (
            <div className="px-5 py-8 text-sm text-red-800">
              Could not load upcoming work.{" "}
              <button
                type="button"
                onClick={() => void upcoming.refetch()}
                className="font-medium underline"
              >
                Try again
              </button>
            </div>
          ) : workItems.length === 0 ? (
            <div className="px-5 py-10">
              <p className="text-sm font-medium text-navy-900">{"No deadlines on record"}</p>
              <p className="mt-1 text-sm text-navy-600">
                {"Scheduled assignments and assessments will appear here."}
              </p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="min-w-full divide-y divide-navy-200 text-sm">
                <thead className="bg-navy-50 text-left">
                  <tr>
                    <th className="px-5 py-3 text-xs font-semibold text-navy-600">Item</th>
                    <th className="px-5 py-3 text-xs font-semibold text-navy-600">Course</th>
                    <th className="px-5 py-3 text-xs font-semibold text-navy-600">Due</th>
                    <th className="px-5 py-3 text-xs font-semibold text-navy-600">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100 bg-white">
                  {workItems.map((item) => {
                    const status = dueStatus(item.dueAt);
                    return (
                      <tr key={`${item.kind}-${item.id}`}>
                        <td className="px-5 py-3">
                          <p className="font-medium text-navy-900">{item.title}</p>
                          <p className="mt-0.5 text-xs text-navy-500">{item.kind}</p>
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-navy-700 tabular-nums">
                          {item.courseCode}
                        </td>
                        <td className="px-5 py-3 text-navy-700 tabular-nums">
                          {formatDue(item.dueAt)}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex border px-2 py-0.5 text-xs font-medium ${status.className}`}
                          >
                            {status.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel-surface overflow-hidden">
          <div className="flex items-end justify-between gap-4 border-b border-navy-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-navy-900">
                {isStudent ? "My courses" : "Courses"}
              </h2>
              <p className="mt-1 text-sm text-navy-600">
                {isStudent
                  ? "Courses you are officially enrolled in."
                  : "Your active course workspaces."}
              </p>
            </div>
            <Link
              to="/courses"
              className="text-sm font-medium text-navy-700 hover:text-navy-900 hover:underline"
            >
              All courses
            </Link>
          </div>

          {courses.isPending ? (
            <div className="p-5 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 skeleton bg-navy-100" />
              ))}
            </div>
          ) : courses.isError ? (
            <div className="px-5 py-8 text-sm text-red-800">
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
            <div className="px-5 py-10">
              <p className="text-sm font-medium text-navy-900">No courses assigned</p>
              <p className="mt-1 text-sm text-navy-600">
                {isAdmin
                  ? "Create a term and course to begin."
                  : "Courses assigned to you will appear here."}
              </p>
            </div>
          ) : (
            <LayoutGroup id="dashboard-courses">
              <ul className="divide-y divide-navy-100">
                {courseItems.slice(0, 6).map((course) => (
                  <li key={course.id} className="px-4 py-3">
                    <SharedElementCard
                      id={`dashboard-course-${course.id}`}
                      eyebrow={course.code}
                      title={course.title}
                      meta={course.term.name}
                      active={previewCourse?.id === course.id}
                      onSelect={() => setPreviewCourseId(course.id)}
                      className="border-transparent p-2 hover:bg-navy-50"
                    />
                  </li>
                ))}
              </ul>
            </LayoutGroup>
          )}
        </section>
      </div>
      <SharedElementDrawer
        id={previewCourse ? `dashboard-course-${previewCourse.id}` : "dashboard-course"}
        open={Boolean(previewCourse)}
        eyebrow={previewCourse?.code}
        title={previewCourse?.title ?? ""}
        meta={previewCourse?.term.name}
        onClose={() => setPreviewCourseId(null)}
        footer={
          previewCourse ? (
            <Link to={`/courses/${previewCourse.id}`} className="btn btn-primary w-full">
              Open course workspace <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          ) : null
        }
      >
        {previewCourse ? (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="border border-navy-200 p-3">
              <dt className="text-xs text-navy-500">Instructor</dt>
              <dd className="mt-1 font-medium text-navy-900">
                {previewCourse.instructor?.displayName ?? "Unassigned"}
              </dd>
            </div>
            <div className="border border-navy-200 p-3">
              <dt className="text-xs text-navy-500">Sections</dt>
              <dd className="mt-1 font-medium text-navy-900 tabular-nums">
                {previewCourse.sectionCount}
              </dd>
            </div>
            <div className="border border-navy-200 p-3">
              <dt className="text-xs text-navy-500">Enrollments</dt>
              <dd className="mt-1 font-medium text-navy-900 tabular-nums">
                {previewCourse.enrollmentCount}
              </dd>
            </div>
            <div className="border border-navy-200 p-3">
              <dt className="text-xs text-navy-500">Course code</dt>
              <dd className="mt-1 font-mono text-navy-900">{previewCourse.code}</dd>
            </div>
          </dl>
        ) : null}
      </SharedElementDrawer>
    </div>
  );
}
