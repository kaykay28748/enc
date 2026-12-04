import { useQuery } from "@tanstack/react-query";
import { BookOpenCheck, LoaderCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { fetchCourses } from "../lib/api";

export function Gradebook() {
  const { data: user } = useCurrentUser();
  const courses = useQuery({
    queryKey: ["courses", "gradebook-index"],
    queryFn: () => fetchCourses({ page: 1, pageSize: 50 }),
  });
  const items = (courses.data?.items ?? []).filter((c) => c.access.canManageCourse);
  const isStudent = user?.systemRole === "STUDENT";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-semibold text-2xl text-navy-900">Gradebook</h2>
        <p className="mt-1 text-slate-600">
          {isStudent
            ? "Your grades appear on each course page alongside assignments."
            : "Open a course to view the gradebook and export grades."}
        </p>
      </div>

      {isStudent ? (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-600">
          <p>Go to a course to see your assignment grades.</p>
          <Link
            to="/courses"
            className="mt-3 inline-flex rounded-md bg-navy-900 px-3 py-2 font-medium text-white hover:bg-navy-800"
          >
            Go to courses
          </Link>
        </div>
      ) : null}

      {!isStudent && courses.isPending ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white py-14 text-sm text-slate-500">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading courses
        </div>
      ) : null}
      {!isStudent && courses.isError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-sm text-red-700">
          {courses.error instanceof Error ? courses.error.message : "Could not load courses."}
        </div>
      ) : null}

      {!isStudent && items.length > 0 ? (
        <ul className="grid gap-3">
          {items.map((course) => (
            <li key={course.id}>
              <Link
                to={`/courses/${course.id}`}
                className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-4 hover:border-navy-200 hover:bg-slate-50"
              >
                <span className="grid size-9 place-items-center rounded-md bg-navy-50 text-navy-700">
                  <BookOpenCheck aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">
                    {course.code}: {course.title}
                  </p>
                  <p className="text-sm text-slate-500">{course.term.name} · View gradebook</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {!isStudent && courses.data && items.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
          No courses you can manage.
        </div>
      ) : null}
    </div>
  );
}
