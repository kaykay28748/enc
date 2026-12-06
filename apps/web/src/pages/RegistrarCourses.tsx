import type {
  CreateModuleInput,
  CreateTermInput,
  RegistrarCourseCreateInput,
} from "@enc/contracts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Plus, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { TermForm } from "../components/courses/TermForm";
import {
  createRegistrarCourse,
  createRegistrarCourseSubject,
  createRegistrarTerm,
  fetchCourses,
  fetchEligibleInstructors,
  fetchRegistrarCourseSubjects,
  fetchTerms,
} from "../lib/api";

export function RegistrarCourses() {
  const queryClient = useQueryClient();
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [courseDialog, setCourseDialog] = useState(false);
  const [termDialog, setTermDialog] = useState(false);
  const [subjectTitle, setSubjectTitle] = useState("");
  const [notice, setNotice] = useState("");

  const terms = useQuery({
    queryKey: ["terms", "registrar"],
    queryFn: () => fetchTerms({ page: 1, pageSize: 100 }),
  });
  const courses = useQuery({
    queryKey: ["courses", "registrar"],
    queryFn: () => fetchCourses({ page: 1, pageSize: 100 }),
    placeholderData: keepPreviousData,
  });
  const instructors = useQuery({
    queryKey: ["registrar", "instructors", "course-leads"],
    queryFn: () => fetchEligibleInstructors(),
  });

  useEffect(() => {
    if (!selectedCourseId && courses.data?.items.length) {
      setSelectedCourseId(courses.data.items[0].id);
    }
  }, [selectedCourseId, courses.data]);

  const selectedCourse = courses.data?.items.find((course) => course.id === selectedCourseId);
  const subjects = useQuery({
    queryKey: ["registrar", "course-subjects", selectedCourseId],
    queryFn: () => fetchRegistrarCourseSubjects(selectedCourseId),
    enabled: Boolean(selectedCourseId),
  });

  const createTerm = useMutation({
    mutationFn: createRegistrarTerm,
    onSuccess: async () => {
      setTermDialog(false);
      setNotice("Training period created.");
      await queryClient.invalidateQueries({ queryKey: ["terms"] });
    },
  });
  const createCourse = useMutation({
    mutationFn: createRegistrarCourse,
    onSuccess: async (course) => {
      setCourseDialog(false);
      setSelectedCourseId(course.id);
      setNotice(
        `${course.code} created. Add its subjects, then open an intake to enroll candidates.`,
      );
      await queryClient.invalidateQueries({ queryKey: ["courses"] });
    },
  });
  const createSubject = useMutation({
    mutationFn: (input: CreateModuleInput) => createRegistrarCourseSubject(selectedCourseId, input),
    onSuccess: async () => {
      setSubjectTitle("");
      setNotice("Subject added to the course.");
      await queryClient.invalidateQueries({
        queryKey: ["registrar", "course-subjects", selectedCourseId],
      });
    },
  });

  const loadError = terms.error ?? courses.error ?? instructors.error ?? subjects.error;
  const retry = () => {
    void terms.refetch();
    void courses.refetch();
    void instructors.refetch();
    if (selectedCourseId) void subjects.refetch();
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-navy-600">Promotional training catalogue</p>
          <h2 className="text-2xl font-semibold text-navy-950">
            Promotional Courses &amp; Subjects
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-navy-600">
            Set up each training period, then create promotional courses such as LSPC or POPC and
            add their subjects, such as Maritime Law. Teaching assignments are made for each subject
            after an intake is created.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTermDialog(true)}
            className="min-h-10 border border-navy-300 bg-white px-3 text-sm font-semibold text-navy-800"
          >
            Add training period
          </button>
          <button
            type="button"
            disabled={!terms.data?.items.length || !instructors.data?.items.length}
            onClick={() => setCourseDialog(true)}
            title={!terms.data?.items.length ? "Create a training period first" : undefined}
            className="inline-flex min-h-10 items-center gap-2 bg-navy-900 px-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Plus aria-hidden="true" className="size-4" />
            New promotional course
          </button>
        </div>
      </header>

      {notice ? (
        <div
          role="status"
          className="border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {notice}
        </div>
      ) : null}

      {loadError ? (
        <div
          role="alert"
          className="border-l-4 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {loadError instanceof Error ? loadError.message : "Unable to load course setup data."}
          <button type="button" onClick={retry} className="ml-3 font-semibold underline">
            Retry
          </button>
        </div>
      ) : null}

      {!terms.isLoading && terms.data?.items.length === 0 ? (
        <div className="border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Create a training period before creating a promotional course.
        </div>
      ) : null}
      {!instructors.isLoading && instructors.data?.items.length === 0 ? (
        <div className="border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          No active instructor accounts are available for the course lead. Ask System Admin to
          provision instructor accounts before creating a course.
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section className="panel-surface overflow-hidden">
          <div className="border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">Promotional courses</h3>
            <p className="mt-1 text-sm text-navy-600">Select a course to manage its subjects.</p>
          </div>
          {courses.isLoading ? (
            <div role="status" aria-label="Loading promotional courses" className="space-y-2 p-5">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-14 animate-pulse bg-slate-100" />
              ))}
            </div>
          ) : courses.data?.items.length ? (
            <div className="divide-y divide-navy-100">
              {courses.data.items.map((course) => (
                <button
                  type="button"
                  key={course.id}
                  onClick={() => setSelectedCourseId(course.id)}
                  aria-pressed={selectedCourseId === course.id}
                  className={[
                    "flex w-full items-start justify-between gap-3 px-5 py-4 text-left",
                    selectedCourseId === course.id ? "bg-navy-50" : "hover:bg-slate-50",
                  ].join(" ")}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block whitespace-normal break-words font-semibold text-navy-950">
                      {course.code} · {course.title}
                    </span>
                    <span className="mt-1 block whitespace-normal break-words text-xs text-navy-600">
                      Training period: {course.term.name} · Lead: {course.instructor.displayName}
                    </span>
                  </span>
                  <BookOpen aria-hidden="true" className="mt-1 size-4 shrink-0 text-navy-500" />
                </button>
              ))}
            </div>
          ) : (
            <div className="px-5 py-12 text-center">
              <p className="font-semibold text-navy-900">No promotional courses yet</p>
              <p className="mt-1 text-sm text-navy-600">
                Create a course to add its subjects or programmes.
              </p>
            </div>
          )}
        </section>

        <section className="panel-surface overflow-hidden">
          <div className="border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">
              {selectedCourse ? `${selectedCourse.code} subjects` : "Course subjects"}
            </h3>
            <p className="mt-1 text-sm text-navy-600">
              {selectedCourse ? selectedCourse.title : "Select or create a course first."}
            </p>
          </div>
          {selectedCourse ? (
            <>
              {subjects.isLoading ? (
                <div role="status" aria-label="Loading course subjects" className="space-y-2 p-5">
                  {[0, 1].map((item) => (
                    <div key={item} className="h-12 animate-pulse bg-slate-100" />
                  ))}
                </div>
              ) : subjects.data?.items.length ? (
                <ol className="divide-y divide-navy-100">
                  {subjects.data.items.map((subject) => (
                    <li key={subject.id} className="flex items-center gap-3 px-5 py-4">
                      <span className="grid size-8 shrink-0 place-items-center border border-navy-200 bg-navy-50 text-xs font-semibold tabular-nums">
                        {subject.position + 1}
                      </span>
                      <span className="min-w-0 whitespace-normal break-words font-medium text-navy-900">
                        {subject.title}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="px-5 py-8 text-sm text-navy-600">
                  No subjects have been added to this course.
                </div>
              )}
              <form
                onSubmit={(event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault();
                  createSubject.mutate({ title: subjectTitle.trim() });
                }}
                className="flex flex-col gap-2 border-t border-navy-100 p-4 sm:flex-row"
              >
                <label className="sr-only" htmlFor="subject-title">
                  Subject or programme name
                </label>
                <input
                  id="subject-title"
                  required
                  maxLength={160}
                  value={subjectTitle}
                  onChange={(event) => setSubjectTitle(event.target.value)}
                  placeholder="Subject or programme name"
                  className="min-h-10 min-w-0 flex-1 border border-navy-300 px-3 text-sm"
                />
                <button
                  type="submit"
                  disabled={createSubject.isPending}
                  className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {createSubject.isPending ? "Adding..." : "Add subject"}
                </button>
              </form>
              {createSubject.isError ? (
                <p
                  role="alert"
                  className="border-t border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {createSubject.error instanceof Error
                    ? createSubject.error.message
                    : "Could not add subject."}
                </p>
              ) : null}
            </>
          ) : null}
        </section>
      </div>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link to="/registrar/intakes" className="font-semibold text-navy-800 underline">
          Continue to intake setup
        </Link>
        <Link to="/registrar/assignments" className="font-semibold text-navy-800 underline">
          Assign instructors to intake subjects
        </Link>
      </div>

      {termDialog ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Create academic term"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto bg-white"
          >
            <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
              <h3 className="font-semibold">Create training period</h3>
              <button type="button" aria-label="Close" onClick={() => setTermDialog(false)}>
                <X className="size-5" />
              </button>
            </div>
            <TermForm
              isPending={createTerm.isPending}
              error={createTerm.error instanceof Error ? createTerm.error.message : null}
              entityLabel="training period"
              onSubmit={(input: CreateTermInput) => createTerm.mutate(input)}
              onCancel={() => setTermDialog(false)}
            />
          </section>
        </div>
      ) : null}

      {courseDialog ? (
        <CourseDialog
          terms={terms.data?.items ?? []}
          instructors={instructors.data?.items ?? []}
          pending={createCourse.isPending}
          error={createCourse.error instanceof Error ? createCourse.error.message : null}
          onClose={() => setCourseDialog(false)}
          onSubmit={(input) => createCourse.mutate(input)}
        />
      ) : null}
    </div>
  );
}

function CourseDialog({
  terms,
  instructors,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  terms: Array<{ id: string; name: string }>;
  instructors: Array<{
    id: string;
    displayName: string;
    rank: string | null;
    serviceNumber: string | null;
  }>;
  pending: boolean;
  error: string | null;
  onClose(): void;
  onSubmit(input: RegistrarCourseCreateInput): void;
}) {
  const [termId, setTermId] = useState(terms[0]?.id ?? "");
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [instructorId, setInstructorId] = useState(instructors[0]?.id ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({
      termId,
      code,
      title,
      description: description.trim() || null,
      instructorId,
    });
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Create promotional course"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto bg-white"
      >
        <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
          <div>
            <h3 className="font-semibold">Create promotional course</h3>
            <p className="mt-1 text-xs text-navy-600">
              Examples: LSPC or Petty Officer Promotional Course.
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 p-5">
          <label className="block text-sm font-medium">
            Training period
            <select
              required
              value={termId}
              onChange={(event) => setTermId(event.target.value)}
              className="mt-1 min-h-10 w-full border border-navy-300 px-3"
            >
              {terms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.name}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs font-normal text-navy-600">
              The calendar window in which this promotional course will run.
            </span>
          </label>
          <label className="block text-sm font-medium">
            Course code
            <input
              required
              minLength={2}
              maxLength={20}
              pattern="[A-Za-z0-9-]+"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="LSPC"
              className="mt-1 min-h-10 w-full border border-navy-300 px-3 uppercase"
            />
          </label>
          <label className="block text-sm font-medium">
            Promotional course name
            <input
              required
              maxLength={160}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Leading Seaman Promotional Course"
              className="mt-1 min-h-10 w-full border border-navy-300 px-3"
            />
          </label>
          <label className="block text-sm font-medium">
            Course lead instructor
            <select
              required
              value={instructorId}
              onChange={(event) => setInstructorId(event.target.value)}
              className="mt-1 min-h-10 w-full border border-navy-300 px-3"
            >
              {instructors.map((instructor) => (
                <option key={instructor.id} value={instructor.id}>
                  {instructor.rank ? `${instructor.rank} ` : ""}
                  {instructor.displayName}
                  {instructor.serviceNumber ? ` · ${instructor.serviceNumber}` : ""}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs font-normal text-navy-600">
              Subject instructors can be assigned separately for each intake.
            </span>
          </label>
          <label className="block text-sm font-medium">
            Description <span className="font-normal text-navy-500">(optional)</span>
            <textarea
              rows={3}
              maxLength={5000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="mt-1 w-full border border-navy-300 p-3"
            />
          </label>
          {error ? (
            <div
              role="alert"
              className="border-l-4 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {error}
            </div>
          ) : null}
          <div className="flex justify-end gap-2 border-t border-navy-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 border border-navy-300 px-4"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending || !instructorId || !termId}
              className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {pending ? "Creating..." : "Create course"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
