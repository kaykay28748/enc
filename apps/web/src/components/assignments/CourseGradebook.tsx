import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, EyeOff, LoaderCircle, PencilLine, Search, X } from "lucide-react";
import { useState } from "react";
import {
  fetchCourseResultSubmission,
  fetchGradebook,
  overrideGrade,
  submitCourseResults,
  updateGradebookItemVisibility,
} from "../../lib/api";

type OverrideTarget = {
  itemId: string;
  itemTitle: string;
  points: number;
  studentId: string;
  studentName: string;
  currentScore: number | null;
};

export function CourseGradebook({
  courseId,
  canOverride = false,
  canSubmitResults = false,
}: {
  courseId: string;
  canOverride?: boolean;
  canSubmitResults?: boolean;
}) {
  const queryClient = useQueryClient();
  const gradebook = useQuery({
    queryKey: ["gradebook", courseId],
    queryFn: () => fetchGradebook(courseId),
  });
  const submission = useQuery({
    queryKey: ["course-result-submission", courseId],
    queryFn: () => fetchCourseResultSubmission(courseId),
    enabled: canSubmitResults,
  });
  const submitResults = useMutation({
    mutationFn: () => submitCourseResults(courseId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["course-result-submission", courseId] });
    },
  });
  const visibility = useMutation({
    mutationFn: ({ itemId, releasedToStudents }: { itemId: string; releasedToStudents: boolean }) =>
      updateGradebookItemVisibility(courseId, itemId, { releasedToStudents }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["gradebook", courseId] });
    },
  });
  const [target, setTarget] = useState<OverrideTarget | null>(null);
  const [score, setScore] = useState("");
  const [reason, setReason] = useState("");
  const [q, setQ] = useState("");
  const override = useMutation({
    mutationFn: (input: OverrideTarget & { score: number; reason: string }) =>
      overrideGrade(courseId, input.itemId, input.studentId, {
        score: input.score,
        reason: input.reason,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["gradebook", courseId] });
      setTarget(null);
    },
  });

  function openOverride(t: OverrideTarget) {
    setTarget(t);
    setScore(t.currentScore === null ? "" : String(t.currentScore));
    setReason("");
    override.reset();
  }

  function submitOverride() {
    if (!target) return;
    const parsed = Number(score);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > target.points) {
      return;
    }
    if (reason.trim().length < 3) {
      return;
    }
    override.mutate({ ...target, score: parsed, reason: reason.trim() });
  }

  function exportCsv() {
    const data = gradebook.data;
    if (!data) return;
    const filtered = data.students.filter((s) =>
      `${s.displayName} ${s.email}`.toLowerCase().includes(q.toLowerCase().trim()),
    );
    const header = ["Student", "Email", ...data.items.map((i) => `${i.title} (${i.points})`)];
    const rows = filtered.map((s) => {
      const scores = data.items.map((item) => {
        const g = item.grades.find((grade) => grade.studentId === s.id);
        return g ? String(g.score) : "";
      });
      return [s.displayName, s.email, ...scores];
    });
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gradebook.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const filteredStudents = (gradebook.data?.students ?? []).filter((s) =>
    `${s.displayName} ${s.email}`.toLowerCase().includes(q.toLowerCase().trim()),
  );

  return (
    <section className="panel-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-200 px-4 py-3">
        <div>
          <h3 className="font-semibold">Grades</h3>
          <p className="text-sm text-navy-500">Points-based grades for active enrolled students.</p>
          {canSubmitResults ? (
            <p className="mt-1 text-xs text-navy-500">
              Submission:{" "}
              <span className="font-semibold text-navy-700">
                {String((submission.data as any)?.status ?? "DRAFT")}
              </span>
              {(submission.data as any)?.reviewNote
                ? ` — ${(submission.data as any).reviewNote}`
                : ""}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative w-full sm:w-72">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-navy-500"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search student"
              className="field-control w-full py-2 pl-8 pr-3 text-sm"
            />
          </label>
          {canSubmitResults ? (
            <button
              type="button"
              onClick={() => submitResults.mutate()}
              disabled={
                submitResults.isPending ||
                ["SUBMITTED", "VERIFIED", "APPROVED", "LOCKED", "PUBLISHED"].includes(
                  String((submission.data as any)?.status ?? ""),
                )
              }
              className="rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
            >
              Submit to Exam Officer
            </button>
          ) : null}
          <button
            type="button"
            onClick={exportCsv}
            disabled={!gradebook.data}
            className="inline-flex items-center gap-1.5 rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-navy-50 disabled:opacity-50"
          >
            <Download aria-hidden="true" className="size-4" />
            Export CSV
          </button>
        </div>
      </div>

      {gradebook.isPending ? (
        <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-navy-500">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading gradebook
        </div>
      ) : null}
      {gradebook.isError ? (
        <div className="px-4 py-10 text-center text-sm text-red-700">
          {gradebook.error instanceof Error ? gradebook.error.message : "Could not load gradebook."}
        </div>
      ) : null}
      {visibility.isError ? (
        <p role="alert" className="px-4 pt-3 text-sm text-red-700">
          {visibility.error instanceof Error
            ? visibility.error.message
            : "Could not update grade visibility."}
        </p>
      ) : null}
      {submitResults.isError ? (
        <p role="alert" className="px-4 pt-3 text-sm text-red-700">
          {(submitResults.error as Error).message}
        </p>
      ) : null}

      {gradebook.data ? (
        gradebook.data.items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-navy-500">
            No graded items yet. Create an assignment or assessment to start grading.
          </p>
        ) : (
          <div className="table-scroll">
            <table className="data-table min-w-full divide-y divide-navy-200 text-sm table-sticky-first">
              <thead className="bg-navy-50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-navy-600">Student</th>
                  {gradebook.data.items.map((item) => (
                    <th key={item.id} className="px-4 py-3 text-left font-medium text-navy-600">
                      <div>{item.title}</div>
                      <div className="text-xs font-normal text-navy-500 tabular-nums">
                        {item.points} pts
                      </div>
                      <div className="mt-2">
                        <p className="mb-1 text-xs font-normal text-navy-500">
                          {item.releasedToStudents
                            ? "Released to students"
                            : "Hidden from students"}
                        </p>
                        <button
                          type="button"
                          disabled={visibility.isPending}
                          onClick={() =>
                            visibility.mutate({
                              itemId: item.id,
                              releasedToStudents: !item.releasedToStudents,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-navy-300 px-2 py-1 text-xs font-medium text-navy-700 hover:bg-white disabled:opacity-50"
                        >
                          {item.releasedToStudents ? (
                            <>
                              <EyeOff aria-hidden="true" className="size-3.5" />
                              Hide from students
                            </>
                          ) : (
                            <>
                              <Eye aria-hidden="true" className="size-3.5" />
                              Release to students
                            </>
                          )}
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={gradebook.data.items.length + 1}
                      className="px-4 py-8 text-center text-navy-500"
                    >
                      No matching students.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((student) => (
                    <tr key={student.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-navy-900">{student.displayName}</div>
                        <div className="text-xs text-navy-500">{student.email}</div>
                      </td>
                      {gradebook.data.items.map((item) => {
                        const grade = item.grades.find((g) => g.studentId === student.id);
                        return (
                          <td key={item.id} className="px-4 py-3 text-navy-700 tabular-nums">
                            <div className="flex flex-col gap-1">
                              <span>
                                {grade ? (
                                  `${grade.score} / ${item.points}`
                                ) : (
                                  <span className="text-navy-500">-</span>
                                )}
                              </span>
                              {grade?.overrideReason ? (
                                <span
                                  className="w-fit rounded bg-gold-50 px-1.5 py-0.5 text-xs font-medium text-gold-800"
                                  title={`${grade.overrideReason}${
                                    grade.overriddenBy
                                      ? ` \u2014 ${grade.overriddenBy.displayName}`
                                      : ""
                                  }`}
                                >
                                  Overridden
                                </span>
                              ) : null}
                              {canOverride ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openOverride({
                                      itemId: item.id,
                                      itemTitle: item.title,
                                      points: item.points,
                                      studentId: student.id,
                                      studentName: student.displayName,
                                      currentScore: grade?.score ?? null,
                                    })
                                  }
                                  className="inline-flex w-fit items-center gap-1 rounded border border-navy-300 px-1.5 py-0.5 text-xs font-medium text-navy-600 hover:bg-navy-50"
                                >
                                  <PencilLine aria-hidden="true" className="size-3" />
                                  Override
                                </button>
                              ) : null}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {target ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/50 p-4">
          <div className="w-full max-w-md rounded-sm bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h4 className="font-semibold text-navy-900">Override grade</h4>
                <p className="text-sm text-navy-500">
                  {target.studentName}, {target.itemTitle} ({target.points} pts)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTarget(null)}
                aria-label="Close"
                className="grid size-8 place-items-center rounded-sm text-navy-500 hover:bg-navy-100"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <div className="space-y-3">
              <label className="block text-sm font-medium text-navy-700">
                Score
                <input
                  type="number"
                  min={0}
                  max={target.points}
                  step="0.5"
                  value={score}
                  onChange={(event) => setScore(event.target.value)}
                  className="mt-1 w-full rounded-sm border border-navy-300 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-sm font-medium text-navy-700">
                Reason
                <textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={3}
                  placeholder="Explain why this grade is being overridden"
                  className="mt-1 w-full rounded-sm border border-navy-300 px-3 py-2 text-sm"
                />
              </label>
              {override.isError ? (
                <p role="alert" className="text-sm text-red-700">
                  {override.error instanceof Error
                    ? override.error.message
                    : "Could not override the grade."}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTarget(null)}
                  className="rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-navy-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitOverride}
                  disabled={override.isPending}
                  className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
                >
                  {override.isPending ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : null}
                  Save override
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
