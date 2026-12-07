import type { Course, CreateCourseInput, CreateTermInput, Term } from "@enc/contracts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { CourseForm } from "../components/courses/CourseForm";
import { TermForm } from "../components/courses/TermForm";
import {
  archiveCourse,
  archiveTerm,
  createCourse,
  createTerm,
  fetchCourses,
  fetchTerms,
  fetchUsers,
  restoreCourse,
  restoreTerm,
  updateCourse,
  updateTerm,
} from "../lib/api";
import { formatDateRange } from "../lib/dates";
import { canManageCourses } from "../lib/roles";

const pageSize = 20;

type TermEditor = Term | "new" | null;
type CourseEditor = Course | "new" | null;

export function Courses() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const [search, setSearch] = useState("");
  const [termFilter, setTermFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "archived" | "all">("active");
  const [showArchivedTerms, setShowArchivedTerms] = useState(false);
  const [page, setPage] = useState(1);
  const [termEditor, setTermEditor] = useState<TermEditor>(null);
  const [courseEditor, setCourseEditor] = useState<CourseEditor>(null);
  const deferredSearch = useDeferredValue(search);
  const isAdmin = user?.systemRole === "ADMIN";
  const canManage = canManageCourses(user?.systemRole);

  const terms = useQuery({
    queryKey: ["terms", "all", showArchivedTerms],
    queryFn: () =>
      fetchTerms({
        page: 1,
        pageSize: 100,
        includeArchived: showArchivedTerms || undefined,
      }),
    staleTime: 60_000,
  });

  const courses = useQuery({
    queryKey: ["courses", user?.id, deferredSearch, termFilter, statusFilter, page],
    queryFn: () =>
      fetchCourses({
        q: deferredSearch.trim() || undefined,
        termId: termFilter || undefined,
        includeArchived: statusFilter !== "active" || undefined,
        page,
        pageSize,
      }),
    placeholderData: keepPreviousData,
  });

  const users = useQuery({
    queryKey: ["users", "course-instructors"],
    queryFn: () => fetchUsers({ page: 1, pageSize: 100 }),
    enabled: isAdmin,
    staleTime: 60_000,
  });

  const termMutation = useMutation({
    mutationFn: ({ termId, input }: { termId?: string; input: CreateTermInput }) =>
      termId ? updateTerm(termId, input) : createTerm(input),
    onSuccess: async () => {
      setTermEditor(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["terms"] }),
        queryClient.invalidateQueries({ queryKey: ["courses"] }),
      ]);
    },
  });

  const courseMutation = useMutation({
    mutationFn: ({ courseId, input }: { courseId?: string; input: CreateCourseInput }) =>
      courseId ? updateCourse(courseId, input) : createCourse(input),
    onSuccess: async () => {
      setCourseEditor(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["courses"] }),
        queryClient.invalidateQueries({ queryKey: ["terms"] }),
      ]);
    },
  });

  const archiveTermMutation = useMutation({
    mutationFn: ({ termId, archived }: { termId: string; archived: boolean }) =>
      archived ? archiveTerm(termId) : restoreTerm(termId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["terms"] }),
        queryClient.invalidateQueries({ queryKey: ["courses"] }),
      ]);
    },
  });

  const archiveMutation = useMutation({
    mutationFn: ({ courseId, archived }: { courseId: string; archived: boolean }) =>
      archived ? archiveCourse(courseId) : restoreCourse(courseId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["courses"] });
    },
  });

  const termItems = terms.data?.items ?? [];
  const instructorOptions = (users.data?.items ?? []).filter(
    (candidate) => candidate.isActive && candidate.systemRole !== "STUDENT",
  );

  if (
    user &&
    user.systemRole !== "STUDENT" &&
    !instructorOptions.some((candidate) => candidate.id === user.id)
  ) {
    instructorOptions.unshift(user);
  }

  const total = courses.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, total);
  const editingTerm = termEditor && termEditor !== "new" ? termEditor : undefined;
  const editingCourse = courseEditor && courseEditor !== "new" ? courseEditor : undefined;
  const termError =
    (termMutation.error instanceof Error ? termMutation.error.message : null) ??
    (archiveTermMutation.error instanceof Error ? archiveTermMutation.error.message : null);
  const courseError =
    (courseMutation.error instanceof Error ? courseMutation.error.message : null) ??
    (archiveMutation.error instanceof Error ? archiveMutation.error.message : null);

  function openNewTerm() {
    termMutation.reset();
    setTermEditor("new");
  }

  function openTermEditor(term: Term) {
    termMutation.reset();
    setTermEditor(term);
  }

  function closeTermEditor() {
    termMutation.reset();
    setTermEditor(null);
  }

  function submitTerm(input: CreateTermInput) {
    if (termEditor === "new") {
      termMutation.mutate({ input });
    } else if (termEditor) {
      termMutation.mutate({ termId: termEditor.id, input });
    }
  }

  function openNewCourse() {
    courseMutation.reset();
    setCourseEditor("new");
  }

  function openCourseEditor(course: Course) {
    courseMutation.reset();
    setCourseEditor(course);
  }

  function closeCourseEditor() {
    courseMutation.reset();
    setCourseEditor(null);
  }

  function submitCourse(input: CreateCourseInput) {
    if (courseEditor === "new") {
      courseMutation.mutate({ input });
    } else if (courseEditor) {
      courseMutation.mutate({ courseId: courseEditor.id, input });
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <p className="max-w-[70ch] text-sm leading-6 text-navy-600">
          {canManage
            ? "Organize academic terms and the courses taught within them."
            : "Browse the courses available to you."}
        </p>
        <div className="flex items-center gap-2 rounded-md border border-navy-200 bg-white px-3 py-2 text-sm text-navy-600">
          <BookOpen aria-hidden="true" className="size-4 text-navy-600" />
          <span className="tabular-nums">
            {total} {total === 1 ? "course" : "courses"}
          </span>
        </div>
      </div>

      {isAdmin ? (
        <section className="panel-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <div>
              <h3 className="font-semibold">Terms</h3>
              <p className="text-sm text-slate-500">Academic periods that courses belong to.</p>
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={showArchivedTerms}
                  onChange={(event) => setShowArchivedTerms(event.target.checked)}
                  className="rounded border-slate-300"
                />
                Show archived
              </label>
              <button
                type="button"
                onClick={openNewTerm}
                className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800"
              >
                <Plus aria-hidden="true" className="size-4" />
                Add term
              </button>
            </div>
          </div>

          {termEditor ? (
            <TermForm
              key={editingTerm?.id ?? "new"}
              term={editingTerm}
              isPending={termMutation.isPending}
              error={termError}
              onSubmit={submitTerm}
              onCancel={closeTermEditor}
            />
          ) : null}

          {archiveTermMutation.error instanceof Error ? (
            <p className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {archiveTermMutation.error.message}
            </p>
          ) : null}

          {terms.isError ? (
            <div className="px-4 py-8 text-center text-sm text-red-700">
              <p>{terms.error instanceof Error ? terms.error.message : "Could not load terms."}</p>
              <button
                type="button"
                onClick={() => void terms.refetch()}
                className="mt-3 font-medium text-navy-700 underline"
              >
                Try again
              </button>
            </div>
          ) : null}

          {terms.isPending ? (
            <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              Loading terms
            </div>
          ) : null}

          {termItems.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {termItems.map((term) => (
                <li
                  key={term.id}
                  className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 grid size-8 place-items-center rounded-md bg-navy-50 text-navy-700">
                      <CalendarDays aria-hidden="true" className="size-4" />
                    </span>
                    <div>
                      <p className="font-medium">
                        {term.name}
                        {term.archivedAt ? (
                          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            Archived
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateRange(term.startsAt, term.endsAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 sm:justify-end">
                    <span className="text-xs text-slate-500 tabular-nums">
                      {term.courseCount} {term.courseCount === 1 ? "course" : "courses"}
                    </span>
                    <button
                      type="button"
                      onClick={() => openTermEditor(term)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil aria-hidden="true" className="size-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={archiveTermMutation.isPending}
                      onClick={() => {
                        const nextArchived = !term.archivedAt;
                        const label = nextArchived ? "Archive" : "Restore";
                        const note = nextArchived
                          ? " This will also archive courses in this term and hide them from instructors/students."
                          : " This will restore the term and its courses.";
                        if (window.confirm(`${label} term "${term.name}"?${note}`)) {
                          archiveTermMutation.mutate({ termId: term.id, archived: nextArchived });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      {term.archivedAt ? (
                        <ArchiveRestore aria-hidden="true" className="size-3.5" />
                      ) : (
                        <Archive aria-hidden="true" className="size-3.5" />
                      )}
                      {term.archivedAt ? "Restore" : "Archive"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          {terms.isSuccess && termItems.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500">
              No terms yet. Add one to start creating courses.
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="panel-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              aria-label="Search courses"
              placeholder="Search by code or title"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <select
            aria-label="Filter by term"
            value={termFilter}
            onChange={(event) => {
              setTermFilter(event.target.value);
              setPage(1);
            }}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          >
            <option value="">All terms</option>
            {termItems.map((term) => (
              <option key={term.id} value={term.id}>
                {term.name}
              </option>
            ))}
          </select>

          {isAdmin ? (
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as "active" | "archived" | "all");
                setPage(1);
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All statuses</option>
            </select>
          ) : null}

          {canManage ? (
            <button
              type="button"
              disabled={termItems.length === 0}
              onClick={openNewCourse}
              title={termItems.length === 0 ? "Create a term first" : undefined}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus aria-hidden="true" className="size-4" />
              New course
            </button>
          ) : null}
        </div>

        {courseEditor && termItems.length > 0 ? (
          <CourseForm
            key={editingCourse?.id ?? "new"}
            course={editingCourse}
            terms={termItems}
            instructors={instructorOptions}
            canAssignInstructor={isAdmin}
            defaultInstructorId={user?.id}
            isPending={courseMutation.isPending}
            error={courseError}
            onSubmit={submitCourse}
            onCancel={closeCourseEditor}
          />
        ) : null}

        {archiveMutation.error instanceof Error ? (
          <p className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {archiveMutation.error.message}
          </p>
        ) : null}

        {canManage && termItems.length === 0 && terms.isSuccess ? (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Create a term before adding courses.
          </div>
        ) : null}

        {courses.isError ? (
          <div className="px-4 py-12 text-center text-sm text-red-700">
            <p>
              {courses.error instanceof Error ? courses.error.message : "Could not load courses."}
            </p>
            <button
              type="button"
              onClick={() => void courses.refetch()}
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
                    Course
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Term
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Instructor
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Sections
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Enrollments
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {courses.data?.items.map((course) => (
                  <tr key={course.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium">
                        <Link
                          to={`/courses/${course.id}`}
                          className="hover:text-navy-700 hover:underline"
                        >
                          <span className="font-mono text-xs text-navy-700 tabular-nums">
                            {course.code}
                          </span>{" "}
                          {course.title}
                        </Link>
                        {course.archivedAt ? (
                          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            Archived
                          </span>
                        ) : null}
                      </p>
                      {course.description ? (
                        <p className="mt-1 line-clamp-1 max-w-md text-xs text-slate-500">
                          {course.description}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{course.term.name}</td>
                    <td className="px-4 py-3">
                      <p className="text-slate-700">
                        {course.instructor?.displayName ?? "Unassigned"}
                      </p>
                      {course.instructor ? (
                        <p className="text-xs text-slate-500">{course.instructor.email}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">{course.sectionCount}</td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">
                      {course.enrollmentCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/courses/${course.id}`}
                          className="inline-flex items-center rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Open
                        </Link>
                        {canManage && !course.archivedAt ? (
                          <button
                            type="button"
                            onClick={() => openCourseEditor(course)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil aria-hidden="true" className="size-3.5" />
                            Edit
                          </button>
                        ) : null}
                        {isAdmin ? (
                          <button
                            type="button"
                            disabled={archiveMutation.isPending}
                            onClick={() => {
                              const nextArchived = !course.archivedAt;
                              const label = nextArchived ? "Archive" : "Restore";
                              if (window.confirm(`${label} "${course.code}"?`)) {
                                archiveMutation.mutate({
                                  courseId: course.id,
                                  archived: nextArchived,
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                          >
                            {course.archivedAt ? (
                              <ArchiveRestore aria-hidden="true" className="size-3.5" />
                            ) : (
                              <Archive aria-hidden="true" className="size-3.5" />
                            )}
                            {course.archivedAt ? "Restore" : "Archive"}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {courses.data && courses.data.items.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <p className="text-sm font-medium text-navy-900">No courses found</p>
                <p className="mt-1 text-sm text-navy-600">
                  {search || termFilter || statusFilter !== "active"
                    ? "No courses match these filters. Try adjusting your search or status."
                    : canManage
                      ? "No courses yet. Create a term, then add the first course."
                      : "No courses are available to you yet."}
                </p>
              </div>
            ) : null}

            {courses.isPending ? (
              <div className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-slate-500">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                Loading courses
              </div>
            ) : null}
          </div>
        )}

        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row">
          <p className="text-xs text-slate-500 tabular-nums">
            Showing {firstItem}-{lastItem} of {total}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || courses.isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft aria-hidden="true" className="size-3.5" />
              Previous
            </button>
            <span className="text-xs text-slate-500 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || courses.isFetching}
              onClick={() => setPage((current) => current + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
