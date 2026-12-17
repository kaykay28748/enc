import type {
  BulkEnrollmentCreateInput,
  BulkEnrollmentResult,
  Course,
  CourseRole,
  Enrollment,
  EnrollmentStatus,
} from "@enc/contracts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search, UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  bulkCreateEnrollments,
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
        className="panel-surface h-64 skeleton bg-navy-100"
        aria-label="Loading enrollments"
      />
    );
  }
  if (courses.isError) {
    return (
      <div
        role="alert"
        className="notice notice-danger"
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
        className="notice notice-danger"
      >
        Unable to load roster.{" "}
        <button type="button" onClick={() => void roster.refetch()} className="underline">
          Retry
        </button>
      </div>
    );
  }

  const data = roster.data;
  const selectedCourse = courses.data?.items.find((course) => course.id === courseId);
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          
          <h2 className="page-title">Candidate enrollments</h2>
        </div>
        {courseId ? (
          <button
            type="button"
            onClick={() => setAdd(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-navy-900 px-4 text-sm font-semibold text-white"
          >
            <UserPlus className="size-4" />
            Add candidates
          </button>
        ) : null}
      </div>
      {notice ? (
        <div
          role="status"
          className="notice notice-success"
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
                {course.code}, {course.title}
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
            <thead className="bg-navy-50 text-xs text-navy-600">
              <tr>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-4 py-3">Section</th>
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
                    <p className="text-xs text-navy-600">
                      {[row.user.rank, row.user.serviceNumber].filter(Boolean).join(" · ")}
                      {row.user.email ? ` · ${row.user.email}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-4">{row.section?.name ?? "—"}</td>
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
          course={selectedCourse}
          onClose={() => setAdd(false)}
          onSaved={async (result) => {
            await qc.invalidateQueries({ queryKey: ["registrar", "roster"] });
            await qc.invalidateQueries({ queryKey: ["courses"] });
            setAdd(false);
            setNotice(
              `${result.created} candidate${result.created === 1 ? "" : "s"} added.` +
                (result.skipped ? ` ${result.skipped} already enrolled.` : ""),
            );
          }}
        />
      ) : null}
    </div>
  );
}

function AddCandidatesModal({
  course,
  onClose,
  onSaved,
}: {
  course: Course | undefined;
  onClose(): void;
  onSaved(result: BulkEnrollmentResult): Promise<void> | void;
}) {
  const courseId = course?.id ?? "";
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [defaultSectionId, setDefaultSectionId] = useState("");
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
    mutationFn: (input: BulkEnrollmentCreateInput) => bulkCreateEnrollments(courseId, input),
    onSuccess: onSaved,
  });
  const selectedCount = Object.keys(selected).length;

  function toggleCandidate(userId: string, checked: boolean) {
    setSelected((current) => {
      if (!checked) {
        const next = { ...current };
        delete next[userId];
        return next;
      }
      return { ...current, [userId]: defaultSectionId };
    });
  }

  function submit() {
    enroll.mutate({
      items: Object.entries(selected).map(([userId, sectionId]) => ({
        userId,
        role: "STUDENT",
        sectionId: sectionId || null,
      })),
    });
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add candidates"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto bg-white"
      >
        <div className="flex justify-between border-b border-navy-200 px-5 py-4">
          <div>
            <h3 className="font-semibold">Add candidates</h3>
            <p className="mt-1 text-xs text-navy-600">
              {course ? `${course.code} · ${course.title}` : "Select a course first."}
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
        <div className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
            <label className="block text-sm font-medium">
              Search candidates
              <input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Name, service number, rank, or email"
                className="mt-1 min-h-10 w-full border border-navy-300 px-3"
              />
            </label>
            <label className="block text-sm font-medium">
              Section for new selection
              <select
                value={defaultSectionId}
                onChange={(event) => setDefaultSectionId(event.target.value)}
                className="mt-1 min-h-10 w-full border border-navy-300 px-3"
              >
                <option value="">No section</option>
                {course?.sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.name}
                    {section.capacity ? ` (${section.enrollmentCount}/${section.capacity})` : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="max-h-72 overflow-y-auto border border-navy-200">
            {candidates.isLoading ? (
              <p className="p-3 text-sm">Loading...</p>
            ) : candidates.data?.items.length ? (
              candidates.data.items.map((candidate) => {
                const isSelected = selected[candidate.id] !== undefined;
                return (
                  <div
                    key={candidate.id}
                    className="flex flex-wrap items-center gap-3 border-b border-navy-100 px-3 py-3"
                  >
                    <input
                      id={`candidate-${candidate.id}`}
                      type="checkbox"
                      checked={isSelected}
                      onChange={(event) => toggleCandidate(candidate.id, event.target.checked)}
                    />
                    <label htmlFor={`candidate-${candidate.id}`} className="min-w-0 flex-1 cursor-pointer">
                      <span className="block font-semibold">{candidate.displayName}</span>
                      <span className="block text-xs text-navy-600">
                        {[candidate.rank, candidate.serviceNumber].filter(Boolean).join(" · ")}
                        {candidate.email ? ` · ${candidate.email}` : ""}
                      </span>
                    </label>
                    {isSelected && course?.sections.length ? (
                      <select
                        aria-label={`Section for ${candidate.displayName}`}
                        value={selected[candidate.id]}
                        onChange={(event) =>
                          setSelected((current) => ({
                            ...current,
                            [candidate.id]: event.target.value,
                          }))
                        }
                        className="min-h-9 border border-navy-300 px-2 text-sm"
                      >
                        <option value="">No section</option>
                        {course.sections.map((section) => (
                          <option key={section.id} value={section.id}>
                            {section.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                );
              })
            ) : (
              <p className="p-3 text-sm text-navy-600">No eligible candidates.</p>
            )}
          </div>
          {enroll.isError ? (
            <div role="alert" className="notice notice-danger">
              {enroll.error instanceof Error ? enroll.error.message : "Enrollment failed."}
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-navy-600">{selectedCount} selected</p>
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
                disabled={enroll.isPending || !selectedCount}
                onClick={submit}
                className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {enroll.isPending ? "Adding..." : "Add selected"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
