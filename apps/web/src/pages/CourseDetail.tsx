import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  LoaderCircle,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { CourseAssessmentsManager } from "../components/assessments/CourseAssessmentsManager";
import { CourseAssignmentsManager } from "../components/assignments/CourseAssignmentsManager";
import { CourseGradebook } from "../components/assignments/CourseGradebook";
import { StudentGrades } from "../components/assignments/StudentGrades";
import { CourseContentManager } from "../components/content/CourseContentManager";
import { EnrollmentManager } from "../components/enrollments/EnrollmentManager";
import { SectionManager } from "../components/sections/SectionManager";
import { fetchCourse } from "../lib/api";
import { formatDateRange } from "../lib/dates";

type CourseTab = "syllabus" | "assignments" | "assessments" | "gradebook" | "roster";

export function CourseDetail() {
  const { courseId } = useParams();
  const { data: user } = useCurrentUser();
  const [tab, setTab] = useState<CourseTab>("syllabus");
  const course = useQuery({
    queryKey: ["courses", courseId],
    queryFn: () => fetchCourse(courseId ?? ""),
    enabled: Boolean(courseId),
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
        <p className="text-sm text-[#991b1b]">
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
  const tabs: Array<{ id: CourseTab; label: string; icon: typeof BookOpen; show: boolean }> = [
    { id: "syllabus", label: "Syllabus & lessons", icon: BookOpen, show: true },
    { id: "assignments", label: "Assignments", icon: ClipboardList, show: true },
    { id: "assessments", label: "Tests & quizzes", icon: ClipboardCheck, show: true },
    { id: "gradebook", label: "Gradebook", icon: GraduationCap, show: true },
    {
      id: "roster",
      label: "Roster & sections",
      icon: Users,
      show: item.access.canManageCourse || item.access.canViewRoster,
    },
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
              <span className="border border-white/20 px-2 py-0.5 text-[11px] font-medium text-white/75">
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
            <dt className="text-xs font-medium tracking-wide text-navy-500 uppercase">
              Instructor
            </dt>
            <dd className="mt-2 font-medium text-navy-900">
              {item.instructor?.displayName ?? "Unassigned"}
            </dd>
            {item.instructor ? (
              <dd className="mt-0.5 text-xs text-navy-500">{item.instructor.email}</dd>
            ) : null}
          </div>
          <div className="bg-white px-5 py-4">
            <dt className="text-xs font-medium tracking-wide text-navy-500 uppercase">
              Term dates
            </dt>
            <dd className="mt-2 font-medium text-navy-900 tabular-nums">
              {formatDateRange(item.term.startsAt, item.term.endsAt)}
            </dd>
          </div>
          <div className="bg-white px-5 py-4">
            <dt className="text-xs font-medium tracking-wide text-navy-500 uppercase">Sections</dt>
            <dd className="mt-2 font-medium text-navy-900 tabular-nums">{item.sectionCount}</dd>
          </div>
          <div className="bg-white px-5 py-4">
            <dt className="text-xs font-medium tracking-wide text-navy-500 uppercase">
              Enrollments
            </dt>
            <dd className="mt-2 font-medium text-navy-900 tabular-nums">{item.enrollmentCount}</dd>
          </div>
        </dl>
      </section>

      <div className="border-b border-navy-200">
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
                    "inline-flex min-h-[44px] items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap transition-colors",
                    active
                      ? "border-gold-400 text-navy-900"
                      : "border-transparent text-navy-500 hover:text-navy-800",
                  ].join(" ")}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {label}
                </button>
              );
            })}
        </nav>
      </div>

      {tab === "syllabus" ? (
        <CourseContentManager courseId={courseId} canManage={item.access.canManageCourse} />
      ) : null}

      {tab === "assignments" ? (
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold tracking-tight text-navy-900">Assignments</h3>
              <p className="mt-1 text-sm text-navy-600">
                Course work, submissions, and grading for this cohort.
              </p>
            </div>
          </div>
          <CourseAssignmentsManager
            courseId={courseId}
            canManage={item.access.canManageCourse}
            isStudent={isStudent}
          />
        </div>
      ) : null}

      {tab === "assessments" ? (
        <CourseAssessmentsManager
          courseId={courseId}
          canManage={item.access.canManageCourse}
          isStudent={isStudent}
        />
      ) : null}

      {tab === "gradebook" ? (
        isStudent ? (
          <StudentGrades courseId={courseId} />
        ) : item.access.canManageCourse ? (
          <CourseGradebook courseId={courseId} />
        ) : (
          <div className="panel-surface px-5 py-10 text-center text-sm text-navy-600">
            Gradebook management is available to course instructors and administrators.
          </div>
        )
      ) : null}

      {tab === "roster" ? (
        <div className="space-y-6">
          {item.access.canManageCourse ? <SectionManager courseId={courseId} /> : null}
          {item.access.canViewRoster ? (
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
