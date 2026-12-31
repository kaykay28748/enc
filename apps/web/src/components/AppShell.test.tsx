import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

  it("opens the mobile navigation drawer and closes it with Escape", async () => {
    render(
      <MemoryRouter>
        <AppShell>
          <div>Page</div>
        </AppShell>
      </MemoryRouter>,
    );

    const menuButton = screen.getByRole("button", {
      name: "Open navigation menu",
    });
    expect(menuButton).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(menuButton);

    const drawer = screen.getByRole("dialog", { name: "Navigation menu" });
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByRole("navigation", { name: "Main navigation" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("href", "/profile");
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Navigation menu" })).toBeNull();
    });
    expect(document.body.style.overflow).toBe("");
  });

  it("shows a navy profile badge with white initials and a labeled sign out control", () => {
    render(
      <MemoryRouter>
        <AppShell>
          <div>Page</div>
        </AppShell>
      </MemoryRouter>,
    );

    const profileLink = screen.getByRole("link", { name: "Profile" });
    expect(profileLink).toHaveTextContent("S");
    expect(profileLink.className).toContain("bg-navy-900");
    expect(profileLink.className).toContain("text-white");

    const signOutButton = screen.getByRole("button", { name: "Sign out" });
    expect(signOutButton).toHaveTextContent("Sign out");
    expect(signOutButton.className).toContain("border-red-900");
  });
});
