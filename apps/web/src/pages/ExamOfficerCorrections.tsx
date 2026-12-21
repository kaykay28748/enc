import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchExamOfficerCorrections, reviewExamOfficerCorrection } from "../lib/api";

export function ExamOfficerCorrections() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["exam-officer", "corrections"],
    queryFn: () => fetchExamOfficerCorrections("PENDING"),
  });
  const review = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "APPROVE" | "REJECT" }) =>
      reviewExamOfficerCorrection(id, { decision }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["exam-officer", "corrections"] });
      await qc.invalidateQueries({ queryKey: ["exam-officer", "results-submissions"] });
    },
  });
  const items = (q.data as any)?.items ?? [];
  return (
    <div className="space-y-4">
      <div>
        <h2 className="page-title">Grade correction requests</h2>
      </div>
      <div className="panel-surface overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-navy-50 text-left">
            <tr>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Current</th>
              <th className="px-4 py-3">Requested</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {items.map((r: any) => (
              <tr key={r.id} className="border-t border-navy-100">
                <td className="px-4 py-3">{r.student?.displayName}</td>
                <td className="px-4 py-3">
                  {r.currentScore ?? "�"} {r.currentGrade ?? ""}
                </td>
                <td className="px-4 py-3">
                  {r.requestedScore ?? "�"} {r.requestedGrade ?? ""}
                </td>
                <td className="px-4 py-3">{r.reason}</td>
                <td className="px-4 py-3 flex gap-2">
                  <button
                    type="button"
                    className="border border-navy-300 px-2 py-1"
                    disabled={review.isPending}
                    onClick={() => review.mutate({ id: r.id, decision: "APPROVE" })}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="border border-red-200 px-2 py-1 text-red-700"
                    disabled={review.isPending}
                    onClick={() => review.mutate({ id: r.id, decision: "REJECT" })}
                  >
                    Reject
                  </button>
                </td>
              </tr>
            ))}
            {!q.isLoading && items.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-navy-600" colSpan={5}>
                  No pending correction requests.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
