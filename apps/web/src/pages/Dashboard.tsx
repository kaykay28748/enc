import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ShieldCheck, Users } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { SystemAdminDashboard } from "./SystemAdminDashboard";
import {
  fetchAssessments,
  fetchAssignments,
  fetchSubmissions,
  fetchCourses,
  fetchEnrollmentSummary,
  fetchHealth,
  fetchTerms,
  fetchUsers,
} from "../lib/api";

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
  if (ms < 0)
    return { label: "Overdue", className: "border-[#fecaca] bg-[#fef2f2] text-[#991b1b]" };
  if (ms < 1000 * 60 * 60 * 48)
    return { label: "Due soon", className: "border-[#fde68a] bg-[#fffbeb] text-[#92400e]" };
  return { label: "Upcoming", className: "border-navy-200 bg-navy-50 text-navy-700" };
}

export function Dashboard() {
  const { data: user } = useCurrentUser();
  const roles = user?.roles?.length ? user.roles : user?.systemRole ? [user.systemRole] : [];
  const hasRole = (
    ...wanted: Array<
      | "SYSTEM_ADMIN"
      | "ACADEMIC_REGISTRAR"
      | "EXAM_OFFICER"
      | "COMMAND_VIEWER"
      | "INSTRUCTOR"
      | "STUDENT"
      | "ADMIN"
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
  const isCommandViewer =
    hasRole("COMMAND_VIEWER") &&
    !hasRole("INSTRUCTOR", "STUDENT", "EXAM_OFFICER", "ACADEMIC_REGISTRAR", "SYSTEM_ADMIN", "ADMIN");
  const isInstructor = hasRole("INSTRUCTOR");
  const isStudent =
    hasRole("STUDENT") &&
    !hasRole("INSTRUCTOR", "EXAM_OFFICER", "ACADEMIC_REGISTRAR", "SYSTEM_ADMIN", "ADMIN", "COMMAND_VIEWER");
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
    enabled: isRegistrar || isCommandViewer,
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
        (r.assessments ?? []).filter((a) => a.status === "PUBLISHED").map((a) => ({ ...a, courseCode: r.course.code, courseId: r.course.id })),
      );

      let pendingGrading = 0;
      if (isInstructor) {
        const checks = await Promise.all(
          results.flatMap((r) => (r.assignments ?? []).slice(0, 4).map(async (a) => {
            const subs = await fetchSubmissions(r.course.id, a.id).catch(() => ({ items: [] as Array<{ status?: string }> }));
            return (subs.items ?? []).filter((s: any) => s.status === "SUBMITTED").length;
          })),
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
        valueClass: "text-[#065f46]",
        dot: "bg-[#059669]",
        banner: "border-[#a7f3d0] bg-[#ecfdf5] text-[#065f46]",
      }
    : health.isError
      ? {
          label: "Unavailable",
          valueClass: "text-[#991b1b]",
          dot: "bg-[#dc2626]",
          banner: "border-[#fecaca] bg-[#fef2f2] text-[#991b1b]",
        }
      : {
          label: "Checking",
          valueClass: "text-navy-700",
          dot: "bg-navy-400",
          banner: "border-navy-200 bg-navy-50 text-navy-700",
        };

  const summary = isSystemAdmin
    ? [
        { label: "System", value: systemStatus.label, valueClass: systemStatus.valueClass, dot: systemStatus.dot as string | null },
        { label: "Users", value: users.data ? String(users.data.total) : "-", valueClass: "text-navy-900", dot: null as string | null },
        { label: "Active enrollments", value: enrollmentSummary.data ? String(enrollmentSummary.data.activeEnrollments) : "-", valueClass: "text-navy-900", dot: null as string | null },
      ]
    : isRegistrar
      ? [
          { label: "Active terms", value: terms.data ? String(terms.data.total) : "-", valueClass: "text-navy-900", dot: null as string | null },
          { label: "Courses", value: courses.data ? String(courses.data.total) : "-", valueClass: "text-navy-900", dot: null as string | null },
          { label: "Active enrollments", value: enrollmentSummary.data ? String(enrollmentSummary.data.activeEnrollments) : "-", valueClass: "text-navy-900", dot: null as string | null },
        ]
      : isCommandViewer
        ? [
            { label: "Active terms", value: terms.data ? String(terms.data.total) : "-", valueClass: "text-navy-900", dot: null as string | null },
            { label: "Courses", value: courses.data ? String(courses.data.total) : "-", valueClass: "text-navy-900", dot: null as string | null },
            { label: "Assessments visible", value: upcoming.data ? String(upcoming.data.assessments.length) : "-", valueClass: "text-navy-900", dot: null as string | null },
          ]
        : isExamOfficer
          ? [
              { label: "Courses in scope", value: courses.data ? String(courses.data.total) : "-", valueClass: "text-navy-900", dot: null as string | null },
              { label: "Assessments", value: upcoming.data ? String(upcoming.data.assessments.length) : "-", valueClass: "text-navy-900", dot: null as string | null },
              { label: "System", value: systemStatus.label, valueClass: systemStatus.valueClass, dot: systemStatus.dot as string | null },
            ]
        : isInstructor
          ? [
              { label: "My courses", value: courses.data ? String(courses.data.total) : "-", valueClass: "text-navy-900", dot: null as string | null },
              { label: "Pending grading", value: upcoming.data ? String(upcoming.data.pendingGrading ?? 0) : "-", valueClass: "text-navy-900", dot: null as string | null },
              { label: "Active quizzes", value: upcoming.data ? String(upcoming.data.activeQuizzes ?? 0) : "-", valueClass: "text-navy-900", dot: null as string | null },
            ]
          : [
              { label: "My courses", value: courses.data ? String(courses.data.total) : "-", valueClass: "text-navy-900", dot: null as string | null },
              { label: "Assignments due", value: upcoming.data ? String(upcoming.data.assignments.length) : "-", valueClass: "text-navy-900", dot: null as string | null },
              { label: "Assessments", value: upcoming.data ? String(upcoming.data.assessments.length) : "-", valueClass: "text-navy-900", dot: null as string | null },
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

  const headline = isSystemAdmin
    ? "System administration"
    : isRegistrar
      ? "Course and enrollment coordination"
      : isExamOfficer
        ? "Assessment oversight"
        : isCommandViewer
          ? "Command readiness overview"
          : isInstructor
            ? "Instruction workspace"
            : "Next action";
  const subhead = isSystemAdmin
    ? "Monitor platform access and account readiness. Academic content and grades remain outside this role."
    : isRegistrar
      ? "Set up terms/courses, manage enrollments, and keep delivery schedules on track."
      : isExamOfficer
        ? "Review assessment activity and grading outcomes across assigned courses."
        : isCommandViewer
          ? "Read-only visibility into courses, assessments, and outcomes."
          : isInstructor
            ? "Manage course delivery, assessments, and grading from your assigned courses."
            : resumeCourse
              ? `Continue in ${resumeCourse.title}.`
              : "Your assigned courses and deadlines will appear here.";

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
        <div className="flex flex-col gap-4 border-l-4 border-gold-400 px-5 py-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-navy-500 uppercase">{headline}</p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-navy-900">
              {resumeCourse && !isSystemAdmin
                ? isStudent
                  ? `Continue: ${resumeCourse.title}`
                  : resumeCourse.title
                : `Welcome, ${firstName}`}
            </h2>
            <p className="mt-1 max-w-[70ch] text-sm leading-6 text-navy-600">
              {resumeCourse && !isSystemAdmin ? (
                <>
                  <span className="font-mono text-xs text-navy-700 tabular-nums">{resumeCourse.code}</span>
                  <span className="text-navy-300"> - </span>
                  {resumeCourse.term.name}
                  <span className="text-navy-300"> - </span>
                  {resumeCourse.instructor?.displayName ?? "Unassigned"}
                  <span className="mt-1 block">{subhead}</span>
                </>
              ) : (
                subhead
              )}
            </p>
          </div>
          {isSystemAdmin ? (
            <Link to="/admin" className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-md bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800">
              Manage users <Users aria-hidden="true" className="size-4" />
            </Link>
          ) : resumeCourse ? (
            <Link to={`/courses/${resumeCourse.id}`} className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-md bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800">
              {isStudent ? "Continue" : "Open course"} <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          ) : (
            <Link to="/courses" className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-md bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800">
              Go to courses <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          )}
        </div>
      </section>
      <section className="panel-surface">
        <dl className="grid divide-y divide-navy-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {summary.map((item) => (
            <div key={item.label} className="px-5 py-4">
              <dt className="text-xs font-medium tracking-wide text-navy-500 uppercase">
                {item.label}
              </dt>
              <dd
                className={[
                  "mt-2 flex items-center gap-2 text-2xl font-semibold tracking-tight tabular-nums",
                  item.valueClass,
                ].join(" ")}
              >
                {item.dot ? (
                  <span aria-hidden="true" className={`size-2 rounded-full ${item.dot}`} />
                ) : null}
                <span>{item.value}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {!isAdmin ? (
        <div className={`flex items-center gap-2 border px-3 py-2 text-sm ${systemStatus.banner}`}>
          <span aria-hidden="true" className={`size-2 rounded-full ${systemStatus.dot}`} />
          <span className="font-medium">System {systemStatus.label.toLowerCase()}</span>
          {health.isError ? (
            <span className="text-[#991b1b]/80">· Check that the API is running.</span>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section className="panel-surface overflow-hidden">
          <div className="flex items-end justify-between gap-4 border-b border-navy-200 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-navy-900">{isCommandViewer ? "Assessment schedule" : "Deadlines"}</h2>
              <p className="mt-1 text-sm text-navy-600">{isCommandViewer ? "Upcoming published assessments across visible courses." : "Upcoming work across assigned courses."}</p>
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
                  <div key={i} className="h-10 animate-pulse bg-navy-100" />
                ))}
              </div>
            </div>
          ) : upcoming.isError ? (
            <div className="px-5 py-8 text-sm text-[#991b1b]">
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
              <p className="text-sm font-medium text-navy-900">{isCommandViewer ? "No assessment schedule on record" : "No deadlines on record"}</p>
              <p className="mt-1 text-sm text-navy-600">
                {isCommandViewer ? "Published assessment dates will appear here." : "Scheduled assignments and assessments will appear here."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-navy-200 text-sm">
                <thead className="bg-navy-50 text-left">
                  <tr>
                    <th className="px-5 py-3 text-xs font-semibold tracking-wide text-navy-600 uppercase">
                      Item
                    </th>
                    <th className="px-5 py-3 text-xs font-semibold tracking-wide text-navy-600 uppercase">
                      Course
                    </th>
                    <th className="px-5 py-3 text-xs font-semibold tracking-wide text-navy-600 uppercase">
                      Due
                    </th>
                    <th className="px-5 py-3 text-xs font-semibold tracking-wide text-navy-600 uppercase">
                      Status
                    </th>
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
                            className={`inline-flex border px-2 py-0.5 text-[11px] font-medium ${status.className}`}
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
              <h2 className="text-base font-semibold text-navy-900">Courses</h2>
              <p className="mt-1 text-sm text-navy-600">Your active course workspaces.</p>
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
                <div key={i} className="h-12 animate-pulse bg-navy-100" />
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
            <div className="px-5 py-10">
              <p className="text-sm font-medium text-navy-900">No courses assigned</p>
              <p className="mt-1 text-sm text-navy-600">
                {isAdmin
                  ? "Create a term and course to begin."
                  : "Courses assigned to you will appear here."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-navy-100">
              {courseItems.slice(0, 6).map((course) => (
                <li key={course.id}>
                  <Link
                    to={`/courses/${course.id}`}
                    className="flex items-start justify-between gap-4 px-5 py-4 hover:bg-navy-50"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-medium text-navy-500 tabular-nums">
                        {course.code}
                      </p>
                      <p className="mt-1 text-sm font-medium text-navy-900">{course.title}</p>
                      <p className="mt-1 text-xs text-navy-500">{course.term.name}</p>
                    </div>
                    <ArrowRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-navy-400" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}







