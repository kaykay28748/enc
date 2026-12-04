import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Layers, LoaderCircle, UserRound, Users } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { CourseAssignmentsManager } from "../components/assignments/CourseAssignmentsManager";
import { CourseGradebook } from "../components/assignments/CourseGradebook";
import { StudentGrades } from "../components/assignments/StudentGrades";
import { CourseContentManager } from "../components/content/CourseContentManager";
import { EnrollmentManager } from "../components/enrollments/EnrollmentManager";
import { SectionManager } from "../components/sections/SectionManager";
import { fetchCourse } from "../lib/api";
import { formatDateRange } from "../lib/dates";

export function CourseDetail() {
  const { courseId } = useParams();
  const { data: user } = useCurrentUser();
  const course = useQuery({
    queryKey: ["courses", courseId],
    queryFn: () => fetchCourse(courseId ?? ""),
    enabled: Boolean(courseId),
  });

  if (!courseId) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-500">
        Course not found.
      </div>
    );
  }

  if (course.isPending) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-16 text-sm text-slate-500">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        Loading course
      </div>
    );
  }

  if (course.isError) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-12 text-center">
        <p className="text-sm text-red-700">
          {course.error instanceof Error ? course.error.message : "Could not load this course."}
        </p>
        <Link
          to="/courses"
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-navy-700 hover:text-navy-900"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to courses
        </Link>
      </div>
    );
  }

  const item = course.data;
  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Link to="/courses" className="font-medium text-navy-700 hover:text-navy-900">
          Courses
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-mono text-xs text-slate-600">{item.code}</span>
      </div>

      <section className="rounded-xl bg-navy-900 px-6 py-7 text-white sm:px-8">
        <p className="text-sm font-medium text-white/70">{item.term.name}</p>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-mono text-xs tracking-wide text-white/60">{item.code}</p>
            <h2 className="mt-1 max-w-3xl text-3xl font-semibold tracking-tight">{item.title}</h2>
          </div>
          <Link
            to="/courses"
            className="inline-flex items-center gap-2 self-start rounded-md border border-white/20 px-3 py-2 text-sm font-medium text-white hover:bg-white/10"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            All courses
          </Link>
        </div>
        {item.description ? (
          <p className="mt-4 max-w-3xl text-sm leading-6 text-white/80">{item.description}</p>
        ) : null}

        <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex items-start gap-2">
            <UserRound aria-hidden="true" className="mt-0.5 size-4 text-white/70" />
            <div>
              <dt className="text-white/60">Instructor</dt>
              <dd className="font-medium">{item.instructor.displayName}</dd>
              <dd className="text-xs text-white/60">{item.instructor.email}</dd>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <CalendarDays aria-hidden="true" className="mt-0.5 size-4 text-white/70" />
            <div>
              <dt className="text-white/60">Term dates</dt>
              <dd className="font-medium">
                {formatDateRange(item.term.startsAt, item.term.endsAt)}
              </dd>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Layers aria-hidden="true" className="mt-0.5 size-4 text-white/70" />
            <div>
              <dt className="text-white/60">Sections</dt>
              <dd className="font-medium">{item.sectionCount}</dd>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Users aria-hidden="true" className="mt-0.5 size-4 text-white/70" />
            <div>
              <dt className="text-white/60">Enrollments</dt>
              <dd className="font-medium">{item.enrollmentCount}</dd>
            </div>
          </div>
        </dl>
      </section>

      <CourseContentManager courseId={courseId} canManage={item.access.canManageCourse} />
      <CourseAssignmentsManager
        courseId={courseId}
        canManage={item.access.canManageCourse}
        isStudent={user?.systemRole === "STUDENT"}
      />
      {user?.systemRole === "STUDENT" ? <StudentGrades courseId={courseId} /> : null}
      {item.access.canManageCourse ? <CourseGradebook courseId={courseId} /> : null}

      {item.access.canManageCourse ? (
        <div className="space-y-6">
          <SectionManager courseId={courseId} />
          {item.access.canViewRoster ? (
            <EnrollmentManager courseId={courseId} readOnly={!item.access.canManageEnrollments} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
