import type {
  CreateExamScheduleInput,
  ExamSchedule,
  UpdateExamScheduleInput,
} from "@enc/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Lock, TriangleAlert, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import {
  createExamSchedule,
  fetchCourses,
  fetchExamSchedules,
  fetchSchedulableExams,
  updateExamLock,
  updateExamSchedule,
} from "../lib/api";

function formatGMT(value: string) {
  const formatted = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
  return `${formatted} GMT`;
}
function dateInput(value: string) {
  return value ? new Date(value).toISOString().slice(0, 16) : "";
}
function utcISOString(value: string) {
  const [date, time] = value.split("T");
  return new Date(`${date}T${time}:00Z`).toISOString();
}

export function RegistrarExamSchedule() {
  return <ExamScheduleWorkspace mode="registrar" />;
}

export function ExamOfficerExamSchedule() {
  return <ExamScheduleWorkspace mode="examOfficer" />;
}

function ExamScheduleWorkspace({ mode }: { mode: "registrar" | "examOfficer" }) {
  const isExamOfficer = mode === "examOfficer";
  const qc = useQueryClient();
  const schedules = useQuery({
    queryKey: ["registrar", "exam-schedules"],
    queryFn: fetchExamSchedules,
  });
  const courses = useQuery({
    queryKey: ["exam-courses", isExamOfficer ? "all" : "promotional"],
    queryFn: () =>
      fetchCourses(
        isExamOfficer ? { page: 1, pageSize: 100 } : { page: 1, pageSize: 100, isPromotional: true },
      ),
  });
  const [courseId, setCourseId] = useState("");
  const [modal, setModal] = useState<
    { kind: "create" } | { kind: "edit"; exam: ExamSchedule } | null
  >(null);
  const [unlockTarget, setUnlockTarget] = useState<ExamSchedule | null>(null);
  const [unlockReason, setUnlockReason] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!courseId && courses.data?.items.length) setCourseId(courses.data.items[0].id);
  }, [courseId, courses.data]);
  const save = useMutation({
    mutationFn: (
      input:
        | { kind: "create"; data: CreateExamScheduleInput }
        | { kind: "edit"; examId: string; data: UpdateExamScheduleInput },
    ) =>
      input.kind === "create"
        ? createExamSchedule(courseId, input.data)
        : updateExamSchedule(input.examId, input.data),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["registrar", "exam-schedules"] }),
        qc.invalidateQueries({ queryKey: ["registrar", "schedulable"] }),
        qc.invalidateQueries({ queryKey: ["registrar", "summary"] }),
        qc.invalidateQueries({ queryKey: ["exam-officer", "summary"] }),
      ]);
      setModal(null);
      setNotice("Exam schedule saved.");
    },
  });
  const lock = useMutation({
    mutationFn: ({
      examId,
      lockStatus,
      reason,
    }: {
      examId: string;
      lockStatus: "DRAFT" | "APPROVED_LOCKED";
      reason?: string;
    }) => updateExamLock(examId, { lockStatus, reason }),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["registrar", "exam-schedules"] }),
        qc.invalidateQueries({ queryKey: ["registrar", "summary"] }),
        qc.invalidateQueries({ queryKey: ["exam-officer", "summary"] }),
      ]);
      setUnlockTarget(null);
      setUnlockReason("");
      setNotice(
        variables.lockStatus === "APPROVED_LOCKED"
          ? "Exam approved and locked."
          : "Exam unlocked for editing.",
      );
    },
  });

  if (schedules.isLoading || courses.isLoading) {
    return (
      <div
        role="status"
        className="panel-surface h-64 animate-pulse bg-slate-100"
        aria-label="Loading exam schedules"
      />
    );
  }
  if (schedules.isError || courses.isError) {
    return (
      <div
        role="alert"
        className="panel-surface border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
      >
        Unable to load exam schedules.{" "}
        <button
          type="button"
          onClick={() => {
            void schedules.refetch();
            void courses.refetch();
          }}
          className="underline"
        >
          Retry
        </button>
      </div>
    );
  }
  const items = courseId
    ? schedules.data!.items.filter((exam) => exam.course.id === courseId)
    : schedules.data!.items;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-navy-600">Assessment calendar</p>
          <h2 className="text-2xl font-semibold">Exam schedule</h2>
        </div>
        <button
          type="button"
          onClick={() => setModal({ kind: "create" })}
          disabled={!courseId}
          className="inline-flex min-h-11 items-center gap-2 rounded-md bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          <CalendarClock className="size-4" />
          Schedule exam
        </button>
      </div>
      {notice ? (
        <div
          role="status"
          className="border-l-4 border-emerald-600 bg-emerald-50 px-4 py-3 text-sm"
        >
          {notice}
        </div>
      ) : null}
      <div className="panel-surface p-4">
        <label className="block max-w-md text-sm font-medium">
          Promotional course
          <select
            value={courseId}
            onChange={(event) => setCourseId(event.target.value)}
            className="mt-1 min-h-10 w-full border border-navy-300 px-3"
          >
            <option value="">All courses</option>
            {courses.data?.items.map((course) => (
              <option key={course.id} value={course.id}>
                {course.code} · {course.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {items.length ? (
        <div className="panel-surface overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-navy-50 text-xs uppercase text-navy-600">
              <tr>
                <th className="px-4 py-3">Exam</th>
                <th className="px-4 py-3">Window (GMT)</th>
                <th className="px-4 py-3">Venue</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-100">
              {items.map((exam) => (
                <tr key={exam.id}>
                  <td className="px-4 py-4">
                    <p className="font-semibold">{exam.examTitle}</p>
                    <p className="text-xs text-navy-600">
                      {exam.course.code} · {exam.course.title}
                    </p>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <p>{formatGMT(exam.startAt)}</p>
                    <p className="text-xs text-navy-600">
                      {exam.durationMinutes} minutes · ends {formatGMT(exam.endAt)}
                    </p>
                  </td>
                  <td className="px-4 py-4">{exam.venue}</td>
                  <td className="px-4 py-4">
                    {exam.lockStatus === "APPROVED_LOCKED" ? (
                      <span className="inline-flex items-center gap-1 border border-navy-300 px-2 py-1 text-xs font-semibold">
                        <Lock className="size-3" />
                        Locked
                      </span>
                    ) : (
                      <span className="border border-navy-200 bg-navy-50 px-2 py-1 text-xs font-semibold">
                        Draft
                      </span>
                    )}{" "}
                    {exam.hasConflict ? (
                      <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                        <TriangleAlert className="size-3" />
                        Conflict
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-4 text-right">
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setModal({ kind: "edit", exam })}
                        className="font-semibold underline"
                      >
                        Edit
                      </button>
                      {isExamOfficer ? (
                        exam.lockStatus === "APPROVED_LOCKED" ? (
                          <button
                            type="button"
                            disabled={lock.isPending}
                            onClick={() => {
                              setUnlockTarget(exam);
                              setUnlockReason("");
                            }}
                            className="font-semibold underline disabled:opacity-50"
                          >
                            Unlock
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={lock.isPending}
                            onClick={() =>
                              lock.mutate({ examId: exam.id, lockStatus: "APPROVED_LOCKED" })
                            }
                            className="inline-flex items-center gap-1 font-semibold underline disabled:opacity-50"
                          >
                            <Lock className="size-3" />
                            Approve &amp; lock
                          </button>
                        )
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="panel-surface px-5 py-12 text-center">
          <p className="font-semibold">No exam schedules</p>
          {courseId ? (
            <button
              type="button"
              onClick={() => setModal({ kind: "create" })}
              className="mt-3 text-sm font-semibold underline"
            >
              Schedule an exam
            </button>
          ) : null}
        </div>
      )}
      {modal ? (
        <ExamModal
          modal={modal}
          courseId={courseId}
          onClose={() => setModal(null)}
          onSave={(input) => save.mutate(input)}
          pending={save.isPending}
          error={
            save.isError
              ? save.error instanceof Error
                ? save.error.message
                : "Schedule failed."
              : ""
          }
        />
      ) : null}
      {lock.isError ? (
        <div
          role="alert"
          className="border-l-4 border-red-600 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {lock.error instanceof Error ? lock.error.message : "Could not update the lock."}
        </div>
      ) : null}
      {unlockTarget ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md bg-white">
            <div className="border-b border-navy-200 px-5 py-4">
              <h3 className="font-semibold">Unlock exam schedule</h3>
              <p className="mt-1 text-sm text-navy-600">
                {unlockTarget.course.code} &middot; {unlockTarget.examTitle}
              </p>
            </div>
            <div className="space-y-4 p-5">
              <label className="block text-sm font-medium">
                Reason
                <textarea
                  required
                  rows={3}
                  value={unlockReason}
                  onChange={(event) => setUnlockReason(event.target.value)}
                  placeholder="Explain why this approved exam must be reopened"
                  className="mt-1 w-full border border-navy-300 p-3"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUnlockTarget(null)}
                  className="min-h-10 border border-navy-300 px-4"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={lock.isPending || unlockReason.trim().length < 1}
                  onClick={() =>
                    lock.mutate({
                      examId: unlockTarget.id,
                      lockStatus: "DRAFT",
                      reason: unlockReason.trim(),
                    })
                  }
                  className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {lock.isPending ? "Unlocking..." : "Unlock exam"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ExamModal({
  modal,
  courseId,
  onClose,
  onSave,
  pending,
  error,
}: {
  modal: { kind: "create" } | { kind: "edit"; exam: ExamSchedule };
  courseId: string;
  onClose(): void;
  onSave(
    input:
      | { kind: "create"; data: CreateExamScheduleInput }
      | { kind: "edit"; examId: string; data: UpdateExamScheduleInput },
  ): void;
  pending: boolean;
  error: string;
}) {
  const editing = modal.kind === "edit";
  const exam = editing ? modal.exam : null;
  const schedulable = useQuery({
    queryKey: ["registrar", "schedulable", courseId],
    queryFn: () => fetchSchedulableExams(courseId),
    enabled: Boolean(courseId) && !editing,
  });
  const [assessmentId, setAssessmentId] = useState(exam?.assessmentId ?? "");
  const [starts, setStarts] = useState(dateInput(exam?.startAt ?? ""));
  const [ends, setEnds] = useState(dateInput(exam?.endAt ?? ""));
  const [duration, setDuration] = useState(String(exam?.durationMinutes ?? 60));
  const [venue, setVenue] = useState(exam?.venue ?? "");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!editing && schedulable.data?.items.length && !assessmentId) {
      setAssessmentId(schedulable.data.items[0].id);
    }
  }, [assessmentId, editing, schedulable.data]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const start = utcISOString(starts);
    const end = utcISOString(ends);
    if (editing) {
      const locked = exam!.lockStatus === "APPROVED_LOCKED";
      const startMs = exam!.startAt ? Date.parse(exam!.startAt) : 0;
      const within2 =
        locked && startMs - Date.now() <= 2 * 60 * 60 * 1000 && startMs - Date.now() >= 0;
      if (within2 && !reason.trim()) {
        return;
      }
      const within24 = Math.abs(Date.parse(start) - Date.now()) <= 24 * 60 * 60 * 1000;
      if (within24 && !confirm) {
        setConfirm(true);
        return;
      }
      onSave({
        kind: "edit",
        examId: exam!.id,
        data: {
          startAt: start,
          endAt: end,
          durationMinutes: Number(duration),
          venue,
          reason: reason.trim() || undefined,
        },
      });
    } else {
      onSave({
        kind: "create",
        data: {
          assessmentId,
          startAt: start,
          endAt: end,
          durationMinutes: Number(duration),
          venue,
        },
      });
    }
  }

  const locked = editing && exam!.lockStatus === "APPROVED_LOCKED";
  const startMs = editing && exam?.startAt ? Date.parse(exam.startAt) - Date.now() : Infinity;
  const requireReason = locked && startMs >= 0 && startMs <= 2 * 60 * 60 * 1000;

  if (confirm) {
    return (
      <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Confirm schedule change"
          className="w-full max-w-md bg-white"
        >
          <div className="border-b border-navy-200 px-5 py-4">
            <h3 className="font-semibold">Confirm schedule change</h3>
          </div>
          <div className="p-5">
            <p className="text-sm text-navy-700">
              This change is within 24 hours of the scheduled exam.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirm(false)}
                className="min-h-10 border border-navy-300 px-4"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirm(false);
                  onSave({
                    kind: "edit",
                    examId: exam!.id,
                    data: {
                      startAt: utcISOString(starts),
                      endAt: utcISOString(ends),
                      durationMinutes: Number(duration),
                      venue,
                      reason: reason.trim() || undefined,
                    },
                  });
                }}
                className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white"
              >
                Confirm change
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy-950/55 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editing ? "Edit exam schedule" : "Create exam schedule"}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto bg-white"
      >
        <div className="flex justify-between border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">{editing ? "Edit exam schedule" : "Schedule exam"}</h3>
          <button type="button" aria-label="Close" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
        <form onSubmit={submit} className="space-y-4 p-5">
          {!editing ? (
            <label className="block text-sm font-medium">
              Assessment
              <select
                required
                value={assessmentId}
                onChange={(event) => setAssessmentId(event.target.value)}
                className="mt-1 min-h-10 w-full border border-navy-300 px-3"
              >
                <option value="">Select assessment</option>
                {schedulable.data?.items.map((assessment) => (
                  <option key={assessment.id} value={assessment.id}>
                    {assessment.title}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="border-l-4 border-navy-700 bg-navy-50 px-3 py-2 text-sm">
              <b>{exam!.examTitle}</b>
              {locked ? " · Approved and locked" : ""}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Start (GMT)
              <input
                required
                type="datetime-local"
                value={starts}
                onChange={(event) => setStarts(event.target.value)}
                className="mt-1 min-h-10 w-full border border-navy-300 px-3"
              />
            </label>
            <label className="text-sm font-medium">
              End (GMT)
              <input
                required
                type="datetime-local"
                value={ends}
                onChange={(event) => setEnds(event.target.value)}
                className="mt-1 min-h-10 w-full border border-navy-300 px-3"
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Duration (minutes)
              <input
                required
                type="number"
                min="1"
                max="1440"
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                className="mt-1 min-h-10 w-full border border-navy-300 px-3"
              />
            </label>
            <label className="text-sm font-medium">
              Venue
              <input
                required
                value={venue}
                onChange={(event) => setVenue(event.target.value)}
                className="mt-1 min-h-10 w-full border border-navy-300 px-3"
              />
            </label>
          </div>
          {editing ? (
            <div className="space-y-2">
              {locked && requireReason ? (
                <div className="border-l-4 border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  This approved/locked exam is within 2 hours. A reason is required. It will be
                  recorded with the schedule change; notification delivery is unavailable, so
                  notification remains manual.
                </div>
              ) : null}
              <label className="block text-sm font-medium">
                Reason {requireReason ? "(required)" : ""}
                <textarea
                  required={requireReason}
                  rows={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="mt-1 w-full border border-navy-300 p-3"
                />
              </label>
            </div>
          ) : null}
          {error ? (
            <div
              role="alert"
              className="border-l-4 border-red-600 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {error}
            </div>
          ) : null}
          <div className="flex justify-end gap-2 border-t border-navy-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 border border-navy-300 px-4"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="min-h-10 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {pending ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
