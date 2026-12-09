import type { ExamOfficerAssessment } from "@enc/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ClipboardCheck, LoaderCircle, XCircle } from "lucide-react";
import { useState } from "react";
import { fetchExamOfficerAssessments, reviewAssessment } from "../lib/api";

type Tab = "PENDING_APPROVAL" | "DRAFT" | "PUBLISHED" | "ALL";

const tabs: Array<{ value: Tab; label: string }> = [
  { value: "PENDING_APPROVAL", label: "Awaiting approval" },
  { value: "DRAFT", label: "Drafts" },
  { value: "PUBLISHED", label: "Published" },
  { value: "ALL", label: "All" },
];

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function ExamOfficerApprovals() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("PENDING_APPROVAL");
  const [rejecting, setRejecting] = useState<ExamOfficerAssessment | null>(null);
  const [note, setNote] = useState("");
  const assessments = useQuery({
    queryKey: ["exam-officer", "assessments", tab],
    queryFn: () => fetchExamOfficerAssessments(tab),
  });
  const review = useMutation({
    mutationFn: ({
      assessment,
      decision,
      note,
    }: {
      assessment: ExamOfficerAssessment;
      decision: "APPROVE" | "REJECT" | "UNPUBLISH";
      note?: string;
    }) => reviewAssessment(assessment.courseId, assessment.id, { decision, note }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["exam-officer", "assessments"] }),
        queryClient.invalidateQueries({ queryKey: ["exam-officer", "summary"] }),
        queryClient.invalidateQueries({ queryKey: ["assessments"] }),
        queryClient.invalidateQueries({ queryKey: ["gradebook"] }),
      ]);
      setRejecting(null);
      setNote("");
    },
  });

  const items = assessments.data?.items ?? [];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-navy-600">Assessment governance</p>
        <h2 className="text-2xl font-semibold text-navy-950">Assessment approvals</h2>
        <p className="mt-1 max-w-[70ch] text-sm text-navy-600">
          Review submitted assessments, then approve to publish or reject with a note so the
          instructor can revise.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setTab(item.value)}
            className={[
              "min-h-10 rounded-md border px-3 text-sm font-medium",
              tab === item.value
                ? "border-navy-900 bg-navy-900 text-white"
                : "border-navy-300 bg-white text-navy-800 hover:bg-navy-50",
            ].join(" ")}
          >
            {item.label}
          </button>
        ))}
      </div>

      {review.isError ? (
        <div
          role="alert"
          className="border-l-4 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {review.error instanceof Error ? review.error.message : "Could not review assessment."}
        </div>
      ) : null}

      {assessments.isLoading ? (
        <div className="panel-surface flex items-center justify-center gap-2 px-4 py-12 text-sm text-navy-600">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading assessments
        </div>
      ) : null}
      {assessments.isError ? (
        <div className="panel-surface border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800">
          Unable to load assessments.{" "}
          <button
            type="button"
            onClick={() => void assessments.refetch()}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      ) : null}

      {assessments.data ? (
        items.length === 0 ? (
          <div className="panel-surface px-5 py-12 text-center text-sm text-navy-600">
            <ClipboardCheck aria-hidden="true" className="mx-auto mb-2 size-6 text-navy-400" />
            No assessments in this view.
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((assessment) => (
              <section key={assessment.id} className="panel-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-navy-900">{assessment.title}</h3>
                      <StatusBadge status={assessment.status} />
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        {assessment.points} pts
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        {assessment.questionCount ?? 0} questions
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-navy-600">
                      {assessment.course.code} &middot; {assessment.course.title}
                    </p>
                    <p className="mt-1 text-xs text-navy-500">
                      Updated {formatDate(assessment.updatedAt)}
                      {assessment.approvedBy
                        ? ` \u00b7 Approved by ${assessment.approvedBy.displayName}`
                        : ""}
                    </p>
                    {assessment.approvalNote ? (
                      <p className="mt-2 rounded border-l-2 border-navy-300 bg-navy-50 px-3 py-2 text-xs text-navy-700">
                        Review note: {assessment.approvalNote}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {assessment.status === "PENDING_APPROVAL" ? (
                      <button
                        type="button"
                        disabled={review.isPending}
                        onClick={() => review.mutate({ assessment, decision: "APPROVE" })}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-emerald-700 px-3 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                      >
                        <CheckCircle2 aria-hidden="true" className="size-4" />
                        Approve &amp; publish
                      </button>
                    ) : null}
                    {assessment.status === "PENDING_APPROVAL" || assessment.status === "PUBLISHED" ? (
                      <button
                        type="button"
                        disabled={review.isPending}
                        onClick={() => {
                          setRejecting(assessment);
                          setNote("");
                          review.reset();
                        }}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-red-300 px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <XCircle aria-hidden="true" className="size-4" />
                        {assessment.status === "PUBLISHED" ? "Unpublish" : "Reject"}
                      </button>
                    ) : null}
                  </div>
                </div>
              </section>
            ))}
          </div>
        )
      ) : null}

      {rejecting ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md bg-white">
            <div className="border-b border-navy-200 px-5 py-4">
              <h3 className="font-semibold">
                {rejecting.status === "PUBLISHED" ? "Unpublish assessment" : "Reject assessment"}
              </h3>
              <p className="mt-1 text-sm text-navy-600">
                {rejecting.course.code} &middot; {rejecting.title}
              </p>
            </div>
            <div className="space-y-4 p-5">
              <label className="block text-sm font-medium">
                Note for the instructor
                <textarea
                  rows={3}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder={rejecting.status === "PUBLISHED" ? "Explain why this published assessment is being unpublished" : "Explain what must change before this can be approved"}
                  className="mt-1 w-full border border-navy-300 p-3"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejecting(null)}
                  className="min-h-10 border border-navy-300 px-4"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={review.isPending || note.trim().length < 1}
                  onClick={() =>
                    review.mutate({
                      assessment: rejecting,
                      decision: rejecting.status === "PUBLISHED" ? "UNPUBLISH" : "REJECT",
                      note: note.trim(),
                    })
                  }
                  className="min-h-10 bg-red-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {review.isPending ? "Saving..." : "Confirm"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StatusBadge({ status }: { status: ExamOfficerAssessment["status"] }) {
  if (status === "PUBLISHED") {
    return (
      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
        Published
      </span>
    );
  }
  if (status === "PENDING_APPROVAL") {
    return (
      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
        Awaiting approval
      </span>
    );
  }
  return (
    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
      Draft
    </span>
  );
}
