import type { Assignment, Attachment } from "@enc/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  ClipboardList,
  FileText,
  LoaderCircle,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  attachmentDownloadUrl,
  createAssignment,
  deleteAssignment,
  deleteAssignmentAttachment,
  deleteSubmissionAttachment,
  fetchAssignments,
  fetchSubmissions,
  gradeSubmission,
  submitAssignment,
  updateAssignment,
  uploadAssignmentAttachments,
  uploadSubmissionAttachments,
} from "../../lib/api";

interface Props {
  courseId: string;
  canManage: boolean;
  isStudent: boolean;
}

type Editor = { assignment?: Assignment } | null;

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function AttachmentLinks({
  courseId,
  attachments,
  label,
}: {
  courseId: string;
  attachments: Attachment[];
  label: string;
}) {
  if (attachments.length === 0) return null;
  return (
    <div className="mt-2">
      <p className="text-xs font-medium text-navy-500">{label}</p>
      <ul className="mt-1 space-y-1">
        {attachments.map((att) => (
          <li key={att.id} className="flex flex-wrap items-center gap-2 text-sm">
            <a
              href={attachmentDownloadUrl(courseId, att.id)}
              download={att.fileName}
              className="inline-flex max-w-full items-center gap-1.5 text-navy-700 underline decoration-navy-300 underline-offset-2 hover:text-navy-900 hover:decoration-navy-600"
            >
              <Paperclip aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="break-all">{att.fileName}</span>
            </a>
            <span className="text-xs text-navy-500">({formatBytes(att.sizeBytes)})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AttachmentPicker({
  courseId,
  existing,
  removedIds,
  pendingFiles,
  onToggleRemove,
  onAddFiles,
  onRemovePending,
  disabled = false,
  inputLabel = "Add files",
}: {
  courseId: string;
  existing: Attachment[];
  removedIds: string[];
  pendingFiles: File[];
  onToggleRemove: (attachmentId: string) => void;
  onAddFiles: (files: File[]) => void;
  onRemovePending: (index: number) => void;
  disabled?: boolean;
  inputLabel?: string;
}) {
  return (
    <div className="rounded-sm border border-dashed border-navy-300 bg-white p-3">
      {existing.length === 0 && pendingFiles.length === 0 ? (
        <p className="mb-2 text-xs text-navy-500">No files attached.</p>
      ) : (
        <ul className="mb-3 space-y-1.5">
          {existing.map((att) => {
            const marked = removedIds.includes(att.id);
            return (
              <li
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <FileText aria-hidden="true" className="size-3.5 shrink-0 text-navy-500" />
                  {marked ? (
                    <span className="break-all text-navy-400 line-through">{att.fileName}</span>
                  ) : (
                    <a
                      href={attachmentDownloadUrl(courseId, att.id)}
                      download={att.fileName}
                      className="break-all text-navy-700 underline decoration-navy-300 underline-offset-2 hover:text-navy-900"
                    >
                      {att.fileName}
                    </a>
                  )}
                  <span className="text-xs text-navy-500">
                    ({formatBytes(att.sizeBytes)}
                    {marked ? ", will remove on save" : ""})
                  </span>
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onToggleRemove(att.id)}
                  className="rounded-sm px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  {marked ? "Undo" : "Remove"}
                </button>
              </li>
            );
          })}
          {pendingFiles.map((file, index) => (
            <li
              key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <FileText aria-hidden="true" className="size-3.5 shrink-0 text-navy-500" />
                <span className="break-all text-navy-800">{file.name}</span>
                <span className="text-xs text-navy-500">({formatBytes(file.size)}, new)</span>
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onRemovePending(index)}
                className="rounded-sm px-2 py-0.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-navy-300 bg-navy-50 px-3 py-1.5 text-sm font-medium text-navy-700 hover:bg-white">
        <Upload aria-hidden="true" className="size-3.5" />
        <span>{inputLabel}</span>
        <input
          type="file"
          multiple
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length > 0) onAddFiles(files);
            e.target.value = "";
          }}
        />
      </label>
      <p className="mt-1.5 text-xs text-navy-500">
        {pendingFiles.length > 0
          ? `${pendingFiles.length} new file${pendingFiles.length === 1 ? "" : "s"} queued — uploaded when you save.`
          : "Max 25 MB per file. Changes apply when you save."}
      </p>
    </div>
  );
}

function mergeFiles(current: File[], incoming: File[]): File[] {
  const next = [...current];
  for (const file of incoming) {
    const exists = next.some(
      (f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified,
    );
    if (!exists) next.push(file);
  }
  return next;
}

function toggleId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

export function CourseAssignmentsManager({ courseId, canManage, isStudent }: Props) {
  const qc = useQueryClient();
  const [editor, setEditor] = useState<Editor>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [points, setPoints] = useState("100");
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>([]);
  const [openSubmission, setOpenSubmission] = useState<string | null>(null);
  const [submissionText, setSubmissionText] = useState("");
  const [pendingSubmissionFiles, setPendingSubmissionFiles] = useState<File[]>([]);
  const [removedSubmissionIds, setRemovedSubmissionIds] = useState<string[]>([]);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [gradeOpen, setGradeOpen] = useState<string | null>(null);

  const assignments = useQuery({
    queryKey: ["assignments", courseId],
    queryFn: () => fetchAssignments(courseId),
  });

  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["assignments", courseId] }),
      qc.invalidateQueries({ queryKey: ["gradebook", courseId] }),
    ]);
  }

  async function applySubmissionPayload(
    assignmentId: string,
    text: string,
    files: File[],
    removedIds: string[],
  ) {
    await submitAssignment(courseId, assignmentId, { content: text || null });
    for (const attachmentId of removedIds) {
      await deleteSubmissionAttachment(courseId, assignmentId, attachmentId);
    }
    if (files.length > 0) {
      await uploadSubmissionAttachments(courseId, assignmentId, files);
    }
  }

  const save = useMutation({
    mutationFn: async (payload: { id?: string; newFiles: File[]; removedIds: string[] }) => {
      const input = {
        title: title.trim(),
        description: description.trim() || null,
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        points: Number(points) || 100,
      };
      const saved = payload.id
        ? await updateAssignment(courseId, payload.id, input)
        : await createAssignment(courseId, input);
      for (const attachmentId of payload.removedIds) {
        await deleteAssignmentAttachment(courseId, saved.id, attachmentId);
      }
      if (payload.newFiles.length > 0) {
        await uploadAssignmentAttachments(courseId, saved.id, payload.newFiles);
      }
      return saved;
    },
    onSuccess: async () => {
      setEditor(null);
      setPendingFiles([]);
      setRemovedAttachmentIds([]);
      await refresh();
    },
    onError: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteAssignment(courseId, id),
    onSuccess: refresh,
  });

  const submit = useMutation({
    mutationFn: (payload: {
      assignmentId: string;
      text: string;
      files: File[];
      removedIds: string[];
    }) =>
      applySubmissionPayload(payload.assignmentId, payload.text, payload.files, payload.removedIds),
    onSuccess: async (_data, vars) => {
      localStorage.removeItem(`assignment-draft:${courseId}:${vars.assignmentId}`);
      setOpenSubmission(null);
      setSubmissionText("");
      setPendingSubmissionFiles([]);
      setRemovedSubmissionIds([]);
      await refresh();
    },
    onError: async () => {
      await qc.invalidateQueries({ queryKey: ["assignments", courseId] });
    },
  });
  const saveDraft = useMutation({
    mutationFn: (payload: {
      assignmentId: string;
      text: string;
      files: File[];
      removedIds: string[];
    }) =>
      applySubmissionPayload(payload.assignmentId, payload.text, payload.files, payload.removedIds),
    onSuccess: async () => {
      setPendingSubmissionFiles([]);
      setRemovedSubmissionIds([]);
      setDraftSavedAt(new Date().toLocaleTimeString());
      await qc.invalidateQueries({ queryKey: ["assignments", courseId] });
    },
  });

  function openNew() {
    setEditor({});
    setTitle("");
    setDescription("");
    setDueAt("");
    setPoints("100");
    setPendingFiles([]);
    setRemovedAttachmentIds([]);
  }

  function openEdit(a: Assignment) {
    setEditor({ assignment: a });
    setTitle(a.title);
    setDescription(a.description ?? "");
    setDueAt(a.dueAt ? a.dueAt.slice(0, 16) : "");
    setPoints(String(a.points));
    setPendingFiles([]);
    setRemovedAttachmentIds([]);
  }

  const items = assignments.data?.items ?? [];
  const error = [save.error, remove.error, submit.error].find(
    (e): e is Error => e instanceof Error,
  )?.message;

  return (
    <section className="panel-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-200 px-4 py-3">
        <div>
          <h3 className="font-semibold">Assignment list</h3>
          <p className="text-sm text-navy-500">
            {canManage
              ? "Create assignments and grade submissions."
              : "Submit work and view your grades."}
          </p>
        </div>
        {canManage ? (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800"
          >
            <Plus aria-hidden="true" className="size-4" />
            Add assignment
          </button>
        ) : null}
      </div>

      {editor ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            save.mutate({
              id: editor.assignment?.id,
              newFiles: pendingFiles,
              removedIds: removedAttachmentIds,
            });
          }}
          className="space-y-3 border-b border-navy-200 bg-navy-50 px-4 py-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm sm:col-span-2">
              <span className="font-medium text-navy-700">Title</span>
              <input
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
              />
            </label>
            <label className="space-y-1 text-sm sm:col-span-2">
              <span className="font-medium text-navy-700">Instructions</span>
              <textarea
                rows={4}
                maxLength={10000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
              />
            </label>
            <div className="space-y-1 text-sm sm:col-span-2">
              <p className="font-medium text-navy-700">Assignment files</p>
              <AttachmentPicker
                courseId={courseId}
                existing={editor.assignment?.attachments ?? []}
                removedIds={removedAttachmentIds}
                pendingFiles={pendingFiles}
                onToggleRemove={(id) => setRemovedAttachmentIds((ids) => toggleId(ids, id))}
                onAddFiles={(files) => setPendingFiles((prev) => mergeFiles(prev, files))}
                onRemovePending={(index) =>
                  setPendingFiles((prev) => prev.filter((_, i) => i !== index))
                }
                disabled={save.isPending}
                inputLabel="Add assignment files"
              />
            </div>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-navy-700">Due date (optional)</span>
              <input
                type="datetime-local"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium text-navy-700">Points</span>
              <input
                type="number"
                min={1}
                max={10000}
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
              />
            </label>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={save.isPending || !title.trim()}
              className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
            >
              {save.isPending ? (
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              ) : null}
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditor(null)}
              className="inline-flex items-center gap-1.5 rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-white"
            >
              <X aria-hidden="true" className="size-4" />
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {error ? (
        <p className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}
      {assignments.isPending ? (
        <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-navy-500">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading assignments
        </div>
      ) : null}
      {assignments.isError ? (
        <div className="px-4 py-10 text-center text-sm text-red-700">
          {assignments.error instanceof Error
            ? assignments.error.message
            : "Could not load assignments."}
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="divide-y divide-navy-200">
          {items.map((a) => (
            <li key={a.id} className="px-4 py-4">
              <div className="flex flex-wrap items-start gap-3">
                <span className="mt-0.5 grid size-8 place-items-center rounded-sm bg-navy-50 text-navy-700">
                  <ClipboardList aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-navy-900">{a.title}</p>
                    <span className="rounded-sm bg-navy-100 px-2 py-0.5 text-xs text-navy-600">
                      {a.points} pts
                    </span>
                    {a.mySubmission ? (
                      <span className="rounded-sm bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        Submitted
                      </span>
                    ) : isStudent && a.dueAt && new Date(a.dueAt).getTime() < Date.now() ? (
                      <span className="rounded-sm bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                        Past due
                      </span>
                    ) : isStudent ? (
                      <span className="rounded-sm bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                        Not submitted
                      </span>
                    ) : null}
                    {a.mySubmission?.grade ? (
                      <span className="rounded-sm bg-navy-50 px-2 py-0.5 text-xs font-medium text-navy-800">
                        Graded: {a.mySubmission.grade.score}/{a.points}
                      </span>
                    ) : null}
                  </div>
                  {a.dueAt ? (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-navy-500">
                      <CalendarClock aria-hidden="true" className="size-3.5" />
                      Due {new Date(a.dueAt).toLocaleString()}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-navy-500">No due date</p>
                  )}
                  {a.description ? (
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-navy-600">
                      {a.description}
                    </p>
                  ) : null}
                  <AttachmentLinks
                    courseId={courseId}
                    attachments={a.attachments}
                    label="Assignment files"
                  />
                  {canManage ? (
                    <p className="mt-2 text-xs text-navy-500">
                      {a.submissionCount ?? 0} submissions, {a.gradedCount ?? 0} graded
                    </p>
                  ) : null}
                  {isStudent ? (
                    <AttachmentLinks
                      courseId={courseId}
                      attachments={a.mySubmission?.attachments ?? []}
                      label="Your submitted files"
                    />
                  ) : null}
                  {a.mySubmission?.grade?.feedback ? (
                    <p className="mt-2 rounded-sm bg-navy-50 px-3 py-2 text-sm text-navy-700">
                      <span className="font-medium">Feedback:</span> {a.mySubmission.grade.feedback}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isStudent ? (
                    <button
                      type="button"
                      disabled={
                        !!a.dueAt && new Date(a.dueAt).getTime() < Date.now() && !a.mySubmission
                      }
                      onClick={() => {
                        const next = openSubmission === a.id ? null : a.id;
                        setOpenSubmission(next);
                        const draftKey = `assignment-draft:${courseId}:${a.id}`;
                        const local = next ? localStorage.getItem(draftKey) : null;
                        setSubmissionText(local ?? a.mySubmission?.content ?? "");
                        setPendingSubmissionFiles([]);
                        setRemovedSubmissionIds([]);
                        setDraftSavedAt(null);
                      }}
                      className="rounded-sm border border-navy-300 px-3 py-1.5 text-sm font-medium text-navy-700 hover:bg-navy-50 disabled:opacity-50"
                    >
                      {a.mySubmission
                        ? "View / resubmit"
                        : a.dueAt && new Date(a.dueAt).getTime() < Date.now()
                          ? "Closed"
                          : "Open assignment"}
                    </button>
                  ) : null}
                  {canManage ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setGradeOpen(gradeOpen === a.id ? null : a.id)}
                        className="rounded-sm border border-navy-300 px-3 py-1.5 text-sm font-medium text-navy-700 hover:bg-navy-50"
                      >
                        {gradeOpen === a.id ? "Hide grading" : "Grade"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(a)}
                        className="inline-flex items-center gap-1 rounded-sm border border-navy-300 px-2.5 py-1.5 text-xs font-medium text-navy-700 hover:bg-navy-50"
                      >
                        <Pencil aria-hidden="true" className="size-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={remove.isPending}
                        onClick={() => {
                          if (window.confirm(`Delete "${a.title}"?`)) remove.mutate(a.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-sm border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
                      >
                        <Trash2 aria-hidden="true" className="size-3.5" />
                        Delete
                      </button>
                    </>
                  ) : null}
                </div>
              </div>

              {isStudent && openSubmission === a.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    localStorage.setItem(`assignment-draft:${courseId}:${a.id}`, submissionText);
                    submit.mutate({
                      assignmentId: a.id,
                      text: submissionText,
                      files: pendingSubmissionFiles,
                      removedIds: removedSubmissionIds,
                    });
                  }}
                  className="mt-3 space-y-3 rounded-sm border border-navy-100 bg-navy-50 p-4 sm:ml-11"
                >
                  {a.dueAt && new Date(a.dueAt).getTime() < Date.now() ? (
                    <p className="text-sm text-amber-800">
                      The due date has passed. Submissions may be closed.
                    </p>
                  ) : null}
                  <label className="space-y-1 text-sm block">
                    <span className="font-medium text-navy-700">Your submission</span>
                    <textarea
                      rows={6}
                      maxLength={50000}
                      value={submissionText}
                      onChange={(e) => {
                        const v = e.target.value;
                        setSubmissionText(v);
                        localStorage.setItem(`assignment-draft:${courseId}:${a.id}`, v);
                        setDraftSavedAt(new Date().toLocaleTimeString());
                      }}
                      className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                      placeholder="Paste text or a link to your work..."
                    />
                  </label>
                  <div className="space-y-1 text-sm">
                    <p className="font-medium text-navy-700">Submission files</p>
                    <AttachmentPicker
                      courseId={courseId}
                      existing={a.mySubmission?.attachments ?? []}
                      removedIds={removedSubmissionIds}
                      pendingFiles={pendingSubmissionFiles}
                      onToggleRemove={(id) => setRemovedSubmissionIds((ids) => toggleId(ids, id))}
                      onAddFiles={(files) =>
                        setPendingSubmissionFiles((prev) => mergeFiles(prev, files))
                      }
                      onRemovePending={(index) =>
                        setPendingSubmissionFiles((prev) => prev.filter((_, i) => i !== index))
                      }
                      disabled={submit.isPending || saveDraft.isPending}
                      inputLabel="Add submission files"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={
                        submit.isPending ||
                        saveDraft.isPending ||
                        (!!a.dueAt && new Date(a.dueAt).getTime() < Date.now())
                      }
                      className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
                    >
                      {submit.isPending ? (
                        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                      ) : null}
                      Submit
                    </button>
                    <button
                      type="button"
                      disabled={
                        saveDraft.isPending ||
                        submit.isPending ||
                        (!!a.dueAt && new Date(a.dueAt).getTime() < Date.now())
                      }
                      onClick={() => {
                        localStorage.setItem(
                          `assignment-draft:${courseId}:${a.id}`,
                          submissionText,
                        );
                        saveDraft.mutate({
                          assignmentId: a.id,
                          text: submissionText,
                          files: pendingSubmissionFiles,
                          removedIds: removedSubmissionIds,
                        });
                        setDraftSavedAt(new Date().toLocaleTimeString());
                      }}
                      className="rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-white disabled:opacity-50"
                    >
                      {saveDraft.isPending ? "Saving..." : "Save draft"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenSubmission(null)}
                      className="rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-white"
                    >
                      Close
                    </button>
                    <span className="text-xs text-navy-500">
                      {draftSavedAt
                        ? `Draft saved locally ${draftSavedAt}`
                        : "Draft autosaves on this device."}
                    </span>
                  </div>
                  {submit.isError ? (
                    <p className="text-sm text-red-700">
                      {submit.error instanceof Error
                        ? submit.error.message
                        : "Could not submit assignment."}
                    </p>
                  ) : null}
                  {saveDraft.isError ? (
                    <p className="text-sm text-red-700">
                      {saveDraft.error instanceof Error
                        ? saveDraft.error.message
                        : "Could not save draft."}
                    </p>
                  ) : null}
                </form>
              ) : null}

              {canManage && gradeOpen === a.id ? (
                <SubmissionGrader courseId={courseId} assignmentId={a.id} points={a.points} />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {assignments.isSuccess && items.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-navy-500">
          {canManage ? "No assignments yet." : "No assignments have been posted yet."}
        </p>
      ) : null}
    </section>
  );
}

function SubmissionGrader({
  courseId,
  assignmentId,
  points,
}: {
  courseId: string;
  assignmentId: string;
  points: number;
}) {
  const qc = useQueryClient();
  const subs = useQuery({
    queryKey: ["submissions", courseId, assignmentId],
    queryFn: () => fetchSubmissions(courseId, assignmentId),
  });
  const [drafts, setDrafts] = useState<Record<string, { score: string; feedback: string }>>({});
  const [gradeErrors, setGradeErrors] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const grade = useMutation({
    mutationFn: (payload: { studentId: string; score: number; feedback: string | null }) =>
      gradeSubmission(courseId, assignmentId, payload.studentId, {
        score: payload.score,
        feedback: payload.feedback,
      }),
    onMutate: (vars) => {
      setSavingId(vars.studentId);
      setGradeErrors((d) => {
        const next = { ...d };
        delete next[vars.studentId];
        return next;
      });
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["submissions", courseId, assignmentId] }),
        qc.invalidateQueries({ queryKey: ["assignments", courseId] }),
        qc.invalidateQueries({ queryKey: ["gradebook", courseId] }),
      ]);
    },
    onError: (err, vars) => {
      setGradeErrors((d) => ({
        ...d,
        [vars.studentId]: err instanceof Error ? err.message : "Could not save grade.",
      }));
    },
    onSettled: () => setSavingId(null),
  });

  if (subs.isPending)
    return <div className="mt-3 text-sm text-navy-500 sm:ml-11">Loading submissions...</div>;
  if (subs.isError)
    return <div className="mt-3 text-sm text-red-700 sm:ml-11">Could not load submissions.</div>;
  if (subs.data.items.length === 0)
    return <div className="mt-3 text-sm text-navy-500 sm:ml-11">No submissions yet.</div>;

  return (
    <div className="mt-3 space-y-3 sm:ml-11">
      {subs.data.items.map((s) => {
        const draft = drafts[s.studentId] ?? {
          score: s.grade ? String(s.grade.score) : "",
          feedback: s.grade?.feedback ?? "",
        };
        return (
          <div key={s.id} className="rounded-sm border border-navy-200 bg-navy-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-navy-900">{s.student.displayName}</p>
                <p className="text-xs text-navy-500">
                  {s.student.email}, Submitted {new Date(s.submittedAt).toLocaleString()}
                </p>
              </div>
              {s.grade ? (
                <span className="text-xs font-medium text-navy-700">
                  Current: {s.grade.score}/{points}
                </span>
              ) : (
                <span className="text-xs text-amber-700">Not graded</span>
              )}
            </div>
            {s.content ? (
              <p className="mt-2 whitespace-pre-wrap rounded bg-white px-3 py-2 text-sm text-navy-700">
                {s.content}
              </p>
            ) : (
              <p className="mt-2 text-sm text-navy-500">No text content.</p>
            )}
            <AttachmentLinks
              courseId={courseId}
              attachments={s.attachments}
              label="Student attached files"
            />
            <div className="mt-3 grid gap-2 sm:grid-cols-[120px_1fr_auto]">
              <label className="text-sm">
                <span className="sr-only">Score</span>
                <input
                  type="number"
                  min={0}
                  max={points}
                  step="0.5"
                  value={draft.score}
                  onChange={(e) =>
                    setDrafts((d) => ({ ...d, [s.studentId]: { ...draft, score: e.target.value } }))
                  }
                  placeholder={`Score / ${points}`}
                  className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 text-sm outline-none focus:border-navy-600"
                />
              </label>
              <label className="text-sm">
                <span className="sr-only">Feedback</span>
                <input
                  value={draft.feedback}
                  onChange={(e) =>
                    setDrafts((d) => ({
                      ...d,
                      [s.studentId]: { ...draft, feedback: e.target.value },
                    }))
                  }
                  placeholder="Feedback (optional)"
                  className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 text-sm outline-none focus:border-navy-600"
                />
              </label>
              <button
                type="button"
                disabled={
                  savingId === s.studentId ||
                  draft.score === "" ||
                  Number.isNaN(Number(draft.score)) ||
                  Number(draft.score) < 0 ||
                  Number(draft.score) > points
                }
                onClick={() =>
                  grade.mutate({
                    studentId: s.studentId,
                    score: Number(draft.score),
                    feedback: draft.feedback.trim() || null,
                  })
                }
                className="rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
              >
                {savingId === s.studentId ? "Saving..." : "Save grade"}
              </button>
            </div>
            {draft.score !== "" && Number(draft.score) > points ? (
              <p className="mt-2 text-xs text-red-700">Score cannot exceed {points} points.</p>
            ) : null}
            {gradeErrors[s.studentId] ? (
              <p className="mt-2 text-xs text-red-700">{gradeErrors[s.studentId]}</p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
