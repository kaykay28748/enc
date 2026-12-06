import { useQuery } from "@tanstack/react-query";
import { ClipboardList, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { CourseAssignmentsManager } from "../components/assignments/CourseAssignmentsManager";
import { fetchCourses } from "../lib/api";

export function Assignments() {
  const { data: user } = useCurrentUser();
  const courses = useQuery({
    queryKey: ["courses", "assignments-index", user?.id],
    queryFn: () => fetchCourses({ page: 1, pageSize: 50 }),
  });
  const items = courses.data?.items ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((c) => c.id === selectedId) ?? items[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-navy-700">Course work</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-navy-900">Assignments</h2>
          <p className="mt-1 max-w-[70ch] text-sm leading-6 text-navy-600">
            Select a course to review instructions, submit work, or grade submissions.
          </p>
        </div>
        {selected ? (
          <Link
            to={`/courses/${selected.id}`}
            className="inline-flex items-center gap-2 rounded-md border border-navy-300 bg-white px-3 py-2 text-sm font-medium text-navy-800 hover:bg-navy-50"
          >
            Open course workspace
          </Link>
        ) : null}
      </div>

      {courses.isPending ? (
        <div className="panel-surface flex items-center justify-center gap-2 py-14 text-sm text-navy-600">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading courses
        </div>
      ) : null}
      {courses.isError ? (
        <div className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-4 py-5 text-sm text-[#991b1b]">
          <p>{courses.error instanceof Error ? courses.error.message : "Could not load courses."}</p>
          <button
            type="button"
            onClick={() => void courses.refetch()}
            className="mt-2 font-medium underline"
          >
            Try again
          </button>
        </div>
      ) : null}

      {items.length > 0 && selected ? (
        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="panel-surface p-2">
            <p className="px-3 py-2 text-xs font-semibold tracking-wide text-navy-500 uppercase">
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
                        "flex min-h-[44px] w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors",
                        active
                          ? "bg-navy-100 text-navy-900"
                          : "text-navy-700 hover:bg-navy-50 hover:text-navy-900",
                      ].join(" ")}
                      aria-current={active ? "true" : undefined}
                    >
                      <ClipboardList aria-hidden="true" className="size-4 shrink-0 text-navy-500" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium tabular-nums">{course.code}</span>
                        <span className="block truncate text-xs text-navy-500">{course.title}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          <div className="min-w-0 space-y-4">
            <div>
              <p className="text-xs font-semibold tracking-wide text-navy-500 uppercase tabular-nums">
                {selected.code}
              </p>
              <h3 className="text-xl font-semibold tracking-tight text-navy-900">{selected.title}</h3>
            </div>
            <CourseAssignmentsManager
              courseId={selected.id}
              canManage={selected.access.canManageCourse}
              isStudent={user?.systemRole === "STUDENT"}
            />
          </div>
        </div>
      ) : null}

      {courses.data && items.length === 0 ? (
        <div className="panel-surface px-4 py-10 text-center text-sm text-navy-600">
          <p className="font-medium text-navy-900">No courses available</p>
          <p className="mt-1">Assignments will appear here once you have course access.</p>
        </div>
      ) : null}
    </div>
  );
}
