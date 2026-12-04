import type { AddQuestionBankQuestionsInput, QuestionType } from "@enc/contracts";
import { countFillInBlankMarkers } from "@enc/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, LoaderCircle, Plus, Save, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  addQuestionBankQuestions,
  createQuestionPool,
  deleteQuestionPool,
  fetchQuestionPools,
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
  const [poolName, setPoolName] = useState("");
  const [poolId, setPoolId] = useState("");
  const [questions, setQuestions] = useState<PreviewQuestion[]>([]);
  const [questionPage, setQuestionPage] = useState(0);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [importError, setImportError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const pools = useQuery({
    queryKey: ["questionPools", courseId],
    queryFn: () => fetchQuestionPools(courseId),
  });
  const deletePool = useMutation({
    mutationFn: (id: string) => deleteQuestionPool(courseId, id),
    onSuccess: async () => {
      setQuestions([]);
      setQuestionPage(0);
      setWarnings([]);
      setImportError("");
      setValidationError("");
      setSavedCount(0);
      setPoolId("");
      await queryClient.invalidateQueries({ queryKey: ["questionPools", courseId] });
    },
  });
  const createPool = useMutation({
    mutationFn: () => createQuestionPool(courseId, { name: poolName.trim() }),
    onSuccess: async (pool) => {
      setPoolId(pool.id);
      setPoolName("");
      await queryClient.invalidateQueries({ queryKey: ["questionPools", courseId] });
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["questionPools", courseId] }),
        queryClient.invalidateQueries({
          queryKey: ["questionBankQuestions", courseId, savedPoolId],
        }),
      ]);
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

  function updateQuestion(index: number, patch: Partial<PreviewQuestion>) {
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
  const pageCount = Math.ceil(questions.length / questionsPerPage);
  const firstQuestionIndex = questionPage * questionsPerPage;
  const visibleQuestions = questions
    .slice(firstQuestionIndex, firstQuestionIndex + questionsPerPage)
    .map((question, pageIndex) => ({ question, index: firstQuestionIndex + pageIndex }));

  return (
    <section className="border-b border-slate-200 bg-slate-50 px-4 py-4">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h4 className="font-semibold text-slate-900">Course question bank</h4>
          <p className="mt-1 text-sm text-slate-600">
            Import a Word document or text-based PDF locally, review every extracted question, then
            save it to a reusable pool. Scanned PDFs are not supported.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close question bank"
          className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-1 text-sm">
          <span className="font-medium text-slate-700">Question pool</span>
          <div className="flex gap-2">
            <select
              aria-label="Question pool"
              value={poolId}
              onChange={(event) => setPoolId(event.target.value)}
              disabled={pools.isPending || pools.data?.items.length === 0}
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 disabled:bg-slate-100"
            >
              <option value="">Select a pool</option>
              {pools.data?.items.map((pool) => (
                <option key={pool.id} value={pool.id}>
                  {pool.name} ({pool.questionCount})
                </option>
              ))}
            </select>
            {selectedPool ? (
              <button
                type="button"
                aria-label={`Delete pool ${selectedPool.name}`}
                title="Delete selected pool"
                disabled={deletePool.isPending}
                onClick={() => {
                  const confirmed = window.confirm(
                    `Delete pool "${selectedPool.name}" and its ${selectedPool.questionCount} questions? Questions already copied into quizzes will remain.`,
                  );
                  if (confirmed) deletePool.mutate(selectedPool.id);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                {deletePool.isPending ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : (
                  <Trash2 aria-hidden="true" className="size-4" />
                )}
                Delete
              </button>
            ) : null}
          </div>
        </div>
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (poolName.trim()) createPool.mutate();
          }}
        >
          <label className="space-y-1 text-sm">
            <span className="font-medium text-slate-700">New pool</span>
            <input
              aria-label="New pool name"
              maxLength={120}
              value={poolName}
              onChange={(event) => setPoolName(event.target.value)}
              placeholder="e.g. Midterm review"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2"
            />
          </label>
          <button
            type="submit"
            disabled={!poolName.trim() || createPool.isPending}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
          >
            <Plus aria-hidden="true" className="size-4" />
            Create
          </button>
        </form>
      </div>

      {pools.isPending ? (
        <p className="mt-3 text-sm text-slate-500">Loading question pools...</p>
      ) : null}
      {deletePool.isError ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {deletePool.error instanceof Error
            ? deletePool.error.message
            : "Could not delete the question pool."}
        </p>
      ) : null}
      {pools.isError ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {pools.error instanceof Error ? pools.error.message : "Could not load question pools."}
        </p>
      ) : null}
      {pools.isSuccess && pools.data.items.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">Create a pool before importing questions.</p>
      ) : null}

      <div className="mt-4">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
          <FileUp aria-hidden="true" className="size-4" />
          Choose .docx or PDF
          <input
            type="file"
            accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(event) => void importFile(event.target.files?.[0])}
            disabled={isImporting}
            className="sr-only"
          />
        </label>
        <p className="mt-2 text-xs text-slate-500">
          Use numbered question headings (for example, “Question 1:”), one option per line like “A.
          Choice”, and “Answer: B”. Add optional “Type: MCQ_MULTI” and “Points: 2” lines. For
          fill-in-the-blank, put “_____” in the prompt; separate accepted alternatives with | and
          separate multiple blanks with semicolons.
        </p>
      </div>

      {importError ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {importError}
        </p>
      ) : null}
      {validationError ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {validationError}
        </p>
      ) : null}
      {savedCount > 0 ? (
        <p role="status" className="mt-3 text-sm text-emerald-700">
          Added {savedCount} {savedCount === 1 ? "question" : "questions"} to the pool.
        </p>
      ) : null}
      {isImporting ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-slate-600">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Reading document locally...
        </p>
      ) : null}
      {warnings.length ? (
        <ul className="mt-3 list-inside list-disc rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {warnings.map((warning, index) => (
            <li key={`${index}-${warning}`}>{warning}</li>
          ))}
        </ul>
      ) : null}

      {questions.length ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm font-medium text-slate-800">
            Review and correct {questions.length} extracted{" "}
            {questions.length === 1 ? "question" : "questions"} before saving.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600">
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
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 disabled:opacity-50"
                >
                  Previous
                </button>
                <span className="text-sm text-slate-600">
                  Page {questionPage + 1} of {pageCount}
                </span>
                <button
                  type="button"
                  disabled={questionPage >= pageCount - 1}
                  onClick={() => setQuestionPage((page) => Math.min(pageCount - 1, page + 1))}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 disabled:opacity-50"
                >
                  Next
                </button>
              </nav>
            ) : null}
          </div>
          {visibleQuestions.map(({ question, index }) => (
            <fieldset
              key={question.key}
              className="grid gap-3 rounded-md border border-slate-200 bg-white p-3 sm:grid-cols-2"
            >
              <legend className="px-1 text-sm font-medium text-slate-700">
                Question {index + 1}
              </legend>
              <label className="space-y-1 text-sm">
                <span className="font-medium text-slate-700">Question type</span>
                <select
                  value={question.type}
                  onChange={(event) =>
                    updateQuestion(index, { type: event.target.value as QuestionType | "" })
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2"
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
                <span className="font-medium text-slate-700">Points</span>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={question.points}
                  onChange={(event) => updateQuestion(index, { points: event.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-medium text-slate-700">Prompt</span>
                <textarea
                  rows={2}
                  maxLength={5000}
                  value={question.prompt}
                  onChange={(event) => updateQuestion(index, { prompt: event.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2"
                />
              </label>
              {question.type === "MCQ_SINGLE" || question.type === "MCQ_MULTI" ? (
                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700">Options (one per line)</span>
                  <textarea
                    rows={4}
                    value={question.options}
                    onChange={(event) => updateQuestion(index, { options: event.target.value })}
                    className="w-full rounded-md border border-slate-300 px-3 py-2"
                  />
                </label>
              ) : null}
              {question.type === "MCQ_SINGLE" ? (
                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700">Correct option</span>
                  <select
                    value={question.correctAnswer}
                    onChange={(event) =>
                      updateQuestion(index, { correctAnswer: event.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2"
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
                  <legend className="font-medium text-slate-700">Correct options</legend>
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
                          updateQuestion(index, { correctAnswer: next.join("\n") });
                        }}
                      />
                      {option}
                    </label>
                  ))}
                </fieldset>
              ) : null}
              {question.type === "TRUE_FALSE" ? (
                <label className="space-y-1 text-sm">
                  <span className="font-medium text-slate-700">Correct answer</span>
                  <select
                    value={question.correctAnswer}
                    onChange={(event) =>
                      updateQuestion(index, { correctAnswer: event.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2"
                  >
                    <option value="">Choose an answer</option>
                    <option value="true">True</option>
                    <option value="false">False</option>
                  </select>
                </label>
              ) : null}
              {question.type === "FILL_IN_BLANK" ? (
                <label className="space-y-1 text-sm sm:col-span-2">
                  <span className="font-medium text-slate-700">
                    Accepted answers (one line per blank; alternatives separated by |)
                  </span>
                  <textarea
                    rows={Math.max(2, countFillInBlankMarkers(question.prompt))}
                    value={question.correctAnswer}
                    onChange={(event) =>
                      updateQuestion(index, { correctAnswer: event.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2"
                    placeholder={"Paris | City of Light"}
                  />
                  <span className="block text-xs text-slate-500">
                    Answers are matched without regard to case or extra spaces.
                  </span>
                </label>
              ) : null}
            </fieldset>
          ))}
        </div>
      ) : null}

      {createPool.error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {createPool.error instanceof Error
            ? createPool.error.message
            : "Could not create the question pool."}
        </p>
      ) : null}
      {saveQuestions.isError ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {saveQuestions.error instanceof Error
            ? saveQuestions.error.message
            : "Could not save to the question bank."}
        </p>
      ) : null}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={!poolId || !questions.length || saveQuestions.isPending}
          onClick={saveImportedQuestions}
          className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
        >
          {saveQuestions.isPending ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Save aria-hidden="true" className="size-4" />
          )}
          Save questions to pool
        </button>
      </div>
    </section>
  );
}

function toPreviewQuestion(question: ImportedQuestion, index: number): PreviewQuestion {
  return {
    key: `imported-${index}`,
    type: question.type ?? "",
    prompt: question.prompt,
    options: question.options.join("\n"),
    correctAnswer:
      question.type === "FILL_IN_BLANK" && Array.isArray(question.correctAnswer)
        ? question.correctAnswer
            .map((answers) => (Array.isArray(answers) ? answers.join(" | ") : ""))
            .join("\n")
        : Array.isArray(question.correctAnswer)
          ? question.correctAnswer.join("\n")
          : String(question.correctAnswer ?? ""),
    points: String(question.points),
  };
}

function toBankQuestionInput(
  question: PreviewQuestion,
): AddQuestionBankQuestionsInput["questions"][number] {
  if (!question.type) throw new Error("Choose a question type before saving.");
  const common = {
    prompt: question.prompt.trim(),
    points: Number(question.points),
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
