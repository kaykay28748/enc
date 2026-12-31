import type { Assignment, Submission } from "@enc/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createAssignment,
  fetchAssignments,
  fetchSubmissions,
  submitAssignment,
  uploadAssignmentAttachments,
  uploadSubmissionAttachments,
} from "../../lib/api";
import { CourseAssignmentsManager } from "./CourseAssignmentsManager.js";

vi.mock("../../lib/api", () => ({
  attachmentDownloadUrl: (courseId: string, attachmentId: string) =>
    `/api/v1/courses/${courseId}/attachments/${attachmentId}/download`,
  createAssignment: vi.fn(),
  deleteAssignment: vi.fn(),
  deleteAssignmentAttachment: vi.fn(),
  deleteSubmissionAttachment: vi.fn(),
  fetchAssignments: vi.fn(),
  fetchSubmissions: vi.fn(),
  gradeSubmission: vi.fn(),
  submitAssignment: vi.fn(),
  updateAssignment: vi.fn(),
  uploadAssignmentAttachments: vi.fn(),
  uploadSubmissionAttachments: vi.fn(),
}));

const courseId = "22222222-2222-4222-8222-222222222222";
const assignmentId = "33333333-3333-4333-8333-333333333333";

const assignment: Assignment = {
  id: assignmentId,
  courseId,
  title: "Essay one",
  description: "Write about files.",
  dueAt: null,
  points: 100,
  attachments: [
    {
      id: "44444444-4444-4444-8444-444444444444",
      fileName: "rubric.pdf",
      contentType: "application/pdf",
      sizeBytes: 2048,
      createdAt: "2026-12-31T10:00:00.000Z",
    },
  ],
  submissionCount: 0,
  gradedCount: 0,
  mySubmission: undefined,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

function renderManager(props: { canManage: boolean; isStudent: boolean }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CourseAssignmentsManager courseId={courseId} {...props} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchAssignments).mockResolvedValue({ items: [assignment] });
  vi.mocked(createAssignment).mockResolvedValue({ ...assignment, attachments: [] });
  vi.mocked(submitAssignment).mockResolvedValue({} as never);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("CourseAssignmentsManager attachments", () => {
  it("uploads instructor assignment files after saving the assignment", async () => {
    renderManager({ canManage: true, isStudent: false });
    await screen.findByText("Essay one");

    fireEvent.click(screen.getByRole("button", { name: "Add assignment" }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Essay two" } });

    const file = new File(["brief"], "brief.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Add assignment files"), {
      target: { files: [file] },
    });
    expect(screen.getByText("brief.pdf")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(uploadAssignmentAttachments).toHaveBeenCalledWith(courseId, assignmentId, [file]);
    });
    expect(createAssignment).toHaveBeenCalledWith(
      courseId,
      expect.objectContaining({ title: "Essay two" }),
    );
  });

  it("shows assignment file download links to students and uploads submission files", async () => {
    vi.mocked(uploadSubmissionAttachments).mockResolvedValue({ items: [] });
    renderManager({ canManage: false, isStudent: true });

    const rubricLink = await screen.findByRole("link", { name: "rubric.pdf" });
    expect(rubricLink).toHaveAttribute(
      "href",
      `/api/v1/courses/${courseId}/attachments/${assignment.attachments[0]?.id}/download`,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open assignment" }));
    const file = new File(["essay"], "answer.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Add submission files"), {
      target: { files: [file] },
    });
    expect(screen.getByText("answer.pdf")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => {
      expect(uploadSubmissionAttachments).toHaveBeenCalledWith(courseId, assignmentId, [file]);
    });
    expect(submitAssignment).toHaveBeenCalledWith(courseId, assignmentId, { content: null });
  });

  it("lets instructors download attached files from student submissions when grading", async () => {
    vi.mocked(fetchSubmissions).mockResolvedValue({
      items: [
        {
          id: "55555555-5555-4555-8555-555555555555",
          assignmentId,
          studentId: "66666666-6666-4666-8666-666666666666",
          content: "See attached.",
          submittedAt: "2026-12-31T10:00:00.000Z",
          updatedAt: "2026-12-31T10:00:00.000Z",
          grade: null,
          student: {
            id: "66666666-6666-4666-8666-666666666666",
            displayName: "Ama Mensah",
            email: "ama@example.edu",
          },
          attachments: [
            {
              id: "77777777-7777-4777-8777-777777777777",
              fileName: "essay-final.docx",
              contentType:
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              sizeBytes: 1024,
              createdAt: "2026-12-31T10:00:00.000Z",
            },
          ],
        } as Submission,
      ],
    });

    renderManager({ canManage: true, isStudent: false });
    await screen.findByText("Essay one");
    fireEvent.click(screen.getByRole("button", { name: "Grade" }));

    const link = await screen.findByRole("link", { name: "essay-final.docx" });
    expect(link).toHaveAttribute(
      "href",
      "/api/v1/courses/22222222-2222-4222-8222-222222222222/attachments/77777777-7777-4777-8777-777777777777/download",
    );
  });
});
