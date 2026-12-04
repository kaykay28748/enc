import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "./AppShell.js";

vi.mock("@tanstack/react-query", () => ({
  useMutation: () => ({ isPending: false, mutate: vi.fn() }),
  useQueryClient: () => ({ clear: vi.fn(), setQueryData: vi.fn() }),
}));

vi.mock("../auth/auth-hooks", () => ({
  authKeys: { me: ["auth", "me"] },
  useCurrentUser: () => ({
    data: {
      id: "11111111-1111-4111-8111-111111111111",
      email: "student@example.edu",
      displayName: "Student",
      systemRole: "STUDENT",
    },
  }),
}));

afterEach(cleanup);

describe("AppShell", () => {
  it("includes the quizzes section in the main navigation", () => {
    render(
      <MemoryRouter>
        <AppShell>
          <div>Page</div>
        </AppShell>
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Tests & quizzes" })).toHaveAttribute(
      "href",
      "/quizzes",
    );
  });
});
