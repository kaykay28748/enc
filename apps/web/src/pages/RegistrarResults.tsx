import { useQuery } from "@tanstack/react-query";
import { fetchExamOfficerResultSubmissions } from "../lib/api";

export function RegistrarResults() {
  const q = useQuery({
    queryKey: ["registrar", "results"],
    queryFn: () => fetchExamOfficerResultSubmissions("ALL"),
  });
  const items = ((q.data as any)?.items ?? []).filter((s: any) =>
    [
      "APPROVED",
      "LOCKED",
      "PUBLISHED",
      "SUBMITTED",
      "RESUBMITTED",
      "UNDER_REVIEW",
      "CORRECTION_REQUIRED",
    ].includes(s.status),
  );
  return (
    <div className="space-y-4">
      <div>
        <h2 className="page-title">Course results (read-only)</h2>
      </div>
      <div className="panel-surface overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-navy-50 text-left">
            <tr>
              <th className="px-4 py-3">Course</th>
              <th className="px-4 py-3">Term</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Published</th>
            </tr>
          </thead>
          <tbody>
            {items.map((s: any) => (
              <tr key={s.id} className="border-t border-navy-100">
                <td className="px-4 py-3">
                  {s.course?.code} {s.course?.title}
                </td>
                <td className="px-4 py-3">{s.term?.name}</td>
                <td className="px-4 py-3">{s.status}</td>
                <td className="px-4 py-3">
                  {s.publishedAt ? new Date(s.publishedAt).toLocaleDateString() : "—"}
                </td>
              </tr>
            ))}
            {!q.isLoading && items.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-navy-600" colSpan={4}>
                  No result submissions visible.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
