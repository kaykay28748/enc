import { useQuery } from "@tanstack/react-query";
import { BookOpenCheck, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useCurrentUser } from "../auth/auth-hooks";
import { CourseGradebook } from "../components/assignments/CourseGradebook";
import { StudentGrades } from "../components/assignments/StudentGrades";
import { fetchCourses } from "../lib/api";

export function Gradebook() {
  const { data: user } = useCurrentUser();
  const courses = useQuery({
    queryKey: ["courses", "gradebook-index"],
    queryFn: () => fetchCourses({ page: 1, pageSize: 50 }),
  });
  const isStudent = user?.systemRole === "STUDENT";
  const items = (courses.data?.items ?? []).filter((c) =>
    isStudent ? true : c.access.canManageCourse,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((c) => c.id === selectedId) ?? items[0] ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-semibold text-2xl text-navy-900">Gradebook</h2>
        <p className="mt-1 text-slate-600">
          {isStudent
            ? "Your grades for each course, including scores and instructor feedback."
            : "Select a course to view grades and export the gradebook."}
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

      {isStudent && items.length > 0 ? (
        <div className="space-y-6">
          {items.map((course) => (
            <div key={course.id} className="space-y-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {course.code}
                </p>
                <h3 className="font-semibold text-navy-900">{course.title}</h3>
              </div>
              <StudentGrades courseId={course.id} />
            </div>
          ))}
        </div>
      ) : null}

      {!isStudent && items.length > 0 && selected ? (
        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="rounded-lg border border-slate-200 bg-white p-2">
            <p className="px-3 py-2 text-xs font-medium uppercase tracking-wide text-slate-500">
              Courses
            </p>
            <ul className="space-y-1">
              {items.map((course) => {
                const active = course.id === selected.id;
                return (
                  <li key={course.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(course.id)}
                      className={[
                        "flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm",
                        active ? "bg-navy-50 text-navy-900" : "text-slate-700 hover:bg-slate-50",
                      ].join(" ")}
                    >
                      <BookOpenCheck aria-hidden="true" className="size-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{course.code}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {course.title}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          <div className="space-y-4 min-w-0">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {selected.code}
              </p>
              <h3 className="text-xl font-semibold text-navy-900">{selected.title}</h3>
            </div>
            <CourseGradebook courseId={selected.id} />
          </div>
        </div>
      ) : null}

      {courses.data && items.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {isStudent ? "No courses available yet." : "No courses you can manage."}
        </div>
      ) : null}
    </div>
  );
}
