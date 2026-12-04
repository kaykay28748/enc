import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { fetchAssignments } from "../../lib/api";

function formatDue(dueAt: string | null) {
  if (!dueAt) return "No due date";
  return new Date(dueAt).toLocaleString();
}

export function StudentGrades({ courseId }: { courseId: string }) {
  const assignments = useQuery({
    queryKey: ["assignments", courseId],
    queryFn: () => fetchAssignments(courseId),
  });

  if (assignments.isPending) {
    return (
      <section className="rounded-lg border border-slate-200 bg-white px-4 py-10 text-sm text-slate-500">
        <div className="flex items-center justify-center gap-2">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading grades
        </div>
      </section>
    );
  }

  if (assignments.isError) {
    return (
      <section className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-sm text-red-700">
        {assignments.error instanceof Error ? assignments.error.message : "Could not load grades."}
      </section>
    );
  }

  const items = assignments.data.items;
  const graded = items.filter((a) => a.mySubmission?.grade);
  const totalScore = graded.reduce((sum, a) => sum + (a.mySubmission?.grade?.score ?? 0), 0);
  const totalPossible = graded.reduce((sum, a) => sum + a.points, 0);
  const percent = totalPossible > 0 ? (totalScore / totalPossible) * 100 : null;

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-4 py-4">
        <div>
          <h3 className="font-semibold">My grades</h3>
          <p className="text-sm text-slate-500">Your scores and feedback for this course.</p>
        </div>
        <div className="rounded-md bg-slate-50 px-4 py-3 text-sm">
          <p className="text-slate-500">Course grade</p>
          <p className="mt-1 font-semibold text-navy-900">
            {percent !== null ? `${percent.toFixed(2)}%` : "Not yet available"}
          </p>
          <p className="text-xs text-slate-500">
            {totalPossible > 0
              ? `${totalScore} / ${totalPossible} points graded`
              : "No graded items yet"}
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-slate-500">No graded items yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-slate-600">Grade item</th>
                <th className="px-4 py-3 text-left font-medium text-slate-600">Due date</th>
                <th className="px-4 py-3 text-left font-medium text-slate-600">Grade</th>
                <th className="px-4 py-3 text-left font-medium text-slate-600">Comments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((a) => {
                const grade = a.mySubmission?.grade;
                return (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{a.title}</td>
                    <td className="px-4 py-3 text-slate-600">{formatDue(a.dueAt)}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {grade ? (
                        <span>
                          {grade.score} / {a.points}
                        </span>
                      ) : (
                        <span className="text-slate-400">Not graded</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {grade?.feedback ?? <span className="text-slate-400">-</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-slate-200 bg-slate-50">
              <tr>
                <td className="px-4 py-3 font-semibold text-slate-900">Course total</td>
                <td className="px-4 py-3" />
                <td className="px-4 py-3 font-semibold text-slate-900">
                  {totalPossible > 0 ? (
                    `${totalScore} / ${totalPossible}`
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-700">
                  {percent !== null ? (
                    `${percent.toFixed(2)}%`
                  ) : (
                    <span className="text-slate-400">No grades yet</span>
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
