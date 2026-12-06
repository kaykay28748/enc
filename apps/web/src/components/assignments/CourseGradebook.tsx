import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { fetchGradebook, updateGradebookItemVisibility } from "../../lib/api";

export function CourseGradebook({ courseId }: { courseId: string }) {
  const queryClient = useQueryClient();
  const gradebook = useQuery({
    queryKey: ["gradebook", courseId],
    queryFn: () => fetchGradebook(courseId),
  });
  const visibility = useMutation({
    mutationFn: ({ itemId, releasedToStudents }: { itemId: string; releasedToStudents: boolean }) =>
      updateGradebookItemVisibility(courseId, itemId, { releasedToStudents }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["gradebook", courseId] });
    },
  });

  function exportCsv() {
    const data = gradebook.data;
    if (!data) return;
    const header = ["Student", "Email", ...data.items.map((i) => `${i.title} (${i.points})`)];
    const rows = data.students.map((s) => {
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

  return (
    <section className="panel-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h3 className="font-semibold">Grades</h3>
          <p className="text-sm text-slate-500">
            Points-based grades for active enrolled students.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={!gradebook.data}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download aria-hidden="true" className="size-4" />
          Export CSV
        </button>
      </div>

      {gradebook.isPending ? (
        <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500">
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

      {gradebook.data ? (
        gradebook.data.items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">
            No graded items yet. Create an assignment or assessment to start grading.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-slate-600">Student</th>
                  {gradebook.data.items.map((item) => (
                    <th key={item.id} className="px-4 py-3 text-left font-medium text-slate-600">
                      <div>{item.title}</div>
                      <div className="text-xs font-normal text-slate-400 tabular-nums">
                        {item.points} pts
                      </div>
                      <div className="mt-2">
                        <p className="mb-1 text-xs font-normal text-slate-500">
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
                          className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-50"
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
              <tbody className="divide-y divide-slate-100">
                {gradebook.data.students.length === 0 ? (
                  <tr>
                    <td
                      colSpan={gradebook.data.items.length + 1}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No active student enrollments.
                    </td>
                  </tr>
                ) : (
                  gradebook.data.students.map((student) => (
                    <tr key={student.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{student.displayName}</div>
                        <div className="text-xs text-slate-500">{student.email}</div>
                      </td>
                      {gradebook.data.items.map((item) => {
                        const grade = item.grades.find((g) => g.studentId === student.id);
                        return (
                          <td key={item.id} className="px-4 py-3 text-slate-700 tabular-nums">
                            {grade ? (
                              `${grade.score} / ${item.points}`
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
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
    </section>
  );
}
