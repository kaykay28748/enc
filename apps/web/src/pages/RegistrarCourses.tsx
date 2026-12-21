import type {
  CreateModuleInput,
  RegistrarCourseCreateInput,
  RegistrarOfferingCreateInput,
  RegistrarPromotionalCourse,
} from "@enc/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Plus, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  createRegistrarCourseOffering,
  createRegistrarPromotionalCourse,
  createRegistrarPromotionalSubject,
  fetchCourses,
  fetchEligibleInstructors,
  fetchRegistrarPromotionalCourses,
  fetchRegistrarPromotionalSubjects,
} from "../lib/api";
import { formatDateRange, fromDateTimeLocal } from "../lib/dates";

type SectionDraft = { key: string; name: string; capacity: string };

export function RegistrarCourses() {
  const queryClient = useQueryClient();
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [courseDialog, setCourseDialog] = useState(false);
  const [offeringDialog, setOfferingDialog] = useState(false);
  const [subjectTitle, setSubjectTitle] = useState("");
  const [notice, setNotice] = useState("");

  const catalog = useQuery({
    queryKey: ["registrar", "promotional-courses"],
    queryFn: fetchRegistrarPromotionalCourses,
  });
  const offerings = useQuery({
    queryKey: ["courses", "registrar-promotional"],
    queryFn: () => fetchCourses({ page: 1, pageSize: 100, isPromotional: true }),
  });
  const subjects = useQuery({
    queryKey: ["registrar", "promotional-subjects", selectedCourseId],
    queryFn: () => fetchRegistrarPromotionalSubjects(selectedCourseId),
    enabled: Boolean(selectedCourseId),
  });
  const instructors = useQuery({
    queryKey: ["registrar", "eligible-instructors"],
    queryFn: () => fetchEligibleInstructors(),
    enabled: offeringDialog,
  });

  useEffect(() => {
    if (!selectedCourseId && catalog.data?.items.length) {
      setSelectedCourseId(catalog.data.items[0].id);
    }
  }, [selectedCourseId, catalog.data]);

  const selectedCourse = catalog.data?.items.find((course) => course.id === selectedCourseId);
  const courseOfferings = offerings.data?.items.filter(
    (course) => course.promotionalCourseId === selectedCourseId,
  );

  const createCourse = useMutation({
    mutationFn: createRegistrarPromotionalCourse,
    onSuccess: async (course) => {
      setCourseDialog(false);
      setSelectedCourseId(course.id);
      setNotice(`${course.code} added to the catalog. Add subjects, then create a dated offering.`);
      await queryClient.invalidateQueries({ queryKey: ["registrar", "promotional-courses"] });
    },
  });
  const createSubject = useMutation({
    mutationFn: (input: CreateModuleInput) =>
      createRegistrarPromotionalSubject(selectedCourseId, input),
    onSuccess: async () => {
      setSubjectTitle("");
      setNotice("Subject added to the catalog.");
      await queryClient.invalidateQueries({
        queryKey: ["registrar", "promotional-subjects", selectedCourseId],
      });
      await queryClient.invalidateQueries({ queryKey: ["registrar", "promotional-courses"] });
    },
  });
  const createOffering = useMutation({
    mutationFn: (input: RegistrarOfferingCreateInput) =>
      createRegistrarCourseOffering(selectedCourseId, input),
    onSuccess: async (course) => {
      setOfferingDialog(false);
      setNotice(
        `${course.code} created with ${course.sections.length} section${course.sections.length === 1 ? "" : "s"}. Enroll candidates and assign subject instructors there.`,
      );
      await queryClient.invalidateQueries({ queryKey: ["courses"] });
      await queryClient.invalidateQueries({ queryKey: ["registrar", "promotional-courses"] });
    },
  });

  const loadError = catalog.error ?? offerings.error ?? subjects.error;
  const retry = () => {
    void catalog.refetch();
    void offerings.refetch();
    if (selectedCourseId) void subjects.refetch();
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Academic registrar</p>
          <h2 className="page-title">Promotional Course Structure</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-navy-600">
            Maintain POPC and LSPC as catalog courses. Add subjects to the catalog, then create a
            dated offering such as POPC 1/26 and enroll candidates into that offering.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCourseDialog(true)}
            className="inline-flex min-h-10 items-center gap-2 border border-navy-300 px-3 text-sm font-semibold text-navy-900"
          >
            <Plus aria-hidden="true" className="size-4" />
            New catalog course
          </button>
          <button
            type="button"
            disabled={!selectedCourse}
            onClick={() => setOfferingDialog(true)}
            className="inline-flex min-h-10 items-center gap-2 bg-navy-900 px-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Plus aria-hidden="true" className="size-4" />
            New offering for {selectedCourse?.code ?? "selected course"}
          </button>
        </div>
      </header>

      {notice ? (
        <div role="status" className="notice notice-success">
          {notice}
        </div>
      ) : null}

      {loadError ? (
        <div role="alert" className="notice notice-danger">
          {loadError instanceof Error ? loadError.message : "Unable to load course structure."}
          <button type="button" onClick={retry} className="ml-3 font-semibold underline">
            Retry
          </button>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="panel-surface overflow-hidden">
          <div className="border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">Promotional course catalog</h3>
            <p className="mt-1 text-sm text-navy-600">
              Catalog courses only (for example POPC or LSPC). Subjects are defined inside the
              selected course.
            </p>
          </div>
          {catalog.isLoading ? (
            <div role="status" aria-label="Loading course catalog" className="space-y-2 p-5">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-14 skeleton bg-navy-100" />
              ))}
            </div>
          ) : catalog.data?.items.length ? (
            <div className="divide-y divide-navy-100">
              {catalog.data.items.map((course) => (
                <button
                  type="button"
                  key={course.id}
                  onClick={() => setSelectedCourseId(course.id)}
                  aria-pressed={selectedCourseId === course.id}
                  className={[
                    "flex w-full items-start justify-between gap-3 px-5 py-4 text-left",
                    selectedCourseId === course.id ? "bg-navy-50" : "hover:bg-navy-50",
                  ].join(" ")}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block whitespace-normal break-words font-semibold text-navy-950">
                      {course.code}, {course.title}
                    </span>
                    <span className="mt-1 block text-xs text-navy-600">
                      {course.subjectCount} subject{course.subjectCount === 1 ? "" : "s"} ·{" "}
                      {course.offeringCount} offering{course.offeringCount === 1 ? "" : "s"}
                    </span>
                  </span>
                  <BookOpen aria-hidden="true" className="mt-1 size-4 shrink-0 text-navy-500" />
                </button>
              ))}
            </div>
          ) : (
            <div className="px-5 py-12 text-center">
              <p className="font-semibold text-navy-900">No catalog courses yet</p>
              <p className="mt-1 text-sm text-navy-600">
                Create POPC or LSPC, add its subjects, then create a dated offering.
              </p>
            </div>
          )}
        </section>

        <section className="panel-surface overflow-hidden">
          <div className="border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">
              {selectedCourse ? `${selectedCourse.code} subjects` : "Catalog subjects"}
            </h3>
            <p className="mt-1 text-sm text-navy-600">
              {selectedCourse
                ? "These subjects are copied into every new offering and can then be assigned locally."
                : "Select or create a catalog course first."}
            </p>
          </div>
          {selectedCourse ? (
            <>
              {subjects.isLoading ? (
                <div role="status" aria-label="Loading catalog subjects" className="space-y-2 p-5">
                  {[0, 1].map((item) => (
                    <div key={item} className="h-12 skeleton bg-navy-100" />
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
                  No subjects have been added to this catalog course yet.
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
                  Subject name
                </label>
                <input
                  id="subject-title"
                  required
                  maxLength={160}
                  value={subjectTitle}
                  onChange={(event) => setSubjectTitle(event.target.value)}
                  placeholder="Subject name (e.g. Maritime Law)"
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

      <section className="panel-surface overflow-hidden">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Offerings</h3>
          <p className="mt-1 text-sm text-navy-600">
            Each offering has its own dates, sections, enrollment list, assessments, and results.
          </p>
        </div>
        {offerings.isLoading ? (
          <div role="status" aria-label="Loading offerings" className="space-y-2 p-5">
            {[0, 1].map((item) => (
              <div key={item} className="h-14 skeleton bg-navy-100" />
            ))}
          </div>
        ) : courseOfferings?.length ? (
          <div className="divide-y divide-navy-100">
            {courseOfferings.map((course) => (
              <div
                key={course.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div>
                  <p className="font-semibold text-navy-950">{course.code}</p>
                  <p className="mt-1 text-xs text-navy-600">
                    {formatDateRange(course.term.startsAt, course.term.endsAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-navy-600">
                  {course.sections.length ? (
                    course.sections.map((section) => (
                      <span key={section.id} className="border border-navy-200 px-2 py-1">
                        {section.name} · {section.enrollmentCount}
                        {section.capacity ? `/${section.capacity}` : ""}
                      </span>
                    ))
                  ) : (
                    <span>No sections</span>
                  )}
                  <Link
                    to={`/courses/${course.id}/enrollments`}
                    className="font-semibold text-navy-800 underline"
                  >
                    Enroll
                  </Link>
                  <Link
                    to={`/registrar/assignments?courseId=${course.id}`}
                    className="font-semibold text-navy-800 underline"
                  >
                    Assign instructors
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="px-5 py-8 text-sm text-navy-600">
            {selectedCourse
              ? `No offerings for ${selectedCourse.code} yet. Create the first dated offering above.`
              : "Select a catalog course to see its offerings."}
          </div>
        )}
      </section>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link to="/registrar/enrollments" className="font-semibold text-navy-800 underline">
          Enrollment workbench
        </Link>
        <Link to="/registrar/assignments" className="font-semibold text-navy-800 underline">
          Instructor assignments
        </Link>
      </div>

      {courseDialog ? (
        <CourseDialog
          pending={createCourse.isPending}
          error={createCourse.error instanceof Error ? createCourse.error.message : null}
          onClose={() => setCourseDialog(false)}
          onSubmit={(input) => createCourse.mutate(input)}
        />
      ) : null}
      {offeringDialog && selectedCourse ? (
        <OfferingDialog
          course={selectedCourse}
          instructors={instructors.data?.items ?? []}
          pending={createOffering.isPending}
          error={createOffering.error instanceof Error ? createOffering.error.message : null}
          onClose={() => setOfferingDialog(false)}
          onSubmit={(input) => createOffering.mutate(input)}
        />
      ) : null}
    </div>
  );
}

function CourseDialog({
  pending,
  error,
  onClose,
  onSubmit,
}: {
  pending: boolean;
  error: string | null;
  onClose(): void;
  onSubmit(input: RegistrarCourseCreateInput): void;
}) {
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({
      code: code.trim(),
      title: title.trim(),
      description: description.trim() || null,
    });
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Create catalog course"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto bg-white"
      >
        <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
          <div>
            <h3 className="font-semibold">Create catalog course</h3>
            <p className="mt-1 text-xs text-navy-600">Use a short code such as POPC or LSPC.</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 p-5">
          <label className="block text-sm font-medium">
            Course code
            <input
              required
              minLength={2}
              maxLength={20}
              pattern="[A-Za-z0-9]+"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="POPC"
              className="mt-1 min-h-10 w-full border border-navy-300 px-3"
            />
          </label>
          <label className="block text-sm font-medium">
            Course name
            <input
              required
              maxLength={160}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Petty Officer Promotional Course"
              className="mt-1 min-h-10 w-full border border-navy-300 px-3"
            />
          </label>
          <label className="block text-sm font-medium">
            Description <span className="font-normal text-navy-500">(optional)</span>
            <textarea
              rows={3}
              maxLength={5000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Optional course overview or eligibility notes"
              className="mt-1 w-full border border-navy-300 p-3"
            />
          </label>
          {error ? (
            <div role="alert" className="notice notice-danger">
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
              disabled={pending}
              className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {pending ? "Creating..." : "Create catalog course"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function OfferingDialog({
  course,
  instructors,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  course: RegistrarPromotionalCourse;
  instructors: {
    id: string;
    displayName: string;
    rank: string | null;
    serviceNumber: string | null;
  }[];
  pending: boolean;
  error: string | null;
  onClose(): void;
  onSubmit(input: RegistrarOfferingCreateInput): void;
}) {
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [instructorId, setInstructorId] = useState("");
  const [sections, setSections] = useState<SectionDraft[]>([
    { key: crypto.randomUUID(), name: "", capacity: "" },
  ]);

  function updateSection(index: number, patch: Partial<SectionDraft>) {
    setSections((current) =>
      current.map((section, itemIndex) =>
        itemIndex === index ? { ...section, ...patch } : section,
      ),
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({
      trainingPeriod: {
        startsAt: fromDateTimeLocal(startsAt),
        endsAt: fromDateTimeLocal(endsAt),
      },
      instructorId: instructorId || undefined,
      sections: sections
        .filter((section) => section.name.trim())
        .map((section) => ({
          name: section.name.trim(),
          capacity: section.capacity.trim() ? Number(section.capacity) : null,
        })),
    });
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`Create offering for ${course.code}`}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto bg-white"
      >
        <div className="flex items-center justify-between border-b border-navy-200 px-5 py-4">
          <div>
            <h3 className="font-semibold">New {course.code} offering</h3>
            <p className="mt-1 text-xs text-navy-600">
              The code is assigned automatically with the year sequence. Subjects are copied from
              the catalog.
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 p-5">
          <fieldset className="space-y-3 border border-navy-200 p-4">
            <legend className="px-1 text-sm font-semibold">Training period</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Starts
                <input
                  required
                  type="datetime-local"
                  value={startsAt}
                  onChange={(event) => setStartsAt(event.target.value)}
                  className="mt-1 min-h-10 w-full border border-navy-300 px-3"
                />
              </label>
              <label className="block text-sm font-medium">
                Ends
                <input
                  required
                  type="datetime-local"
                  min={startsAt || undefined}
                  value={endsAt}
                  onChange={(event) => setEndsAt(event.target.value)}
                  className="mt-1 min-h-10 w-full border border-navy-300 px-3"
                />
              </label>
            </div>
          </fieldset>
          <label className="block text-sm font-medium">
            Course lead <span className="font-normal text-navy-500">(optional)</span>
            <select
              value={instructorId}
              onChange={(event) => setInstructorId(event.target.value)}
              className="mt-1 min-h-10 w-full border border-navy-300 px-3"
            >
              <option value="">Not assigned</option>
              {instructors.map((instructor) => (
                <option key={instructor.id} value={instructor.id}>
                  {instructor.rank ? `${instructor.rank} ` : ""}
                  {instructor.displayName}
                  {instructor.serviceNumber ? ` · ${instructor.serviceNumber}` : ""}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="space-y-3 border border-navy-200 p-4">
            <legend className="px-1 text-sm font-semibold">Sections</legend>
            <p className="text-xs text-navy-600">
              Leave this empty for one class. Add sections only when the cohort needs separate
              groups, and use any names the registrar requires.
            </p>
            {sections.map((section, index) => (
              <div key={section.key} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
                <input
                  aria-label={`Section ${index + 1} name`}
                  required
                  maxLength={80}
                  value={section.name}
                  onChange={(event) => updateSection(index, { name: event.target.value })}
                  placeholder="Section name"
                  className="min-h-10 border border-navy-300 px-3 text-sm"
                />
                <input
                  aria-label={`Section ${index + 1} capacity`}
                  type="number"
                  min={1}
                  max={1000}
                  value={section.capacity}
                  onChange={(event) => updateSection(index, { capacity: event.target.value })}
                  placeholder="Capacity"
                  className="min-h-10 border border-navy-300 px-3 text-sm"
                />
                <button
                  type="button"
                  onClick={() =>
                    setSections((current) => current.filter((_, itemIndex) => itemIndex !== index))
                  }
                  disabled={sections.length === 1}
                  aria-label={`Remove section ${index + 1}`}
                  className="grid min-h-10 place-items-center border border-navy-300 disabled:opacity-50"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setSections((current) => [
                  ...current,
                  { key: crypto.randomUUID(), name: "", capacity: "" },
                ])
              }
              disabled={sections.length >= 20}
              className="inline-flex min-h-10 items-center gap-2 border border-navy-300 px-3 text-sm font-semibold disabled:opacity-50"
            >
              <Plus aria-hidden="true" className="size-4" />
              Add section
            </button>
          </fieldset>
          {error ? (
            <div role="alert" className="notice notice-danger">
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
              disabled={pending}
              className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {pending ? "Creating..." : "Create offering"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
