import { useQuery } from "@tanstack/react-query";
import { Award, LoaderCircle } from "lucide-react";
import { fetchCourseResultSubmission, fetchCourses } from "../lib/api";

function ResultCard({ courseId, code, title }: { courseId: string; code: string; title: string }) {
  const q = useQuery({
    queryKey: ["course-result-submission", courseId],
    queryFn: () => fetchCourseResultSubmission(courseId),
  });
  const s = (q.data as any)?.submission as any;
  const published = s?.status === "PUBLISHED";
  return (
    <div className="panel-surface p-4">
      <p className="text-xs font-medium text-navy-500">{code}</p>
      <h3 className="font-semibold text-navy-900">{title}</h3>
      {q.isPending ? (
        <p className="mt-3 text-sm text-navy-500 flex items-center gap-2">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          Loading...
        </p>
      ) : q.isError ? (
        <p className="mt-3 text-sm text-red-700">Could not load official result.</p>
      ) : published && s?.myRecord ? (
        <div className="mt-3 rounded-sm bg-emerald-50 px-3 py-3 text-sm text-emerald-900">
          <p className="font-medium">Published final result</p>
          <p className="mt-1">
            Grade: <span className="font-semibold">{s.myRecord.finalGrade ?? "-"}</span>
            {s.myRecord.totalScore != null ? ` (${s.myRecord.totalScore}%)` : ""}
          </p>
          {s.myRecord.remark ? <p className="mt-1 text-emerald-800">{s.myRecord.remark}</p> : null}
        </div>
      ) : published ? (
        <p className="mt-3 text-sm text-navy-600">
          Official final result is published. No record is available for your account.
        </p>
      ) : (
        <p className="mt-3 text-sm text-navy-600">
          Official final result has not been published yet.
        </p>
      )}
    </div>
  );
}

export function OfficialResults() {
  const courses = useQuery({
    queryKey: ["courses", "official-results"],
    queryFn: () => fetchCourses({ page: 1, pageSize: 50 }),
  });
  const items = courses.data?.items ?? [];
  return (
    <div className="space-y-6">
      <p className="max-w-[70ch] text-sm leading-6 text-navy-600">
        Official final course results appear here only after they are published by the Exam Officer.
      </p>
      {courses.isPending ? (
        <div className="panel-surface flex items-center justify-center gap-2 py-14 text-sm text-navy-500">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading courses
        </div>
      ) : null}
      {courses.isError ? (
        <div className="notice notice-danger">
          {courses.error instanceof Error ? courses.error.message : "Could not load courses."}
        </div>
      ) : null}
      {items.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((c) => (
            <ResultCard key={c.id} courseId={c.id} code={c.code} title={c.title} />
          ))}
        </div>
      ) : null}
      {courses.data && items.length === 0 ? (
        <div className="panel-surface px-4 py-10 text-center text-sm text-navy-500">
          <Award className="mx-auto mb-2 size-5 text-navy-500" aria-hidden="true" />
          No enrolled courses available yet.
        </div>
      ) : null}
    </div>
  );
}
