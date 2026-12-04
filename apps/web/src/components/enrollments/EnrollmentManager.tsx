import type {
  CourseRole,
  CreateEnrollmentInput,
  Enrollment,
  EnrollmentCandidate,
  EnrollmentStatus,
  UpdateEnrollmentInput,
} from "@enc/contracts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, LoaderCircle, Search, UserPlus, Users, X } from "lucide-react";
import { useDeferredValue, useId, useState } from "react";
import {
  createEnrollment,
  fetchEnrollmentCandidates,
  fetchEnrollments,
  fetchSections,
  updateEnrollment,
} from "../../lib/api";
import {
  courseRoleLabels,
  courseRoles,
  enrollmentStatuses,
  enrollmentStatusLabels,
  roleLabels,
} from "../../lib/roles";

const pageSize = 20;

interface EnrollmentManagerProps {
  courseId: string;
  readOnly?: boolean;
}

export function EnrollmentManager({ courseId, readOnly = false }: EnrollmentManagerProps) {
  const queryClient = useQueryClient();
  const candidateSearchId = useId();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<EnrollmentStatus | "">("");
  const [roleFilter, setRoleFilter] = useState<CourseRole | "">("");
  const [page, setPage] = useState(1);
  const [showAdd, setShowAdd] = useState(false);
  const [candidateSearch, setCandidateSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState<EnrollmentCandidate | null>(null);
  const [newRole, setNewRole] = useState<CourseRole>("STUDENT");
  const [newSectionId, setNewSectionId] = useState("");
  const deferredSearch = useDeferredValue(search);
  const deferredCandidateSearch = useDeferredValue(candidateSearch);

  const sections = useQuery({
    queryKey: ["sections", courseId],
    queryFn: () => fetchSections(courseId),
    staleTime: 60_000,
  });

  const enrollments = useQuery({
    queryKey: ["enrollments", courseId, deferredSearch, statusFilter, roleFilter, page],
    queryFn: () =>
      fetchEnrollments(courseId, {
        q: deferredSearch.trim() || undefined,
        status: statusFilter || undefined,
        role: roleFilter || undefined,
        page,
        pageSize,
      }),
    placeholderData: keepPreviousData,
  });

  const candidates = useQuery({
    queryKey: ["enrollment-candidates", courseId, deferredCandidateSearch],
    queryFn: () => fetchEnrollmentCandidates(courseId, deferredCandidateSearch),
    enabled: showAdd,
  });

  async function refreshEnrollments() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["enrollments"] }),
      queryClient.invalidateQueries({ queryKey: ["courses"] }),
      queryClient.invalidateQueries({ queryKey: ["sections", courseId] }),
      queryClient.invalidateQueries({ queryKey: ["enrollment-candidates", courseId] }),
    ]);
  }

  const createMutation = useMutation({
    mutationFn: (input: CreateEnrollmentInput) => createEnrollment(courseId, input),
    onSuccess: async () => {
      setShowAdd(false);
      setCandidateSearch("");
      setSelectedUser(null);
      setNewRole("STUDENT");
      setNewSectionId("");
      await refreshEnrollments();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ enrollmentId, input }: { enrollmentId: string; input: UpdateEnrollmentInput }) =>
      updateEnrollment(courseId, enrollmentId, input),
    onSuccess: async () => {
      await refreshEnrollments();
    },
  });

  const sectionsList = sections.data?.items ?? [];
  const items = enrollments.data?.items ?? [];
  const total = enrollments.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, total);
  const candidateItems = candidates.data?.items ?? [];
  const actionError =
    createMutation.error instanceof Error
      ? createMutation.error.message
      : updateMutation.error instanceof Error
        ? updateMutation.error.message
        : null;
  const updatePendingId = updateMutation.isPending
    ? updateMutation.variables?.enrollmentId
    : undefined;

  function openAddForm() {
    createMutation.reset();
    setSelectedUser(null);
    setCandidateSearch("");
    setNewRole("STUDENT");
    setNewSectionId("");
    setShowAdd(true);
  }

  function closeAddForm() {
    createMutation.reset();
    setShowAdd(false);
    setCandidateSearch("");
    setSelectedUser(null);
    setNewRole("STUDENT");
    setNewSectionId("");
  }

  function chooseCandidate(candidate: EnrollmentCandidate) {
    setSelectedUser(candidate);
    setNewRole("STUDENT");
  }

  function submitEnrollment() {
    if (!selectedUser) {
      return;
    }

    createMutation.mutate({
      userId: selectedUser.id,
      role: newRole,
      sectionId: newSectionId || null,
    });
  }

  function updateRow(enrollment: Enrollment, changes: Partial<UpdateEnrollmentInput>) {
    updateMutation.reset();
    updateMutation.mutate({
      enrollmentId: enrollment.id,
      input: {
        sectionId: changes.sectionId !== undefined ? changes.sectionId : enrollment.sectionId,
        role: changes.role ?? enrollment.role,
        status: changes.status ?? enrollment.status,
      },
    });
  }

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center">
        <div className="flex-1">
          <h3 className="font-semibold">Course roster</h3>
          <p className="text-sm text-slate-500">
            {readOnly
              ? "View enrolled students and co-instructors for this course."
              : "Enroll users, assign sections, and control course access."}
          </p>
        </div>
        {!readOnly ? (
          <button
            type="button"
            onClick={showAdd ? closeAddForm : openAddForm}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800"
          >
            {showAdd ? (
              <X aria-hidden="true" className="size-4" />
            ) : (
              <UserPlus aria-hidden="true" className="size-4" />
            )}
            {showAdd ? "Close" : "Enroll user"}
          </button>
        ) : null}
      </div>

      {showAdd ? (
        <div className="space-y-4 border-b border-slate-200 bg-slate-50 px-4 py-4">
          {selectedUser ? (
            <div className="flex flex-col gap-3 rounded-md border border-navy-200 bg-navy-50 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-navy-950">{selectedUser.displayName}</p>
                <p className="text-xs text-navy-800">
                  {selectedUser.email} · {roleLabels[selectedUser.systemRole]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="text-sm font-medium text-navy-800 underline"
              >
                Change user
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <label htmlFor={candidateSearchId} className="text-sm font-medium text-slate-700">
                Find an active user
              </label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
                />
                <input
                  id={candidateSearchId}
                  type="search"
                  value={candidateSearch}
                  onChange={(event) => setCandidateSearch(event.target.value)}
                  placeholder="Search by name or email"
                  className="w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                />
              </div>

              {candidates.isPending ? (
                <div className="flex items-center gap-2 py-3 text-sm text-slate-500">
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  Searching users
                </div>
              ) : null}

              {candidates.isError ? (
                <p className="py-2 text-sm text-red-700">
                  {candidates.error instanceof Error
                    ? candidates.error.message
                    : "Could not search users."}
                </p>
              ) : null}

              {candidates.isSuccess && candidateItems.length === 0 ? (
                <p className="py-2 text-sm text-slate-500">
                  No active, unenrolled users match this search.
                </p>
              ) : null}

              {candidateItems.length > 0 ? (
                <ul className="max-h-56 divide-y divide-slate-200 overflow-y-auto rounded-md border border-slate-200 bg-white">
                  {candidateItems.map((candidate) => (
                    <li key={candidate.id}>
                      <button
                        type="button"
                        onClick={() => chooseCandidate(candidate)}
                        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50"
                      >
                        <span>
                          <span className="block font-medium text-slate-900">
                            {candidate.displayName}
                          </span>
                          <span className="block text-xs text-slate-500">{candidate.email}</span>
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                          {roleLabels[candidate.systemRole]}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}

          {selectedUser ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="font-medium text-slate-700">Course role</span>
                <select
                  value={newRole}
                  onChange={(event) => setNewRole(event.target.value as CourseRole)}
                  disabled={selectedUser.systemRole === "STUDENT"}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100 disabled:bg-slate-100"
                >
                  {courseRoles
                    .filter(
                      (role) => role !== "INSTRUCTOR" || selectedUser.systemRole !== "STUDENT",
                    )
                    .map((role) => (
                      <option key={role} value={role}>
                        {courseRoleLabels[role]}
                      </option>
                    ))}
                </select>
              </label>

              <label className="space-y-1 text-sm">
                <span className="font-medium text-slate-700">Section</span>
                <select
                  value={newSectionId}
                  onChange={(event) => setNewSectionId(event.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                >
                  <option value="">No section</option>
                  {sectionsList.map((section) => (
                    <option key={section.id} value={section.id}>
                      {section.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {actionError ? <p className="text-sm text-red-700">{actionError}</p> : null}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!selectedUser || createMutation.isPending}
              onClick={submitEnrollment}
              className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {createMutation.isPending ? (
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <UserPlus aria-hidden="true" className="size-4" />
              )}
              Enroll user
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            aria-label="Search roster"
            placeholder="Search enrolled users"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            className="w-full rounded-md border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          />
        </div>
        <select
          aria-label="Filter by enrollment status"
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value as EnrollmentStatus | "");
            setPage(1);
          }}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
        >
          <option value="">All statuses</option>
          {enrollmentStatuses.map((status) => (
            <option key={status} value={status}>
              {enrollmentStatusLabels[status]}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by course role"
          value={roleFilter}
          onChange={(event) => {
            setRoleFilter(event.target.value as CourseRole | "");
            setPage(1);
          }}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
        >
          <option value="">All roles</option>
          {courseRoles.map((role) => (
            <option key={role} value={role}>
              {courseRoleLabels[role]}
            </option>
          ))}
        </select>
      </div>

      {updateMutation.error instanceof Error ? (
        <p className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {updateMutation.error.message}
        </p>
      ) : null}

      {enrollments.isError ? (
        <div className="px-4 py-10 text-center text-sm text-red-700">
          <p>
            {enrollments.error instanceof Error
              ? enrollments.error.message
              : "Could not load the roster."}
          </p>
          <button
            type="button"
            onClick={() => void enrollments.refetch()}
            className="mt-3 font-medium text-navy-700 underline"
          >
            Try again
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium tracking-wide text-slate-500 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3">
                  User
                </th>
                <th scope="col" className="px-4 py-3">
                  Role
                </th>
                <th scope="col" className="px-4 py-3">
                  Section
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                {!readOnly ? (
                  <th scope="col" className="px-4 py-3 text-right">
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((enrollment) => {
                const rowPending = updatePendingId === enrollment.id;
                const roleLocked = enrollment.user.systemRole === "STUDENT";

                return (
                  <tr key={enrollment.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{enrollment.user.displayName}</p>
                      <p className="text-xs text-slate-500">{enrollment.user.email}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        System role: {roleLabels[enrollment.user.systemRole]}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {readOnly ? (
                        courseRoleLabels[enrollment.role]
                      ) : (
                        <select
                          aria-label={`Course role for ${enrollment.user.displayName}`}
                          value={enrollment.role}
                          disabled={roleLocked || updateMutation.isPending}
                          onChange={(event) =>
                            updateRow(enrollment, { role: event.target.value as CourseRole })
                          }
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100 disabled:bg-slate-100"
                        >
                          {courseRoles
                            .filter((role) => role !== "INSTRUCTOR" || !roleLocked)
                            .map((role) => (
                              <option key={role} value={role}>
                                {courseRoleLabels[role]}
                              </option>
                            ))}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {readOnly ? (
                        (enrollment.section?.name ?? "No section")
                      ) : (
                        <select
                          aria-label={`Section for ${enrollment.user.displayName}`}
                          value={enrollment.sectionId ?? ""}
                          disabled={updateMutation.isPending}
                          onChange={(event) =>
                            updateRow(enrollment, { sectionId: event.target.value || null })
                          }
                          className="min-w-36 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100 disabled:bg-slate-100"
                        >
                          <option value="">No section</option>
                          {sectionsList.map((section) => (
                            <option key={section.id} value={section.id}>
                              {section.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={[
                          "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
                          enrollment.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600",
                        ].join(" ")}
                      >
                        {enrollmentStatusLabels[enrollment.status]}
                      </span>
                    </td>
                    {!readOnly ? (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={updateMutation.isPending}
                          onClick={() =>
                            updateRow(enrollment, {
                              status: enrollment.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {rowPending ? (
                            <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                          ) : null}
                          {enrollment.status === "ACTIVE" ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>

          {enrollments.isSuccess && items.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500">
              {search || statusFilter || roleFilter
                ? "No enrollments match these filters."
                : readOnly
                  ? "No one is enrolled yet."
                  : "No one is enrolled yet. Enroll the first user."}
            </div>
          ) : null}

          {enrollments.isPending ? (
            <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              Loading roster
            </div>
          ) : null}
        </div>
      )}

      <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row">
        <p className="text-xs text-slate-500">
          <Users aria-hidden="true" className="mr-1 inline size-3.5 align-[-2px]" />
          Showing {firstItem}-{lastItem} of {total}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || enrollments.isFetching}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronLeft aria-hidden="true" className="size-3.5" />
            Previous
          </button>
          <span className="text-xs text-slate-500">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || enrollments.isFetching}
            onClick={() => setPage((current) => current + 1)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
            <ChevronRight aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
