import { useQuery } from "@tanstack/react-query";
import { fetchExamOfficerAudit } from "../lib/api";

export function ExamOfficerAudit() {
  const q = useQuery({ queryKey: ["exam-officer", "audit"], queryFn: fetchExamOfficerAudit });
  const items = (q.data as any)?.items ?? [];
  return (
    <div className="space-y-4">
      <div>
        <h2 className="page-title">Audit trail</h2>
      </div>
      {q.isError ? <div className="notice notice-danger">Unable to load audit trail.</div> : null}
      <div className="panel-surface overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-navy-50 text-left">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a: any) => (
              <tr key={a.id} className="border-t border-navy-100">
                <td className="px-4 py-3">{new Date(a.createdAt).toLocaleString()}</td>
                <td className="px-4 py-3">{a.actor?.displayName ?? "System"}</td>
                <td className="px-4 py-3">{a.action}</td>
                <td className="px-4 py-3">{a.entityType}</td>
              </tr>
            ))}
            {!q.isLoading && items.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-navy-600" colSpan={4}>
                  No audit events.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
