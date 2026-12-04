import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, LoaderCircle } from "lucide-react";
import { useState } from "react";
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
      <div>
        <p className="flex items-center gap-2 text-sm font-medium text-navy-700">
          <ClipboardCheck aria-hidden="true" className="size-4" />
          Assessments
        </p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">Tests &amp; quizzes</h2>
        <p className="mt-1 text-sm text-slate-500">
          Select a course to create assessments, take quizzes, or review attempts.
        </p>
      </div>

      {courses.isPending ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-12 text-sm text-slate-500">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading your courses
        </div>
      ) : null}
      {courses.isError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-sm text-red-700"
        >
          {courses.error instanceof Error ? courses.error.message : "Could not load your courses."}
        </div>
      ) : null}
      {courses.isSuccess && items.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
          You do not have access to any courses yet.
        </div>
      ) : null}

      {selectedCourse ? (
        <>
          <label className="block max-w-xl space-y-1 text-sm">
            <span className="font-medium text-slate-700">Course</span>
            <select
              value={selectedCourse.id}
              onChange={(event) => setSelectedCourseId(event.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2"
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
