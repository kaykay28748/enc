import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useMutation: vi.fn(),
  useQuery: vi.fn(),
  mutationResult: {
    error: null,
    isError: false,
    isPending: false,
    mutate: vi.fn(),
  },
  extractQuestionsFromFile: vi.fn(),
  validateQuestionDrafts: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock("@tanstack/react-query", () => ({
  useMutation: mocks.useMutation,
  useQuery: mocks.useQuery,
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}));

vi.mock("../../lib/api", () => ({
  addQuestionBankQuestions: vi.fn(),
  copyQuestionToPool: vi.fn(),
  createQuestionPool: vi.fn(),
  deleteQuestionBankQuestion: vi.fn(),
  deleteQuestionPool: vi.fn(),
  fetchQuestionBankQuestions: vi.fn(),
  fetchQuestionPools: vi.fn(),
  updateQuestionBankQuestion: vi.fn(),
  updateQuestionPool: vi.fn(),
}));

vi.mock("../../lib/assessment-import", () => ({
  extractQuestionsFromFile: mocks.extractQuestionsFromFile,
  validateQuestionDrafts: mocks.validateQuestionDrafts,
}));

import { QuestionBankManager } from "./QuestionBankManager.js";

const pool = {
  id: "88888888-8888-4888-8888-888888888888",
  name: "Review pool",
  questionCount: 2,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useMutation.mockReturnValue(mocks.mutationResult);
  mocks.useQuery.mockImplementation(({ queryKey }: { queryKey: unknown[] }) => ({
    data: queryKey[0] === "questionPools" ? { items: [pool] } : { items: [] },
    isError: false,
    isPending: false,
    isSuccess: true,
  }));
  mocks.validateQuestionDrafts.mockReturnValue(null);
  mocks.extractQuestionsFromFile.mockResolvedValue({
    questions: Array.from({ length: 100 }, (_, index) => ({
      type: "SHORT_ANSWER",
      prompt: `Prompt ${index + 1}`,
      options: [],
      correctAnswer: undefined,
      points: 1,
    })),
    warnings: [],
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("QuestionBankManager", () => {
  it("renders a 100-question import in editable pages while retaining the whole bank", async () => {
    render(
      <QuestionBankManager courseId="22222222-2222-4222-8222-222222222222" onClose={vi.fn()} />,
    );

    fireEvent.change(screen.getByLabelText(/Choose \.docx or PDF/), {
      target: { files: [new File(["questions"], "questions.docx")] },
    });

    expect(await screen.findByText(/Showing 1.*10 of 100 questions/)).toBeInTheDocument();
    expect(screen.getAllByText(/^Question \d+$/)).toHaveLength(10);
    expect(screen.getByDisplayValue("Prompt 1")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Prompt 11")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByDisplayValue("Prompt 11")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Prompt 1")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    await waitFor(() => expect(screen.getByDisplayValue("Prompt 1")).toBeInTheDocument());
  });

  it("asks for confirmation before deleting the selected pool", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(
      <QuestionBankManager courseId="22222222-2222-4222-8222-222222222222" onClose={vi.fn()} />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Delete pool Review pool" }));

    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Delete pool "Review pool"'));
    expect(mocks.mutationResult.mutate).toHaveBeenCalledWith({ id: pool.id, force: true });
  });
});
