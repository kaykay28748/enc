import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { fetchStudentGradebook } from "../../lib/api";

function formatDue(dueAt: string | null) {
  if (!dueAt) return "No due date";
  return new Date(dueAt).toLocaleString();
}

export function StudentGrades({ courseId }: { courseId: string }) {
  const gradebook = useQuery({
    queryKey: ["student-gradebook", courseId],
    queryFn: () => fetchStudentGradebook(courseId),
  });

  if (gradebook.isPending) {
    return (
      <section className="panel-surface px-4 py-10 text-sm text-navy-500">
        <div className="flex items-center justify-center gap-2">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading grades
        </div>
      </section>
    );
  }

  if (gradebook.isError) {
    return (
      <section className="notice notice-danger">
        {gradebook.error instanceof Error ? gradebook.error.message : "Could not load grades."}
      </section>
    );
  }

  const items = gradebook.data.items;
  const graded = items.filter((item) => item.score !== null);
  const totalScore = graded.reduce((sum, item) => sum + (item.score ?? 0), 0);
  const totalPossible = graded.reduce((sum, item) => sum + item.points, 0);
  const percent = totalPossible > 0 ? (totalScore / totalPossible) * 100 : null;

  return (
    <section className="panel-surface overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-navy-200 px-4 py-4">
        <div>
          <h3 className="font-semibold">My grades</h3>
          <p className="text-sm text-navy-500">Your scores and feedback for this course.</p>
        </div>
        <div className="rounded-sm bg-navy-50 px-4 py-3 text-sm">
          <p className="text-navy-500">Course grade</p>
          <p className="mt-1 font-semibold text-navy-900 tabular-nums">
            {percent !== null ? `${percent.toFixed(2)}%` : "Not yet available"}
          </p>
          <p className="text-xs text-navy-500 tabular-nums">
            {totalPossible > 0
              ? `${totalScore} / ${totalPossible} points graded`
              : "No graded items yet"}
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-navy-500">
          No gradebook items have been released yet.
        </p>
      ) : (
        <div className="table-scroll">
          <table className="data-table min-w-full divide-y divide-navy-200 text-sm table-sticky-first">
            <thead className="bg-navy-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-navy-600">Grade item</th>
                <th className="px-4 py-3 text-left font-medium text-navy-600">Due date</th>
                <th className="px-4 py-3 text-left font-medium text-navy-600">Grade</th>
                <th className="px-4 py-3 text-left font-medium text-navy-600">Comments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-100">
              {items.map((item) => {
                return (
                  <tr key={item.id}>
                    <td className="px-4 py-3 font-medium text-navy-900">{item.title}</td>
                    <td className="px-4 py-3 text-navy-600">{formatDue(item.dueAt)}</td>
                    <td className="px-4 py-3 text-navy-700 tabular-nums">
                      {item.score !== null ? (
                        <span>
                          {item.score} / {item.points}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-sm border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900">
                          Not graded
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-navy-600">
                      {item.feedback ?? <span className="text-navy-500">-</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-navy-200 bg-navy-50">
              <tr>
                <td className="px-4 py-3 font-semibold text-navy-900">Course total</td>
                <td className="px-4 py-3" />
                <td className="px-4 py-3 font-semibold text-navy-900 tabular-nums">
                  {totalPossible > 0 ? (
                    `${totalScore} / ${totalPossible}`
                  ) : (
                    <span className="text-navy-500">-</span>
                  )}
                </td>
                <td className="px-4 py-3 text-navy-700 tabular-nums">
                  {percent !== null ? (
                    `${percent.toFixed(2)}%`
                  ) : (
                    <span className="text-navy-500">No grades yet</span>
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
