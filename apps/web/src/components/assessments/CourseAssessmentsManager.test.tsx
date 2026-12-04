import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CourseAssessmentsManager } from "./CourseAssessmentsManager.js";

vi.mock("@tanstack/react-query", () => ({
  useMutation: () => ({ error: null, isError: false, isPending: false, mutate: vi.fn() }),
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    if (queryKey[0] === "assessments") {
      const items =
        queryKey[1] === "empty-course"
          ? []
          : [
              {
                id: "77777777-7777-4777-8777-777777777777",
                courseId: "22222222-2222-4222-8222-222222222222",
                title: "Week one quiz",
                instructions: null,
                status: "PUBLISHED",
                availableAt: null,
                dueAt: null,
                timeLimitMinutes: null,
                attemptsAllowed: 2,
                points: 5,
                questionCount: 2,
                attemptCount: 1,
                myBestScore: null,
                createdAt: "2026-12-01T00:00:00.000Z",
                updatedAt: "2026-12-01T00:00:00.000Z",
              },
            ];
      return {
        data: { items },
        isError: false,
        isPending: false,
        isSuccess: true,
        refetch: vi.fn(),
      };
    }
    if (queryKey[0] === "questionPools") {
      return { data: { items: [] }, isError: false, isPending: false, isSuccess: true };
    }
    return { data: undefined, isError: false, isPending: false, isSuccess: true };
  },
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

afterEach(cleanup);

describe("CourseAssessmentsManager", () => {
  it("lets instructors open the quiz builder and add questions", () => {
    render(
      <CourseAssessmentsManager
        courseId="22222222-2222-4222-8222-222222222222"
        canManage
        isStudent={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Create quiz" }));

    expect(screen.getByLabelText("Quiz title")).toBeInTheDocument();
    expect(screen.getByText("Question 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add question" }));
    expect(screen.getByText("Question 2")).toBeInTheDocument();
  });

  it("opens the course question bank for instructors", () => {
    render(
      <CourseAssessmentsManager
        courseId="22222222-2222-4222-8222-222222222222"
        canManage
        isStudent={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Question bank" }));

    expect(screen.getByText("Course question bank")).toBeInTheDocument();
    expect(screen.getByText("Create a pool before importing questions.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Choose \.docx or PDF/)).toBeInTheDocument();
  });

  it("shows published quizzes and attempt controls to students", () => {
    render(
      <CourseAssessmentsManager
        courseId="22222222-2222-4222-8222-222222222222"
        canManage={false}
        isStudent
      />,
    );

    expect(screen.getByText("Week one quiz")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start / continue" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create quiz" })).not.toBeInTheDocument();
  });

  it("shows the empty state when a course has no quizzes", () => {
    render(
      <CourseAssessmentsManager
        courseId="empty-course"
        canManage={false}
        isStudent
      />,
    );

    expect(screen.getByText("No assessments are available yet.")).toBeInTheDocument();
    expect(screen.queryByText("Internal server error")).not.toBeInTheDocument();
  });
});
