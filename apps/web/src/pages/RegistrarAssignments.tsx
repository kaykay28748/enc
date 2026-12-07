import type { CourseAssignments } from "@enc/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  fetchCourseAssignments,
  fetchCourses,
  fetchEligibleInstructors,
  replaceModuleInstructors,
} from "../lib/api";

export function RegistrarAssignments() {
  const qc = useQueryClient();
  const courses = useQuery({
    queryKey: ["registrar", "courses", "assignment-selector"],
    queryFn: () => fetchCourses({ page: 1, pageSize: 100, isPromotional: true }),
  });
  const [courseId, setCourseId] = useState("");
  useEffect(() => {
    if (!courseId && courses.data?.items.length) setCourseId(courses.data.items[0].id);
  }, [courseId, courses.data]);
  const assignments = useQuery({
    queryKey: ["registrar", "assignments", courseId],
    queryFn: () => fetchCourseAssignments(courseId),
    enabled: Boolean(courseId),
  });
  const [editing, setEditing] = useState<CourseAssignments["modules"][number] | null>(null);
  const replace = useMutation({
    mutationFn: (ids: string[]) =>
      replaceModuleInstructors(courseId, editing!.id, { instructorIds: ids }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["registrar", "assignments"] });
      setEditing(null);
    },
  });

  if (courses.isLoading || (assignments.isLoading && courseId)) {
    return (
      <div
        role="status"
        className="panel-surface h-64 animate-pulse bg-slate-100"
        aria-label="Loading assignments"
      />
    );
  }
  if (courses.isError || assignments.isError) {
    return (
      <div
        role="alert"
        className="panel-surface border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
      >
        Unable to load assignments.{" "}
        <button
          type="button"
          onClick={() => {
            void courses.refetch();
            void assignments.refetch();
          }}
          className="underline"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-navy-600">Instructional staffing</p>
        <h2 className="text-2xl font-semibold">Instructor assignments</h2>
      </div>
      <div className="panel-surface p-4">
        <label className="block max-w-md text-sm font-medium">
          Promotional course
          <select
            value={courseId}
            onChange={(event) => setCourseId(event.target.value)}
            className="mt-1 min-h-10 w-full border border-navy-300 px-3"
          >
            <option value="">Select course</option>
            {courses.data?.items.map((course) => (
              <option key={course.id} value={course.id}>
                {course.code} · {course.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!courseId ? (
        <div className="panel-surface px-5 py-12 text-center text-sm text-navy-600">
          Select a course to manage assignments.
        </div>
      ) : assignments.data?.modules.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {assignments.data.modules.map((module) => (
            <section key={module.id} className="panel-surface p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase text-navy-500">
                    Subject {module.position + 1}
                  </p>
                  <h3 className="mt-1 font-semibold">{module.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(module)}
                  className="text-sm font-semibold underline"
                >
                  Manage
                </button>
              </div>
              <div className="mt-4 space-y-2">
                {module.instructors.length ? (
                  module.instructors.map((instructor) => (
                    <div
                      key={instructor.id}
                      className="flex items-center justify-between border border-navy-200 bg-navy-50 px-3 py-2"
                    >
                      <span className="text-sm">
                        {instructor.rank ? `${instructor.rank} ` : ""}
                        {instructor.displayName}
                      </span>
                      <span className="text-xs text-navy-600">
                        {instructor.serviceNumber ?? ""}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="border-l-4 border-amber-500 bg-amber-50 px-3 py-3 text-sm text-amber-900">
                    No instructor assigned
                  </div>
                )}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="panel-surface px-5 py-12 text-center">
          <p className="font-semibold">No subjects available</p>
          <p className="mt-2 text-sm text-navy-600">
            Add subjects to this course before assigning instructors.
          </p>
        </div>
      )}
      {editing && assignments.data ? (
        <InstructorModal
          module={editing}
          pending={replace.isPending}
          error={
            replace.isError
              ? replace.error instanceof Error
                ? replace.error.message
                : "Assignment failed."
              : ""
          }
          onClose={() => setEditing(null)}
          onSave={(ids) => replace.mutate(ids)}
        />
      ) : null}
    </div>
  );
}

function InstructorModal({
  module,
  pending,
  error,
  onClose,
  onSave,
}: {
  module: CourseAssignments["modules"][number];
  pending: boolean;
  error: string;
  onClose(): void;
  onSave(ids: string[]): void;
}) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<string[]>(module.instructors.map((i) => i.id));
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const instructors = useQuery({
    queryKey: ["registrar", "instructors", debounced],
    queryFn: () => fetchEligibleInstructors(debounced),
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Assign instructors to ${module.title}`}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto bg-white"
      >
        <div className="flex justify-between border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">{module.title}</h3>
          <button type="button" aria-label="Close" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <label className="relative block">
            <span className="sr-only">Search instructors</span>
            <Search className="absolute left-3 top-3 size-4 text-navy-500" />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search instructors"
              className="min-h-10 w-full border border-navy-300 pl-9 pr-3"
            />
          </label>
          <div className="max-h-64 overflow-y-auto border border-navy-200">
            {instructors.isLoading ? (
              <p className="p-3 text-sm">Loading...</p>
            ) : instructors.data?.items.length ? (
              instructors.data.items.map((instructor) => {
                const workload = instructor.activeModuleCount;
                return (
                  <label
                    key={instructor.id}
                    className="flex cursor-pointer items-center gap-3 border-b border-navy-100 px-3 py-3"
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(instructor.id)}
                      onChange={(event) =>
                        setSelected((value) =>
                          event.target.checked
                            ? [...value, instructor.id]
                            : value.filter((id) => id !== instructor.id),
                        )
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <b className="block text-sm">
                        {instructor.rank ? `${instructor.rank} ` : ""}
                        {instructor.displayName}
                      </b>
                      <small className="text-navy-600">
                        {instructor.serviceNumber ?? "No service number"} · {workload} active
                        subjects
                      </small>
                    </span>
                    {workload >= 4 ? (
                      <span className="border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">
                        High workload
                      </span>
                    ) : null}
                  </label>
                );
              })
            ) : (
              <p className="p-3 text-sm text-navy-600">No instructors found.</p>
            )}
          </div>
          {error ? (
            <div
              role="alert"
              className="border-l-4 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {error}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onSave([])}
              className="min-h-10 border border-red-300 px-4 text-sm font-semibold text-red-700"
            >
              Unassign all
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 border border-navy-300 px-4"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => onSave(selected)}
              className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {pending ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
