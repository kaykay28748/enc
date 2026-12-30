import type {
  Assessment,
  AssessmentAttempt,
  AssessmentDetail,
  CreateAssessmentInput,
  QuestionBankQuestion,
  QuestionType,
} from "@enc/contracts";
import { countFillInBlankMarkers } from "@enc/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  ClipboardCheck,
  Eye,
  Library,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  createAssessment,
  deleteAssessment,
  fetchAssessment,
  fetchAssessmentAttempts,
  fetchAssessments,
  fetchQuestionBankQuestions,
  fetchQuestionPools,
  gradeAssessmentAttempt,
  saveAssessmentAttemptProgress,
  startAssessmentAttempt,
  submitAssessmentAttempt,
  submitAssessmentForApproval,
  updateAssessment,
} from "../../lib/api";
import { MotionOptionCard } from "../motion";
import { QuestionBankManager } from "./QuestionBankManager.js";

interface Props {
  courseId: string;
  canManage: boolean;
  isStudent: boolean;
}

interface QuestionDraft {
  key: string;
  sourceBankQuestionId?: string | null;
  type: QuestionType;
  prompt: string;
  options: string;
  correctAnswer: string;
  points: string;
}

let nextQuestionKey = 0;

interface ActiveAttempt {
  assessmentId: string;
  attemptId: string;
}

const questionTypes: Array<{ value: QuestionType; label: string }> = [
  { value: "MCQ_SINGLE", label: "Multiple choice (one answer)" },
  { value: "MCQ_MULTI", label: "Multiple choice (select all)" },
  { value: "TRUE_FALSE", label: "True / false" },
  { value: "FILL_IN_BLANK", label: "Fill in the blank (auto-graded)" },
  { value: "SHORT_ANSWER", label: "Short answer (manual grading)" },
];

const emptyQuestion = (): QuestionDraft => ({
  key: `question-${nextQuestionKey++}`,
  type: "MCQ_SINGLE",
  prompt: "",
  options: "",
  correctAnswer: "",
  points: "1",
});

export function CourseAssessmentsManager({ courseId, canManage, isStudent }: Props) {
  const queryClient = useQueryClient();
  const [editorId, setEditorId] = useState<string | "new" | null>(null);
  const [attemptsFor, setAttemptsFor] = useState<string | null>(null);
  const [questionBankOpen, setQuestionBankOpen] = useState(false);
  const [activeAttempt, setActiveAttempt] = useState<
    | (ActiveAttempt & {
        attempt: AssessmentAttempt;
        answers?: Record<string, string | string[]>;
      })
    | null
  >(null);
  const assessments = useQuery({
    queryKey: ["assessments", courseId],
    queryFn: () => fetchAssessments(courseId),
  });
  const assessmentDetail = useQuery({
    queryKey: ["assessment", courseId, activeAttempt?.assessmentId],
    queryFn: () => fetchAssessment(courseId, activeAttempt?.assessmentId ?? ""),
    enabled: Boolean(activeAttempt),
  });
  const start = useMutation({
    mutationFn: (assessmentId: string) => startAssessmentAttempt(courseId, assessmentId),
    onSuccess: async (attempt, assessmentId) => {
      const initial: Record<string, string | string[]> = {};
      for (const a of attempt.answers ?? []) {
        const key = a.attemptQuestionId ?? a.questionId;
        if (!key || a.answer === null || a.answer === undefined) continue;
        if (typeof a.answer === "boolean") initial[key] = a.answer ? "true" : "false";
        else if (typeof a.answer === "string" || Array.isArray(a.answer))
          initial[key] = a.answer as string | string[];
      }
      setActiveAttempt({ assessmentId, attemptId: attempt.id, attempt, answers: initial });
      await queryClient.invalidateQueries({ queryKey: ["assessments", courseId] });
    },
  });
  const remove = useMutation({
    mutationFn: (assessmentId: string) => deleteAssessment(courseId, assessmentId),
    onSuccess: async () => {
      setAttemptsFor(null);
      await refreshAssessmentData(queryClient, courseId);
    },
  });
  const submitForApproval = useMutation({
    mutationFn: (assessmentId: string) => submitAssessmentForApproval(courseId, assessmentId),
    onSuccess: async () => {
      await Promise.all([
        refreshAssessmentData(queryClient, courseId),
        queryClient.invalidateQueries({ queryKey: ["exam-officer"] }),
      ]);
    },
  });

  async function refreshAssessmentData(client = queryClient, id = courseId) {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["assessments", id] }),
      client.invalidateQueries({ queryKey: ["gradebook", id] }),
    ]);
  }

  const items = assessments.data?.items ?? [];
  const error = [start.error, remove.error, submitForApproval.error].find(
    (value): value is Error => value instanceof Error,
  );

  return (
    <section className="panel-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-200 px-4 py-3">
        <div>
          <h3 className="font-semibold">Assessment list</h3>
          <p className="text-sm text-navy-500">
            {canManage
              ? "Build assessments, review attempts, and grade written answers."
              : "Take course assessments and review your results."}
          </p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setQuestionBankOpen((open) => !open)}
              className="inline-flex items-center gap-1.5 rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-navy-50"
            >
              <Library aria-hidden="true" className="size-4" />
              {questionBankOpen ? "Hide question bank" : "Question bank"}
            </button>
            <button
              type="button"
              onClick={() => setEditorId("new")}
              className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800"
            >
              <Plus aria-hidden="true" className="size-4" />
              Create quiz
            </button>
          </div>
        ) : null}
      </div>

      {canManage && questionBankOpen ? (
        <QuestionBankManager courseId={courseId} onClose={() => setQuestionBankOpen(false)} />
      ) : null}

      {error ? (
        <p
          role="alert"
          className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error.message}
        </p>
      ) : null}

      {editorId === "new" ? (
        <AssessmentEditor
          courseId={courseId}
          onCancel={() => setEditorId(null)}
          onSaved={async () => {
            setEditorId(null);
            await refreshAssessmentData();
          }}
        />
      ) : null}

      {editorId && editorId !== "new" ? (
        <AssessmentEditorLoader
          courseId={courseId}
          assessmentId={editorId}
          onCancel={() => setEditorId(null)}
          onSaved={async () => {
            setEditorId(null);
            await refreshAssessmentData();
          }}
        />
      ) : null}

      {assessments.isPending ? (
        <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-navy-500">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading assessments
        </div>
      ) : null}
      {assessments.isError ? (
        <div className="px-4 py-10 text-center text-sm text-red-700">
          <p>
            {assessments.error instanceof Error
              ? assessments.error.message
              : "Could not load assessments."}
          </p>
          <button
            type="button"
            onClick={() => void assessments.refetch()}
            className="mt-3 font-medium text-navy-700 underline"
          >
            Try again
          </button>
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="divide-y divide-navy-200">
          {items.map((assessment) => (
            <li key={assessment.id} className="px-4 py-4">
              <div className="flex flex-wrap items-start gap-3">
                <span className="mt-0.5 grid size-8 place-items-center rounded-sm bg-navy-50 text-navy-700">
                  <ClipboardCheck aria-hidden="true" className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-navy-900">{assessment.title}</p>
                    <span
                      className={[
                        "rounded-sm px-2 py-0.5 text-xs font-medium",
                        assessment.status === "PUBLISHED"
                          ? "bg-emerald-50 text-emerald-700"
                          : assessment.status === "PENDING_APPROVAL"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-navy-100 text-navy-600",
                      ].join(" ")}
                    >
                      {assessment.status === "PUBLISHED"
                        ? "Published"
                        : assessment.status === "PENDING_APPROVAL"
                          ? "Pending approval"
                          : "Draft"}
                    </span>
                    <span className="rounded-sm bg-navy-100 px-2 py-0.5 text-xs text-navy-600">
                      {assessment.points} pts
                    </span>
                    <span className="rounded-sm bg-navy-100 px-2 py-0.5 text-xs text-navy-600">
                      {(assessment.questionCount ?? 0) + (assessment.drawCount ?? 0)}{" "}
                      {(assessment.questionCount ?? 0) + (assessment.drawCount ?? 0) === 1
                        ? "question"
                        : "questions"}
                      {(assessment.drawCount ?? 0) > 0 ? " (randomised)" : ""}
                    </span>
                    {!canManage &&
                    assessment.myBestScore !== null &&
                    assessment.myBestScore !== undefined ? (
                      <span className="rounded-sm bg-navy-50 px-2 py-0.5 text-xs font-medium text-navy-800">
                        Best: {assessment.myBestScore}/{assessment.points}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-navy-500">
                    {assessment.attemptCount ?? 0} {canManage ? "attempts" : "attempts used"} ,{" "}
                    {assessment.attemptsAllowed} allowed
                  </p>
                  {assessment.availableAt ? (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-navy-500">
                      <CalendarClock aria-hidden="true" className="size-3.5" />
                      Opens {new Date(assessment.availableAt).toLocaleString()}
                    </p>
                  ) : null}
                  {assessment.dueAt ? (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-navy-500">
                      <CalendarClock aria-hidden="true" className="size-3.5" />
                      Due {new Date(assessment.dueAt).toLocaleString()}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isStudent ? (
                    <button
                      type="button"
                      disabled={!isAssessmentOpen(assessment) || start.isPending}
                      onClick={() => start.mutate(assessment.id)}
                      className="rounded-sm bg-navy-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
                    >
                      {start.isPending ? "Opening..." : "Start / continue"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      setAttemptsFor(attemptsFor === assessment.id ? null : assessment.id)
                    }
                    className="inline-flex items-center gap-1 rounded-sm border border-navy-300 px-2.5 py-1.5 text-xs font-medium text-navy-700 hover:bg-navy-50"
                  >
                    <Eye aria-hidden="true" className="size-3.5" />
                    {attemptsFor === assessment.id
                      ? "Hide attempts"
                      : canManage
                        ? "Review attempts"
                        : "My attempts"}
                  </button>
                  {canManage ? (
                    <>
                      {assessment.status === "DRAFT" ? (
                        <button
                          type="button"
                          disabled={submitForApproval.isPending}
                          onClick={() => submitForApproval.mutate(assessment.id)}
                          className="inline-flex items-center gap-1 rounded-sm border border-navy-300 px-2.5 py-1.5 text-xs font-medium text-navy-800 hover:bg-navy-50 disabled:opacity-40"
                        >
                          Submit for approval
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={(assessment.attemptCount ?? 0) > 0}
                        title={
                          (assessment.attemptCount ?? 0) > 0
                            ? "Questions cannot be changed after an attempt has started."
                            : undefined
                        }
                        onClick={() => setEditorId(assessment.id)}
                        className="inline-flex items-center gap-1 rounded-sm border border-navy-300 px-2.5 py-1.5 text-xs font-medium text-navy-700 hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Pencil aria-hidden="true" className="size-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={remove.isPending}
                        onClick={() => {
                          if (window.confirm(`Delete "${assessment.title}" and all attempts?`)) {
                            remove.mutate(assessment.id);
                          }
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

              {attemptsFor === assessment.id ? (
                <AttemptHistory courseId={courseId} assessment={assessment} canManage={canManage} />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {assessments.isSuccess && items.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-navy-500">
          {canManage
            ? "No quizzes yet. Create one when you are ready."
            : "No assessments are available yet."}
        </p>
      ) : null}

      {activeAttempt ? (
        <div className="border-t border-navy-200 bg-navy-50 px-4 py-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h4 className="font-semibold">Assessment attempt</h4>
            <button
              type="button"
              onClick={() => setActiveAttempt(null)}
              className="rounded-sm border border-navy-300 p-1.5 text-navy-600 hover:bg-white"
              aria-label="Close assessment"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          {assessmentDetail.isPending ? (
            <p className="flex items-center gap-2 text-sm text-navy-500">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              Loading questions
            </p>
          ) : assessmentDetail.isError ? (
            <p role="alert" className="text-sm text-red-700">
              {assessmentDetail.error instanceof Error
                ? assessmentDetail.error.message
                : "Could not load the assessment."}
            </p>
          ) : assessmentDetail.data ? (
            <AssessmentTaker
              courseId={courseId}
              detail={assessmentDetail.data}
              attempt={activeAttempt.attempt}
              attemptId={activeAttempt.attemptId}
              initialAnswers={activeAttempt.answers ?? {}}
              onSubmitted={async () => {
                setActiveAttempt(null);
                await refreshAssessmentData();
                await queryClient.invalidateQueries({
                  queryKey: ["assessmentAttempts", courseId, activeAttempt.assessmentId],
                });
              }}
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function isAssessmentOpen(assessment: Assessment): boolean {
  const now = Date.now();
  return (
    assessment.status === "PUBLISHED" &&
    (!assessment.availableAt || new Date(assessment.availableAt).getTime() <= now) &&
    (!assessment.dueAt || new Date(assessment.dueAt).getTime() >= now)
  );
}

function AssessmentEditorLoader({
  courseId,
  assessmentId,
  onCancel,
  onSaved,
}: {
  courseId: string;
  assessmentId: string;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const query = useQuery({
    queryKey: ["assessment", courseId, assessmentId],
    queryFn: () => fetchAssessment(courseId, assessmentId),
  });
  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 border-b border-navy-200 px-4 py-5 text-sm text-navy-500">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        Loading quiz
      </div>
    );
  }
  if (query.isError) {
    return (
      <div
        role="alert"
        className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
      >
        {query.error instanceof Error ? query.error.message : "Could not load this quiz."}
      </div>
    );
  }
  return (
    <AssessmentEditor
      key={query.data.id}
      courseId={courseId}
      initial={query.data}
      onCancel={onCancel}
      onSaved={onSaved}
    />
  );
}

function AssessmentEditor({
  courseId,
  initial,
  onCancel,
  onSaved,
}: {
  courseId: string;
  initial?: AssessmentDetail;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [status, setStatus] = useState<"DRAFT" | "PENDING_APPROVAL">(
    initial?.status === "PUBLISHED" ? "DRAFT" : (initial?.status ?? "DRAFT"),
  );
  const [availableAt, setAvailableAt] = useState(toLocalDateTime(initial?.availableAt));
  const [dueAt, setDueAt] = useState(toLocalDateTime(initial?.dueAt));
  const [timeLimit, setTimeLimit] = useState(
    initial?.timeLimitMinutes ? String(initial.timeLimitMinutes) : "",
  );
  const [attemptsAllowed, setAttemptsAllowed] = useState(String(initial?.attemptsAllowed ?? 1));
  const [questions, setQuestions] = useState<QuestionDraft[]>(
    initial?.questions.map(toQuestionDraft) ?? [emptyQuestion()],
  );
  const [shuffleQuestions, setShuffleQuestions] = useState(initial?.shuffleQuestions ?? false);
  const [shuffleOptions, setShuffleOptions] = useState(initial?.shuffleOptions ?? false);
  const [showFeedback, setShowFeedback] = useState(initial?.showFeedback ?? true);
  const [showCorrectAnswers, setShowCorrectAnswers] = useState(
    initial?.showCorrectAnswers ?? false,
  );
  const [draws, setDraws] = useState<CreateAssessmentInput["draws"]>(
    initial?.draws.map((draw) => ({
      poolId: draw.poolId,
      drawCount: draw.drawCount,
      pointsPerQuestion: draw.pointsPerQuestion,
    })) ?? [],
  );
  const [selectedPoolId, setSelectedPoolId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bankQuery, setBankQuery] = useState("");
  const [bankType, setBankType] = useState("");
  const [includeSubPools, setIncludeSubPools] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const save = useMutation({
    mutationFn: (input: CreateAssessmentInput) =>
      initial ? updateAssessment(courseId, initial.id, input) : createAssessment(courseId, input),
    onSuccess: onSaved,
  });
  const questionPools = useQuery({
    queryKey: ["questionPools", courseId],
    queryFn: () => fetchQuestionPools(courseId),
  });
  const bankQuestions = useQuery({
    queryKey: [
      "questionBankQuestions",
      courseId,
      selectedPoolId,
      bankQuery,
      bankType,
      includeSubPools,
    ],
    queryFn: () =>
      fetchQuestionBankQuestions(courseId, selectedPoolId, {
        q: bankQuery,
        type: bankType,
        includeSubPools,
      }),
    enabled: Boolean(selectedPoolId),
  });

  useEffect(() => {
    const availablePools = questionPools.data?.items;
    if (availablePools && !availablePools.some((pool) => pool.id === selectedPoolId)) {
      setSelectedPoolId(availablePools[0]?.id ?? "");
    }
  }, [selectedPoolId, questionPools.data]);

  function updateQuestion(index: number, patch: Partial<QuestionDraft>) {
    setQuestions((current) =>
      current.map((question, currentIndex) =>
        currentIndex === index ? { ...question, ...patch } : question,
      ),
    );
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsedQuestions = questions
      .filter((question) => question.prompt.trim())
      .map(toQuestionInput);
    const input: CreateAssessmentInput = {
      title: title.trim(),
      instructions: instructions.trim() || null,
      status,
      availableAt: availableAt ? new Date(availableAt).toISOString() : null,
      dueAt: dueAt ? new Date(dueAt).toISOString() : null,
      timeLimitMinutes: timeLimit ? Number(timeLimit) : null,
      attemptsAllowed: Number(attemptsAllowed),
      shuffleQuestions,
      shuffleOptions,
      showFeedback,
      showCorrectAnswers,
      draws,
      questions: parsedQuestions,
    };
    save.mutate(input);
  }

  return (
    <form onSubmit={submit} className="space-y-4 border-b border-navy-200 bg-navy-50 px-4 py-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="font-medium text-navy-700">Quiz title</span>
          <input
            required
            maxLength={160}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          />
        </label>
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="font-medium text-navy-700">Instructions (optional)</span>
          <textarea
            rows={3}
            maxLength={20000}
            value={instructions}
            onChange={(event) => setInstructions(event.target.value)}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-navy-700">Availability</span>
          <input
            type="datetime-local"
            value={availableAt}
            onChange={(event) => setAvailableAt(event.target.value)}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-navy-700">Due date</span>
          <input
            type="datetime-local"
            value={dueAt}
            onChange={(event) => setDueAt(event.target.value)}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-navy-700">Time limit in minutes (optional)</span>
          <input
            type="number"
            min={1}
            max={600}
            value={timeLimit}
            onChange={(event) => setTimeLimit(event.target.value)}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-navy-700">Attempts allowed</span>
          <input
            type="number"
            min={1}
            max={20}
            required
            value={attemptsAllowed}
            onChange={(event) => setAttemptsAllowed(event.target.value)}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium text-navy-700">Status</span>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as "DRAFT" | "PENDING_APPROVAL")}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
          >
            <option value="DRAFT">Draft</option>
            <option value="PENDING_APPROVAL">Pending approval</option>
          </select>
        </label>
        <div className="space-y-2 text-sm sm:col-span-2">
          <span className="font-medium text-navy-700">Delivery settings</span>
          <div className="flex flex-wrap gap-4 rounded-sm border border-navy-200 bg-white p-3">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(event) => setShuffleQuestions(event.target.checked)}
              />
              Shuffle questions
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(event) => setShuffleOptions(event.target.checked)}
              />
              Shuffle options
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={showFeedback}
                onChange={(event) => setShowFeedback(event.target.checked)}
              />
              Show feedback after submission
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={showCorrectAnswers}
                onChange={(event) => setShowCorrectAnswers(event.target.checked)}
              />
              Show correct answers to students
            </label>
          </div>
        </div>
      </div>

      <DrawsEditor
        pools={(questionPools.data?.items ?? []).filter((pool) => !pool.parentPoolId)}
        draws={draws}
        onChange={setDraws}
      />

      <div className="space-y-3">
        <QuestionBankPicker
          pools={questionPools.data?.items ?? []}
          selectedPoolId={selectedPoolId}
          onPoolChange={(value) => {
            setSelectedPoolId(value);
            setSelectedIds([]);
          }}
          query={bankQuery}
          onQueryChange={setBankQuery}
          type={bankType}
          onTypeChange={setBankType}
          includeSubPools={includeSubPools}
          onIncludeSubPoolsChange={setIncludeSubPools}
          includedBankQuestionIds={
            new Set(
              questions
                .map((question) => question.sourceBankQuestionId)
                .filter((id): id is string => Boolean(id)),
            )
          }
          selectedIds={selectedIds}
          onSelectedIdsChange={setSelectedIds}
          questions={bankQuestions.data?.items ?? []}
          isLoading={
            questionPools.isPending || (Boolean(selectedPoolId) && bankQuestions.isPending)
          }
          error={
            questionPools.error instanceof Error
              ? questionPools.error.message
              : bankQuestions.error instanceof Error
                ? bankQuestions.error.message
                : null
          }
          onAdd={(selected) =>
            setQuestions((current) => [...current, ...selected.map(toQuestionDraftFromBank)])
          }
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-medium text-navy-900">Questions</h4>
            <p className="text-xs text-navy-500">
              {questions.length} selected question{questions.length === 1 ? "" : "s"},{" "}
              {questions.reduce((total, question) => total + (Number(question.points) || 0), 0)}{" "}
              fixed points
              {draws.length
                ? `, plus ${draws.reduce((total, draw) => total + draw.drawCount * draw.pointsPerQuestion, 0)} random draw points`
                : ""}
              . Short answers are graded by an instructor.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen((open) => !open)}
              className="inline-flex items-center gap-1 rounded-sm border border-navy-300 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-700 hover:bg-navy-50"
            >
              <Eye aria-hidden="true" className="size-3.5" />
              {previewOpen ? "Hide preview" : "Preview"}
            </button>
            <button
              type="button"
              onClick={() => setQuestions((current) => [...current, emptyQuestion()])}
              className="inline-flex items-center gap-1 rounded-sm border border-navy-300 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-700 hover:bg-navy-50"
            >
              <Plus aria-hidden="true" className="size-3.5" />
              Add question
            </button>
          </div>
        </div>
        {previewOpen ? (
          <div className="space-y-2 rounded-sm border border-navy-200 bg-white p-3">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-navy-600">
              Student view preview (fixed questions)
            </h5>
            {questions.length ? (
              <ol className="list-decimal space-y-2 pl-5 text-sm text-navy-800">
                {questions.map((question) => (
                  <li key={question.key}>
                    <p>{question.prompt || "(empty prompt)"}</p>
                    {question.options ? (
                      <ul className="mt-1 list-disc pl-4 text-xs text-navy-600">
                        {withOptionKeys(splitOptions(question.options), question.key).map(
                          ({ key, value }) => (
                            <li key={key}>{value}</li>
                          ),
                        )}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-navy-500">No questions to preview.</p>
            )}
          </div>
        ) : null}
        {questions.map((question, index) => {
          const options = splitOptions(question.options);
          const keyedOptions = withOptionKeys(options, question.key);
          return (
            <fieldset
              key={question.key}
              className="space-y-3 rounded-sm border border-navy-200 bg-white p-3"
            >
              <legend className="px-1 text-sm font-medium text-navy-700">
                Question {index + 1}
              </legend>
              <div className="grid gap-3 sm:grid-cols-[1fr_130px]">
                <label className="space-y-1 text-sm">
                  <span className="font-medium text-navy-700">Question type</span>
                  <select
                    value={question.type}
                    onChange={(event) => {
                      const type = event.target.value as QuestionType;
                      updateQuestion(index, {
                        type,
                        correctAnswer: type === "TRUE_FALSE" ? "true" : "",
                      });
                    }}
                    className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
                  >
                    {questionTypes.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium text-navy-700">Points</span>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={question.points}
                    onChange={(event) => updateQuestion(index, { points: event.target.value })}
                    className="w-full rounded-sm border border-navy-300 px-3 py-2"
                  />
                </label>
                <label className="space-y-1 text-sm sm:col-span-2">
                  <span className="font-medium text-navy-700">Prompt</span>
                  <textarea
                    required
                    rows={2}
                    maxLength={5000}
                    value={question.prompt}
                    onChange={(event) => updateQuestion(index, { prompt: event.target.value })}
                    className="w-full rounded-sm border border-navy-300 px-3 py-2"
                  />
                </label>
              </div>

              {question.type === "MCQ_SINGLE" || question.type === "MCQ_MULTI" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-sm">
                    <span className="font-medium text-navy-700">Options (one per line)</span>
                    <textarea
                      rows={4}
                      value={question.options}
                      onChange={(event) => updateQuestion(index, { options: event.target.value })}
                      className="w-full rounded-sm border border-navy-300 px-3 py-2"
                      placeholder={"First option\nSecond option"}
                    />
                  </label>
                  {question.type === "MCQ_SINGLE" ? (
                    <label className="space-y-1 text-sm">
                      <span className="font-medium text-navy-700">Correct option</span>
                      <select
                        value={question.correctAnswer}
                        onChange={(event) =>
                          updateQuestion(index, { correctAnswer: event.target.value })
                        }
                        className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
                      >
                        <option value="">Choose the correct option</option>
                        {keyedOptions.map(({ value, key }) => (
                          <option key={key} value={value}>
                            {value}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <fieldset className="space-y-1 text-sm">
                      <legend className="font-medium text-navy-700">Correct options</legend>
                      {options.length ? (
                        <div className="space-y-2 rounded-sm border border-navy-200 p-3">
                          {keyedOptions.map(({ value: option, key }) => {
                            const selected = splitOptions(question.correctAnswer).includes(option);
                            return (
                              <label key={key} className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  onChange={(event) => {
                                    const current = splitOptions(question.correctAnswer);
                                    const next = event.target.checked
                                      ? [...current, option]
                                      : current.filter((value) => value !== option);
                                    updateQuestion(index, { correctAnswer: next.join("\n") });
                                  }}
                                />
                                {option}
                              </label>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-navy-500">Enter options first.</p>
                      )}
                    </fieldset>
                  )}
                </div>
              ) : null}

              {question.type === "TRUE_FALSE" ? (
                <label className="block max-w-xs space-y-1 text-sm">
                  <span className="font-medium text-navy-700">Correct answer</span>
                  <select
                    value={question.correctAnswer}
                    onChange={(event) =>
                      updateQuestion(index, { correctAnswer: event.target.value })
                    }
                    className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
                  >
                    <option value="true">True</option>
                    <option value="false">False</option>
                  </select>
                </label>
              ) : null}
              {question.type === "FILL_IN_BLANK" ? (
                <label className="block space-y-1 text-sm">
                  <span className="font-medium text-navy-700">
                    Accepted answers (one line per blank; alternatives separated by |)
                  </span>
                  <textarea
                    rows={Math.max(2, countFillInBlankMarkers(question.prompt))}
                    required
                    value={question.correctAnswer}
                    onChange={(event) =>
                      updateQuestion(index, { correctAnswer: event.target.value })
                    }
                    className="w-full rounded-sm border border-navy-300 px-3 py-2"
                    placeholder={"Paris | City of Light"}
                  />
                  <span className="block text-xs text-navy-500">
                    Add a blank marker (_____, [blank], or {"{{blank}}"}) in the prompt. Answers
                    ignore case and extra spaces.
                  </span>
                </label>
              ) : null}

              <div className="flex flex-wrap items-center gap-3">
                {index > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions((current) => {
                        const next = [...current];
                        [next[index - 1], next[index]] = [next[index], next[index - 1]];
                        return next;
                      })
                    }
                    className="text-xs font-medium text-navy-700 hover:underline"
                  >
                    Move up
                  </button>
                ) : null}
                {index < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions((current) => {
                        const next = [...current];
                        [next[index + 1], next[index]] = [next[index], next[index + 1]];
                        return next;
                      })
                    }
                    className="text-xs font-medium text-navy-700 hover:underline"
                  >
                    Move down
                  </button>
                ) : null}
                {questions.length > 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setQuestions((current) =>
                        current.filter((_, currentIndex) => currentIndex !== index),
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline"
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                    Remove question
                  </button>
                ) : null}
              </div>
            </fieldset>
          );
        })}
      </div>

      {save.isError ? (
        <p role="alert" className="text-sm text-red-700">
          {save.error instanceof Error ? save.error.message : "Could not save this quiz."}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={save.isPending || !title.trim()}
          className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
        >
          {save.isPending ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : null}
          {initial ? "Save changes" : "Create quiz"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-white"
        >
          <X aria-hidden="true" className="size-4" />
          Cancel
        </button>
      </div>
    </form>
  );
}

function DrawsEditor({
  pools,
  draws,
  onChange,
}: {
  pools: Array<{ id: string; name: string; questionCount: number; subPoolCount?: number }>;
  draws: CreateAssessmentInput["draws"];
  onChange: (draws: CreateAssessmentInput["draws"]) => void;
}) {
  return (
    <section className="space-y-2 rounded-sm border border-navy-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-medium text-navy-900">Random questions from pools</h4>
          <p className="text-xs text-navy-500">
            Each selected student receives a random set at attempt start. Questions are frozen in
            the attempt so later bank edits do not change it.
          </p>
        </div>
        <button
          type="button"
          disabled={!pools.length || draws.length >= pools.length}
          onClick={() =>
            onChange([
              ...draws,
              {
                poolId:
                  pools.find((pool) => !draws.some((draw) => draw.poolId === pool.id))?.id ?? "",
                drawCount: 1,
                pointsPerQuestion: 1,
              },
            ])
          }
          className="inline-flex items-center gap-1 rounded-sm border border-navy-300 px-2.5 py-1.5 text-xs font-medium text-navy-700 hover:bg-navy-50 disabled:opacity-50"
        >
          <Plus aria-hidden="true" className="size-3.5" />
          Add random draw
        </button>
      </div>
      {draws.map((draw, index) => (
        <div
          key={draw.poolId || `draw-${index}`}
          className="grid gap-2 rounded-sm border border-navy-100 bg-navy-50 p-2 sm:grid-cols-[1fr_100px_120px_auto]"
        >
          <label className="space-y-1 text-xs">
            <span className="font-medium text-navy-700">Top-level pool</span>
            <select
              value={draw.poolId}
              onChange={(event) =>
                onChange(
                  draws.map((item, currentIndex) =>
                    currentIndex === index ? { ...item, poolId: event.target.value } : item,
                  ),
                )
              }
              className="w-full rounded-sm border border-navy-300 bg-white px-2 py-1.5"
            >
              {pools.map((pool) => (
                <option key={pool.id} value={pool.id}>
                  {pool.name} ({pool.questionCount + (pool.subPoolCount ?? 0)} available)
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-navy-700">Draw count</span>
            <input
              type="number"
              min={1}
              max={100}
              required
              value={draw.drawCount}
              onChange={(event) =>
                onChange(
                  draws.map((item, currentIndex) =>
                    currentIndex === index
                      ? { ...item, drawCount: Number(event.target.value) }
                      : item,
                  ),
                )
              }
              className="w-full rounded-sm border border-navy-300 bg-white px-2 py-1.5"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-navy-700">Points each</span>
            <input
              type="number"
              min={1}
              max={1000}
              required
              value={draw.pointsPerQuestion}
              onChange={(event) =>
                onChange(
                  draws.map((item, currentIndex) =>
                    currentIndex === index
                      ? { ...item, pointsPerQuestion: Number(event.target.value) }
                      : item,
                  ),
                )
              }
              className="w-full rounded-sm border border-navy-300 bg-white px-2 py-1.5"
            />
          </label>
          <button
            type="button"
            aria-label={`Remove draw ${index + 1}`}
            onClick={() => onChange(draws.filter((_, currentIndex) => currentIndex !== index))}
            className="self-end rounded-sm border border-red-200 p-1.5 text-red-700 hover:bg-red-50"
          >
            <Trash2 aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      ))}
    </section>
  );
}

function QuestionBankPicker({
  pools,
  selectedPoolId,
  onPoolChange,
  query,
  onQueryChange,
  type,
  onTypeChange,
  includeSubPools,
  onIncludeSubPoolsChange,
  includedBankQuestionIds,
  selectedIds,
  onSelectedIdsChange,
  questions,
  isLoading,
  error,
  onAdd,
}: {
  pools: Array<{
    id: string;
    name: string;
    parentPoolId?: string | null;
    questionCount: number;
  }>;
  selectedPoolId: string;
  onPoolChange: (poolId: string) => void;
  query: string;
  onQueryChange: (query: string) => void;
  type: string;
  onTypeChange: (type: string) => void;
  includeSubPools: boolean;
  onIncludeSubPoolsChange: (include: boolean) => void;
  includedBankQuestionIds: Set<string>;
  selectedIds: string[];
  onSelectedIdsChange: (ids: string[]) => void;
  questions: QuestionBankQuestion[];
  isLoading: boolean;
  error: string | null;
  onAdd: (questions: QuestionBankQuestion[]) => void;
}) {
  const selectedQuestions = questions.filter((question) => selectedIds.includes(question.id));

  return (
    <section className="space-y-2 rounded-sm border border-navy-200 bg-white p-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 w-full flex-1 space-y-1 text-sm sm:min-w-52">
          <span className="font-medium text-navy-700">Add questions from the course bank</span>
          <select
            aria-label="Select question bank pool"
            value={selectedPoolId}
            onChange={(event) => onPoolChange(event.target.value)}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
          >
            <option value="">Select a pool</option>
            {pools.map((pool) => (
              <option key={pool.id} value={pool.id}>
                {pool.parentPoolId ? "↳ " : ""}
                {pool.name} ({pool.questionCount})
              </option>
            ))}
          </select>
        </label>
        <label className="w-full space-y-1 text-sm sm:w-44">
          <span className="font-medium text-navy-700">Search prompt</span>
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Filter questions"
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
          />
        </label>
        <label className="w-full space-y-1 text-sm sm:w-44">
          <span className="font-medium text-navy-700">Question type</span>
          <select
            value={type}
            onChange={(event) => onTypeChange(event.target.value)}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
          >
            <option value="">All types</option>
            {questionTypes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-flex items-center gap-2 pb-2 text-xs text-navy-700">
          <input
            type="checkbox"
            checked={includeSubPools}
            onChange={(event) => onIncludeSubPoolsChange(event.target.checked)}
          />
          Include subpools
        </label>
        <button
          type="button"
          disabled={!selectedQuestions.length}
          onClick={() => {
            onAdd(selectedQuestions);
            onSelectedIdsChange([]);
          }}
          className="rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-navy-50 disabled:opacity-50"
        >
          Add selected ({selectedQuestions.length})
        </button>
      </div>
      <p className="text-xs text-navy-500">
        Added questions are copied into this quiz. Later edits to the pool will not change this
        quiz.
      </p>
      {isLoading ? <p className="text-sm text-navy-500">Loading question bank...</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {!isLoading && !error && !pools.length ? (
        <p className="text-sm text-navy-500">Create a pool in the Question bank first.</p>
      ) : null}
      {!isLoading && selectedPoolId && !questions.length ? (
        <p className="text-sm text-navy-500">No matching questions in this pool.</p>
      ) : null}
      {questions.length ? (
        <ul className="max-h-52 space-y-1 overflow-y-auto rounded-sm border border-navy-100 p-2">
          {questions.map((question) => {
            const included = includedBankQuestionIds.has(question.id);
            return (
              <li key={question.id}>
                <label className="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 hover:bg-navy-50">
                  <input
                    type="checkbox"
                    disabled={included}
                    checked={included || selectedIds.includes(question.id)}
                    onChange={(event) =>
                      onSelectedIdsChange(
                        event.target.checked
                          ? [...selectedIds, question.id]
                          : selectedIds.filter((id) => id !== question.id),
                      )
                    }
                    className="mt-1"
                  />
                  <span className="min-w-0 flex-1 text-sm text-navy-800">
                    {question.prompt}
                    {included ? (
                      <span className="ml-2 rounded-sm bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-700">
                        Already included
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-xs text-navy-500">
                    {question.type.replace("_", " ")}, {question.points} pts
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

function toQuestionDraftFromBank(question: QuestionBankQuestion): QuestionDraft {
  const correctAnswer =
    question.type === "TRUE_FALSE"
      ? typeof question.correctAnswer === "boolean"
        ? String(question.correctAnswer)
        : ""
      : question.type === "FILL_IN_BLANK"
        ? formatFillInBlankAnswers(question.correctAnswer)
        : Array.isArray(question.correctAnswer)
          ? question.correctAnswer.join("\n")
          : typeof question.correctAnswer === "string"
            ? question.correctAnswer
            : "";
  return {
    key: `bank-${question.id}-${nextQuestionKey++}`,
    sourceBankQuestionId: question.id,
    type: question.type,
    prompt: question.prompt,
    options: question.options?.join("\n") ?? "",
    correctAnswer,
    points: String(question.points),
  };
}

function toQuestionDraft(question: AssessmentDetail["questions"][number]): QuestionDraft {
  const correctAnswer =
    question.type === "TRUE_FALSE"
      ? String(question.correctAnswer ?? true)
      : question.type === "FILL_IN_BLANK"
        ? formatFillInBlankAnswers(question.correctAnswer)
        : Array.isArray(question.correctAnswer)
          ? question.correctAnswer.join("\n")
          : typeof question.correctAnswer === "string"
            ? question.correctAnswer
            : "";
  return {
    key: question.id,
    sourceBankQuestionId: question.sourceBankQuestionId,
    type: question.type,
    prompt: question.prompt,
    options: question.options?.join("\n") ?? "",
    correctAnswer,
    points: String(question.points),
  };
}

function toQuestionInput(question: QuestionDraft): CreateAssessmentInput["questions"][number] {
  const common = {
    prompt: question.prompt.trim(),
    points: Number(question.points),
    ...(question.sourceBankQuestionId
      ? { sourceBankQuestionId: question.sourceBankQuestionId }
      : {}),
  };
  if (question.type === "MCQ_SINGLE") {
    return {
      ...common,
      type: question.type,
      options: splitOptions(question.options),
      correctAnswer: question.correctAnswer,
    };
  }
  if (question.type === "MCQ_MULTI") {
    return {
      ...common,
      type: question.type,
      options: splitOptions(question.options),
      correctAnswer: splitOptions(question.correctAnswer),
    };
  }
  if (question.type === "TRUE_FALSE") {
    return { ...common, type: question.type, correctAnswer: question.correctAnswer === "true" };
  }
  if (question.type === "FILL_IN_BLANK") {
    return {
      ...common,
      type: question.type,
      correctAnswer: parseFillInBlankAnswers(question.correctAnswer),
    };
  }
  return { ...common, type: question.type };
}

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function splitOptions(value: string): string[] {
  return value
    .split("\n")
    .map((option) => option.trim())
    .filter(Boolean);
}

function formatFillInBlankAnswers(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value
    .map((answers) =>
      Array.isArray(answers)
        ? answers.filter((answer): answer is string => typeof answer === "string").join(" | ")
        : "",
    )
    .join("\n");
}

function parseFillInBlankAnswers(value: string): string[][] {
  return value.split("\n").map((line) =>
    line
      .split("|")
      .map((answer) => answer.trim())
      .filter(Boolean),
  );
}

function withOptionKeys(options: string[], prefix: string) {
  const occurrences = new Map<string, number>();
  return options.map((value) => {
    const occurrence = occurrences.get(value) ?? 0;
    occurrences.set(value, occurrence + 1);
    return { value, key: `${prefix}-${value}-${occurrence}` };
  });
}

function toLocalDateTime(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function AssessmentTaker({
  courseId,
  detail,
  attempt,
  attemptId,
  initialAnswers,
  onSubmitted,
}: {
  courseId: string;
  detail: AssessmentDetail;
  attempt: AssessmentAttempt;
  attemptId: string;
  initialAnswers: Record<string, string | string[]>;
  onSubmitted: () => Promise<void>;
}) {
  const attemptQuestions = attempt.questions?.length ? attempt.questions : detail.questions;
  const [answers, setAnswers] = useState<Record<string, string | string[]>>(initialAnswers);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(() =>
    detail.timeLimitMinutes
      ? Math.max(
          0,
          Math.ceil(
            (new Date(attempt.startedAt).getTime() +
              detail.timeLimitMinutes * 60_000 -
              Date.now()) /
              1000,
          ),
        )
      : null,
  );
  const autoSubmitted = useRef(false);

  const payload = useCallback(
    () => ({
      answers: attemptQuestions.map((question) => {
        const answer = answers[question.id];
        return {
          questionId: question.id,
          answer:
            question.type === "TRUE_FALSE"
              ? answer === undefined
                ? null
                : answer === "true"
              : (answer ?? null),
        };
      }),
    }),
    [answers, attemptQuestions],
  );

  const saveProgress = useMutation({
    mutationFn: (input: ReturnType<typeof payload>) =>
      saveAssessmentAttemptProgress(courseId, detail.id, attemptId, input),
    onMutate: () => setSaveState("saving"),
    onSuccess: () => setSaveState("saved"),
    onError: () => setSaveState("error"),
  });
  const submit = useMutation({
    mutationFn: () => submitAssessmentAttempt(courseId, detail.id, attemptId, payload()),
    onSuccess: onSubmitted,
  });

  useEffect(() => {
    if (!detail.timeLimitMinutes) return;
    const deadline = new Date(attempt.startedAt).getTime() + detail.timeLimitMinutes * 60_000;
    const tick = () => setRemainingSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [attempt.startedAt, detail.timeLimitMinutes]);

  useEffect(() => {
    if (remainingSeconds !== 0 || autoSubmitted.current || submit.isPending) return;
    autoSubmitted.current = true;
    submit.mutate();
  }, [remainingSeconds, submit.isPending, submit.mutate]);

  useEffect(() => {
    if (remainingSeconds === 0) return;
    const input = payload();
    const t = window.setTimeout(() => {
      if (!submit.isPending) saveProgress.mutate(input);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [payload, saveProgress.mutate, submit.isPending, remainingSeconds]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveState === "saving") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [saveState]);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit.mutate();
      }}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h5 className="text-lg font-semibold text-navy-900">{detail.title}</h5>
          {detail.instructions ? (
            <p className="mt-1 whitespace-pre-wrap text-sm text-navy-600">{detail.instructions}</p>
          ) : null}
          {detail.timeLimitMinutes ? (
            <p className="mt-1 text-xs text-amber-800">
              Time remaining: {formatCountdown(remainingSeconds ?? 0)} of {detail.timeLimitMinutes}{" "}
              minutes. The attempt submits automatically when time expires.
            </p>
          ) : (
            <p className="mt-1 text-xs text-navy-500">Your answers autosave as you work.</p>
          )}
        </div>
        <p className="text-xs text-navy-500">
          {saveState === "saving"
            ? "Saving..."
            : saveState === "saved"
              ? "All changes saved"
              : saveState === "error"
                ? "Save failed (will retry on next change)"
                : ""}
        </p>
      </div>
      {attemptQuestions.map((question, index) => {
        const answer = answers[question.id];
        return (
          <fieldset
            key={question.id}
            className="space-y-3 rounded-sm border border-navy-200 bg-white p-4"
          >
            <legend className="px-1 text-sm font-medium text-navy-700">
              Question {index + 1}, {question.points} {question.points === 1 ? "point" : "points"}
            </legend>
            {question.type !== "FILL_IN_BLANK" ? (
              <p className="whitespace-pre-wrap text-sm leading-6 text-navy-900">
                {question.prompt}
              </p>
            ) : null}
            {question.type === "MCQ_SINGLE" ? (
              <div className="space-y-2">
                {withOptionKeys(question.options ?? [], question.id).map(
                  ({ value: option, key }) => (
                    <MotionOptionCard
                      key={key}
                      htmlFor={`${question.id}-${key}`}
                      selected={answer === option}
                      className="text-sm"
                    >
                      <input
                        id={`${question.id}-${key}`}
                        type="radio"
                        name={question.id}
                        checked={answer === option}
                        onChange={() =>
                          setAnswers((current) => ({ ...current, [question.id]: option }))
                        }
                      />
                      {option}
                    </MotionOptionCard>
                  ),
                )}
              </div>
            ) : null}
            {question.type === "MCQ_MULTI" ? (
              <div className="space-y-2">
                {withOptionKeys(question.options ?? [], question.id).map(
                  ({ value: option, key }) => {
                    const selected = Array.isArray(answer) && answer.includes(option);
                    return (
                      <MotionOptionCard
                        key={key}
                        htmlFor={`${question.id}-${key}`}
                        selected={selected}
                        className="text-sm"
                      >
                        <input
                          id={`${question.id}-${key}`}
                          type="checkbox"
                          checked={selected}
                          onChange={(event) => {
                            const current = Array.isArray(answer) ? answer : [];
                            setAnswers((value) => ({
                              ...value,
                              [question.id]: event.target.checked
                                ? [...current, option]
                                : current.filter((item) => item !== option),
                            }));
                          }}
                        />
                        {option}
                      </MotionOptionCard>
                    );
                  },
                )}
              </div>
            ) : null}
            {question.type === "TRUE_FALSE" ? (
              <div className="flex gap-4">
                {["true", "false"].map((value) => (
                  <MotionOptionCard
                    key={value}
                    htmlFor={`${question.id}-${value}`}
                    selected={answer === value}
                    className="min-w-28 text-sm"
                  >
                    <input
                      id={`${question.id}-${value}`}
                      type="radio"
                      name={question.id}
                      value={value}
                      checked={answer === value}
                      onChange={() =>
                        setAnswers((current) => ({ ...current, [question.id]: value }))
                      }
                    />
                    {value === "true" ? "True" : "False"}
                  </MotionOptionCard>
                ))}
              </div>
            ) : null}
            {question.type === "SHORT_ANSWER" ? (
              <textarea
                rows={3}
                maxLength={10000}
                value={typeof answer === "string" ? answer : ""}
                onChange={(event) =>
                  setAnswers((current) => ({ ...current, [question.id]: event.target.value }))
                }
                className="w-full rounded-sm border border-navy-300 px-3 py-2 text-sm"
                aria-label={`Answer for question ${index + 1}`}
              />
            ) : null}
            {question.type === "FILL_IN_BLANK" ? (
              <FillInBlankPrompt
                prompt={question.prompt}
                questionNumber={index + 1}
                answers={Array.isArray(answer) ? answer : []}
                onChange={(blankIndex, value) => {
                  const nextAnswers = Array.isArray(answer) ? [...answer] : [];
                  nextAnswers[blankIndex] = value;
                  setAnswers((current) => ({ ...current, [question.id]: nextAnswers }));
                }}
              />
            ) : null}
          </fieldset>
        );
      })}
      {saveProgress.isError ? (
        <p role="alert" className="text-sm text-red-700">
          {saveProgress.error instanceof Error
            ? saveProgress.error.message
            : "Could not save progress."}
        </p>
      ) : null}
      {submit.isError ? (
        <p role="alert" className="text-sm text-red-700">
          {submit.error instanceof Error ? submit.error.message : "Could not submit this attempt."}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={saveProgress.isPending || submit.isPending}
          onClick={() => saveProgress.mutate(payload())}
          className="inline-flex items-center gap-1.5 rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-navy-50 disabled:opacity-50"
        >
          {saveProgress.isPending ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : null}
          Save progress
        </button>
        <button
          type="submit"
          disabled={submit.isPending}
          className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
        >
          {submit.isPending ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : null}
          Submit attempt
        </button>
      </div>
    </form>
  );
}

function FillInBlankPrompt({
  prompt,
  questionNumber,
  answers,
  onChange,
}: {
  prompt: string;
  questionNumber: number;
  answers: string[];
  onChange: (blankIndex: number, value: string) => void;
}) {
  const parts = prompt.split(/(_{2,}|\[\s*blank\s*\]|\{\{\s*blank\s*\}\})/gi);
  let blankIndex = 0;
  const keyCounts = new Map<string, number>();
  const nextKey = (part: string, type: string) => {
    const base = `${type}-${part}`;
    const occurrence = keyCounts.get(base) ?? 0;
    keyCounts.set(base, occurrence + 1);
    return `${base}-${occurrence}`;
  };
  return (
    <p className="whitespace-pre-wrap text-sm leading-8 text-navy-900">
      {parts.map((part) => {
        if (!/^(_{2,}|\[\s*blank\s*\]|\{\{\s*blank\s*\}\})$/i.test(part)) {
          return <span key={nextKey(part, "text")}>{part}</span>;
        }
        const currentBlank = blankIndex++;
        return (
          <input
            key={nextKey(part, "blank")}
            type="text"
            value={answers[currentBlank] ?? ""}
            onChange={(event) => onChange(currentBlank, event.target.value)}
            aria-label={`Answer for question ${questionNumber}, blank ${currentBlank + 1}`}
            className="mx-1 inline-block w-28 max-w-full rounded-sm border border-navy-300 px-2 py-1 align-middle sm:w-40"
          />
        );
      })}
    </p>
  );
}

function AttemptHistory({
  courseId,
  assessment,
  canManage,
}: {
  courseId: string;
  assessment: Assessment;
  canManage: boolean;
}) {
  const attempts = useQuery({
    queryKey: ["assessmentAttempts", courseId, assessment.id],
    queryFn: () => fetchAssessmentAttempts(courseId, assessment.id),
  });
  const detail = useQuery({
    queryKey: ["assessment", courseId, assessment.id],
    queryFn: () => fetchAssessment(courseId, assessment.id),
    enabled: canManage,
  });
  if (attempts.isPending) {
    return <p className="mt-3 text-sm text-navy-500">Loading attempts...</p>;
  }
  if (attempts.isError) {
    return (
      <p role="alert" className="mt-3 text-sm text-red-700">
        {attempts.error instanceof Error ? attempts.error.message : "Could not load attempts."}
      </p>
    );
  }
  if (attempts.data.items.length === 0) {
    return <p className="mt-3 text-sm text-navy-500">No attempts yet.</p>;
  }
  return (
    <div className="mt-3 space-y-3 sm:ml-11">
      {attempts.data.items.map((attempt) => (
        <div key={attempt.id} className="rounded-sm border border-navy-200 bg-navy-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-navy-900">
                {canManage ? attempt.student?.displayName : `Attempt ${attempt.attemptNo}`}
              </p>
              {canManage && attempt.student ? (
                <p className="text-xs text-navy-500">{attempt.student.email}</p>
              ) : null}
              <p className="text-xs text-navy-500">
                {attempt.status}, Started {new Date(attempt.startedAt).toLocaleString()}
              </p>
            </div>
            <span className="text-sm font-medium text-navy-800">
              {attempt.score === null
                ? "Awaiting grading"
                : `${attempt.score}/${assessment.points}`}
            </span>
          </div>
          {canManage && attempt.status === "IN_PROGRESS" ? (
            <p className="mt-2 text-xs text-navy-500">Waiting for the student to submit.</p>
          ) : null}
          {canManage && detail.isError ? (
            <p role="alert" className="mt-2 text-xs text-red-700">
              {detail.error instanceof Error
                ? detail.error.message
                : "Could not load question details for grading."}
            </p>
          ) : null}
          {canManage && attempt.status !== "IN_PROGRESS" && detail.data ? (
            <AttemptGrader courseId={courseId} detail={detail.data} attempt={attempt} />
          ) : null}
        </div>
      ))}
    </div>
  );
}

function AttemptGrader({
  courseId,
  detail,
  attempt,
}: {
  courseId: string;
  detail: AssessmentDetail;
  attempt: AssessmentAttempt;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const attemptQuestions = attempt.questions?.length ? attempt.questions : detail.questions;
  const shortQuestions = attemptQuestions.filter((question) => question.type === "SHORT_ANSWER");
  const grade = useMutation({
    mutationFn: () =>
      gradeAssessmentAttempt(courseId, detail.id, attempt.id, {
        answers: shortQuestions
          .filter((question) => scores[question.id] !== undefined && scores[question.id] !== "")
          .map((question) => ({
            questionId: question.id,
            score: Number(scores[question.id]),
            feedback: feedback[question.id]?.trim() || null,
          })),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["assessmentAttempts", courseId, detail.id],
        }),
        queryClient.invalidateQueries({ queryKey: ["assessments", courseId] }),
        queryClient.invalidateQueries({ queryKey: ["gradebook", courseId] }),
      ]);
      setOpen(false);
    },
  });
  if (shortQuestions.length === 0) {
    return <p className="mt-2 text-xs text-navy-500">All questions are auto-graded.</p>;
  }
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="text-xs font-medium text-navy-700 underline"
      >
        {open ? "Hide written answers" : "Grade written answers"}
      </button>
      {open ? (
        <div className="mt-3 space-y-3">
          {shortQuestions.map((question) => {
            const answer = attempt.answers.find((row) =>
              attempt.questions?.length
                ? row.attemptQuestionId === question.id
                : row.questionId === question.id,
            );
            const score =
              scores[question.id] ?? (answer?.score === null ? "" : String(answer?.score ?? ""));
            const note = feedback[question.id] ?? answer?.feedback ?? "";
            return (
              <div key={question.id} className="rounded border border-navy-200 bg-white p-3">
                <p className="text-sm font-medium">{question.prompt}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-navy-600">
                  Student answer: {displayAnswer(answer?.answer)}
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-[120px_1fr]">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-navy-600">Score / {question.points}</span>
                    <input
                      type="number"
                      min={0}
                      max={question.points}
                      step={1}
                      value={score}
                      onChange={(event) =>
                        setScores((current) => ({ ...current, [question.id]: event.target.value }))
                      }
                      className="w-full rounded-sm border border-navy-300 px-2 py-1.5 text-sm"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-navy-600">Feedback (optional)</span>
                    <input
                      value={note}
                      onChange={(event) =>
                        setFeedback((current) => ({
                          ...current,
                          [question.id]: event.target.value,
                        }))
                      }
                      className="w-full rounded-sm border border-navy-300 px-2 py-1.5 text-sm"
                    />
                  </label>
                </div>
              </div>
            );
          })}
          {grade.isError ? (
            <p role="alert" className="text-sm text-red-700">
              {grade.error instanceof Error ? grade.error.message : "Could not save grades."}
            </p>
          ) : null}
          <button
            type="button"
            disabled={
              grade.isPending ||
              !shortQuestions.some(
                (question) => scores[question.id] !== undefined && scores[question.id] !== "",
              ) ||
              shortQuestions.some((question) => {
                const value = scores[question.id];
                return value !== undefined && value !== "" && Number(value) > question.points;
              })
            }
            onClick={() => grade.mutate()}
            className="rounded-sm bg-navy-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
          >
            {grade.isPending ? "Saving..." : "Save written grades"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function displayAnswer(answer: unknown): string {
  if (answer === null || answer === undefined) return "No answer";
  if (typeof answer === "string") return answer || "No answer";
  if (Array.isArray(answer)) return answer.join(", ");
  return JSON.stringify(answer);
}
