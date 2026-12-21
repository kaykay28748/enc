import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { fetchExamOfficerResultSubmissions } from "../lib/api";

export function ExamOfficerResultSubmissions() {
  const q = useQuery({
    queryKey: ["exam-officer", "results-submissions"],
    queryFn: () => fetchExamOfficerResultSubmissions("ALL"),
  });
  const items = (q.data as any)?.items ?? [];
  return (
    <div className="space-y-4">
      <div>
        <h2 className="page-title">Course results submissions</h2>
      </div>
      {q.isLoading ? <div className="panel-surface p-5 text-sm">Loading...</div> : null}
      {q.isError ? (
        <div className="notice notice-danger">
          Unable to load submissions.{" "}
          <button type="button" className="underline" onClick={() => void q.refetch()}>
            Retry
          </button>
        </div>
      ) : null}
      <div className="panel-surface overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-navy-50 text-left">
            <tr>
              <th className="px-4 py-3">Course</th>
              <th className="px-4 py-3">Term</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Submitted</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {items.map((s: any) => (
              <tr key={s.id} className="border-t border-navy-100">
                <td className="px-4 py-3 font-medium">
                  {s.course?.code} {s.course?.title}
                </td>
                <td className="px-4 py-3">{s.term?.name}</td>
                <td className="px-4 py-3">{s.status}</td>
                <td className="px-4 py-3">
                  {s.submittedAt ? new Date(s.submittedAt).toLocaleString() : "�"}
                </td>
                <td className="px-4 py-3">
                  <Link className="underline" to={`/exam-officer/final-grades?submission=${s.id}`}>
                    Open
                  </Link>
                </td>
              </tr>
            ))}
            {!q.isLoading && items.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-navy-600" colSpan={5}>
                  No submissions found.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
