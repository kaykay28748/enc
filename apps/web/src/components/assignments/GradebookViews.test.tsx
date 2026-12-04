import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CourseGradebook } from "./CourseGradebook.js";
import { StudentGrades } from "./StudentGrades.js";

const mocks = vi.hoisted(() => ({ mutate: vi.fn() }));

vi.mock("@tanstack/react-query", () => ({
  useMutation: () => ({
    error: null,
    isError: false,
    isPending: false,
    mutate: mocks.mutate,
  }),
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    if (queryKey[0] === "gradebook") {
      return {
        data: {
          items: [
            {
              id: "33333333-3333-4333-8333-333333333333",
              courseId: "22222222-2222-4222-8222-222222222222",
              assignmentId: null,
              assessmentId: "44444444-4444-4444-8444-444444444444",
              title: "Quiz 1",
              points: 10,
              position: 0,
              releasedToStudents: false,
              grades: [],
            },
          ],
          students: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              displayName: "Student",
              email: "student@example.edu",
            },
          ],
        },
        isError: false,
        isPending: false,
      };
    }
    return {
      data: {
        items: [
          {
            id: "33333333-3333-4333-8333-333333333333",
            title: "Quiz 1",
            points: 10,
            dueAt: null,
            score: 8,
            feedback: "Good work",
            gradedAt: "2026-12-01T10:00:00.000Z",
          },
        ],
      },
      isError: false,
      isPending: false,
    };
  },
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("../../lib/api", () => ({
  fetchGradebook: vi.fn(),
  fetchStudentGradebook: vi.fn(),
  updateGradebookItemVisibility: vi.fn(),
}));

afterEach(() => {
  cleanup();
  mocks.mutate.mockClear();
});

describe("Gradebook views", () => {
  it("lets instructors release a quiz grade to students", () => {
    render(<CourseGradebook courseId="22222222-2222-4222-8222-222222222222" />);

    fireEvent.click(screen.getByRole("button", { name: "Release to students" }));

    expect(mocks.mutate).toHaveBeenCalledWith({
      itemId: "33333333-3333-4333-8333-333333333333",
      releasedToStudents: true,
    });
  });

  it("shows released assessment grades in the student's gradebook", () => {
    render(<StudentGrades courseId="22222222-2222-4222-8222-222222222222" />);

    expect(screen.getByText("Quiz 1")).toBeInTheDocument();
    expect(screen.getByText("8 / 10")).toBeInTheDocument();
    expect(screen.getByText("Good work")).toBeInTheDocument();
  });
});
