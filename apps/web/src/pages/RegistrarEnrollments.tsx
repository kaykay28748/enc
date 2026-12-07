import type { CourseRole, Enrollment, EnrollmentStatus } from "@enc/contracts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search, UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  createEnrollment,
  fetchCourses,
  fetchEnrollmentCandidates,
  fetchEnrollments,
  updateEnrollment,
} from "../lib/api";

export function RegistrarEnrollments() {
  const qc = useQueryClient();
  const courses = useQuery({
    queryKey: ["registrar", "courses", "enrollment-selector"],
    queryFn: () => fetchCourses({ page: 1, pageSize: 100, isPromotional: true }),
  });
  const [courseId, setCourseId] = useState("");
  useEffect(() => {
    if (!courseId && courses.data?.items.length) setCourseId(courses.data.items[0].id);
  }, [courseId, courses.data]);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState<EnrollmentStatus | "">("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const roster = useQuery({
    queryKey: ["registrar", "roster", courseId, debounced, status, page],
    queryFn: () =>
      fetchEnrollments(courseId, {
        q: debounced || undefined,
        status: status || undefined,
        page,
        pageSize: 25,
      }),
    enabled: Boolean(courseId),
    placeholderData: keepPreviousData,
  });
  const [add, setAdd] = useState(false);
  const [notice, setNotice] = useState("");

  const toggle = useMutation({
    mutationFn: (row: Enrollment) =>
      updateEnrollment(courseId, row.id, {
        sectionId: row.sectionId,
        role: row.role as CourseRole,
        status: row.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["registrar", "roster"] });
      setNotice("Enrollment updated.");
    },
  });

  if (courses.isLoading || (roster.isLoading && courseId)) {
    return (
      <div
        role="status"
        className="panel-surface h-64 animate-pulse bg-slate-100"
        aria-label="Loading enrollments"
      />
    );
  }
  if (courses.isError) {
    return (
      <div
        role="alert"
        className="panel-surface border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
      >
        Unable to load courses.{" "}
        <button type="button" onClick={() => void courses.refetch()} className="underline">
          Retry
        </button>
      </div>
    );
  }
  if (roster.isError) {
    return (
      <div
        role="alert"
        className="panel-surface border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
      >
        Unable to load roster.{" "}
        <button type="button" onClick={() => void roster.refetch()} className="underline">
          Retry
        </button>
      </div>
    );
  }

  const data = roster.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-navy-600">Course roster</p>
          <h2 className="text-2xl font-semibold">Candidate enrollments</h2>
        </div>
        {courseId ? (
          <button
            type="button"
            onClick={() => setAdd(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-md bg-navy-900 px-4 text-sm font-semibold text-white"
          >
            <UserPlus className="size-4" />
            Add candidates
          </button>
        ) : null}
      </div>
      {notice ? (
        <div
          role="status"
          className="border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm"
        >
          {notice}
        </div>
      ) : null}
      <div className="panel-surface grid gap-3 p-4 md:grid-cols-[280px_1fr_180px_auto]">
        <label className="text-sm font-medium">
          Promotional course
          <select
            value={courseId}
            onChange={(event) => {
              setCourseId(event.target.value);
              setPage(1);
            }}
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
        <label className="relative text-sm font-medium">
          Search
          <span className="sr-only"> candidates</span>
          <Search aria-hidden="true" className="absolute left-3 top-7 size-4 text-navy-500" />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Name or email"
            className="mt-1 min-h-10 w-full border border-navy-300 pl-9 pr-3"
          />
        </label>
        <label className="text-sm font-medium">
          Status
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as EnrollmentStatus | "");
              setPage(1);
            }}
            className="mt-1 min-h-10 w-full border border-navy-300 px-3"
          >
            <option value="">All</option>
            {["ACTIVE", "INACTIVE"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setSearch("");
            setStatus("");
          }}
          className="mt-auto min-h-10 border border-navy-300 px-3 text-sm font-semibold"
        >
          Reset
        </button>
      </div>
      {!courseId ? (
        <div className="panel-surface px-5 py-12 text-center text-sm text-navy-600">
          Select a course to view candidates.
        </div>
      ) : data?.items.length ? (
        <div className="panel-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-navy-50 text-xs uppercase text-navy-600">
              <tr>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-100">
              {data.items.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-4">
                    <p className="font-semibold">{row.user.displayName}</p>
                    <p className="text-xs text-navy-600">{row.user.email}</p>
                  </td>
                  <td className="px-4 py-4">{row.role}</td>
                  <td className="px-4 py-4">
                    <span className="border border-navy-200 px-2 py-1 text-xs font-semibold">
                      {row.status}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <button
                      type="button"
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate(row)}
                      className="text-xs font-semibold underline disabled:opacity-50"
                    >
                      {row.status === "ACTIVE" ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="panel-surface px-5 py-12 text-center">
          <p className="font-semibold">No candidates found</p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatus("");
            }}
            className="mt-3 text-sm font-semibold underline"
          >
            Reset filters
          </button>
        </div>
      )}
      {data ? (
        <div className="flex items-center justify-between">
          <span className="text-xs text-navy-600">{data.total} candidates</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || roster.isFetching}
              onClick={() => setPage((value) => value - 1)}
              aria-label="Previous page"
              className="min-h-9 border border-navy-300 px-3"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="grid min-h-9 place-items-center px-2 text-xs">
              {page}/{totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || roster.isFetching}
              onClick={() => setPage((value) => value + 1)}
              aria-label="Next page"
              className="min-h-9 border border-navy-300 px-3"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
      {add && courseId ? (
        <AddCandidatesModal
          courseId={courseId}
          onClose={() => setAdd(false)}
          onSaved={async () => {
            await qc.invalidateQueries({ queryKey: ["registrar", "roster"] });
            setAdd(false);
            setNotice("Candidates added.");
          }}
        />
      ) : null}
    </div>
  );
}

function AddCandidatesModal({
  courseId,
  onClose,
  onSaved,
}: {
  courseId: string;
  onClose(): void;
  onSaved(): Promise<void> | void;
}) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const candidates = useQuery({
    queryKey: ["registrar", "eligible-candidates", courseId, debounced],
    queryFn: () => fetchEnrollmentCandidates(courseId, debounced),
    enabled: Boolean(courseId),
  });
  const enroll = useMutation({
    mutationFn: () =>
      Promise.all(
        selected.map((userId) => createEnrollment(courseId, { userId, role: "STUDENT" })),
      ),
    onSuccess: onSaved,
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add candidates"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto bg-white"
      >
        <div className="flex justify-between border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Add candidates</h3>
          <button type="button" aria-label="Close" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <label className="block text-sm font-medium">
            Search candidates
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              className="mt-1 min-h-10 w-full border border-navy-300 px-3"
            />
          </label>
          <div className="max-h-64 overflow-y-auto border border-navy-200">
            {candidates.isLoading ? (
              <p className="p-3 text-sm">Loading...</p>
            ) : candidates.data?.items.length ? (
              candidates.data.items.map((candidate) => (
                <label
                  key={candidate.id}
                  className="flex cursor-pointer items-center gap-3 border-b border-navy-100 px-3 py-3"
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(candidate.id)}
                    onChange={(event) =>
                      setSelected((value) =>
                        event.target.checked
                          ? [...value, candidate.id]
                          : value.filter((id) => id !== candidate.id),
                      )
                    }
                  />
                  <span>
                    <b>{candidate.displayName}</b>
                    <small className="block text-navy-600">{candidate.email}</small>
                  </span>
                </label>
              ))
            ) : (
              <p className="p-3 text-sm text-navy-600">No eligible candidates.</p>
            )}
          </div>
          {enroll.isError ? (
            <div
              role="alert"
              className="border-l-4 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {enroll.error instanceof Error ? enroll.error.message : "Enrollment failed."}
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-navy-600">{selected.length} selected</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 border border-navy-300 px-4"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={enroll.isPending || !selected.length}
                onClick={() => enroll.mutate()}
                className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {enroll.isPending ? "Adding..." : "Add"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
