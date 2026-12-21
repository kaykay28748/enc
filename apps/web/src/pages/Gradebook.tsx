import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpenCheck, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useCurrentUser } from "../auth/auth-hooks";
import { CourseGradebook } from "../components/assignments/CourseGradebook";
import { StudentGrades } from "../components/assignments/StudentGrades";
import { fetchCourseResultSubmission, fetchCourses, submitCourseResults } from "../lib/api";

function CourseResultSubmissionPanel({
  courseId,
  canSubmit,
}: {
  courseId: string;
  canSubmit: boolean;
}) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["course-result-submission", courseId],
    queryFn: () => fetchCourseResultSubmission(courseId),
  });
  const submit = useMutation({
    mutationFn: () => submitCourseResults(courseId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["course-result-submission", courseId] });
    },
  });
  const s = (q.data as any)?.submission as any;
  if (q.isLoading)
    return (
      <div className="panel-surface p-4 text-sm text-navy-500">Loading official results...</div>
    );
  if (q.isError)
    return (
      <div className="panel-surface border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Could not load official results.
      </div>
    );

  if (!canSubmit) {
    const published = s?.status === "PUBLISHED";
    return (
      <div className="panel-surface p-4 space-y-1">
        <p className="text-sm font-medium text-navy-900">Official final result</p>
        {published && s?.myRecord ? (
          <p className="text-sm text-navy-700">
            Published final grade:{" "}
            <span className="font-semibold">{s.myRecord.finalGrade ?? "-"}</span>
            {s.myRecord.totalScore != null ? ` (${s.myRecord.totalScore}%)` : ""}
            {s.myRecord.remark ? ` ? ${s.myRecord.remark}` : ""}
          </p>
        ) : published ? (
          <p className="text-sm text-navy-700">
            Official final result is published. No record is available for your account.
          </p>
        ) : (
          <p className="text-sm text-navy-600">Official final result has not been published yet.</p>
        )}
      </div>
    );
  }

  return (
    <div className="panel-surface p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-navy-900">Course Results Submission</p>
          <p className="text-sm text-navy-600">
            Status: <span className="font-semibold">{s?.status ?? "DRAFT"}</span>
            {s?.reviewNote ? ` ? Note: ${s.reviewNote}` : ""}
          </p>
        </div>
        <button
          type="button"
          disabled={
            submit.isPending ||
            ["APPROVED", "LOCKED", "PUBLISHED", "SUBMITTED", "VERIFIED", "UNDER_REVIEW"].includes(
              s?.status,
            )
          }
          onClick={() => submit.mutate()}
          className="min-h-10 rounded-sm bg-navy-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Submit to Exam Officer
        </button>
      </div>
      {submit.isError ? (
        <p className="text-sm text-red-700">{(submit.error as Error).message}</p>
      ) : null}
    </div>
  );
}

export function Gradebook() {
  const { data: user } = useCurrentUser();
  const courses = useQuery({
    queryKey: ["courses", "gradebook-index"],
    queryFn: () => fetchCourses({ page: 1, pageSize: 50 }),
  });
  const isStudent = user?.systemRole === "STUDENT";
  const items = (courses.data?.items ?? []).filter((c) =>
    isStudent ? true : c.access.canManageCourse || c.access.canReadGrades,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((c) => c.id === selectedId) ?? items[0] ?? null;

  return (
    <div className="space-y-6">
      <p className="max-w-[70ch] text-sm leading-6 text-navy-600">
        {isStudent
          ? "View released coursework marks/feedback and published official final results. Unpublished official results remain unavailable."
          : "Select a course to view grades and manage result submission."}
      </p>

      {courses.isPending ? (
        <div className="panel-surface flex items-center justify-center gap-2 py-14 text-sm text-navy-500">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading courses
        </div>
      ) : null}
      {courses.isError ? (
        <div className="notice notice-danger">
          {courses.error instanceof Error ? courses.error.message : "Could not load courses."}
        </div>
      ) : null}

      {isStudent && items.length > 0 ? (
        <div className="space-y-6">
          {items.map((course) => (
            <div key={course.id} className="space-y-3">
              <div>
                <p className="text-xs font-medium text-navy-500">{course.code}</p>
                <h3 className="font-semibold text-navy-900">{course.title}</h3>
              </div>
              <CourseResultSubmissionPanel courseId={course.id} canSubmit={false} />
              <StudentGrades courseId={course.id} />
            </div>
          ))}
        </div>
      ) : null}

      {!isStudent && items.length > 0 && selected ? (
        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="panel-surface p-2">
            <p className="px-3 py-2 text-xs font-medium text-navy-500">Courses</p>
            <ul className="space-y-1">
              {items.map((course) => {
                const active = course.id === selected.id;
                return (
                  <li key={course.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(course.id)}
                      className={[
                        "flex w-full items-center gap-3 rounded-sm px-3 py-2 text-left text-sm",
                        active ? "bg-navy-50 text-navy-900" : "text-navy-700 hover:bg-navy-50",
                      ].join(" ")}
                    >
                      <BookOpenCheck aria-hidden="true" className="size-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{course.code}</span>
                        <span className="block truncate text-xs text-navy-500">{course.title}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          <div className="space-y-4 min-w-0">
            <div>
              <p className="text-xs font-medium text-navy-500">{selected.code}</p>
              <h3 className="text-xl font-semibold text-navy-900">{selected.title}</h3>
            </div>
            <CourseResultSubmissionPanel
              courseId={selected.id}
              canSubmit={
                (user?.permissions?.includes("results:submit") ?? false) &&
                !!selected.access?.canManageCourse
              }
            />
            <CourseGradebook
              courseId={selected.id}
              canOverride={user?.permissions?.includes("grade:override") ?? false}
            />
          </div>
        </div>
      ) : null}

      {courses.data && items.length === 0 ? (
        <div className="panel-surface px-4 py-10 text-center text-sm text-navy-500">
          {isStudent
            ? "No enrolled courses available yet."
            : "No courses with grades you can access."}
        </div>
      ) : null}
    </div>
  );
}
