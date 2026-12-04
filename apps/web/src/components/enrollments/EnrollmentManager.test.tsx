import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EnrollmentManager } from "./EnrollmentManager.js";

vi.mock("@tanstack/react-query", () => ({
  keepPreviousData: "keepPreviousData",
  useMutation: () => ({
    error: null,
    isPending: false,
    mutate: vi.fn(),
    reset: vi.fn(),
    variables: undefined,
  }),
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    if (queryKey[0] === "sections") {
      return {
        data: { items: [{ id: "section-1", name: "Alpha", enrollmentCount: 1 }] },
        isError: false,
        isPending: false,
        isSuccess: true,
        refetch: vi.fn(),
      };
    }

    if (queryKey[0] === "enrollments") {
      return {
        data: {
          items: [
            {
              id: "enrollment-1",
              courseId: "course-1",
              userId: "student-1",
              sectionId: "section-1",
              role: "STUDENT",
              status: "ACTIVE",
              user: {
                id: "student-1",
                displayName: "Trainee One",
                email: "trainee@example.edu",
                systemRole: "STUDENT",
              },
              section: { id: "section-1", name: "Alpha" },
              createdAt: "2026-12-01T00:00:00.000Z",
              updatedAt: "2026-12-01T00:00:00.000Z",
            },
          ],
          total: 1,
          page: 1,
          pageSize: 20,
        },
        isError: false,
        isFetching: false,
        isPending: false,
        isSuccess: true,
        refetch: vi.fn(),
      };
    }

    return {
      data: { items: [] },
      isError: false,
      isPending: false,
      isSuccess: true,
    };
  },
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

afterEach(cleanup);

describe("EnrollmentManager", () => {
  it("shows a read-only roster without roster mutation controls", () => {
    render(<EnrollmentManager courseId="course-1" readOnly />);

    expect(screen.getByText("Trainee One")).toBeInTheDocument();
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(
      screen.getByText("View enrolled students and co-instructors for this course."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enroll user" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Deactivate" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: "Section for Trainee One" }),
    ).not.toBeInTheDocument();
  });

  it("shows roster mutation controls to administrators", () => {
    render(<EnrollmentManager courseId="course-1" />);

    expect(screen.getByRole("button", { name: "Enroll user" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deactivate" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Section for Trainee One" })).toBeInTheDocument();
  });
});
