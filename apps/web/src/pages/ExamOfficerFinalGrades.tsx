import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  adjustExamOfficerResultRecord,
  fetchExamOfficerResultSubmission,
  fetchExamOfficerResultSubmissions,
} from "../lib/api";

export function ExamOfficerFinalGrades() {
  const [params, setParams] = useSearchParams();
  const selected = params.get("submission") ?? "";
  const list = useQuery({
    queryKey: ["exam-officer", "results-submissions", "all"],
    queryFn: () => fetchExamOfficerResultSubmissions("ALL"),
  });
  const detail = useQuery({
    queryKey: ["exam-officer", "result-submission", selected],
    queryFn: () => fetchExamOfficerResultSubmission(selected),
    enabled: !!selected,
  });
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [editing, setEditing] = useState<any>(null);
  const adjust = useMutation({
    mutationFn: (payload: { recordId: string; totalScore: number | null; reason: string }) =>
      adjustExamOfficerResultRecord(selected, payload.recordId, {
        totalScore: payload.totalScore,
        reason: payload.reason,
      }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["exam-officer", "result-submission", selected] }),
        qc.invalidateQueries({ queryKey: ["exam-officer", "results-submissions"] }),
      ]);
      setEditing(null);
      setReason("");
    },
  });
  const items = (list.data as any)?.items ?? [];
  const submission = detail.data as any;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="page-title">Final grade management</h2>
      </div>
      <div className="panel-surface p-4 flex gap-3 items-center">
        <label htmlFor="finalGradeSubmission" className="text-sm font-medium">
          Submission
        </label>
        <select
          id="finalGradeSubmission"
          className="field-control"
          value={selected}
          onChange={(e) => setParams(e.target.value ? { submission: e.target.value } : {})}
        >
          <option value="">Select course submission</option>
          {items.map((s: any) => (
            <option key={s.id} value={s.id}>
              {s.course?.code} - {s.course?.title} ({s.term?.name}) [{s.status}]
            </option>
          ))}
        </select>
      </div>
      {selected && detail.isLoading ? (
        <div className="panel-surface p-5 text-sm">Loading records...</div>
      ) : null}
      {submission ? (
        <div className="panel-surface overflow-x-auto">
          <div className="px-4 py-3 border-b border-navy-100 text-sm text-navy-700">
            Status: <span className="font-semibold">{submission.status}</span>{" "}
            {submission.reviewNote ? ` | Note: ${submission.reviewNote}` : ""}
          </div>
          <table className="min-w-full text-sm">
            <thead className="bg-navy-50 text-left">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Total %</th>
                <th className="px-4 py-3">Grade</th>
                <th className="px-4 py-3">Complete</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {(submission.records ?? []).map((r: any) => (
                <tr key={r.id} className="border-t border-navy-100">
                  <td className="px-4 py-3">{r.student?.displayName}</td>
                  <td className="px-4 py-3">{r.totalScore ?? "�"}</td>
                  <td className="px-4 py-3">{r.finalGrade ?? "�"}</td>
                  <td className="px-4 py-3">{r.isComplete ? "Yes" : "No"}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      className="underline"
                      onClick={() => {
                        setEditing(r);
                        setReason("");
                      }}
                    >
                      Adjust
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {editing ? (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-navy-950/50 p-4">
          <div className="my-auto w-full max-w-md bg-white panel-surface p-5 space-y-3">
            <h3 className="font-semibold">Adjust final grade</h3>
            <p className="text-sm text-navy-600">{editing.student?.displayName}</p>
            <label className="block text-sm">
              Total score (%)
              <input
                type="number"
                min={0}
                max={100}
                defaultValue={editing.totalScore ?? ""}
                id="adj-score"
                className="mt-1 w-full border border-navy-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              Reason
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full border border-navy-300 px-3 py-2"
                rows={3}
              />
            </label>
            {adjust.isError ? (
              <p className="text-sm text-red-700">
                {(adjust.error as Error)?.message ?? "Adjustment failed."}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="border border-navy-300 px-3 py-2"
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={adjust.isPending || reason.trim().length < 3}
                className="bg-navy-900 text-white px-3 py-2 disabled:opacity-50"
                onClick={() => {
                  const val = (document.getElementById("adj-score") as HTMLInputElement).value;
                  adjust.mutate({
                    recordId: editing.id,
                    totalScore: val === "" ? null : Number(val),
                    reason: reason.trim(),
                  });
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
