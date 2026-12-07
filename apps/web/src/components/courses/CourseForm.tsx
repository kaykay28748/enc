import type { AuthUser, Course, CreateCourseInput, Term } from "@enc/contracts";
import { useId, useState } from "react";

interface CourseFormProps {
  course?: Course;
  terms: Term[];
  instructors: AuthUser[];
  canAssignInstructor: boolean;
  defaultInstructorId?: string;
  isPending: boolean;
  error: string | null;
  onSubmit: (input: CreateCourseInput) => void;
  onCancel: () => void;
}

export function CourseForm({
  course,
  terms,
  instructors,
  canAssignInstructor,
  defaultInstructorId,
  isPending,
  error,
  onSubmit,
  onCancel,
}: CourseFormProps) {
  const titleId = useId();
  const [termId, setTermId] = useState(course?.termId ?? terms[0]?.id ?? "");
  const [code, setCode] = useState(course?.code ?? "");
  const [title, setTitle] = useState(course?.title ?? "");
  const [description, setDescription] = useState(course?.description ?? "");
  const [instructorId, setInstructorId] = useState(
    course?.instructorId ??
      instructors.find((instructor) => instructor.id === defaultInstructorId)?.id ??
      instructors[0]?.id ??
      "",
  );

  return (
    <form
      aria-labelledby={titleId}
      onSubmit={(event) => {
        event.preventDefault();
        const input: CreateCourseInput = {
          termId,
          code,
          title: title.trim(),
          description: description.trim() || null,
        };

        if (canAssignInstructor && instructorId) {
          input.instructorId = instructorId;
        }

        onSubmit(input);
      }}
      className="space-y-4 border-b border-slate-200 bg-slate-50 px-4 py-5"
    >
      <div className="flex items-center justify-between gap-4">
        <h3 id={titleId} className="font-semibold">
          {course ? "Edit course" : "New course"}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm font-medium text-slate-600 hover:text-navy-900"
        >
          Cancel
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-700">Term</span>
          <select
            required
            value={termId}
            onChange={(event) => setTermId(event.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          >
            {terms.map((term) => (
              <option key={term.id} value={term.id}>
                {term.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-700">Course code</span>
          <input
            required
            minLength={2}
            maxLength={20}
            pattern="[A-Za-z0-9-]+"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="CS-101"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 uppercase outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          />
        </label>

        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="font-medium text-slate-700">Title</span>
          <input
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Introduction to Computer Science"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          />
        </label>

        {canAssignInstructor ? (
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="font-medium text-slate-700">Instructor</span>
            <select
              required
              value={instructorId}
              onChange={(event) => setInstructorId(event.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
            >
              {course?.instructor &&
              !instructors.some((instructor) => instructor.id === course.instructorId) ? (
                <option value={course.instructorId ?? ""}>
                  {course.instructor.displayName} ({course.instructor.email})
                </option>
              ) : null}
              {instructors.map((instructor) => (
                <option key={instructor.id} value={instructor.id}>
                  {instructor.displayName} ({instructor.email})
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="font-medium text-slate-700">Description</span>
          <textarea
            rows={3}
            maxLength={5000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What students will learn in this course"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          />
        </label>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isPending || !termId}
          className="rounded-md bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Saving" : course ? "Save changes" : "Create course"}
        </button>
      </div>
    </form>
  );
}
