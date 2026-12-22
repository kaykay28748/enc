import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { CourseAccessService } from "../courses/course-access.service.js";
import type { PrismaService } from "../prisma/prisma.service.js";
import { ContentService } from "./content.service.js";

const actor = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "admin@example.edu",
  displayName: "Admin",
  systemRole: "ADMIN" as const,
  roles: ["ADMIN", "SYSTEM_ADMIN"] as any,
  permissions: [
    "user:read",
    "user:manage",
    "role:assign",
    "cohort:read",
    "cohort:manage",
    "enrollment:manage",
    "course:read",
    "course:manage",
    "content:read",
    "content:manage",
    "assessment:read",
    "assessment:manage",
    "assessment:approve",
    "grade:read",
    "grade:manage",
    "grade:override",
    "audit:read",
    "system:configure",
  ] as any,
  isActive: true,
  lastLoginAt: null,
};

const courseId = "22222222-2222-4222-8222-222222222222";
const moduleId = "33333333-3333-4333-8333-333333333333";
const lessonId = "44444444-4444-4444-8444-444444444444";

function makeService(overrides: Record<string, unknown> = {}) {
  const tx = {
    module: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findMany: vi.fn(),
    },
    lesson: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
      findMany: vi.fn(),
    },
    assessment: {
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findUnique: vi.fn(),
    },
    assessmentQuestion: { deleteMany: vi.fn() },
    assessmentQuestionDraw: { deleteMany: vi.fn() },
    attemptQuestion: { create: vi.fn() },
    questionPool: { create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    questionBankQuestion: {
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    assessmentAttempt: {
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    attemptAnswer: {
      create: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
      findMany: vi.fn(),
    },
    gradebookItem: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findMany: vi.fn(),
    },
    grade: { upsert: vi.fn(), deleteMany: vi.fn() },
    course: { findUnique: vi.fn() },
    auditEvent: { create: vi.fn() },
  };
  const prisma = {
    module: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    lesson: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    assessment: { findMany: vi.fn(), findUnique: vi.fn() },
    questionPool: { findMany: vi.fn(), findFirst: vi.fn() },
    questionBankQuestion: { findMany: vi.fn(), findFirst: vi.fn() },
    assessmentAttempt: {
      findFirst: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
      aggregate: vi.fn(),
      create: vi.fn(),
    },
    auditEvent: { create: vi.fn() },
    course: { findUnique: vi.fn(), findFirst: vi.fn() },
    $transaction: vi.fn(async (cb: (t: typeof tx) => unknown) => cb(tx)),
    ...overrides,
  };
  const courseAccess = {
    assertCanManage: vi
      .fn()
      .mockResolvedValue({ id: courseId, code: "CS-101", title: "CS", instructorId: "x" }),
    assertCanAccess: vi.fn().mockResolvedValue({ id: courseId }),
    assertCanSubmit: vi.fn().mockResolvedValue(undefined),
    assertCanOverseeAssessments: vi
      .fn()
      .mockResolvedValue({ id: courseId, code: "CS-101", title: "CS", instructorId: "x" }),
    assertCanReadGrades: vi
      .fn()
      .mockResolvedValue({ id: courseId, code: "CS-101", title: "CS", instructorId: "x" }),
    assertCanManageGrades: vi
      .fn()
      .mockResolvedValue({ id: courseId, code: "CS-101", title: "CS", instructorId: "x" }),
  };
  return {
    service: new ContentService(
      prisma as unknown as PrismaService,
      courseAccess as unknown as CourseAccessService,
    ),
    prisma,
    tx,
    courseAccess,
  };
}

function makeAssessment(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-01-01T00:00:00Z");
  return {
    id: "77777777-7777-4777-8777-777777777777",
    courseId,
    title: "Quiz 1",
    instructions: null,
    status: "PUBLISHED",
    availableAt: null,
    dueAt: null,
    timeLimitMinutes: null,
    attemptsAllowed: 2,
    shuffleQuestions: false,
    shuffleOptions: false,
    showFeedback: true,
    showCorrectAnswers: false,
    questionDraws: [],
    points: 2,
    createdAt: now,
    updatedAt: now,
    questions: [
      {
        id: "88888888-8888-4888-8888-888888888888",
        assessmentId: "77777777-7777-4777-8777-777777777777",
        type: "MCQ_SINGLE",
        prompt: "Which answer?",
        options: ["A", "B"],
        correctAnswer: "B",
        points: 2,
        position: 0,
      },
    ],
    attempts: [],
    _count: { questions: 1, attempts: 0 },
    ...overrides,
  };
}

describe("ContentService", () => {
  it("creates assessment gradebook items hidden until an instructor releases them", async () => {
    const { service, tx } = makeService();
    tx.assessment.create.mockResolvedValue(makeAssessment());

    await service.createAssessment(actor, courseId, {
      title: "Quiz 1",
      instructions: null,
      status: "PUBLISHED",
      availableAt: null,
      dueAt: null,
      timeLimitMinutes: null,
      attemptsAllowed: 1,
      shuffleQuestions: false,
      shuffleOptions: false,
      showFeedback: true,
      showCorrectAnswers: false,
      draws: [],
      questions: [
        {
          type: "MCQ_SINGLE",
          prompt: "Which answer?",
          options: ["A", "B"],
          correctAnswer: "B",
          points: 2,
        },
      ],
    });

    expect(tx.gradebookItem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ releasedToStudents: false }),
      }),
    );
  });

  it("returns an empty question-pool list for a course with no pools", async () => {
    const { service, prisma } = makeService();
    prisma.questionPool.findMany.mockResolvedValue([]);

    await expect(service.listQuestionPools(actor, courseId)).resolves.toEqual({ items: [] });
  });

  it("requires confirmation before deleting a pool with questions", async () => {
    const { service, prisma, tx } = makeService();
    const poolId = "88888888-8888-4888-8888-888888888888";
    prisma.questionPool.findFirst.mockResolvedValue({
      id: poolId,
      name: "Midterm review",
      _count: { questions: 3, subPools: 0, draws: 0 },
    });

    await expect(service.removeQuestionPool(actor, courseId, poolId)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.removeQuestionPool(actor, courseId, poolId, true),
    ).resolves.toBeUndefined();

    expect(tx.questionBankQuestion.deleteMany).toHaveBeenCalledWith({ where: { poolId } });
    expect(tx.questionPool.delete).toHaveBeenCalledWith({ where: { id: poolId } });
    expect(tx.auditEvent.create).toHaveBeenCalled();
  });

  it("blocks deletion of a pool used by random draws", async () => {
    const { service, prisma, tx } = makeService();
    const poolId = "88888888-8888-4888-8888-888888888888";
    prisma.questionPool.findFirst.mockResolvedValue({
      id: poolId,
      name: "Midterm review",
      _count: { questions: 3, subPools: 0, draws: 1 },
    });

    await expect(service.removeQuestionPool(actor, courseId, poolId, true)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(tx.questionPool.delete).not.toHaveBeenCalled();
  });

  it("adds validated imported questions to a course pool", async () => {
    const { service, prisma, tx } = makeService();
    const poolId = "88888888-8888-4888-8888-888888888888";
    const now = new Date("2026-12-01T00:00:00Z");
    prisma.questionPool.findFirst.mockResolvedValue({ id: poolId });
    tx.questionBankQuestion.create.mockResolvedValue({
      id: "99999999-9999-4999-8999-999999999999",
      poolId,
      type: "MCQ_SINGLE",
      prompt: "Choose one",
      options: ["A", "B"],
      correctAnswer: "A",
      points: 2,
      explanation: null,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      service.addQuestionBankQuestions(actor, courseId, poolId, {
        questions: [
          {
            type: "MCQ_SINGLE",
            prompt: "Choose one",
            options: ["A", "B"],
            correctAnswer: "A",
            points: 2,
          },
        ],
      }),
    ).resolves.toMatchObject({
      items: [{ poolId, prompt: "Choose one", correctAnswer: "A", points: 2 }],
    });
    expect(tx.questionBankQuestion.create).toHaveBeenCalledWith({
      data: {
        poolId,
        type: "MCQ_SINGLE",
        prompt: "Choose one",
        options: ["A", "B"],
        correctAnswer: "A",
        points: 2,
        explanation: null,
      },
    });
  });

  it("lists published-only content for students", async () => {
    const { service, prisma } = makeService();
    prisma.course.findFirst.mockResolvedValue({ id: courseId });
    prisma.module.findMany.mockResolvedValue([
      {
        id: moduleId,
        courseId,
        title: "Module 1",
        position: 0,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        lessons: [],
      },
      {
        id: "55555555-5555-4555-8555-555555555555",
        courseId,
        title: "Module 2",
        position: 1,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-01T00:00:00Z"),
        lessons: [
          {
            id: lessonId,
            moduleId: "55555555-5555-4555-8555-555555555555",
            title: "Published lesson",
            content: "Hello",
            status: "PUBLISHED",
            position: 0,
            createdAt: new Date("2026-01-01T00:00:00Z"),
            updatedAt: new Date("2026-01-01T00:00:00Z"),
          },
        ],
      },
    ]);

    const result = await service.listModules({ ...actor, systemRole: "STUDENT" }, courseId);

    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe("Module 2");
  });

  it("rejects reorder when ids do not match exactly", async () => {
    const { service, prisma } = makeService();
    prisma.module.findMany.mockResolvedValue([{ id: moduleId }]);

    await expect(
      service.reorderModules(actor, courseId, {
        moduleIds: ["66666666-6666-4666-8666-666666666666"],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("creates a lesson after the last position", async () => {
    const { service, prisma, tx } = makeService();
    prisma.module.findUnique.mockResolvedValue({
      id: moduleId,
      courseId,
      title: "Module 1",
      position: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      lessons: [],
    });
    tx.lesson.findFirst.mockResolvedValue({ position: 2 });
    tx.lesson.create.mockResolvedValue({
      id: lessonId,
      moduleId,
      title: "Lesson",
      content: "Body",
      status: "DRAFT",
      position: 3,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
    });

    const lesson = await service.createLesson(actor, courseId, moduleId, {
      title: "Lesson",
      content: "Body",
      status: "DRAFT",
    });

    expect(lesson.position).toBe(3);
    expect(tx.lesson.create).toHaveBeenCalled();
  });

  it("throws when module is missing", async () => {
    const { service, prisma } = makeService();
    prisma.module.findUnique.mockResolvedValue(null);

    await expect(
      service.updateModule(actor, courseId, moduleId, { title: "X" }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("blocks student content management", async () => {
    const { service, courseAccess } = makeService();
    courseAccess.assertCanManage.mockRejectedValue(new ForbiddenException("no"));

    await expect(
      service.createModule({ ...actor, systemRole: "STUDENT" }, courseId, { title: "M" }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("does not reveal correct answers to students", async () => {
    const { service, prisma } = makeService();
    prisma.assessment.findUnique.mockResolvedValue(makeAssessment());
    prisma.assessmentAttempt.aggregate.mockResolvedValue({ _max: { score: null } });

    const result = await service.getAssessment(
      { ...actor, systemRole: "STUDENT" },
      courseId,
      "77777777-7777-4777-8777-777777777777",
    );

    expect(result.questions).toEqual([]);
    expect(result.draws).toEqual([]);
  });

  it("returns an empty assessment list when the course has no quizzes", async () => {
    const { service, prisma } = makeService();
    prisma.assessment.findMany.mockResolvedValue([]);

    await expect(service.listAssessments(actor, courseId)).resolves.toEqual({ items: [] });
  });

  it("auto-grades objective answers when a student submits", async () => {
    const { service, prisma, tx } = makeService();
    const assessmentId = "77777777-7777-4777-8777-777777777777";
    const questionId = "88888888-8888-4888-8888-888888888888";
    const attemptId = "99999999-9999-4999-8999-999999999999";
    prisma.assessment.findUnique.mockResolvedValue(makeAssessment());
    prisma.assessmentAttempt.findFirst.mockResolvedValue({
      id: attemptId,
      assessmentId,
      studentId: actor.id,
      attemptNo: 1,
      status: "IN_PROGRESS",
      startedAt: new Date("2026-01-01T00:00:00Z"),
      submittedAt: null,
      score: null,
      selectedQuestionIds: null,
      questions: [],
      answers: [],
    });
    tx.assessmentAttempt.update.mockResolvedValue({
      id: attemptId,
      assessmentId,
      studentId: actor.id,
      attemptNo: 1,
      status: "SUBMITTED",
      startedAt: new Date("2026-01-01T00:00:00Z"),
      submittedAt: new Date("2026-01-01T00:01:00Z"),
      score: 2,
      selectedQuestionIds: null,
      questions: [],
      answers: [],
    });
    tx.gradebookItem.findUnique.mockResolvedValue(null);

    const result = await service.submitAttempt(
      { ...actor, systemRole: "STUDENT" },
      courseId,
      assessmentId,
      attemptId,
      { answers: [{ questionId, answer: "B" }] },
    );

    expect(result.score).toBe(2);
    expect(tx.assessmentAttempt.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ score: 2, status: "SUBMITTED" }) }),
    );
    expect(tx.attemptAnswer.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ questionId, score: 2 }) }),
    );
  });

  it("auto-grades fill-in-the-blank answers against normalized accepted answers", async () => {
    const { service, prisma, tx } = makeService();
    const assessmentId = "77777777-7777-4777-8777-777777777777";
    const questionId = "88888888-8888-4888-8888-888888888888";
    const attemptId = "99999999-9999-4999-8999-999999999999";
    const fillQuestion = {
      ...makeAssessment().questions[0],
      type: "FILL_IN_BLANK",
      prompt: "The capital is _____.",
      correctAnswer: [["Paris", "City of Light"]],
    };
    prisma.assessment.findUnique.mockResolvedValue(makeAssessment({ questions: [fillQuestion] }));
    prisma.assessmentAttempt.findFirst.mockResolvedValue({
      id: attemptId,
      assessmentId,
      studentId: actor.id,
      attemptNo: 1,
      status: "IN_PROGRESS",
      startedAt: new Date("2026-01-01T00:00:00Z"),
      submittedAt: null,
      score: null,
      selectedQuestionIds: null,
      questions: [],
      answers: [],
    });
    tx.assessmentAttempt.update.mockResolvedValue({
      id: attemptId,
      assessmentId,
      studentId: actor.id,
      attemptNo: 1,
      status: "SUBMITTED",
      startedAt: new Date("2026-01-01T00:00:00Z"),
      submittedAt: new Date("2026-01-01T00:01:00Z"),
      score: 2,
      selectedQuestionIds: null,
      questions: [],
      answers: [],
    });
    tx.gradebookItem.findUnique.mockResolvedValue(null);

    const result = await service.submitAttempt(
      { ...actor, systemRole: "STUDENT" },
      courseId,
      assessmentId,
      attemptId,
      { answers: [{ questionId, answer: ["  city   of light "] }] },
    );

    expect(result.score).toBe(2);
    expect(tx.attemptAnswer.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ questionId, score: 2 }) }),
    );
  });

  it("rejects answers for questions outside the assessment", async () => {
    const { service, prisma } = makeService();
    prisma.assessment.findUnique.mockResolvedValue(makeAssessment());
    prisma.assessmentAttempt.findFirst.mockResolvedValue({
      id: "99999999-9999-4999-8999-999999999999",
      assessmentId: "77777777-7777-4777-8777-777777777777",
      studentId: actor.id,
      attemptNo: 1,
      status: "IN_PROGRESS",
      startedAt: new Date(),
      submittedAt: null,
      score: null,
      selectedQuestionIds: null,
      questions: [],
      answers: [],
    });

    await expect(
      service.submitAttempt(
        { ...actor, systemRole: "STUDENT" },
        courseId,
        "77777777-7777-4777-8777-777777777777",
        "99999999-9999-4999-8999-999999999999",
        {
          answers: [{ questionId: lessonId, answer: "B" }],
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("enforces the configured attempt limit", async () => {
    const { service, prisma } = makeService();
    prisma.assessment.findUnique.mockResolvedValue(makeAssessment({ attemptsAllowed: 1 }));
    prisma.assessmentAttempt.findFirst.mockResolvedValue(null);
    prisma.assessmentAttempt.count.mockResolvedValue(1);

    await expect(
      service.startAttempt(
        { ...actor, systemRole: "STUDENT" },
        courseId,
        "77777777-7777-4777-8777-777777777777",
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("freezes randomly drawn pool questions into the attempt snapshot", async () => {
    const { service, prisma, tx } = makeService();
    const assessmentId = "77777777-7777-4777-8777-777777777777";
    const poolId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const attemptId = "99999999-9999-4999-8999-999999999999";
    const now = new Date("2026-01-01T00:00:00Z");
    const bankQuestions = ["1", "2", "3"].map((suffix) => ({
      id: `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb${suffix}`,
      poolId,
      type: "MCQ_SINGLE",
      prompt: `Bank question ${suffix}`,
      options: ["A", "B"],
      correctAnswer: "A",
      points: 1,
      explanation: null,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    }));
    prisma.assessment.findUnique.mockResolvedValue(
      makeAssessment({
        questions: [],
        questionDraws: [
          {
            id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            assessmentId,
            poolId,
            drawCount: 2,
            pointsPerQuestion: 3,
            position: 0,
            pool: { id: poolId, name: "Review pool" },
          },
        ],
      }),
    );
    prisma.assessmentAttempt.findFirst.mockResolvedValue(null);
    prisma.assessmentAttempt.count.mockResolvedValue(0);
    prisma.questionPool.findMany.mockResolvedValue([{ id: poolId, parentPoolId: null }]);
    prisma.questionBankQuestion.findMany.mockResolvedValue(bankQuestions);
    tx.assessmentAttempt.create.mockResolvedValue({ id: attemptId });
    let createdIndex = 0;
    tx.attemptQuestion.create.mockImplementation(async () => ({
      id: `snapshot-${++createdIndex}`,
    }));
    tx.assessmentAttempt.update.mockImplementation(async ({ data }) => ({
      id: attemptId,
      assessmentId,
      studentId: actor.id,
      attemptNo: 1,
      status: "IN_PROGRESS",
      startedAt: now,
      submittedAt: null,
      score: null,
      selectedQuestionIds: data.selectedQuestionIds,
      questions: [
        {
          id: "snapshot-1",
          attemptId,
          sourceBankQuestionId: bankQuestions[0].id,
          type: "MCQ_SINGLE",
          prompt: "Bank question 1",
          options: ["A", "B"],
          correctAnswer: "A",
          points: 3,
          position: 0,
        },
        {
          id: "snapshot-2",
          attemptId,
          sourceBankQuestionId: bankQuestions[1].id,
          type: "MCQ_SINGLE",
          prompt: "Bank question 2",
          options: ["A", "B"],
          correctAnswer: "A",
          points: 3,
          position: 1,
        },
      ],
      answers: [],
    }));

    const attempt = await service.startAttempt(
      { ...actor, systemRole: "STUDENT" },
      courseId,
      assessmentId,
    );

    expect(tx.attemptQuestion.create).toHaveBeenCalledTimes(2);
    expect(tx.attemptQuestion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ points: 3 }) }),
    );
    expect(attempt.selectedQuestionIds).toEqual(["snapshot-1", "snapshot-2"]);
    expect(attempt.questions).toHaveLength(2);
    expect(attempt.questions?.[0]).not.toHaveProperty("correctAnswer");
  });

  it("blocks deletion of a bank question referenced by an assessment", async () => {
    const { service, prisma, tx } = makeService();
    const poolId = "88888888-8888-4888-8888-888888888888";
    const questionId = "99999999-9999-4999-8999-999999999999";
    prisma.questionBankQuestion.findFirst.mockResolvedValue({
      id: questionId,
      poolId,
      prompt: "Used in quiz",
      _count: { assessmentSources: 1 },
    });

    await expect(
      service.removeQuestionBankQuestion(actor, courseId, poolId, questionId),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.questionBankQuestion.delete).not.toHaveBeenCalled();
  });

  it("archives a bank question without modifying assessment snapshots", async () => {
    const { service, prisma, tx } = makeService();
    const poolId = "88888888-8888-4888-8888-888888888888";
    const questionId = "99999999-9999-4999-8999-999999999999";
    const now = new Date("2026-01-01T00:00:00Z");
    prisma.questionBankQuestion.findFirst.mockResolvedValue({
      id: questionId,
      poolId,
      type: "MCQ_SINGLE",
      prompt: "Archive me",
      options: ["A", "B"],
      correctAnswer: "A",
      points: 1,
      explanation: null,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });
    tx.questionBankQuestion.update.mockResolvedValue({
      id: questionId,
      poolId,
      type: "MCQ_SINGLE",
      prompt: "Archive me",
      options: ["A", "B"],
      correctAnswer: "A",
      points: 1,
      explanation: null,
      isArchived: true,
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.updateQuestionBankQuestion(actor, courseId, poolId, questionId, {
      type: "MCQ_SINGLE",
      prompt: "Archive me",
      options: ["A", "B"],
      correctAnswer: "A",
      points: 1,
      isArchived: true,
    });

    expect(result.isArchived).toBe(true);
    expect(tx.questionBankQuestion.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ isArchived: true }) }),
    );
    expect(tx.assessmentQuestion.deleteMany).not.toHaveBeenCalled();
  });
});
