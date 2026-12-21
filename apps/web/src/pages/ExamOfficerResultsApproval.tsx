import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  approveExamOfficerResultSubmission,
  fetchExamOfficerResultSubmissions,
  lockExamOfficerResultSubmission,
  publishExamOfficerResultSubmission,
  reopenExamOfficerResultSubmission,
  returnExamOfficerResultSubmission,
  verifyExamOfficerResultSubmission,
} from "../lib/api";

export function ExamOfficerResultsApproval() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["exam-officer", "results-submissions", "approval"],
    queryFn: () => fetchExamOfficerResultSubmissions("ALL"),
  });
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const act = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: string }) => {
      const note = noteById[id]?.trim();
      if (action === "verify") return verifyExamOfficerResultSubmission(id, note || undefined);
      if (action === "return")
        return returnExamOfficerResultSubmission(id, note || "Returned for correction");
      if (action === "approve") return approveExamOfficerResultSubmission(id, note || undefined);
      if (action === "lock") return lockExamOfficerResultSubmission(id);
      if (action === "publish") return publishExamOfficerResultSubmission(id);
      if (action === "reopen")
        return reopenExamOfficerResultSubmission(id, note || "Reopened by Exam Officer");
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["exam-officer", "results-submissions"] });
    },
  });
  const items = (q.data as any)?.items ?? [];
  return (
    <div className="space-y-4">
      <div>
        <h2 className="page-title">Results verification and approval</h2>
      </div>
      {q.isError ? (
        <div className="notice notice-danger">
          Unable to load.{" "}
          <button type="button" className="underline" onClick={() => void q.refetch()}>
            Retry
          </button>
        </div>
      ) : null}
      <div className="space-y-3">
        {items.map((s: any) => {
          const note = noteById[s.id] ?? "";
          const setNote = (v: string) => setNoteById((p) => ({ ...p, [s.id]: v }));
          return (
            <div key={s.id} className="panel-surface p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-navy-950">
                    {s.course?.code} {s.course?.title}
                  </p>
                  <p className="text-sm text-navy-600">
                    {s.term?.name} � {s.status}
                  </p>
                </div>
                <p className="text-xs text-navy-500">
                  Submitted: {s.submittedAt ? new Date(s.submittedAt).toLocaleString() : "�"}
                </p>
              </div>
              <textarea
                className="w-full border border-navy-300 px-3 py-2 text-sm"
                rows={2}
                placeholder="Note (required for return/reopen)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="flex flex-wrap gap-2 text-sm">
                <button
                  type="button"
                  disabled={act.isPending || !["SUBMITTED", "RESUBMITTED"].includes(s.status)}
                  className="border border-navy-300 px-3 py-1.5 disabled:opacity-50"
                  onClick={() => act.mutate({ id: s.id, action: "verify" })}
                >
                  Verify
                </button>
                <button
                  type="button"
                  disabled={
                    act.isPending ||
                    !["SUBMITTED", "RESUBMITTED", "VERIFIED"].includes(s.status) ||
                    !note.trim()
                  }
                  className="border border-navy-300 px-3 py-1.5 disabled:opacity-50"
                  onClick={() => act.mutate({ id: s.id, action: "return" })}
                >
                  Return
                </button>
                <button
                  type="button"
                  disabled={act.isPending || s.status !== "VERIFIED"}
                  className="bg-navy-900 text-white px-3 py-1.5 disabled:opacity-50"
                  onClick={() => act.mutate({ id: s.id, action: "approve" })}
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled={act.isPending || s.status !== "APPROVED"}
                  className="border border-navy-300 px-3 py-1.5 disabled:opacity-50"
                  onClick={() => act.mutate({ id: s.id, action: "lock" })}
                >
                  Lock
                </button>
                <button
                  type="button"
                  disabled={act.isPending || !["APPROVED", "LOCKED"].includes(s.status)}
                  className="border border-emerald-300 text-emerald-800 px-3 py-1.5 disabled:opacity-50"
                  onClick={() => act.mutate({ id: s.id, action: "publish" })}
                >
                  Publish
                </button>
                <button
                  type="button"
                  disabled={
                    act.isPending ||
                    !["APPROVED", "LOCKED", "PUBLISHED"].includes(s.status) ||
                    !note.trim()
                  }
                  className="border border-red-200 text-red-700 px-3 py-1.5 disabled:opacity-50"
                  onClick={() => act.mutate({ id: s.id, action: "reopen" })}
                >
                  Reopen
                </button>
              </div>
              {act.isError ? (
                <p className="text-sm text-red-700">{(act.error as Error).message}</p>
              ) : null}
            </div>
          );
        })}
        {!q.isLoading && items.length === 0 ? (
          <div className="panel-surface p-6 text-sm text-navy-600">
            No course result submissions.
          </div>
        ) : null}
      </div>
    </div>
  );
}
