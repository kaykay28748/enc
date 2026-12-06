import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { CourseAssessmentsManager } from "../components/assessments/CourseAssessmentsManager";
import { fetchCourses } from "../lib/api";

export function Quizzes() {
  const { data: user } = useCurrentUser();
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const courses = useQuery({
    queryKey: ["courses", "quizzes", user?.id],
    queryFn: () => fetchCourses({ page: 1, pageSize: 100 }),
  });
  const items = courses.data?.items ?? [];
  const selectedCourse = items.find((course) => course.id === selectedCourseId) ?? items[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-navy-700">
            <ClipboardCheck aria-hidden="true" className="size-4" />
            Assessments
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">
            Tests &amp; quizzes
          </h2>
          <p className="mt-1 max-w-[70ch] text-sm leading-6 text-navy-600">
            Select a course to take an assessment, review attempts, or manage question banks.
          </p>
        </div>
        {selectedCourse ? (
          <Link
            to={`/courses/${selectedCourse.id}`}
            className="inline-flex items-center gap-2 rounded-md border border-navy-300 bg-white px-3 py-2 text-sm font-medium text-navy-800 hover:bg-navy-50"
          >
            Open course workspace
          </Link>
        ) : null}
      </div>

      {courses.isPending ? (
        <div className="panel-surface flex items-center justify-center gap-2 px-4 py-12 text-sm text-navy-600">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading your courses
        </div>
      ) : null}
      {courses.isError ? (
        <div
          role="alert"
          className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-4 py-5 text-sm text-[#991b1b]"
        >
          <p>
            {courses.error instanceof Error ? courses.error.message : "Could not load your courses."}
          </p>
          <button
            type="button"
            onClick={() => void courses.refetch()}
            className="mt-2 font-medium underline"
          >
            Try again
          </button>
        </div>
      ) : null}
      {courses.isSuccess && items.length === 0 ? (
        <div className="panel-surface px-4 py-10 text-center text-sm text-navy-600">
          <p className="font-medium text-navy-900">No courses available</p>
          <p className="mt-1">Assessments will appear here once you have course access.</p>
        </div>
      ) : null}

      {selectedCourse ? (
        <>
          <label className="block max-w-xl space-y-1.5 text-sm">
            <span className="font-medium text-navy-800">Course</span>
            <select
              value={selectedCourse.id}
              onChange={(event) => setSelectedCourseId(event.target.value)}
              className="w-full rounded-md border border-navy-300 bg-white px-3 py-2.5 text-navy-900 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
            >
              {items.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} — {course.title}
                </option>
              ))}
            </select>
          </label>
          <CourseAssessmentsManager
            courseId={selectedCourse.id}
            canManage={selectedCourse.access.canManageCourse}
            isStudent={user?.systemRole === "STUDENT"}
          />
        </>
      ) : null}
    </div>
  );
}
