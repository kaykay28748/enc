import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LibraryBig,
  LoaderCircle,
  Users,
} from "lucide-react";
import { LayoutGroup } from "motion/react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { CourseAssessmentsManager } from "../components/assessments/CourseAssessmentsManager";
import { QuestionBankManager } from "../components/assessments/QuestionBankManager";
import { CourseAssignmentsManager } from "../components/assignments/CourseAssignmentsManager";
import { CourseGradebook } from "../components/assignments/CourseGradebook";
import { StudentGrades } from "../components/assignments/StudentGrades";
import { CourseContentManager } from "../components/content/CourseContentManager";
import { EnrollmentManager } from "../components/enrollments/EnrollmentManager";
import { ActiveNavIndicator, TactileButton } from "../components/motion";
import { SectionManager } from "../components/sections/SectionManager";
import {
  fetchAssessments,
  fetchAssignments,
  fetchCourse,
  fetchGradebook,
  fetchModules,
  updateCourseDescription,
} from "../lib/api";
import { formatDateRange } from "../lib/dates";

type CourseTab =
  | "overview"
  | "info"
  | "materials"
  | "assignments"
  | "assessments"
  | "question-bank"
  | "gradebook"
  | "roster";

export function CourseDetail() {
  const { courseId } = useParams();
  const { data: user } = useCurrentUser();
  const qc = useQueryClient();
  const [tab, setTab] = useState<CourseTab>("overview");
  const course = useQuery({
    queryKey: ["courses", courseId],
    queryFn: () => fetchCourse(courseId ?? ""),
    enabled: Boolean(courseId),
  });
  const modules = useQuery({
    queryKey: ["modules", courseId],
    queryFn: () => fetchModules(courseId ?? ""),
    enabled: Boolean(courseId),
  });
  const assignments = useQuery({
    queryKey: ["assignments", courseId],
    queryFn: () => fetchAssignments(courseId ?? ""),
    enabled: Boolean(courseId),
  });
  const assessments = useQuery({
    queryKey: ["assessments", courseId],
    queryFn: () => fetchAssessments(courseId ?? ""),
    enabled: Boolean(courseId),
  });
  const gradebook = useQuery({
    queryKey: ["gradebook", courseId],
    queryFn: () => fetchGradebook(courseId ?? ""),
    enabled:
      Boolean(courseId) &&
      (course.data?.access.canManageCourse ||
        course.data?.access.canReadGrades ||
        user?.systemRole === "STUDENT"),
  });
  const [desc, setDesc] = useState("");
  useEffect(() => {
    setDesc(course.data?.description ?? "");
  }, [course.data?.description]);
  const saveDesc = useMutation({
    mutationFn: () => updateCourseDescription(courseId ?? "", desc.trim() || null),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["courses", courseId] });
    },
  });

  if (!courseId) {
    return (
      <div className="panel-surface px-4 py-12 text-center text-sm text-navy-600">
        Course not found.
      </div>
    );
  }

  if (course.isPending) {
    return (
      <div className="panel-surface flex items-center justify-center gap-2 px-4 py-16 text-sm text-navy-600">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        Loading course
      </div>
    );
  }

  if (course.isError) {
    return (
      <div className="panel-surface px-4 py-12 text-center">
        <p className="text-sm text-red-800">
          {course.error instanceof Error ? course.error.message : "Could not load this course."}
        </p>
        <button
          type="button"
          onClick={() => void course.refetch()}
          className="mt-3 text-sm font-medium text-navy-800 underline"
        >
          Try again
        </button>
        <div className="mt-4">
          <Link
            to="/courses"
            className="inline-flex items-center gap-2 text-sm font-medium text-navy-700 hover:text-navy-900"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to courses
          </Link>
        </div>
      </div>
    );
  }

  const item = course.data;
  const isStudent = user?.systemRole === "STUDENT";
  const canManage = item.access.canManageCourse;
  const canSeeRoster = item.access.canManageCourse || item.access.canViewRoster;
  const tabs: Array<{ id: CourseTab; label: string; icon: typeof BookOpen; show: boolean }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard, show: true },
    { id: "info", label: "Course information", icon: FileText, show: true },
    { id: "materials", label: "Learning materials", icon: BookOpen, show: true },
    { id: "assignments", label: "Assignments", icon: ClipboardList, show: true },
    { id: "assessments", label: "Tests & quizzes", icon: ClipboardCheck, show: true },
    { id: "question-bank", label: "Question bank", icon: LibraryBig, show: canManage },
    { id: "gradebook", label: "Gradebook", icon: GraduationCap, show: true },
    { id: "roster", label: "Student roster", icon: Users, show: canSeeRoster },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-sm text-navy-500">
        <Link
          to="/courses"
          className="font-medium text-navy-700 hover:text-navy-900 hover:underline"
        >
          Courses
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-mono text-xs text-navy-600 tabular-nums">{item.code}</span>
      </div>

      <section className="panel-surface overflow-hidden">
        <div className="border-b border-navy-200 bg-navy-900 px-6 py-6 text-white sm:px-7">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="font-mono text-xs font-medium text-gold-300 tabular-nums">
              {item.code}
            </span>
            <span className="text-white/30" aria-hidden="true">
              /
            </span>
            <span className="text-white/75">{item.term.name}</span>
            {item.archivedAt ? (
              <span className="border border-white/20 px-2 py-0.5 text-xs font-medium text-white/75">
                Archived
              </span>
            ) : null}
          </div>
          <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{item.title}</h2>
              {item.description ? (
                <p className="mt-3 max-w-[70ch] text-sm leading-6 text-white/78">
                  {item.description}
                </p>
              ) : null}
            </div>
            <Link
              to="/courses"
              className="inline-flex items-center gap-2 self-start border border-white/20 px-3 py-2 text-sm font-medium text-white hover:bg-white/10"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              All courses
            </Link>
          </div>
        </div>

        <dl className="grid gap-px border-t border-navy-200 bg-navy-200 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <div className="bg-white px-5 py-4">
            <dt className="text-xs font-medium text-navy-500">Instructor</dt>
            <dd className="mt-2 font-medium text-navy-900">
              {item.instructor?.displayName ?? "Unassigned"}
            </dd>
            {item.instructor ? (
              <dd className="mt-0.5 text-xs text-navy-500">{item.instructor.email}</dd>
            ) : null}
          </div>
          <div className="bg-white px-5 py-4">
            <dt className="text-xs font-medium text-navy-500">Term dates</dt>
            <dd className="mt-2 font-medium text-navy-900 tabular-nums">
              {formatDateRange(item.term.startsAt, item.term.endsAt)}
            </dd>
          </div>
          <div className="bg-white px-5 py-4">
            <dt className="text-xs font-medium text-navy-500">Sections</dt>
            <dd className="mt-2 font-medium text-navy-900 tabular-nums">{item.sectionCount}</dd>
          </div>
          <div className="bg-white px-5 py-4">
            <dt className="text-xs font-medium text-navy-500">Enrollments</dt>
            <dd className="mt-2 font-medium text-navy-900 tabular-nums">{item.enrollmentCount}</dd>
          </div>
        </dl>
      </section>

      <div className="border-b border-navy-200">
        <LayoutGroup id="course-tabs">
          <nav aria-label="Course sections" className="flex gap-1 overflow-x-auto">
            {tabs
              .filter((t) => t.show)
              .map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={[
                      "relative inline-flex min-h-[44px] items-center gap-2 border-b-2 border-transparent px-3 py-3 text-sm font-medium whitespace-nowrap transition-colors",
                      active ? "text-navy-900" : "text-navy-500 hover:text-navy-800",
                    ].join(" ")}
                    aria-current={active ? "page" : undefined}
                  >
                    {active ? (
                      <ActiveNavIndicator className="absolute inset-x-0 -bottom-px h-0.5 bg-gold-400" />
                    ) : null}
                    <Icon aria-hidden="true" className="relative z-10 size-4" />
                    <span className="relative z-10">{label}</span>
                  </button>
                );
              })}
          </nav>
        </LayoutGroup>
      </div>

      {tab === "overview" ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: "Published materials",
                value: (modules.data?.items ?? []).reduce(
                  (n, m) => n + m.lessons.filter((l) => l.status === "PUBLISHED").length,
                  0,
                ),
              },
              {
                label: "Active assignments",
                value: (assignments.data?.items ?? []).filter((a) => !!a.dueAt).length,
              },
              { label: "Tests & quizzes", value: (assessments.data?.items ?? []).length },
              {
                label: "Pending grading",
                value: (gradebook.data?.items ?? []).reduce((n, g) => n, 0),
              },
            ].map((c) => (
              <div key={c.label} className="panel-surface p-4">
                <p className="text-xs font-medium text-navy-500">{c.label}</p>
                <p className="mt-2 text-2xl font-semibold text-navy-900 tabular-nums">{c.value}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="panel-surface p-5">
              <h3 className="text-base font-semibold text-navy-900">Course information</h3>
              <p className="mt-2 text-sm text-navy-600 whitespace-pre-wrap">
                {item.description || "No course description has been added yet."}
              </p>
              {canManage ? (
                <button
                  type="button"
                  onClick={() => setTab("info")}
                  className="mt-3 text-sm font-medium text-navy-800 underline"
                >
                  Edit course information
                </button>
              ) : null}
            </section>
            <section className="panel-surface p-5">
              <h3 className="text-base font-semibold text-navy-900">Recent published materials</h3>
              <ul className="mt-3 space-y-2 text-sm text-navy-700">
                {(modules.data?.items ?? [])
                  .flatMap((m) =>
                    m.lessons
                      .filter((l) => l.status === "PUBLISHED")
                      .map((l) => ({ ...l, moduleTitle: m.title })),
                  )
                  .slice(0, 5)
                  .map((l) => (
                    <li
                      key={l.id}
                      className="flex items-center justify-between gap-3 border-b border-navy-100 pb-2 last:border-0"
                    >
                      <span className="min-w-0 truncate">
                        <span className="text-navy-500">{l.moduleTitle}:</span> {l.title}
                      </span>
                      <span className="shrink-0 text-xs text-navy-500">{"Lesson"}</span>
                    </li>
                  ))}
                {(modules.data?.items ?? []).every((m) =>
                  m.lessons.every((l) => l.status !== "PUBLISHED"),
                ) ? (
                  <li className="text-navy-500">No published materials yet.</li>
                ) : null}
              </ul>
            </section>
          </div>
          <section className="panel-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-navy-900">Upcoming deadlines</h3>
              <div className="flex gap-2 text-sm">
                <button
                  type="button"
                  onClick={() => setTab("assignments")}
                  className="text-navy-700 underline"
                >
                  Assignments
                </button>
                <button
                  type="button"
                  onClick={() => setTab("assessments")}
                  className="text-navy-700 underline"
                >
                  Tests & quizzes
                </button>
              </div>
            </div>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                ...(assignments.data?.items ?? [])
                  .filter((a) => a.dueAt)
                  .map((a) => ({ id: a.id, label: a.title, kind: "Assignment", dueAt: a.dueAt! })),
                ...(assessments.data?.items ?? [])
                  .filter((a) => a.dueAt)
                  .map((a) => ({ id: a.id, label: a.title, kind: "Assessment", dueAt: a.dueAt! })),
              ]
                .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
                .slice(0, 6)
                .map((d) => (
                  <li
                    key={`${d.kind}-${d.id}`}
                    className="flex items-center justify-between gap-3 border-b border-navy-100 pb-2 last:border-0"
                  >
                    <span className="min-w-0 truncate">
                      <span className="text-navy-500">{d.kind}:</span> {d.label}
                    </span>
                    <span className="shrink-0 text-xs text-navy-600 tabular-nums">
                      {new Date(d.dueAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              {(assignments.data?.items ?? []).every((a) => !a.dueAt) &&
              (assessments.data?.items ?? []).every((a) => !a.dueAt) ? (
                <li className="text-navy-500">No upcoming deadlines.</li>
              ) : null}
            </ul>
          </section>
        </div>
      ) : null}

      {tab === "info" ? (
        <section className="panel-surface p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold tracking-tight text-navy-900">
                Course information
              </h3>
              <p className="mt-1 text-sm text-navy-600">
                Academic description and learning context for enrolled students. Official course
                code/title/term are managed by the Registrar.
              </p>
            </div>
          </div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-navy-500">Course code</dt>
              <dd className="mt-1 font-mono text-navy-900">{item.code}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-navy-500">Official title</dt>
              <dd className="mt-1 text-navy-900">{item.title}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-navy-500">Academic term</dt>
              <dd className="mt-1 text-navy-900">{item.term.name}</dd>
            </div>
          </dl>
          <div className="mt-5">
            <label htmlFor="course-desc" className="block text-sm font-medium text-navy-800">
              Course description / syllabus
            </label>
            <textarea
              id="course-desc"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              disabled={!canManage}
              rows={10}
              className="mt-2 w-full rounded-sm border border-navy-200 px-3 py-2 text-sm text-navy-900 disabled:bg-navy-50"
              placeholder="Describe the purpose, learning outcomes, outline/syllabus, and expectations for this course."
            />
            {canManage ? (
              <div className="mt-3 flex items-center gap-3">
                <TactileButton
                  type="button"
                  onClick={() => saveDesc.mutate()}
                  disabled={saveDesc.isPending}
                  className="inline-flex min-h-10 items-center rounded-sm bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {saveDesc.isPending ? "Saving..." : "Save course information"}
                </TactileButton>
                {saveDesc.isSuccess ? (
                  <span className="text-sm text-emerald-700">Saved.</span>
                ) : null}
                {saveDesc.isError ? (
                  <span className="text-sm text-red-700">
                    {saveDesc.error instanceof Error ? saveDesc.error.message : "Could not save."}
                  </span>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-xs text-navy-500">
                Only the assigned instructor can edit the course description.
              </p>
            )}
          </div>
        </section>
      ) : null}

      {tab === "materials" ? (
        <CourseContentManager courseId={courseId} canManage={canManage} />
      ) : null}

      {tab === "assignments" ? (
        <div className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-navy-900">Assignments</h3>
            <p className="mt-1 text-sm text-navy-600">
              Course work, submissions, and grading for this cohort.
            </p>
          </div>
          <CourseAssignmentsManager
            courseId={courseId}
            canManage={canManage}
            isStudent={isStudent}
          />
        </div>
      ) : null}

      {tab === "assessments" ? (
        <CourseAssessmentsManager
          courseId={courseId}
          canManage={canManage || item.access.canOverseeAssessments}
          isStudent={isStudent}
        />
      ) : null}

      {tab === "question-bank" && canManage ? (
        <QuestionBankManager courseId={courseId} onClose={() => setTab("assessments")} />
      ) : null}

      {tab === "gradebook" ? (
        isStudent ? (
          <StudentGrades courseId={courseId} />
        ) : canManage || item.access.canReadGrades ? (
          <CourseGradebook
            courseId={courseId}
            canSubmitResults={canManage}
            canOverride={user?.permissions?.includes("grade:override") ?? false}
          />
        ) : (
          <div className="panel-surface px-5 py-10 text-center text-sm text-navy-600">
            Gradebook is available to course instructors and authorized staff.
          </div>
        )
      ) : null}

      {tab === "roster" ? (
        <div className="space-y-6">
          {item.access.canManageEnrollments ? <SectionManager courseId={courseId} /> : null}
          {canSeeRoster ? (
            <EnrollmentManager courseId={courseId} readOnly={!item.access.canManageEnrollments} />
          ) : (
            <div className="panel-surface px-5 py-10 text-center text-sm text-navy-600">
              Roster access is restricted.
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
