import type {
  AddQuestionBankQuestionsInput,
  QuestionBankQuestion,
  QuestionType,
  UpdateQuestionBankQuestionInput,
} from "@enc/contracts";
import { countFillInBlankMarkers } from "@enc/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Copy, FileUp, LoaderCircle, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  addQuestionBankQuestions,
  copyQuestionToPool,
  createQuestionPool,
  deleteQuestionBankQuestion,
  deleteQuestionPool,
  fetchQuestionBankQuestions,
  fetchQuestionPools,
  updateQuestionBankQuestion,
  updateQuestionPool,
} from "../../lib/api";
import {
  extractQuestionsFromFile,
  type ImportedQuestion,
  validateQuestionDrafts,
} from "../../lib/assessment-import";

interface Props {
  courseId: string;
  onClose: () => void;
}

interface PreviewQuestion {
  key: string;
  type: QuestionType | "";
  prompt: string;
  options: string;
  correctAnswer: string;
  points: string;
  explanation: string;
}

interface QuestionEditorState {
  question: QuestionBankQuestion;
  draft: PreviewQuestion;
}

const questionTypes: Array<{ value: QuestionType; label: string }> = [
  { value: "MCQ_SINGLE", label: "Multiple choice (one answer)" },
  { value: "MCQ_MULTI", label: "Multiple choice (select all)" },
  { value: "TRUE_FALSE", label: "True / false" },
  { value: "FILL_IN_BLANK", label: "Fill in the blank (auto-graded)" },
  { value: "SHORT_ANSWER", label: "Short answer (manual grading)" },
];
const questionsPerPage = 10;

export function QuestionBankManager({ courseId, onClose }: Props) {
  const queryClient = useQueryClient();
  const [poolId, setPoolId] = useState("");
  const [poolName, setPoolName] = useState("");
  const [poolDescription, setPoolDescription] = useState("");
  const [parentPoolId, setParentPoolId] = useState("");
  const [editingPoolId, setEditingPoolId] = useState("");
  const [editPoolName, setEditPoolName] = useState("");
  const [editPoolDescription, setEditPoolDescription] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [includeSubPools, setIncludeSubPools] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [questions, setQuestions] = useState<PreviewQuestion[]>([]);
  const [questionPage, setQuestionPage] = useState(0);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [importError, setImportError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [editingQuestion, setEditingQuestion] = useState<QuestionEditorState | null>(null);
  const [copyQuestionId, setCopyQuestionId] = useState("");
  const [copyTargetPoolId, setCopyTargetPoolId] = useState("");
  const [previewQuestion, setPreviewQuestion] = useState<QuestionBankQuestion | null>(null);

  const pools = useQuery({
    queryKey: ["questionPools", courseId],
    queryFn: () => fetchQuestionPools(courseId),
  });
  const bankQuestions = useQuery({
    queryKey: [
      "questionBankQuestions",
      courseId,
      poolId,
      searchQuery,
      typeFilter,
      includeSubPools,
      includeArchived,
    ],
    queryFn: () =>
      fetchQuestionBankQuestions(courseId, poolId, {
        q: searchQuery,
        type: typeFilter,
        includeSubPools,
        includeArchived,
      }),
    enabled: Boolean(poolId),
  });

  async function refreshPoolsAndQuestions(targetPoolId?: string) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["questionPools", courseId] }),
      queryClient.invalidateQueries({
        queryKey: ["questionBankQuestions", courseId, targetPoolId ?? poolId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["questionBankQuestions", courseId],
      }),
    ]);
  }

  const deletePool = useMutation({
    mutationFn: ({ id, force }: { id: string; force: boolean }) =>
      deleteQuestionPool(courseId, id, force),
    onSuccess: async () => {
      setPoolId("");
      setEditingPoolId("");
      await refreshPoolsAndQuestions();
    },
  });
  const createPool = useMutation({
    mutationFn: () =>
      createQuestionPool(courseId, {
        name: poolName.trim(),
        description: poolDescription.trim() || null,
        parentPoolId: parentPoolId || null,
      }),
    onSuccess: async (pool) => {
      setPoolId(pool.id);
      setPoolName("");
      setPoolDescription("");
      setParentPoolId("");
      await refreshPoolsAndQuestions(pool.id);
    },
  });
  const savePool = useMutation({
    mutationFn: ({ id }: { id: string }) =>
      updateQuestionPool(courseId, id, {
        name: editPoolName.trim(),
        description: editPoolDescription.trim() || null,
      }),
    onSuccess: async () => {
      setEditingPoolId("");
      await refreshPoolsAndQuestions();
    },
  });
  const saveQuestions = useMutation({
    mutationFn: ({ poolId, input }: { poolId: string; input: AddQuestionBankQuestionsInput }) =>
      addQuestionBankQuestions(courseId, poolId, input),
    onSuccess: async (created, { poolId: savedPoolId }) => {
      setSavedCount(created.items.length);
      setQuestions([]);
      setQuestionPage(0);
      setWarnings([]);
      setImportError("");
      setValidationError("");
      await refreshPoolsAndQuestions(savedPoolId);
    },
  });
  const updateQuestion = useMutation({
    mutationFn: ({
      questionId,
      input,
    }: {
      questionId: string;
      input: UpdateQuestionBankQuestionInput;
    }) => updateQuestionBankQuestion(courseId, poolId, questionId, input),
    onSuccess: async () => {
      setEditingQuestion(null);
      await refreshPoolsAndQuestions();
    },
  });
  const archiveQuestion = useMutation({
    mutationFn: ({
      question,
      isArchived,
    }: {
      question: QuestionBankQuestion;
      isArchived: boolean;
    }) =>
      updateQuestionBankQuestion(courseId, question.poolId, question.id, {
        type: question.type,
        prompt: question.prompt,
        options: question.options ?? undefined,
        correctAnswer: question.correctAnswer,
        points: question.points,
        explanation: question.explanation,
        isArchived,
      }),
    onSuccess: async () => {
      await refreshPoolsAndQuestions();
    },
  });
  const copyQuestion = useMutation({
    mutationFn: ({ questionId, targetPoolId }: { questionId: string; targetPoolId: string }) =>
      copyQuestionToPool(courseId, poolId, questionId, { targetPoolId }),
    onSuccess: async () => {
      setCopyQuestionId("");
      setCopyTargetPoolId("");
      await refreshPoolsAndQuestions();
    },
  });
  const removeQuestion = useMutation({
    mutationFn: (questionId: string) => deleteQuestionBankQuestion(courseId, poolId, questionId),
    onSuccess: async () => {
      await refreshPoolsAndQuestions();
    },
  });

  useEffect(() => {
    if (!pools.isSuccess) return;
    if (!pools.data.items.some((pool) => pool.id === poolId)) {
      setPoolId(pools.data.items[0]?.id ?? "");
    }
  }, [poolId, pools.data, pools.isSuccess]);

  async function importFile(file: File | undefined) {
    if (!file) return;
    setImportError("");
    setWarnings([]);
    setSavedCount(0);
    setQuestions([]);
    setQuestionPage(0);
    setIsImporting(true);
    try {
      const result = await extractQuestionsFromFile(file);
      setWarnings(result.warnings);
      setQuestions(result.questions.map(toPreviewQuestion));
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Could not read this document.");
    } finally {
      setIsImporting(false);
    }
  }

  function updateQuestionDraft(index: number, patch: Partial<PreviewQuestion>) {
    setValidationError("");
    setQuestions((current) =>
      current.map((question, currentIndex) =>
        currentIndex === index ? { ...question, ...patch } : question,
      ),
    );
  }

  function saveImportedQuestions() {
    const validationMessage = validateQuestionDrafts(questions);
    if (validationMessage) {
      setValidationError(validationMessage);
      return;
    }
    setValidationError("");
    const input: AddQuestionBankQuestionsInput = {
      questions: questions.map(toBankQuestionInput),
    };
    saveQuestions.mutate({ poolId, input });
  }

  const selectedPool = pools.data?.items.find((pool) => pool.id === poolId);
  const topLevelPools = (pools.data?.items ?? []).filter((pool) => !pool.parentPoolId);
  const bankItems = bankQuestions.data?.items ?? [];
  const pageCount = Math.ceil(questions.length / questionsPerPage);
  const firstQuestionIndex = questionPage * questionsPerPage;
  const visibleQuestions = questions
    .slice(firstQuestionIndex, firstQuestionIndex + questionsPerPage)
    .map((question, pageIndex) => ({ question, index: firstQuestionIndex + pageIndex }));
  const actionError = [
    deletePool.error,
    createPool.error,
    savePool.error,
    saveQuestions.error,
    updateQuestion.error,
    archiveQuestion.error,
    copyQuestion.error,
    removeQuestion.error,
  ].find((error) => error instanceof Error);

  return (
    <section className="border-b border-navy-200 bg-navy-50 px-4 py-4">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold text-navy-900">Course question bank</h4>
          <p className="mt-1 text-sm text-navy-600">
            Maintain reusable pools and subpools, import questions, and edit or archive bank
            questions. Questions copied into assessments remain frozen as snapshots.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close question bank"
          className="icon-button rounded-sm border border-navy-300 bg-white text-navy-600 hover:bg-navy-100"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      {actionError ? (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {actionError.message}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="space-y-2 rounded-sm border border-navy-200 bg-white p-3">
            <h5 className="text-sm font-semibold text-navy-900">Pools and subpools</h5>
            {pools.isPending ? (
              <p className="text-sm text-navy-500">Loading question pools...</p>
            ) : null}
            {pools.isError ? (
              <p role="alert" className="text-sm text-red-700">
                {pools.error instanceof Error ? pools.error.message : "Could not load pools."}
              </p>
            ) : null}
            {pools.isSuccess && pools.data.items.length === 0 ? (
              <p className="text-sm text-navy-600">Create a pool before importing questions.</p>
            ) : null}
            <ul className="max-h-64 space-y-1 overflow-y-auto">
              {topLevelPools.map((pool) => (
                <li key={pool.id} className="space-y-1">
                  <PoolRow
                    pool={pool}
                    isSelected={pool.id === poolId}
                    isEditing={editingPoolId === pool.id}
                    editName={editPoolName}
                    editDescription={editPoolDescription}
                    onEditNameChange={setEditPoolName}
                    onEditDescriptionChange={setEditPoolDescription}
                    onSelect={() => setPoolId(pool.id)}
                    onStartEdit={() => {
                      setEditingPoolId(pool.id);
                      setEditPoolName(pool.name);
                      setEditPoolDescription(pool.description ?? "");
                    }}
                    onCancelEdit={() => setEditingPoolId("")}
                    onSaveEdit={() => savePool.mutate({ id: pool.id })}
                    onDelete={() => {
                      const confirmed = window.confirm(
                        `Delete pool "${pool.name}"?${pool.questionCount ? ` Its ${pool.questionCount} bank questions will be removed; questions already in assessments remain intact.` : ""}`,
                      );
                      if (confirmed) deletePool.mutate({ id: pool.id, force: true });
                    }}
                  />
                  {(pools.data?.items ?? [])
                    .filter((sub) => sub.parentPoolId === pool.id)
                    .map((sub) => (
                      <div key={sub.id} className="pl-5">
                        <PoolRow
                          pool={sub}
                          isSelected={sub.id === poolId}
                          isEditing={editingPoolId === sub.id}
                          editName={editPoolName}
                          editDescription={editPoolDescription}
                          onEditNameChange={setEditPoolName}
                          onEditDescriptionChange={setEditPoolDescription}
                          onSelect={() => setPoolId(sub.id)}
                          onStartEdit={() => {
                            setEditingPoolId(sub.id);
                            setEditPoolName(sub.name);
                            setEditPoolDescription(sub.description ?? "");
                          }}
                          onCancelEdit={() => setEditingPoolId("")}
                          onSaveEdit={() => savePool.mutate({ id: sub.id })}
                          onDelete={() => {
                            const confirmed = window.confirm(
                              `Delete subpool "${sub.name}" and its ${sub.questionCount} bank questions?`,
                            );
                            if (confirmed) deletePool.mutate({ id: sub.id, force: true });
                          }}
                        />
                      </div>
                    ))}
                </li>
              ))}
            </ul>
          </div>

          <form
            className="space-y-2 rounded-sm border border-navy-200 bg-white p-3 text-sm"
            onSubmit={(event) => {
              event.preventDefault();
              if (poolName.trim()) createPool.mutate();
            }}
          >
            <h5 className="font-semibold text-navy-900">Create pool or subpool</h5>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="font-medium text-navy-700">Name</span>
                <input
                  aria-label="New pool name"
                  required
                  maxLength={120}
                  value={poolName}
                  onChange={(event) => setPoolName(event.target.value)}
                  placeholder="e.g. Midterm review"
                  className="w-full rounded-sm border border-navy-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-navy-700">Parent pool (optional)</span>
                <select
                  aria-label="Parent pool"
                  value={parentPoolId}
                  onChange={(event) => setParentPoolId(event.target.value)}
                  className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
                >
                  <option value="">Top-level pool</option>
                  {topLevelPools.map((pool) => (
                    <option key={pool.id} value={pool.id}>
                      {pool.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-navy-700">Description (optional)</span>
                <input
                  maxLength={2000}
                  value={poolDescription}
                  onChange={(event) => setPoolDescription(event.target.value)}
                  className="w-full rounded-sm border border-navy-300 px-3 py-2"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={!poolName.trim() || createPool.isPending}
              className="inline-flex items-center gap-1 rounded-sm border border-navy-300 bg-white px-3 py-2 text-sm font-medium text-navy-700 disabled:opacity-50"
            >
              <Plus aria-hidden="true" className="size-4" />
              Create
            </button>
          </form>

          <div className="space-y-2 rounded-sm border border-navy-200 bg-white p-3">
            <h5 className="text-sm font-semibold text-navy-900">Bank questions</h5>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                aria-label="Search bank questions"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search prompts"
                className="rounded-sm border border-navy-300 px-3 py-2 text-sm"
              />
              <select
                aria-label="Filter bank question type"
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
                className="rounded-sm border border-navy-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">All question types</option>
                {questionTypes.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-2 text-xs text-navy-700">
                <input
                  type="checkbox"
                  checked={includeSubPools}
                  onChange={(event) => setIncludeSubPools(event.target.checked)}
                />
                Include subpools
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-navy-700">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(event) => setIncludeArchived(event.target.checked)}
                />
                Include archived
              </label>
            </div>
            {bankQuestions.isPending ? (
              <p className="text-sm text-navy-500">Loading bank questions...</p>
            ) : null}
            {bankQuestions.isError ? (
              <p role="alert" className="text-sm text-red-700">
                {bankQuestions.error instanceof Error
                  ? bankQuestions.error.message
                  : "Could not load bank questions."}
              </p>
            ) : null}
            {bankQuestions.isSuccess && bankItems.length === 0 ? (
              <p className="text-sm text-navy-500">No matching questions in this pool.</p>
            ) : null}
            {bankItems.length ? (
              <ul className="max-h-80 space-y-2 overflow-y-auto">
                {bankItems.map((question) => (
                  <li
                    key={question.id}
                    className="rounded-sm border border-navy-200 bg-navy-50 p-2 text-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-navy-900">{question.prompt}</p>
                        <p className="mt-1 text-xs text-navy-500">
                          {question.type.replace("_", " ")} · {question.points} pts
                          {question.poolName ? ` · ${question.poolName}` : ""}
                          {question.isArchived ? " · Archived" : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewQuestion(question)}
                          className="inline-flex min-h-11 items-center rounded-sm border border-navy-300 px-3 py-2 text-sm text-navy-700 hover:bg-white"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit question ${question.prompt.slice(0, 30)}`}
                          onClick={() =>
                            setEditingQuestion({
                              question,
                              draft: toPreviewQuestionFromBank(question),
                            })
                          }
                          className="icon-button rounded-sm border border-navy-300 text-navy-700 hover:bg-white"
                        >
                          <Pencil aria-hidden="true" className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={question.isArchived ? "Restore question" : "Archive question"}
                          onClick={() =>
                            archiveQuestion.mutate({
                              question,
                              isArchived: !question.isArchived,
                            })
                          }
                          className="icon-button rounded-sm border border-navy-300 text-navy-700 hover:bg-white"
                        >
                          <Archive aria-hidden="true" className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Copy question to another pool"
                          onClick={() => {
                            setCopyQuestionId(question.id);
                            setCopyTargetPoolId("");
                          }}
                          className="icon-button rounded-sm border border-navy-300 text-navy-700 hover:bg-white"
                        >
                          <Copy aria-hidden="true" className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete question"
                          onClick={() => {
                            if (
                              window.confirm(
                                "Delete this bank question? Questions used by assessments cannot be deleted.",
                              )
                            ) {
                              removeQuestion.mutate(question.id);
                            }
                          }}
                          className="rounded-sm border border-red-200 p-1 text-red-700 hover:bg-red-50"
                        >
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </button>
                      </div>
                    </div>
                    {copyQuestionId === question.id ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-navy-200 pt-2">
                        <select
                          aria-label="Target pool for copy"
                          value={copyTargetPoolId}
                          onChange={(event) => setCopyTargetPoolId(event.target.value)}
                          className="min-h-11 rounded-sm border border-navy-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="">Choose target pool</option>
                          {(pools.data?.items ?? [])
                            .filter((target) => target.id !== question.poolId)
                            .map((target) => (
                              <option key={target.id} value={target.id}>
                                {target.parentPoolId ? "↳ " : ""}
                                {target.name}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          disabled={!copyTargetPoolId || copyQuestion.isPending}
                          onClick={() =>
                            copyQuestion.mutate({
                              questionId: question.id,
                              targetPoolId: copyTargetPoolId,
                            })
                          }
                          className="rounded-sm bg-navy-900 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={() => setCopyQuestionId("")}
                          className="text-xs text-navy-600 underline"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-sm border border-navy-200 bg-white p-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-sm border border-navy-300 bg-white px-3 py-2 text-sm font-medium text-navy-700 hover:bg-navy-100">
              <FileUp aria-hidden="true" className="size-4" />
              Choose .docx or PDF
              <input
                type="file"
                accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(event) => void importFile(event.target.files?.[0])}
                disabled={isImporting || !poolId}
                className="sr-only"
              />
            </label>
            <p className="mt-2 text-xs text-navy-500">
              Use numbered question headings (for example, “Question 1:”), one option per line like
              “A. Choice”, and “Answer: B”. Add optional “Type: MCQ_MULTI” and “Points: 2” lines.
              For fill-in-the-blank, put “_____” in the prompt; separate accepted alternatives with
              | and separate multiple blanks with semicolons.
            </p>
          </div>

          {importError ? (
            <p role="alert" className="text-sm text-red-700">
              {importError}
            </p>
          ) : null}
          {validationError ? (
            <p role="alert" className="text-sm text-red-700">
              {validationError}
            </p>
          ) : null}
          {savedCount > 0 ? (
            <p role="status" className="text-sm text-emerald-700">
              Added {savedCount} {savedCount === 1 ? "question" : "questions"} to the pool.
            </p>
          ) : null}
          {isImporting ? (
            <p className="flex items-center gap-2 text-sm text-navy-600">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              Reading document locally...
            </p>
          ) : null}
          {warnings.length ? (
            <ul className="notice notice-warning list-inside list-disc">
              {Array.from(new Set(warnings)).map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}

          {questions.length ? (
            <div className="space-y-3">
              <p className="text-sm font-medium text-navy-800">
                Review and correct {questions.length} extracted{" "}
                {questions.length === 1 ? "question" : "questions"} before saving to{" "}
                {selectedPool?.name ?? "the selected pool"}.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-navy-600">
                  Showing {firstQuestionIndex + 1}–
                  {Math.min(firstQuestionIndex + questionsPerPage, questions.length)} of{" "}
                  {questions.length} questions.
                </p>
                {pageCount > 1 ? (
                  <nav aria-label="Imported question pages" className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={questionPage === 0}
                      onClick={() => setQuestionPage((page) => Math.max(0, page - 1))}
                      className="rounded-sm border border-navy-300 bg-white px-2.5 py-1.5 text-sm text-navy-700 disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <span className="text-sm text-navy-600">
                      Page {questionPage + 1} of {pageCount}
                    </span>
                    <button
                      type="button"
                      disabled={questionPage >= pageCount - 1}
                      onClick={() => setQuestionPage((page) => Math.min(pageCount - 1, page + 1))}
                      className="rounded-sm border border-navy-300 bg-white px-2.5 py-1.5 text-sm text-navy-700 disabled:opacity-50"
                    >
                      Next
                    </button>
                  </nav>
                ) : null}
              </div>
              {visibleQuestions.map(({ question, index }) => (
                <fieldset
                  key={question.key}
                  className="grid gap-3 rounded-sm border border-navy-200 bg-white p-3 sm:grid-cols-2"
                >
                  <legend className="px-1 text-sm font-medium text-navy-700">
                    Question {index + 1}
                  </legend>
                  <QuestionFields
                    question={question}
                    onChange={(patch) => updateQuestionDraft(index, patch)}
                  />
                </fieldset>
              ))}
              <button
                type="button"
                disabled={!poolId || !questions.length || saveQuestions.isPending}
                onClick={saveImportedQuestions}
                className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
              >
                {saveQuestions.isPending ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <Save aria-hidden="true" className="size-4" />
                )}
                Save questions to pool
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {editingQuestion ? (
        <div className="mt-4 rounded-sm border border-navy-300 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h5 className="font-semibold text-navy-900">Edit bank question</h5>
            <button
              type="button"
              onClick={() => setEditingQuestion(null)}
              className="text-navy-600 hover:text-navy-900"
              aria-label="Close question editor"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <QuestionFields
            question={editingQuestion.draft}
            onChange={(patch) =>
              setEditingQuestion((current) =>
                current ? { ...current, draft: { ...current.draft, ...patch } } : current,
              )
            }
            showExplanation
          />
          <label className="mt-3 inline-flex items-center gap-2 text-sm text-navy-700">
            <input
              type="checkbox"
              checked={editingQuestion.question.isArchived}
              onChange={(event) =>
                setEditingQuestion((current) =>
                  current
                    ? {
                        ...current,
                        question: { ...current.question, isArchived: event.target.checked },
                      }
                    : current,
                )
              }
            />
            Archived (hidden from new random draws and question picker)
          </label>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={updateQuestion.isPending}
              onClick={() => {
                if (!editingQuestion.draft.type) return;
                const input = toBankQuestionInput(editingQuestion.draft);
                updateQuestion.mutate({
                  questionId: editingQuestion.question.id,
                  input: {
                    ...input,
                    explanation: editingQuestion.draft.explanation.trim() || null,
                    isArchived: editingQuestion.question.isArchived,
                  },
                });
              }}
              className="rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Save question
            </button>
            <button
              type="button"
              onClick={() => setEditingQuestion(null)}
              className="rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {previewQuestion ? (
        <div className="mt-4 rounded-sm border border-navy-300 bg-white p-4">
          <div className="mb-2 flex items-center justify-between">
            <h5 className="font-semibold text-navy-900">Question preview</h5>
            <button
              type="button"
              onClick={() => setPreviewQuestion(null)}
              className="text-navy-600 hover:text-navy-900"
              aria-label="Close preview"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <p className="text-sm text-navy-900">{previewQuestion.prompt}</p>
          {previewQuestion.options ? (
            <ul className="mt-2 list-disc pl-5 text-sm text-navy-700">
              {previewQuestion.options.map((option) => (
                <li key={option}>{option}</li>
              ))}
            </ul>
          ) : null}
          <p className="mt-2 text-xs text-navy-500">
            Correct answer: {formatCorrectAnswer(previewQuestion.correctAnswer)}
          </p>
          {previewQuestion.explanation ? (
            <p className="mt-1 text-xs text-navy-600">{previewQuestion.explanation}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function PoolRow({
  pool,
  isSelected,
  isEditing,
  editName,
  editDescription,
  onEditNameChange,
  onEditDescriptionChange,
  onSelect,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
}: {
  pool: {
    id: string;
    name: string;
    description?: string | null;
    questionCount: number;
    subPoolCount?: number;
  };
  isSelected: boolean;
  isEditing: boolean;
  editName: string;
  editDescription: string;
  onEditNameChange: (value: string) => void;
  onEditDescriptionChange: (value: string) => void;
  onSelect: () => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onDelete: () => void;
}) {
  if (isEditing) {
    return (
      <div className="space-y-2 rounded-sm border border-navy-300 bg-navy-50 p-2 text-sm">
        <input
          aria-label="Pool name"
          required
          maxLength={120}
          value={editName}
          onChange={(event) => onEditNameChange(event.target.value)}
          className="w-full rounded-sm border border-navy-300 bg-white px-2 py-1.5"
        />
        <input
          aria-label="Pool description"
          maxLength={2000}
          value={editDescription}
          onChange={(event) => onEditDescriptionChange(event.target.value)}
          placeholder="Description (optional)"
          className="w-full rounded-sm border border-navy-300 bg-white px-2 py-1.5"
        />
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!editName.trim()}
            onClick={onSaveEdit}
            className="rounded-sm bg-navy-900 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
          >
            Save
          </button>
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-sm border border-navy-300 px-2.5 py-1 text-xs text-navy-700"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }
  return (
    <div
      className={`flex items-start justify-between gap-2 rounded-sm px-2 py-1.5 text-sm ${isSelected ? "bg-navy-100" : "hover:bg-navy-50"}`}
    >
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
        <span className="font-medium text-navy-900">{pool.name}</span>
        <span className="ml-2 text-xs text-navy-500">
          {pool.questionCount} q{pool.subPoolCount ? ` · ${pool.subPoolCount} subpools` : ""}
        </span>
        {pool.description ? (
          <span className="block truncate text-xs text-navy-500">{pool.description}</span>
        ) : null}
      </button>
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          aria-label={`Edit pool ${pool.name}`}
          onClick={onStartEdit}
          className="icon-button rounded-sm border border-navy-300 bg-white text-navy-700 hover:bg-navy-50"
        >
          <Pencil aria-hidden="true" className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label={`Delete pool ${pool.name}`}
          onClick={onDelete}
          className="rounded-sm border border-red-200 bg-white p-1 text-red-700 hover:bg-red-50"
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

function QuestionFields({
  question,
  onChange,
  showExplanation = false,
}: {
  question: PreviewQuestion;
  onChange: (patch: Partial<PreviewQuestion>) => void;
  showExplanation?: boolean;
}) {
  return (
    <>
      <label className="space-y-1 text-sm">
        <span className="font-medium text-navy-700">Question type</span>
        <select
          value={question.type}
          onChange={(event) =>
            onChange({ type: event.target.value as QuestionType | "", correctAnswer: "" })
          }
          className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
        >
          <option value="">Choose a type</option>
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
          value={question.points}
          onChange={(event) => onChange({ points: event.target.value })}
          className="w-full rounded-sm border border-navy-300 px-3 py-2"
        />
      </label>
      <label className="space-y-1 text-sm sm:col-span-2">
        <span className="font-medium text-navy-700">Prompt</span>
        <textarea
          rows={2}
          maxLength={5000}
          value={question.prompt}
          onChange={(event) => onChange({ prompt: event.target.value })}
          className="w-full rounded-sm border border-navy-300 px-3 py-2"
        />
      </label>
      {question.type === "MCQ_SINGLE" || question.type === "MCQ_MULTI" ? (
        <label className="space-y-1 text-sm">
          <span className="font-medium text-navy-700">Options (one per line)</span>
          <textarea
            rows={4}
            value={question.options}
            onChange={(event) => onChange({ options: event.target.value })}
            className="w-full rounded-sm border border-navy-300 px-3 py-2"
          />
        </label>
      ) : null}
      {question.type === "MCQ_SINGLE" ? (
        <label className="space-y-1 text-sm">
          <span className="font-medium text-navy-700">Correct option</span>
          <select
            value={question.correctAnswer}
            onChange={(event) => onChange({ correctAnswer: event.target.value })}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
          >
            <option value="">Choose the correct option</option>
            {splitLines(question.options).map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {question.type === "MCQ_MULTI" ? (
        <fieldset className="space-y-1 text-sm">
          <legend className="font-medium text-navy-700">Correct options</legend>
          {splitLines(question.options).map((option) => (
            <label key={option} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={splitLines(question.correctAnswer).includes(option)}
                onChange={(event) => {
                  const current = splitLines(question.correctAnswer);
                  const next = event.target.checked
                    ? [...current, option]
                    : current.filter((value) => value !== option);
                  onChange({ correctAnswer: next.join("\n") });
                }}
              />
              {option}
            </label>
          ))}
        </fieldset>
      ) : null}
      {question.type === "TRUE_FALSE" ? (
        <label className="space-y-1 text-sm">
          <span className="font-medium text-navy-700">Correct answer</span>
          <select
            value={question.correctAnswer}
            onChange={(event) => onChange({ correctAnswer: event.target.value })}
            className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2"
          >
            <option value="">Choose an answer</option>
            <option value="true">True</option>
            <option value="false">False</option>
          </select>
        </label>
      ) : null}
      {question.type === "FILL_IN_BLANK" ? (
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="font-medium text-navy-700">
            Accepted answers (one line per blank; alternatives separated by |)
          </span>
          <textarea
            rows={Math.max(2, countFillInBlankMarkers(question.prompt))}
            value={question.correctAnswer}
            onChange={(event) => onChange({ correctAnswer: event.target.value })}
            className="w-full rounded-sm border border-navy-300 px-3 py-2"
            placeholder={"Paris | City of Light"}
          />
          <span className="block text-xs text-navy-500">
            Answers are matched without regard to case or extra spaces.
          </span>
        </label>
      ) : null}
      {showExplanation ? (
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="font-medium text-navy-700">Explanation (optional)</span>
          <textarea
            rows={2}
            maxLength={5000}
            value={question.explanation}
            onChange={(event) => onChange({ explanation: event.target.value })}
            className="w-full rounded-sm border border-navy-300 px-3 py-2"
          />
        </label>
      ) : null}
    </>
  );
}

function toPreviewQuestion(question: ImportedQuestion, index: number): PreviewQuestion {
  return {
    key: `imported-${index}`,
    type: question.type ?? "",
    prompt: question.prompt,
    options: question.options.join("\n"),
    correctAnswer: formatCorrectAnswer(question.correctAnswer),
    points: String(question.points),
    explanation: "",
  };
}

function toPreviewQuestionFromBank(question: QuestionBankQuestion): PreviewQuestion {
  return {
    key: `edit-${question.id}`,
    type: question.type,
    prompt: question.prompt,
    options: question.options?.join("\n") ?? "",
    correctAnswer: formatCorrectAnswer(question.correctAnswer),
    points: String(question.points),
    explanation: question.explanation ?? "",
  };
}

function formatCorrectAnswer(value: unknown): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value
      .map((entry) =>
        Array.isArray(entry)
          ? entry.filter((item): item is string => typeof item === "string").join(" | ")
          : typeof entry === "string"
            ? entry
            : "",
      )
      .join("\n");
  }
  return "";
}

function toBankQuestionInput(
  question: PreviewQuestion,
): AddQuestionBankQuestionsInput["questions"][number] {
  if (!question.type) throw new Error("Choose a question type before saving.");
  const common = {
    prompt: question.prompt.trim(),
    points: Number(question.points),
    ...(question.explanation.trim() ? { explanation: question.explanation.trim() } : {}),
  };
  if (question.type === "MCQ_SINGLE") {
    return {
      ...common,
      type: question.type,
      options: splitLines(question.options),
      correctAnswer: question.correctAnswer,
    };
  }
  if (question.type === "MCQ_MULTI") {
    return {
      ...common,
      type: question.type,
      options: splitLines(question.options),
      correctAnswer: splitLines(question.correctAnswer),
    };
  }
  if (question.type === "TRUE_FALSE") {
    return { ...common, type: question.type, correctAnswer: question.correctAnswer === "true" };
  }
  if (question.type === "FILL_IN_BLANK") {
    return {
      ...common,
      type: question.type,
      correctAnswer: question.correctAnswer.split("\n").map((line) =>
        line
          .split("|")
          .map((answer) => answer.trim())
          .filter(Boolean),
      ),
    };
  }
  return { ...common, type: question.type };
}

function splitLines(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}
