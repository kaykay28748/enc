import { useQuery } from "@tanstack/react-query";
import { ClipboardList, LoaderCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { fetchCourses } from "../lib/api";

export function Assignments() {
  const courses = useQuery({
    queryKey: ["courses", "assignments-index"],
    queryFn: () => fetchCourses({ page: 1, pageSize: 50 }),
  });
  const items = courses.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-semibold text-2xl text-navy-900">Assignments</h2>
        <p className="mt-1 text-slate-600">
          Open a course to view assignments, submit work, or grade submissions.
        </p>
      </div>

      {courses.isPending ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white py-14 text-sm text-slate-500">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading courses
        </div>
      ) : null}
      {courses.isError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-sm text-red-700">
          {courses.error instanceof Error ? courses.error.message : "Could not load courses."}
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="grid gap-3">
          {items.map((course) => (
            <li key={course.id}>
              <Link
                to={`/courses/${course.id}`}
                className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-4 hover:border-navy-200 hover:bg-slate-50"
              >
                <span className="grid size-9 place-items-center rounded-md bg-navy-50 text-navy-700">
                  <ClipboardList aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">
                    {course.code}: {course.title}
                  </p>
                  <p className="text-sm text-slate-500">
                    {course.term.name} ·{" "}
                    {course.access.canManageCourse
                      ? "Manage assignments"
                      : "View & submit assignments"}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {courses.data && items.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
          No courses available.
        </div>
      ) : null}
    </div>
  );
}
