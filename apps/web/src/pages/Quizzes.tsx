import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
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
          <h2 className="page-title">Quizzes</h2>
          <p className="page-lede mt-2">Select a course to take an assessment, review attempts, or manage question banks.</p>
        </div>
        {selectedCourse ? (
          <Link
            to={`/courses/${selectedCourse.id}`}
            className="btn btn-secondary shrink-0"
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
          className="notice notice-danger"
        >
          <p>
            {courses.error instanceof Error
              ? courses.error.message
              : "Could not load your courses."}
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
              className="field-control w-full"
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
            canManage={
              selectedCourse.access.canManageCourse ||
              selectedCourse.access.canOverseeAssessments
            }
            isStudent={user?.systemRole === "STUDENT"}
          />
        </>
      ) : null}
    </div>
  );
}
