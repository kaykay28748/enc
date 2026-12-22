import { randomInt } from "node:crypto";
import type {
  AddQuestionBankQuestionsInput,
  Assessment,
  AssessmentAttempt,
  AssessmentDetail,
  AssessmentList,
  AttemptList,
  AuthUser,
  ContentStatus,
  CopyQuestionToPoolInput,
  CreateAssessmentInput,
  CreateLessonInput,
  CreateModuleInput,
  CreateQuestionPoolInput,
  GradeAttemptInput,
  Lesson,
  Module,
  ModuleList,
  QuestionBankQuestionList,
  QuestionPoolList,
  ReorderLessonsInput,
  ReorderModulesInput,
  ReviewAssessmentInput,
  SubmitAttemptInput,
  UpdateAssessmentInput,
  UpdateLessonInput,
  UpdateModuleInput,
  UpdateQuestionBankQuestionInput,
  UpdateQuestionPoolInput,
} from "@enc/contracts";
import { countFillInBlankMarkers, hasPermission, type QuestionType } from "@enc/contracts";
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { writeAuditEvent } from "../common/audit-event.js";
import { CourseAccessService } from "../courses/course-access.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { lessonSelect, moduleInclude, toLesson, toModule } from "./content.mapper.js";

const poolInclude = {
  _count: { select: { questions: true, subPools: true } },
} satisfies Prisma.QuestionPoolInclude;

const attemptInclude = {
  questions: { orderBy: { position: "asc" as const } },
  answers: true,
} satisfies Prisma.AssessmentAttemptInclude;

type PoolRow = Prisma.QuestionPoolGetPayload<{ include: typeof poolInclude }>;

@Injectable()
export class ContentService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CourseAccessService) private readonly courseAccess: CourseAccessService,
  ) {}

  async listModules(actor: AuthUser, courseId: string): Promise<ModuleList> {
    await this.assertCanViewCourse(actor, courseId);
    const canManage = await this.canManageCourse(actor, courseId);
    const modules = await this.prisma.module.findMany({
      where: { courseId },
      include: {
        lessons: {
          where: canManage ? undefined : { status: "PUBLISHED" },
          orderBy: { position: "asc" },
          select: lessonSelect,
        },
      },
      orderBy: { position: "asc" },
    });

    const items = modules.map(toModule);
    return { items: canManage ? items : items.filter((module) => module.lessons.length > 0) };
  }

  async createModule(actor: AuthUser, courseId: string, input: CreateModuleInput): Promise<Module> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);

    return this.prisma.$transaction(async (transaction) => {
      const last = await transaction.module.findFirst({
        where: { courseId },
        orderBy: { position: "desc" },
        select: { position: true },
      });
      const module = await transaction.module.create({
        data: {
          courseId,
          title: input.title,
          position: (last?.position ?? -1) + 1,
        },
        include: moduleInclude,
      });
      await writeAuditEvent(transaction, actor.id, "module.created", "Module", module.id, {
        courseId,
        courseCode: course.code,
        title: module.title,
        position: module.position,
      });
      return toModule(module);
    });
  }

  async updateModule(
    actor: AuthUser,
    courseId: string,
    moduleId: string,
    input: UpdateModuleInput,
  ): Promise<Module> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    const existing = await this.findModule(courseId, moduleId);

    return this.prisma.$transaction(async (transaction) => {
      const module = await transaction.module.update({
        where: { id: moduleId },
        data: { title: input.title },
        include: moduleInclude,
      });
      await writeAuditEvent(transaction, actor.id, "module.updated", "Module", module.id, {
        courseId,
        courseCode: course.code,
        before: { title: existing.title },
        after: { title: module.title },
      });
      return toModule(module);
    });
  }

  async reorderModules(
    actor: AuthUser,
    courseId: string,
    input: ReorderModulesInput,
  ): Promise<ModuleList> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    const modules = await this.prisma.module.findMany({
      where: { courseId },
      select: { id: true },
      orderBy: { position: "asc" },
    });
    this.assertSameIds(
      modules.map((module) => module.id),
      input.moduleIds,
      "module",
    );

    await this.prisma.$transaction(async (transaction) => {
      for (const [index, moduleId] of input.moduleIds.entries()) {
        await transaction.module.update({
          where: { id: moduleId },
          data: { position: index + 100000 },
        });
      }
      for (const [index, moduleId] of input.moduleIds.entries()) {
        await transaction.module.update({
          where: { id: moduleId },
          data: { position: index },
        });
      }
      await writeAuditEvent(transaction, actor.id, "module.reordered", "Course", courseId, {
        courseCode: course.code,
        moduleIds: input.moduleIds,
      });
    });

    return this.listModules(actor, courseId);
  }

  async removeModule(actor: AuthUser, courseId: string, moduleId: string): Promise<void> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    const module = await this.findModule(courseId, moduleId);

    await this.prisma.$transaction(async (transaction) => {
      await transaction.lesson.deleteMany({ where: { moduleId } });
      await transaction.module.delete({ where: { id: moduleId } });
      const remaining = await transaction.module.findMany({
        where: { courseId },
        orderBy: { position: "asc" },
        select: { id: true },
      });
      for (const [index, row] of remaining.entries()) {
        await transaction.module.update({
          where: { id: row.id },
          data: { position: index + 100000 },
        });
      }
      for (const [index, row] of remaining.entries()) {
        await transaction.module.update({ where: { id: row.id }, data: { position: index } });
      }
      await writeAuditEvent(transaction, actor.id, "module.deleted", "Module", moduleId, {
        courseId,
        courseCode: course.code,
        title: module.title,
      });
    });
  }

  async createLesson(
    actor: AuthUser,
    courseId: string,
    moduleId: string,
    input: CreateLessonInput,
  ): Promise<Lesson> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    await this.findModule(courseId, moduleId);

    return this.prisma.$transaction(async (transaction) => {
      const last = await transaction.lesson.findFirst({
        where: { moduleId },
        orderBy: { position: "desc" },
        select: { position: true },
      });
      const lesson = await transaction.lesson.create({
        data: {
          moduleId,
          title: input.title,
          content: input.content,
          status: input.status,
          position: (last?.position ?? -1) + 1,
        },
        select: lessonSelect,
      });
      await writeAuditEvent(transaction, actor.id, "lesson.created", "Lesson", lesson.id, {
        courseId,
        courseCode: course.code,
        moduleId,
        title: lesson.title,
        status: lesson.status,
      });
      return toLesson(lesson);
    });
  }

  async updateLesson(
    actor: AuthUser,
    courseId: string,
    moduleId: string,
    lessonId: string,
    input: UpdateLessonInput,
  ): Promise<Lesson> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    const existing = await this.findLesson(courseId, moduleId, lessonId);

    return this.prisma.$transaction(async (transaction) => {
      const lesson = await transaction.lesson.update({
        where: { id: lessonId },
        data: {
          title: input.title,
          content: input.content,
          status: input.status,
        },
        select: lessonSelect,
      });
      await writeAuditEvent(transaction, actor.id, "lesson.updated", "Lesson", lesson.id, {
        courseId,
        courseCode: course.code,
        moduleId,
        before: {
          title: existing.title,
          status: existing.status,
        },
        after: {
          title: lesson.title,
          status: lesson.status,
        },
      });
      return toLesson(lesson);
    });
  }

  async reorderLessons(
    actor: AuthUser,
    courseId: string,
    moduleId: string,
    input: ReorderLessonsInput,
  ): Promise<ModuleList> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    await this.findModule(courseId, moduleId);
    const lessons = await this.prisma.lesson.findMany({
      where: { moduleId },
      select: { id: true },
      orderBy: { position: "asc" },
    });
    this.assertSameIds(
      lessons.map((lesson) => lesson.id),
      input.lessonIds,
      "lesson",
    );

    await this.prisma.$transaction(async (transaction) => {
      for (const [index, lessonId] of input.lessonIds.entries()) {
        await transaction.lesson.update({
          where: { id: lessonId },
          data: { position: index + 100000 },
        });
      }
      for (const [index, lessonId] of input.lessonIds.entries()) {
        await transaction.lesson.update({
          where: { id: lessonId },
          data: { position: index },
        });
      }
      await writeAuditEvent(transaction, actor.id, "lesson.reordered", "Module", moduleId, {
        courseId,
        courseCode: course.code,
        lessonIds: input.lessonIds,
      });
    });

    return this.listModules(actor, courseId);
  }

  async removeLesson(
    actor: AuthUser,
    courseId: string,
    moduleId: string,
    lessonId: string,
  ): Promise<void> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    const lesson = await this.findLesson(courseId, moduleId, lessonId);

    await this.prisma.$transaction(async (transaction) => {
      await transaction.lesson.delete({ where: { id: lessonId } });
      const remaining = await transaction.lesson.findMany({
        where: { moduleId },
        orderBy: { position: "asc" },
        select: { id: true },
      });
      for (const [index, row] of remaining.entries()) {
        await transaction.lesson.update({
          where: { id: row.id },
          data: { position: index + 100000 },
        });
      }
      for (const [index, row] of remaining.entries()) {
        await transaction.lesson.update({ where: { id: row.id }, data: { position: index } });
      }
      await writeAuditEvent(transaction, actor.id, "lesson.deleted", "Lesson", lessonId, {
        courseId,
        courseCode: course.code,
        moduleId,
        title: lesson.title,
      });
    });
  }

  async listAssessments(actor: AuthUser, courseId: string): Promise<AssessmentList> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    const manageView =
      (await this.canManageCourse(actor, courseId)) || this.canOverseeAssessments(actor);
    const assessments = await this.prisma.assessment.findMany({
      where: { courseId, ...(manageView ? {} : { status: "PUBLISHED" }) },
      include: {
        approvedBy: { select: { id: true, displayName: true } },
        questionDraws: { select: { drawCount: true } },
        _count: {
          select: {
            questions: true,
            attempts: manageView ? true : { where: { studentId: actor.id } },
          },
        },
      },
      orderBy: [{ availableAt: "asc" }, { createdAt: "asc" }],
    });

    return {
      items: await Promise.all(
        assessments.map(async (assessment) => {
          const myBestScore = manageView
            ? undefined
            : await this.getBestScore(assessment.id, actor.id);
          return this.toAssessment(assessment, {
            questionCount: assessment._count.questions,
            drawCount: assessment.questionDraws.reduce((total, draw) => total + draw.drawCount, 0),
            attemptCount: assessment._count.attempts,
            myBestScore,
          });
        }),
      ),
    };
  }

  async listQuestionPools(actor: AuthUser, courseId: string): Promise<QuestionPoolList> {
    await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    const pools = await this.prisma.questionPool.findMany({
      where: { courseId },
      include: {
        _count: { select: { questions: true, subPools: true } },
      },
      orderBy: [{ parentPoolId: "asc" }, { name: "asc" }],
    });
    return {
      items: pools.map((pool) => this.toQuestionPool(pool)),
    };
  }

  async createQuestionPool(
    actor: AuthUser,
    courseId: string,
    input: CreateQuestionPoolInput,
  ): Promise<QuestionPoolList["items"][number]> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    await this.assertParentPool(courseId, input.parentPoolId ?? null);
    const existing = await this.prisma.questionPool.findFirst({
      where: { courseId, parentPoolId: input.parentPoolId ?? null, name: input.name },
      select: { id: true },
    });
    if (existing) {
      throw new BadRequestException("A question pool with this name already exists at this level.");
    }

    return this.prisma.$transaction(async (transaction) => {
      const pool = await transaction.questionPool.create({
        data: {
          courseId,
          name: input.name,
          description: input.description ?? null,
          parentPoolId: input.parentPoolId ?? null,
        },
        include: poolInclude,
      });
      await writeAuditEvent(
        transaction,
        actor.id,
        "question_pool.created",
        "QuestionPool",
        pool.id,
        {
          courseId,
          courseCode: course.code,
          name: pool.name,
          parentPoolId: pool.parentPoolId,
        },
      );
      return this.toQuestionPool(pool);
    });
  }

  async updateQuestionPool(
    actor: AuthUser,
    courseId: string,
    poolId: string,
    input: UpdateQuestionPoolInput,
  ): Promise<QuestionPoolList["items"][number]> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    const existing = await this.findQuestionPool(courseId, poolId);
    if (input.parentPoolId === poolId) {
      throw new BadRequestException("A pool cannot be its own parent.");
    }
    await this.assertParentPool(courseId, input.parentPoolId ?? null, poolId);
    const duplicate = await this.prisma.questionPool.findFirst({
      where: {
        courseId,
        parentPoolId: input.parentPoolId ?? null,
        name: input.name,
        id: { not: poolId },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new BadRequestException("A question pool with this name already exists at this level.");
    }

    return this.prisma.$transaction(async (transaction) => {
      const pool = await transaction.questionPool.update({
        where: { id: poolId },
        data: {
          name: input.name,
          description: input.description ?? null,
          parentPoolId: input.parentPoolId ?? null,
        },
        include: poolInclude,
      });
      await writeAuditEvent(
        transaction,
        actor.id,
        "question_pool.updated",
        "QuestionPool",
        poolId,
        {
          courseId,
          courseCode: course.code,
          before: { name: existing.name, parentPoolId: existing.parentPoolId },
          after: { name: pool.name, parentPoolId: pool.parentPoolId },
        },
      );
      return this.toQuestionPool(pool);
    });
  }

  async removeQuestionPool(
    actor: AuthUser,
    courseId: string,
    poolId: string,
    force = false,
  ): Promise<void> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    const pool = await this.prisma.questionPool.findFirst({
      where: { id: poolId, courseId },
      include: {
        _count: { select: { questions: true, subPools: true, draws: true } },
      },
    });
    if (!pool) throw new NotFoundException("Question pool not found.");
    if (pool._count.draws > 0) {
      throw new BadRequestException(
        "This pool is used by a random question draw. Remove the draw before deleting the pool.",
      );
    }
    if (pool._count.subPools > 0) {
      throw new BadRequestException("Remove or move subpools before deleting this pool.");
    }
    if (pool._count.questions > 0 && !force) {
      throw new BadRequestException(
        "This pool contains questions. Confirm deletion to remove the pool and its bank questions. Questions already copied into assessments remain intact.",
      );
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.questionBankQuestion.deleteMany({ where: { poolId } });
      await transaction.questionPool.delete({ where: { id: poolId } });
      await writeAuditEvent(
        transaction,
        actor.id,
        "question_pool.deleted",
        "QuestionPool",
        poolId,
        {
          courseId,
          courseCode: course.code,
          name: pool.name,
          questionCount: pool._count.questions,
        },
      );
    });
  }

  async listQuestionBankQuestions(
    actor: AuthUser,
    courseId: string,
    poolId: string,
    filters: {
      q?: string;
      type?: QuestionType;
      includeSubPools?: boolean;
      includeArchived?: boolean;
    } = {},
  ): Promise<QuestionBankQuestionList> {
    await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    await this.findQuestionPool(courseId, poolId);
    const poolIds = filters.includeSubPools
      ? await this.poolWithDescendants(courseId, poolId)
      : [poolId];
    const questions = await this.prisma.questionBankQuestion.findMany({
      where: {
        poolId: { in: poolIds },
        ...(filters.includeArchived ? {} : { isArchived: false }),
        ...(filters.type ? { type: filters.type } : {}),
        ...(filters.q?.trim()
          ? { prompt: { contains: filters.q.trim(), mode: "insensitive" } }
          : {}),
      },
      orderBy: { createdAt: "asc" },
    });
    return { items: questions.map((question) => this.toBankQuestion(question)) };
  }

  async addQuestionBankQuestions(
    actor: AuthUser,
    courseId: string,
    poolId: string,
    input: AddQuestionBankQuestionsInput,
  ): Promise<QuestionBankQuestionList> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    await this.findQuestionPool(courseId, poolId);
    this.assertValidQuestions(input.questions);

    return this.prisma.$transaction(async (transaction) => {
      const created = [];
      for (const question of input.questions) {
        created.push(
          await transaction.questionBankQuestion.create({
            data: {
              poolId,
              type: question.type,
              prompt: question.prompt,
              options: question.options,
              correctAnswer: this.toJsonInput(question.correctAnswer),
              points: question.points,
              explanation: question.explanation ?? null,
            },
          }),
        );
      }
      await writeAuditEvent(
        transaction,
        actor.id,
        "question_bank.imported",
        "QuestionPool",
        poolId,
        {
          courseId,
          courseCode: course.code,
          questionCount: created.length,
        },
      );
      return { items: created.map((question) => this.toBankQuestion(question)) };
    });
  }

  async updateQuestionBankQuestion(
    actor: AuthUser,
    courseId: string,
    poolId: string,
    questionId: string,
    input: UpdateQuestionBankQuestionInput,
  ): Promise<QuestionBankQuestionList["items"][number]> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    const existing = await this.prisma.questionBankQuestion.findFirst({
      where: { id: questionId, poolId, pool: { courseId } },
    });
    if (!existing) throw new NotFoundException("Question not found.");
    this.assertValidQuestions([input]);

    return this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.questionBankQuestion.update({
        where: { id: questionId },
        data: {
          type: input.type,
          prompt: input.prompt,
          options: input.options,
          correctAnswer: this.toJsonInput(input.correctAnswer),
          points: input.points,
          explanation: input.explanation ?? null,
          isArchived: input.isArchived ?? existing.isArchived,
        },
      });
      await writeAuditEvent(
        transaction,
        actor.id,
        "question_bank.updated",
        "QuestionBankQuestion",
        questionId,
        { courseId, courseCode: course.code, poolId, prompt: updated.prompt },
      );
      return this.toBankQuestion(updated);
    });
  }

  async duplicateQuestionBankQuestion(
    actor: AuthUser,
    courseId: string,
    poolId: string,
    questionId: string,
    input: CopyQuestionToPoolInput,
  ): Promise<QuestionBankQuestionList["items"][number]> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    const source = await this.prisma.questionBankQuestion.findFirst({
      where: { id: questionId, poolId, pool: { courseId } },
    });
    if (!source) throw new NotFoundException("Question not found.");
    await this.findQuestionPool(courseId, input.targetPoolId);

    return this.prisma.$transaction(async (transaction) => {
      const copy = await transaction.questionBankQuestion.create({
        data: {
          poolId: input.targetPoolId,
          type: source.type,
          prompt: source.prompt,
          options:
            source.options === null ? Prisma.JsonNull : (source.options as Prisma.InputJsonValue),
          correctAnswer:
            source.correctAnswer === null
              ? Prisma.JsonNull
              : (source.correctAnswer as Prisma.InputJsonValue),
          points: source.points,
          explanation: source.explanation,
        },
      });
      await writeAuditEvent(
        transaction,
        actor.id,
        "question_bank.copied",
        "QuestionBankQuestion",
        copy.id,
        {
          courseId,
          courseCode: course.code,
          sourceQuestionId: questionId,
          targetPoolId: input.targetPoolId,
        },
      );
      return this.toBankQuestion(copy);
    });
  }

  async removeQuestionBankQuestion(
    actor: AuthUser,
    courseId: string,
    poolId: string,
    questionId: string,
  ): Promise<void> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    const question = await this.prisma.questionBankQuestion.findFirst({
      where: { id: questionId, poolId, pool: { courseId } },
      include: { _count: { select: { assessmentSources: true } } },
    });
    if (!question) throw new NotFoundException("Question not found.");
    if (question._count.assessmentSources > 0) {
      throw new BadRequestException(
        "This question is referenced by an assessment. Archive it instead of deleting to preserve provenance.",
      );
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.questionBankQuestion.delete({ where: { id: questionId } });
      await writeAuditEvent(
        transaction,
        actor.id,
        "question_bank.deleted",
        "QuestionBankQuestion",
        questionId,
        { courseId, courseCode: course.code, poolId, prompt: question.prompt },
      );
    });
  }

  async searchQuestionBank(
    actor: AuthUser,
    courseId: string,
    filters: { q?: string; type?: QuestionType; poolId?: string; archived?: boolean } = {},
  ): Promise<QuestionBankQuestionList> {
    await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    let poolIds: string[] | undefined;
    if (filters.poolId) {
      await this.findQuestionPool(courseId, filters.poolId);
      poolIds = await this.poolWithDescendants(courseId, filters.poolId);
    }
    const questions = await this.prisma.questionBankQuestion.findMany({
      where: {
        ...(filters.poolId ? { poolId: { in: poolIds } } : { pool: { courseId } }),
        ...(filters.archived === undefined
          ? { isArchived: false }
          : { isArchived: filters.archived }),
        ...(filters.type ? { type: filters.type } : {}),
        ...(filters.q?.trim()
          ? { prompt: { contains: filters.q.trim(), mode: "insensitive" } }
          : {}),
      },
      include: { pool: { select: { name: true } } },
      orderBy: [{ createdAt: "desc" }],
      take: 200,
    });
    return { items: questions.map((question) => this.toBankQuestion(question)) };
  }

  async getAssessment(
    actor: AuthUser,
    courseId: string,
    assessmentId: string,
  ): Promise<AssessmentDetail> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    const canManage =
      (await this.canManageCourse(actor, courseId)) || this.canOverseeAssessments(actor);
    const assessment = await this.findAssessment(courseId, assessmentId);
    if (!canManage && assessment.status !== "PUBLISHED") {
      throw new NotFoundException("Assessment not found.");
    }

    return {
      ...this.toAssessment(assessment, {
        questionCount: assessment.questions.length,
        drawCount: assessment.questionDraws.reduce((total, draw) => total + draw.drawCount, 0),
        attemptCount: assessment._count.attempts,
        myBestScore: canManage ? undefined : await this.getBestScore(assessmentId, actor.id),
      }),
      questions: canManage
        ? assessment.questions.map((question) => ({
            id: question.id,
            assessmentId: question.assessmentId,
            sourceBankQuestionId: question.sourceBankQuestionId,
            type: question.type,
            prompt: question.prompt,
            options: this.questionOptions(question.options),
            correctAnswer: question.correctAnswer,
            points: question.points,
            position: question.position,
          }))
        : [],
      draws: canManage
        ? assessment.questionDraws.map((draw) => ({
            id: draw.id,
            assessmentId: draw.assessmentId,
            poolId: draw.poolId,
            poolName: draw.pool.name,
            drawCount: draw.drawCount,
            pointsPerQuestion: draw.pointsPerQuestion,
            position: draw.position,
          }))
        : [],
    };
  }

  async createAssessment(
    actor: AuthUser,
    courseId: string,
    input: CreateAssessmentInput,
  ): Promise<AssessmentDetail> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    this.assertAssessmentDates(input.availableAt, input.dueAt);
    this.assertAssessmentQuestions(input.status, input.questions, input.draws);
    await this.assertAssessmentDraws(courseId, input.draws);
    const points = this.computeAssessmentPoints(input.questions, input.draws);
    const approving = input.status === "PUBLISHED" && this.canApproveAssessments(actor);

    return this.prisma.$transaction(async (transaction) => {
      const assessment = await transaction.assessment.create({
        data: {
          courseId,
          title: input.title,
          instructions: input.instructions ?? null,
          status: input.status,
          availableAt: input.availableAt ? new Date(input.availableAt) : null,
          dueAt: input.dueAt ? new Date(input.dueAt) : null,
          timeLimitMinutes: input.timeLimitMinutes ?? null,
          attemptsAllowed: input.attemptsAllowed,
          shuffleQuestions: input.shuffleQuestions ?? false,
          shuffleOptions: input.shuffleOptions ?? false,
          showFeedback: input.showFeedback ?? true,
          showCorrectAnswers: input.showCorrectAnswers ?? false,
          points,
          approvedById: approving ? actor.id : null,
          approvedAt: approving ? new Date() : null,
          questions: {
            create: input.questions.map((question, position) => ({
              type: question.type,
              prompt: question.prompt,
              options: question.options,
              correctAnswer: this.toJsonInput(question.correctAnswer),
              points: question.points,
              position,
              sourceBankQuestionId: question.sourceBankQuestionId ?? null,
            })),
          },
          questionDraws: {
            create: input.draws.map((draw, position) => ({
              poolId: draw.poolId,
              drawCount: draw.drawCount,
              pointsPerQuestion: draw.pointsPerQuestion,
              position,
            })),
          },
        },
        include: this.assessmentInclude,
      });
      if (points > 0) {
        await this.createGradebookItem(transaction, courseId, assessment.id, input.title, points);
      }
      await writeAuditEvent(
        transaction,
        actor.id,
        "assessment.created",
        "Assessment",
        assessment.id,
        {
          courseId,
          courseCode: course.code,
          title: assessment.title,
          questionCount: assessment.questions.length,
          drawCount: input.draws.reduce((total, draw) => total + draw.drawCount, 0),
          points,
        },
      );
      return this.toAssessmentDetail(assessment, { includeCorrectAnswers: true });
    });
  }

  async updateAssessment(
    actor: AuthUser,
    courseId: string,
    assessmentId: string,
    input: UpdateAssessmentInput,
  ): Promise<AssessmentDetail> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    const existing = await this.findAssessment(courseId, assessmentId);
    if (existing._count.attempts > 0) {
      throw new BadRequestException(
        "An assessment cannot be changed after an attempt has started.",
      );
    }
    this.assertAssessmentDates(input.availableAt, input.dueAt);
    this.assertAssessmentQuestions(input.status, input.questions, input.draws);
    await this.assertAssessmentDraws(courseId, input.draws);
    const points = this.computeAssessmentPoints(input.questions, input.draws);
    const approving = input.status === "PUBLISHED" && this.canApproveAssessments(actor);
    const approval =
      input.status === "PUBLISHED"
        ? {
            approvedById: existing.approvedById ?? (approving ? actor.id : null),
            approvedAt: existing.approvedAt ?? (approving ? new Date() : null),
          }
        : { approvedById: null, approvedAt: null, approvalNote: null };

    return this.prisma.$transaction(async (transaction) => {
      await transaction.assessmentQuestionDraw.deleteMany({ where: { assessmentId } });
      await transaction.assessmentQuestion.deleteMany({ where: { assessmentId } });
      const assessment = await transaction.assessment.update({
        where: { id: assessmentId },
        data: {
          title: input.title,
          instructions: input.instructions ?? null,
          status: input.status,
          availableAt: input.availableAt ? new Date(input.availableAt) : null,
          dueAt: input.dueAt ? new Date(input.dueAt) : null,
          timeLimitMinutes: input.timeLimitMinutes ?? null,
          attemptsAllowed: input.attemptsAllowed,
          shuffleQuestions: input.shuffleQuestions ?? false,
          shuffleOptions: input.shuffleOptions ?? false,
          showFeedback: input.showFeedback ?? true,
          showCorrectAnswers: input.showCorrectAnswers ?? false,
          points,
          ...approval,
          questions: {
            create: input.questions.map((question, position) => ({
              type: question.type,
              prompt: question.prompt,
              options: question.options,
              correctAnswer: this.toJsonInput(question.correctAnswer),
              points: question.points,
              position,
              sourceBankQuestionId: question.sourceBankQuestionId ?? null,
            })),
          },
          questionDraws: {
            create: input.draws.map((draw, position) => ({
              poolId: draw.poolId,
              drawCount: draw.drawCount,
              pointsPerQuestion: draw.pointsPerQuestion,
              position,
            })),
          },
        },
        include: this.assessmentInclude,
      });
      const gradebookItem = await transaction.gradebookItem.findUnique({
        where: { assessmentId },
        select: { id: true },
      });
      if (points > 0 && gradebookItem) {
        await transaction.gradebookItem.update({
          where: { id: gradebookItem.id },
          data: { title: input.title, points },
        });
      } else if (points > 0) {
        await this.createGradebookItem(transaction, courseId, assessmentId, input.title, points);
      } else if (gradebookItem) {
        await transaction.grade.deleteMany({ where: { itemId: gradebookItem.id } });
        await transaction.gradebookItem.delete({ where: { id: gradebookItem.id } });
      }
      await writeAuditEvent(
        transaction,
        actor.id,
        "assessment.updated",
        "Assessment",
        assessmentId,
        {
          courseId,
          courseCode: course.code,
          before: { title: existing.title, points: existing.points },
          after: { title: input.title, points },
        },
      );
      return this.toAssessmentDetail(assessment, { includeCorrectAnswers: true });
    });
  }

  async removeAssessment(actor: AuthUser, courseId: string, assessmentId: string): Promise<void> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    const assessment = await this.findAssessment(courseId, assessmentId);

    await this.prisma.$transaction(async (transaction) => {
      await transaction.attemptAnswer.deleteMany({
        where: { attempt: { assessmentId } },
      });
      await transaction.assessmentAttempt.deleteMany({ where: { assessmentId } });
      await transaction.assessmentQuestion.deleteMany({ where: { assessmentId } });
      const gradebookItem = await transaction.gradebookItem.findUnique({
        where: { assessmentId },
        select: { id: true },
      });
      if (gradebookItem) {
        await transaction.grade.deleteMany({ where: { itemId: gradebookItem.id } });
        await transaction.gradebookItem.delete({ where: { id: gradebookItem.id } });
      }
      await transaction.assessment.delete({ where: { id: assessmentId } });
      const remaining = await transaction.gradebookItem.findMany({
        where: { courseId },
        orderBy: { position: "asc" },
        select: { id: true },
      });
      for (const [index, item] of remaining.entries()) {
        await transaction.gradebookItem.update({
          where: { id: item.id },
          data: { position: index + 100000 },
        });
      }
      for (const [index, item] of remaining.entries()) {
        await transaction.gradebookItem.update({
          where: { id: item.id },
          data: { position: index },
        });
      }
      await writeAuditEvent(
        transaction,
        actor.id,
        "assessment.deleted",
        "Assessment",
        assessmentId,
        {
          courseId,
          courseCode: course.code,
          title: assessment.title,
        },
      );
    });
  }

  async submitForApproval(
    actor: AuthUser,
    courseId: string,
    assessmentId: string,
  ): Promise<AssessmentDetail> {
    const course = await this.courseAccess.assertCanOverseeAssessments(actor, courseId);
    const existing = await this.findAssessment(courseId, assessmentId);
    if (existing._count.attempts > 0) {
      throw new BadRequestException(
        "An assessment cannot be changed after an attempt has started.",
      );
    }
    if (existing.status === "PUBLISHED") {
      throw new BadRequestException("This assessment is already published.");
    }
    if (existing.status === "PENDING_APPROVAL") {
      return this.toAssessmentDetail(existing, { includeCorrectAnswers: true });
    }

    return this.prisma.$transaction(async (transaction) => {
      const assessment = await transaction.assessment.update({
        where: { id: assessmentId },
        data: {
          status: "PENDING_APPROVAL",
          approvedById: null,
          approvedAt: null,
          approvalNote: null,
        },
        include: this.assessmentInclude,
      });
      await writeAuditEvent(
        transaction,
        actor.id,
        "assessment.submitted_for_approval",
        "Assessment",
        assessmentId,
        { courseId, courseCode: course.code, title: assessment.title },
      );
      return this.toAssessmentDetail(assessment, { includeCorrectAnswers: true });
    });
  }

  async reviewAssessment(
    actor: AuthUser,
    courseId: string,
    assessmentId: string,
    input: ReviewAssessmentInput,
  ): Promise<AssessmentDetail> {
    const course = await this.courseAccess.assertCanApproveAssessment(actor, courseId);
    const existing = await this.findAssessment(courseId, assessmentId);
    if (existing._count.attempts > 0) {
      throw new BadRequestException(
        "An assessment cannot be reviewed after an attempt has started.",
      );
    }

    if (input.decision === "APPROVE") {
      if (existing.status !== "PENDING_APPROVAL") {
        throw new BadRequestException("Only assessments pending approval can be approved.");
      }
    } else if (input.decision === "REJECT") {
      if (existing.status !== "PENDING_APPROVAL") {
        throw new BadRequestException("Only assessments pending approval can be rejected.");
      }
    } else {
      if (existing.status !== "PUBLISHED") {
        throw new BadRequestException("Only published assessments can be unpublished.");
      }
      if (!input.note?.trim()) {
        throw new BadRequestException("A note is required when unpublishing an assessment.");
      }
    }

    const note = input.note?.trim() || null;
    return this.prisma.$transaction(async (transaction) => {
      const data =
        input.decision === "APPROVE"
          ? {
              status: "PUBLISHED" as const,
              approvedById: actor.id,
              approvedAt: new Date(),
              approvalNote: note,
            }
          : {
              status: "DRAFT" as const,
              approvedById: null,
              approvedAt: null,
              approvalNote: note,
            };

      const assessment = await transaction.assessment.update({
        where: { id: assessmentId },
        data,
        include: this.assessmentInclude,
      });
      const action =
        input.decision === "APPROVE"
          ? "assessment.approved"
          : input.decision === "REJECT"
            ? "assessment.rejected"
            : "assessment.unpublished";
      await writeAuditEvent(transaction, actor.id, action, "Assessment", assessmentId, {
        courseId,
        courseCode: course.code,
        title: assessment.title,
        before: existing.status,
        after: assessment.status,
        note,
      });
      return this.toAssessmentDetail(assessment);
    });
  }

  async startAttempt(
    actor: AuthUser,
    courseId: string,
    assessmentId: string,
  ): Promise<AssessmentAttempt> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    await this.courseAccess.assertCanSubmit(actor, courseId);
    const assessment = await this.findAssessment(courseId, assessmentId);
    this.assertAssessmentCanStart(assessment);
    const existingAttempt = await this.prisma.assessmentAttempt.findFirst({
      where: { assessmentId, studentId: actor.id, status: "IN_PROGRESS" },
      include: attemptInclude,
    });
    if (existingAttempt) return this.toAttempt(existingAttempt);

    const attempts = await this.prisma.assessmentAttempt.count({
      where: { assessmentId, studentId: actor.id },
    });
    if (attempts >= assessment.attemptsAllowed) {
      throw new BadRequestException("You have used all allowed attempts for this assessment.");
    }

    try {
      const attempt = await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.assessmentAttempt.create({
          data: { assessmentId, studentId: actor.id, attemptNo: attempts + 1 },
        });
        const snapshot = await this.materializeAttemptQuestions(
          transaction,
          assessment,
          courseId,
          created.id,
        );
        return transaction.assessmentAttempt.update({
          where: { id: created.id },
          data: { selectedQuestionIds: snapshot.map((question) => question.id) },
          include: attemptInclude,
        });
      });
      await this.prisma.auditEvent.create({
        data: {
          actorId: actor.id,
          action: "assessment.attempt.started",
          entityType: "AssessmentAttempt",
          entityId: attempt.id,
          metadata: { courseId, assessmentId, attemptNo: attempt.attemptNo },
        },
      });
      return this.toAttempt(attempt);
    } catch (error) {
      if (this.isPrismaUniqueConflict(error)) {
        const concurrentAttempt = await this.prisma.assessmentAttempt.findFirst({
          where: { assessmentId, studentId: actor.id, status: "IN_PROGRESS" },
          include: attemptInclude,
        });
        if (concurrentAttempt) return this.toAttempt(concurrentAttempt);
      }
      throw error;
    }
  }

  async listAttempts(
    actor: AuthUser,
    courseId: string,
    assessmentId: string,
  ): Promise<AttemptList> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    const canManage = await this.canManageCourse(actor, courseId);
    const assessment = await this.findAssessment(courseId, assessmentId);
    if (!canManage && assessment.status !== "PUBLISHED") {
      throw new NotFoundException("Assessment not found.");
    }
    const attempts = await this.prisma.assessmentAttempt.findMany({
      where: { assessmentId, ...(canManage ? {} : { studentId: actor.id }) },
      include: {
        ...attemptInclude,
        ...(canManage ? { student: { select: { id: true, displayName: true, email: true } } } : {}),
      },
      orderBy: [{ attemptNo: "asc" }, { startedAt: "desc" }],
    });
    return {
      items: attempts.map((attempt) =>
        this.toAttempt(attempt, {
          includeCorrectAnswers:
            canManage && assessment.showCorrectAnswers === false ? false : canManage,
          includeFeedback: canManage || assessment.showFeedback,
        }),
      ),
    };
  }

  async submitAttempt(
    actor: AuthUser,
    courseId: string,
    assessmentId: string,
    attemptId: string,
    input: SubmitAttemptInput,
  ): Promise<AssessmentAttempt> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    await this.courseAccess.assertCanSubmit(actor, courseId);
    const assessment = await this.findAssessment(courseId, assessmentId);
    this.assertAssessmentCanStart(assessment);
    const attempt = await this.prisma.assessmentAttempt.findFirst({
      where: { id: attemptId, assessmentId, studentId: actor.id },
      include: attemptInclude,
    });
    if (!attempt) throw new NotFoundException("Assessment attempt not found.");
    if (attempt.status !== "IN_PROGRESS") {
      throw new BadRequestException("This attempt has already been submitted.");
    }
    this.assertAttemptWithinTimeLimit(assessment, attempt);
    const resolved = this.resolveAttemptQuestions(assessment, attempt);
    const useAttemptQuestions = resolved.some((question) => question.isAttemptQuestion);
    const answerByQuestion = new Map(
      input.answers.map((answer) => [answer.questionId, answer.answer]),
    );
    const providedIds = input.answers.map((answer) => answer.questionId);
    if (
      new Set(providedIds).size !== providedIds.length ||
      providedIds.some((questionId) => !resolved.some((question) => question.id === questionId))
    ) {
      throw new BadRequestException("Answers must refer to distinct questions in this attempt.");
    }
    let autoScore = 0;
    let hasManualQuestions = false;
    const storedAnswers = resolved.map((question) => {
      const answer = answerByQuestion.has(question.id) ? answerByQuestion.get(question.id) : null;
      if (question.type === "SHORT_ANSWER") {
        hasManualQuestions = true;
        return { question, answer: this.toJsonInput(answer), score: null };
      }
      const correct = this.isCorrectAnswer(question.type, question.correctAnswer, answer);
      const score = correct ? question.points : 0;
      autoScore += score;
      return { question, answer: this.toJsonInput(answer), score };
    });
    const submittedAt = new Date();
    const updatedAttempt = await this.prisma.$transaction(async (transaction) => {
      for (const answer of storedAnswers) {
        await this.upsertAttemptAnswer(
          transaction,
          attemptId,
          answer.question,
          answer.answer,
          answer.score,
        );
      }
      const result = await transaction.assessmentAttempt.update({
        where: { id: attemptId },
        data: {
          status: "SUBMITTED",
          submittedAt,
          score: hasManualQuestions ? null : autoScore,
        },
        include: attemptInclude,
      });
      if (!hasManualQuestions) {
        await this.syncAssessmentGrade(transaction, assessment, actor.id, autoScore);
      }
      await writeAuditEvent(
        transaction,
        actor.id,
        "assessment.attempt.submitted",
        "AssessmentAttempt",
        attemptId,
        {
          courseId,
          assessmentId,
          useAttemptQuestions,
          score: hasManualQuestions ? null : autoScore,
        },
      );
      return result;
    });
    return this.toAttempt(updatedAttempt, { includeFeedback: assessment.showFeedback });
  }

  async saveAttemptProgress(
    actor: AuthUser,
    courseId: string,
    assessmentId: string,
    attemptId: string,
    input: SubmitAttemptInput,
  ): Promise<AssessmentAttempt> {
    await this.courseAccess.assertCanAccess(actor, courseId);
    await this.courseAccess.assertCanSubmit(actor, courseId);
    const assessment = await this.findAssessment(courseId, assessmentId);
    this.assertAssessmentCanStart(assessment);
    const attempt = await this.prisma.assessmentAttempt.findFirst({
      where: { id: attemptId, assessmentId, studentId: actor.id },
      include: attemptInclude,
    });
    if (!attempt) throw new NotFoundException("Assessment attempt not found.");
    if (attempt.status !== "IN_PROGRESS") {
      throw new BadRequestException("This attempt has already been submitted.");
    }
    this.assertAttemptWithinTimeLimit(assessment, attempt);
    const resolved = this.resolveAttemptQuestions(assessment, attempt);
    const providedIds = input.answers.map((answer) => answer.questionId);
    if (
      new Set(providedIds).size !== providedIds.length ||
      providedIds.some((questionId) => !resolved.some((question) => question.id === questionId))
    ) {
      throw new BadRequestException("Answers must refer to distinct questions in this attempt.");
    }
    const byId = new Map(resolved.map((question) => [question.id, question]));
    await this.prisma.$transaction(async (transaction) => {
      for (const answer of input.answers) {
        const question = byId.get(answer.questionId);
        if (!question) continue;
        await this.upsertAttemptAnswer(
          transaction,
          attemptId,
          question,
          this.toJsonInput(answer.answer),
          null,
        );
      }
    });
    const updated = await this.prisma.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: attemptInclude,
    });
    if (!updated) throw new NotFoundException("Assessment attempt not found.");
    return this.toAttempt(updated);
  }

  async gradeAttempt(
    actor: AuthUser,
    courseId: string,
    assessmentId: string,
    attemptId: string,
    input: GradeAttemptInput,
  ): Promise<AssessmentAttempt> {
    const course = await this.courseAccess.assertCanManage(actor, courseId);
    if (input.answers.length === 0) {
      throw new BadRequestException("At least one short-answer question must be graded.");
    }
    const assessment = await this.findAssessment(courseId, assessmentId);
    const attempt = await this.prisma.assessmentAttempt.findFirst({
      where: { id: attemptId, assessmentId },
      include: attemptInclude,
    });
    if (!attempt) throw new NotFoundException("Assessment attempt not found.");
    if (attempt.status === "IN_PROGRESS") {
      throw new BadRequestException("An attempt must be submitted before it can be graded.");
    }
    const resolved = this.resolveAttemptQuestions(assessment, attempt);
    const questions = new Map(resolved.map((question) => [question.id, question]));
    const answersToGrade = new Set<string>();
    for (const answer of input.answers) {
      const question = questions.get(answer.questionId);
      if (question?.type !== "SHORT_ANSWER" || answersToGrade.has(answer.questionId)) {
        throw new BadRequestException(
          "Only distinct short-answer questions can be graded manually.",
        );
      }
      if (answer.score < 0 || answer.score > question.points) {
        throw new BadRequestException(`Score must be between 0 and ${question.points} points.`);
      }
      answersToGrade.add(answer.questionId);
    }

    return this.prisma.$transaction(async (transaction) => {
      for (const answer of input.answers) {
        const question = questions.get(answer.questionId);
        if (!question) continue;
        const existing = await transaction.attemptAnswer.findFirst({
          where: {
            attemptId,
            ...(question.isAttemptQuestion
              ? { attemptQuestionId: question.id }
              : { questionId: question.id }),
          },
          select: { id: true },
        });
        if (existing) {
          await transaction.attemptAnswer.update({
            where: { id: existing.id },
            data: { score: answer.score, feedback: answer.feedback ?? null },
          });
        } else {
          await transaction.attemptAnswer.create({
            data: {
              attemptId,
              ...(question.isAttemptQuestion
                ? { attemptQuestionId: question.id }
                : { questionId: question.id }),
              answer: Prisma.JsonNull,
              score: answer.score,
              feedback: answer.feedback ?? null,
            },
          });
        }
      }
      const gradedAnswers = await transaction.attemptAnswer.findMany({
        where: { attemptId },
        select: { score: true },
      });
      const complete =
        gradedAnswers.length === resolved.length &&
        gradedAnswers.every((answer) => answer.score !== null);
      const score = complete
        ? gradedAnswers.reduce((total, answer) => total + (answer.score ?? 0), 0)
        : null;
      const updatedAttempt = await transaction.assessmentAttempt.update({
        where: { id: attemptId },
        data: { status: complete ? "GRADED" : "SUBMITTED", score },
        include: {
          ...attemptInclude,
          student: { select: { id: true, displayName: true, email: true } },
        },
      });
      if (complete) {
        await this.syncAssessmentGrade(
          transaction,
          assessment,
          attempt.studentId,
          score ?? 0,
          actor.id,
        );
      }
      await writeAuditEvent(
        transaction,
        actor.id,
        "assessment.attempt.graded",
        "AssessmentAttempt",
        attemptId,
        {
          courseId,
          courseCode: course.code,
          assessmentId,
          studentId: attempt.studentId,
          score,
          complete,
        },
      );
      return this.toAttempt(updatedAttempt, { includeCorrectAnswers: true });
    });
  }

  private async assertCanViewCourse(actor: AuthUser, courseId: string): Promise<void> {
    if (actor.systemRole === "ADMIN") {
      const course = await this.prisma.course.findUnique({
        where: { id: courseId },
        select: { id: true },
      });
      if (!course) throw new NotFoundException("Course not found.");
      return;
    }

    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        OR: [
          { instructorId: actor.id },
          { enrollments: { some: { userId: actor.id, status: "ACTIVE" } } },
          { modules: { some: { moduleInstructors: { some: { instructorId: actor.id } } } } },
        ],
      },
      select: { id: true },
    });

    if (!course) {
      throw new NotFoundException("Course not found.");
    }
  }

  private async canManageCourse(actor: AuthUser, courseId: string): Promise<boolean> {
    if (actor.systemRole === "ADMIN") return true;
    if (actor.systemRole !== "INSTRUCTOR") return false;
    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        OR: [
          { instructorId: actor.id },
          { enrollments: { some: { userId: actor.id, status: "ACTIVE", role: "INSTRUCTOR" } } },
          { modules: { some: { moduleInstructors: { some: { instructorId: actor.id } } } } },
        ],
      },
      select: { id: true },
    });
    return Boolean(course);
  }

  private canOverseeAssessments(actor: AuthUser): boolean {
    if (actor.systemRole === "STUDENT") return false;
    const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
    return (
      hasPermission(roles, "assessment:manage") &&
      (roles.includes("EXAM_OFFICER") || roles.includes("ADMIN") || roles.includes("SYSTEM_ADMIN"))
    );
  }

  private canApproveAssessments(actor: AuthUser): boolean {
    const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
    return hasPermission(roles, "assessment:approve");
  }

  private async findModule(courseId: string, moduleId: string) {
    const module = await this.prisma.module.findUnique({
      where: { id: moduleId },
      include: moduleInclude,
    });
    if (!module || module.courseId !== courseId) {
      throw new NotFoundException("Module not found.");
    }
    return module;
  }

  private async findLesson(courseId: string, moduleId: string, lessonId: string) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        ...lessonSelect,
        module: { select: { courseId: true } },
      },
    });
    if (!lesson || lesson.moduleId !== moduleId || lesson.module.courseId !== courseId) {
      throw new NotFoundException("Lesson not found.");
    }
    return lesson;
  }

  private toQuestionPool(pool: PoolRow): QuestionPoolList["items"][number] {
    return {
      id: pool.id,
      courseId: pool.courseId,
      parentPoolId: pool.parentPoolId,
      name: pool.name,
      description: pool.description,
      questionCount: pool._count.questions,
      subPoolCount: pool._count.subPools,
      createdAt: pool.createdAt.toISOString(),
      updatedAt: pool.updatedAt.toISOString(),
    };
  }

  private toBankQuestion(question: {
    id: string;
    poolId: string;
    type: QuestionType;
    prompt: string;
    options: Prisma.JsonValue;
    correctAnswer: Prisma.JsonValue;
    points: number;
    explanation: string | null;
    isArchived: boolean;
    createdAt: Date;
    updatedAt: Date;
    pool?: { name: string } | null;
  }): QuestionBankQuestionList["items"][number] {
    return {
      id: question.id,
      poolId: question.poolId,
      ...(question.pool ? { poolName: question.pool.name } : {}),
      type: question.type,
      prompt: question.prompt,
      options: this.questionOptions(question.options),
      correctAnswer: question.correctAnswer,
      points: question.points,
      explanation: question.explanation,
      isArchived: question.isArchived,
      createdAt: question.createdAt.toISOString(),
      updatedAt: question.updatedAt.toISOString(),
    };
  }

  private async findQuestionPool(courseId: string, poolId: string) {
    const pool = await this.prisma.questionPool.findFirst({
      where: { id: poolId, courseId },
      include: poolInclude,
    });
    if (!pool) throw new NotFoundException("Question pool not found.");
    return pool;
  }

  private async assertParentPool(
    courseId: string,
    parentPoolId: string | null,
    excludePoolId?: string,
  ): Promise<void> {
    if (!parentPoolId) return;
    const parent = await this.findQuestionPool(courseId, parentPoolId);
    if (excludePoolId) {
      const descendants = await this.poolWithDescendants(courseId, excludePoolId);
      if (descendants.includes(parentPoolId)) {
        throw new BadRequestException("A pool cannot be moved into one of its own subpools.");
      }
    }
    if (parent.parentPoolId) {
      throw new BadRequestException("Nested subpools beyond one level are not supported.");
    }
  }

  private async poolWithDescendants(courseId: string, poolId: string): Promise<string[]> {
    const pools = await this.prisma.questionPool.findMany({
      where: { courseId },
      select: { id: true, parentPoolId: true },
    });
    const ids = [poolId];
    for (let i = 0; i < ids.length; i++) {
      for (const pool of pools) {
        if (pool.parentPoolId === ids[i] && !ids.includes(pool.id)) ids.push(pool.id);
      }
    }
    return ids;
  }

  private async eligibleBankQuestionsForPool(courseId: string, poolId: string) {
    const poolIds = await this.poolWithDescendants(courseId, poolId);
    return this.prisma.questionBankQuestion.findMany({
      where: { poolId: { in: poolIds }, isArchived: false },
      orderBy: { createdAt: "asc" },
    });
  }

  private shuffle<T>(items: T[]): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = randomInt(0, i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  private assertAttemptWithinTimeLimit(
    assessment: Awaited<ReturnType<ContentService["findAssessment"]>>,
    attempt: { startedAt: Date },
  ): void {
    if (assessment.timeLimitMinutes) {
      const deadline = attempt.startedAt.getTime() + assessment.timeLimitMinutes * 60_000;
      if (Date.now() > deadline) {
        throw new BadRequestException("The time limit for this attempt has expired.");
      }
    }
  }

  private resolveAttemptQuestions(
    assessment: Awaited<ReturnType<ContentService["findAssessment"]>>,
    attempt: {
      questions?: Array<{
        id: string;
        type: QuestionType;
        prompt: string;
        options: Prisma.JsonValue;
        correctAnswer: Prisma.JsonValue;
        points: number;
        position: number;
      }>;
    },
  ): Array<{
    id: string;
    isAttemptQuestion: boolean;
    type: QuestionType;
    prompt: string;
    options: Prisma.JsonValue;
    correctAnswer: Prisma.JsonValue;
    points: number;
  }> {
    if (attempt.questions?.length) {
      return attempt.questions.map((question) => ({
        id: question.id,
        isAttemptQuestion: true,
        type: question.type,
        prompt: question.prompt,
        options: question.options,
        correctAnswer: question.correctAnswer,
        points: question.points,
      }));
    }
    return assessment.questions.map((question) => ({
      id: question.id,
      isAttemptQuestion: false,
      type: question.type,
      prompt: question.prompt,
      options: question.options,
      correctAnswer: question.correctAnswer,
      points: question.points,
    }));
  }

  private async upsertAttemptAnswer(
    transaction: Prisma.TransactionClient,
    attemptId: string,
    question: { id: string; isAttemptQuestion: boolean },
    answer: Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined,
    score: number | null,
  ): Promise<void> {
    const where = question.isAttemptQuestion
      ? { attemptId_attemptQuestionId: { attemptId, attemptQuestionId: question.id } }
      : { attemptId_questionId: { attemptId, questionId: question.id } };
    const data = {
      answer,
      ...(score === null ? {} : { score }),
    };
    await transaction.attemptAnswer.upsert({
      where,
      create: {
        attemptId,
        ...(question.isAttemptQuestion
          ? { attemptQuestionId: question.id }
          : { questionId: question.id }),
        ...data,
      },
      update: data,
    });
  }

  private async materializeAttemptQuestions(
    transaction: Prisma.TransactionClient,
    assessment: Awaited<ReturnType<ContentService["findAssessment"]>>,
    courseId: string,
    attemptId: string,
  ): Promise<Array<{ id: string }>> {
    type Snapshot = {
      sourceBankQuestionId: string | null;
      type: QuestionType;
      prompt: string;
      options: Prisma.InputJsonValue | typeof Prisma.JsonNull;
      correctAnswer: Prisma.InputJsonValue | typeof Prisma.JsonNull;
      points: number;
    };
    const snapshots: Snapshot[] = assessment.questions.map((question) => ({
      sourceBankQuestionId: question.sourceBankQuestionId,
      type: question.type,
      prompt: question.prompt,
      options:
        question.options === null ? Prisma.JsonNull : (question.options as Prisma.InputJsonValue),
      correctAnswer:
        question.correctAnswer === null
          ? Prisma.JsonNull
          : (question.correctAnswer as Prisma.InputJsonValue),
      points: question.points,
    }));

    const usedBankQuestionIds = new Set<string>();
    for (const draw of assessment.questionDraws) {
      const eligible = (await this.eligibleBankQuestionsForPool(courseId, draw.poolId)).filter(
        (question) => !usedBankQuestionIds.has(question.id),
      );
      const picked = this.shuffle(eligible).slice(0, draw.drawCount);
      for (const question of picked) {
        usedBankQuestionIds.add(question.id);
        const options = this.questionOptions(question.options);
        snapshots.push({
          sourceBankQuestionId: question.id,
          type: question.type,
          prompt: question.prompt,
          options:
            assessment.shuffleOptions && options
              ? (this.shuffle(options) as unknown as Prisma.InputJsonValue)
              : question.options === null
                ? Prisma.JsonNull
                : (question.options as Prisma.InputJsonValue),
          correctAnswer:
            question.correctAnswer === null
              ? Prisma.JsonNull
              : (question.correctAnswer as Prisma.InputJsonValue),
          points: draw.pointsPerQuestion,
        });
      }
    }

    const ordered = assessment.shuffleQuestions ? this.shuffle(snapshots) : snapshots;
    const created: Array<{ id: string }> = [];
    for (const [position, snapshot] of ordered.entries()) {
      const row = await transaction.attemptQuestion.create({
        data: {
          attemptId,
          position,
          ...snapshot,
        },
        select: { id: true },
      });
      created.push(row);
    }
    return created;
  }

  private readonly assessmentInclude = {
    questions: { orderBy: { position: "asc" as const } },
    questionDraws: {
      include: { pool: { select: { id: true, name: true } } },
      orderBy: { position: "asc" as const },
    },
    approvedBy: { select: { id: true, displayName: true } },
    _count: { select: { questions: true, attempts: true, questionDraws: true } },
  };

  private async findAssessment(courseId: string, assessmentId: string) {
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: this.assessmentInclude,
    });
    if (!assessment || assessment.courseId !== courseId) {
      throw new NotFoundException("Assessment not found.");
    }
    return assessment;
  }

  private toAssessment(
    assessment: {
      id: string;
      courseId: string;
      title: string;
      instructions: string | null;
      status: ContentStatus;
      availableAt: Date | null;
      dueAt: Date | null;
      timeLimitMinutes: number | null;
      attemptsAllowed: number;
      shuffleQuestions: boolean;
      shuffleOptions: boolean;
      showFeedback: boolean;
      showCorrectAnswers: boolean;
      points: number;
      approvedAt?: Date | null;
      approvalNote?: string | null;
      approvedBy?: { id: string; displayName: string } | null;
      createdAt: Date;
      updatedAt: Date;
    },
    counts: {
      questionCount: number;
      attemptCount: number;
      drawCount?: number;
      myBestScore?: number | null;
    },
  ): Assessment {
    return {
      id: assessment.id,
      courseId: assessment.courseId,
      title: assessment.title,
      instructions: assessment.instructions,
      status: assessment.status,
      availableAt: assessment.availableAt?.toISOString() ?? null,
      dueAt: assessment.dueAt?.toISOString() ?? null,
      timeLimitMinutes: assessment.timeLimitMinutes,
      attemptsAllowed: assessment.attemptsAllowed,
      shuffleQuestions: assessment.shuffleQuestions,
      shuffleOptions: assessment.shuffleOptions,
      showFeedback: assessment.showFeedback,
      showCorrectAnswers: assessment.showCorrectAnswers,
      points: assessment.points,
      approvedAt: assessment.approvedAt?.toISOString() ?? null,
      approvalNote: assessment.approvalNote ?? null,
      approvedBy: assessment.approvedBy ?? null,
      questionCount: counts.questionCount,
      drawCount: counts.drawCount,
      attemptCount: counts.attemptCount,
      ...(counts.myBestScore !== undefined ? { myBestScore: counts.myBestScore } : {}),
      createdAt: assessment.createdAt.toISOString(),
      updatedAt: assessment.updatedAt.toISOString(),
    };
  }

  private toAssessmentDetail(
    assessment: Awaited<ReturnType<ContentService["findAssessment"]>>,
    options: { includeCorrectAnswers?: boolean; myBestScore?: number | null } = {},
  ) {
    const includeCorrectAnswers = options.includeCorrectAnswers ?? false;
    return {
      ...this.toAssessment(assessment, {
        questionCount: assessment.questions.length,
        drawCount: assessment.questionDraws.reduce((total, draw) => total + draw.drawCount, 0),
        attemptCount: assessment._count.attempts,
        ...(options.myBestScore !== undefined ? { myBestScore: options.myBestScore } : {}),
      }),
      questions: assessment.questions.map((question) => ({
        id: question.id,
        assessmentId: question.assessmentId,
        sourceBankQuestionId: question.sourceBankQuestionId,
        type: question.type,
        prompt: question.prompt,
        options: this.questionOptions(question.options),
        ...(includeCorrectAnswers ? { correctAnswer: question.correctAnswer } : {}),
        points: question.points,
        position: question.position,
      })),
      draws: assessment.questionDraws.map((draw) => ({
        id: draw.id,
        assessmentId: draw.assessmentId,
        poolId: draw.poolId,
        poolName: draw.pool.name,
        drawCount: draw.drawCount,
        pointsPerQuestion: draw.pointsPerQuestion,
        position: draw.position,
      })),
    } satisfies AssessmentDetail;
  }

  private toAttempt(
    attempt: {
      id: string;
      assessmentId: string;
      studentId: string;
      attemptNo: number;
      status: "IN_PROGRESS" | "SUBMITTED" | "GRADED";
      startedAt: Date;
      submittedAt: Date | null;
      score: number | null;
      selectedQuestionIds: Prisma.JsonValue;
      questions?: Array<{
        id: string;
        attemptId: string;
        sourceBankQuestionId: string | null;
        type: QuestionType;
        prompt: string;
        options: Prisma.JsonValue;
        correctAnswer: Prisma.JsonValue;
        points: number;
        position: number;
      }>;
      answers: Array<{
        id: string;
        questionId: string | null;
        attemptQuestionId: string | null;
        answer: Prisma.JsonValue;
        score: number | null;
        feedback: string | null;
      }>;
      student?: { id: string; displayName: string; email: string };
    },
    options: { includeCorrectAnswers?: boolean; includeFeedback?: boolean } = {},
  ): AssessmentAttempt {
    const selectedIds = Array.isArray(attempt.selectedQuestionIds)
      ? attempt.selectedQuestionIds.filter((value): value is string => typeof value === "string")
      : undefined;
    return {
      id: attempt.id,
      assessmentId: attempt.assessmentId,
      studentId: attempt.studentId,
      attemptNo: attempt.attemptNo,
      status: attempt.status,
      startedAt: attempt.startedAt.toISOString(),
      submittedAt: attempt.submittedAt?.toISOString() ?? null,
      score: attempt.score,
      ...(selectedIds ? { selectedQuestionIds: selectedIds } : {}),
      ...(attempt.questions
        ? {
            questions: attempt.questions.map((question) => ({
              id: question.id,
              attemptId: question.attemptId,
              sourceBankQuestionId: question.sourceBankQuestionId,
              type: question.type,
              prompt: question.prompt,
              options: this.questionOptions(question.options),
              ...(options.includeCorrectAnswers ? { correctAnswer: question.correctAnswer } : {}),
              points: question.points,
              position: question.position,
            })),
          }
        : {}),
      answers: attempt.answers.map((answer) => ({
        id: answer.id,
        questionId: answer.questionId,
        attemptQuestionId: answer.attemptQuestionId,
        answer: answer.answer,
        score: options.includeFeedback === false ? null : answer.score,
        feedback: options.includeFeedback === false ? null : answer.feedback,
      })),
      ...(attempt.student ? { student: attempt.student } : {}),
    };
  }

  private questionOptions(options: Prisma.JsonValue): string[] | null {
    return Array.isArray(options) && options.every((option) => typeof option === "string")
      ? options
      : null;
  }

  private toJsonInput(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
    if (value === undefined) return undefined;
    return value === null ? Prisma.JsonNull : (value as Prisma.InputJsonValue);
  }

  private assertValidQuestions(questions: CreateAssessmentInput["questions"]): void {
    for (const [index, question] of questions.entries()) {
      if (question.type === "MCQ_SINGLE" || question.type === "MCQ_MULTI") {
        if (!question.options || question.options.length < 2) {
          throw new BadRequestException(`Question ${index + 1} must have at least two options.`);
        }
        if (new Set(question.options).size !== question.options.length) {
          throw new BadRequestException(`Question ${index + 1} cannot have duplicate options.`);
        }
        if (question.type === "MCQ_SINGLE") {
          if (
            typeof question.correctAnswer !== "string" ||
            !question.options.includes(question.correctAnswer)
          ) {
            throw new BadRequestException(
              `Question ${index + 1} must have one correct answer from its options.`,
            );
          }
        } else if (
          !Array.isArray(question.correctAnswer) ||
          question.correctAnswer.length === 0 ||
          new Set(question.correctAnswer).size !== question.correctAnswer.length ||
          question.correctAnswer.some(
            (answer) => typeof answer !== "string" || !question.options?.includes(answer),
          )
        ) {
          throw new BadRequestException(
            `Question ${index + 1} must have correct answers from its options.`,
          );
        }
      } else if (question.type === "FILL_IN_BLANK") {
        const answerSets = question.correctAnswer;
        const blankCount = countFillInBlankMarkers(question.prompt);
        if (
          blankCount === 0 ||
          !Array.isArray(answerSets) ||
          answerSets.length !== blankCount ||
          answerSets.some(
            (answers) =>
              !Array.isArray(answers) ||
              answers.length === 0 ||
              answers.some(
                (answer) => typeof answer !== "string" || !answer.trim() || answer.length > 500,
              ) ||
              new Set(
                answers.map((answer) =>
                  typeof answer === "string" ? this.normalizeFillInBlankAnswer(answer) : "",
                ),
              ).size !== answers.length,
          )
        ) {
          throw new BadRequestException(
            `Question ${index + 1} must have accepted answers for each blank.`,
          );
        }
      } else if (question.type === "TRUE_FALSE" && typeof question.correctAnswer !== "boolean") {
        throw new BadRequestException(
          `Question ${index + 1} must specify true or false as its answer.`,
        );
      }
    }
  }

  private computeAssessmentPoints(
    questions: CreateAssessmentInput["questions"],
    draws: CreateAssessmentInput["draws"],
  ): number {
    return (
      questions.reduce((total, question) => total + question.points, 0) +
      draws.reduce((total, draw) => total + draw.drawCount * draw.pointsPerQuestion, 0)
    );
  }

  private async assertAssessmentDraws(
    courseId: string,
    draws: CreateAssessmentInput["draws"],
  ): Promise<void> {
    const seenPools = new Set<string>();
    for (const draw of draws) {
      if (seenPools.has(draw.poolId)) {
        throw new BadRequestException("Each question pool may only be used once for random draws.");
      }
      seenPools.add(draw.poolId);
      const pool = await this.prisma.questionPool.findFirst({
        where: { id: draw.poolId, courseId },
        select: { id: true, name: true, parentPoolId: true },
      });
      if (!pool)
        throw new BadRequestException("A selected draw pool does not belong to this course.");
      if (pool.parentPoolId) {
        throw new BadRequestException("Random draws must reference a top-level pool.");
      }
      const available = await this.eligibleBankQuestionsForPool(courseId, draw.poolId);
      if (available.length < draw.drawCount) {
        throw new BadRequestException(
          `Pool "${pool.name}" has ${available.length} eligible questions but the assessment requests ${draw.drawCount}.`,
        );
      }
    }
  }

  private assertAssessmentQuestions(
    status: CreateAssessmentInput["status"],
    questions: CreateAssessmentInput["questions"],
    draws: CreateAssessmentInput["draws"],
  ): void {
    const totalQuestions =
      questions.length + draws.reduce((total, draw) => total + draw.drawCount, 0);
    if (status === "PUBLISHED" && totalQuestions === 0) {
      throw new BadRequestException("A published assessment must have at least one question.");
    }
    this.assertValidQuestions(questions);
  }

  private assertAssessmentDates(availableAt?: string | null, dueAt?: string | null): void {
    if (availableAt && dueAt && new Date(dueAt) <= new Date(availableAt)) {
      throw new BadRequestException("Assessment due date must be after its availability date.");
    }
  }

  private assertAssessmentCanStart(
    assessment: Awaited<ReturnType<ContentService["findAssessment"]>>,
  ): void {
    const now = Date.now();
    if (assessment.status !== "PUBLISHED") {
      throw new NotFoundException("Assessment not found.");
    }
    if (!assessment.questions.length && !assessment.questionDraws.length) {
      throw new BadRequestException("This assessment has no questions yet.");
    }
    if (assessment.availableAt && assessment.availableAt.getTime() > now) {
      throw new BadRequestException("This assessment is not available yet.");
    }
    if (assessment.dueAt && assessment.dueAt.getTime() < now) {
      throw new BadRequestException("The due date for this assessment has passed.");
    }
  }

  private isCorrectAnswer(type: string, correctAnswer: Prisma.JsonValue, answer: unknown): boolean {
    if (type === "MCQ_MULTI") {
      if (!Array.isArray(correctAnswer) || !Array.isArray(answer)) return false;
      const expected = correctAnswer.filter((value): value is string => typeof value === "string");
      const actual = answer.filter((value): value is string => typeof value === "string");
      return (
        expected.length === correctAnswer.length &&
        actual.length === answer.length &&
        expected.length === actual.length &&
        expected.every((value) => actual.includes(value)) &&
        actual.every((value) => expected.includes(value))
      );
    }
    if (type === "TRUE_FALSE") return typeof answer === "boolean" && answer === correctAnswer;
    if (type === "FILL_IN_BLANK") {
      if (!Array.isArray(correctAnswer) || !Array.isArray(answer)) return false;
      if (
        answer.length !== correctAnswer.length ||
        answer.some((value) => typeof value !== "string")
      ) {
        return false;
      }
      return correctAnswer.every((accepted, index) => {
        if (!Array.isArray(accepted)) return false;
        const responseValue = answer[index];
        if (typeof responseValue !== "string") return false;
        const response = this.normalizeFillInBlankAnswer(responseValue);
        return accepted.some(
          (value) =>
            typeof value === "string" && this.normalizeFillInBlankAnswer(value) === response,
        );
      });
    }
    return typeof answer === "string" && answer === correctAnswer;
  }

  private normalizeFillInBlankAnswer(answer: string): string {
    return answer.trim().replace(/\s+/g, " ").toLowerCase();
  }

  private async getBestScore(assessmentId: string, studentId: string): Promise<number | null> {
    const result = await this.prisma.assessmentAttempt.aggregate({
      where: { assessmentId, studentId, status: { in: ["SUBMITTED", "GRADED"] } },
      _max: { score: true },
    });
    return result._max.score;
  }

  private async createGradebookItem(
    transaction: Prisma.TransactionClient,
    courseId: string,
    assessmentId: string,
    title: string,
    points: number,
  ): Promise<void> {
    const last = await transaction.gradebookItem.findFirst({
      where: { courseId },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    await transaction.gradebookItem.create({
      data: {
        courseId,
        assessmentId,
        title,
        points,
        position: (last?.position ?? -1) + 1,
        releasedToStudents: false,
      },
    });
  }

  private async syncAssessmentGrade(
    transaction: Prisma.TransactionClient,
    assessment: Awaited<ReturnType<ContentService["findAssessment"]>>,
    studentId: string,
    score: number,
    gradedById?: string,
  ): Promise<void> {
    const item = await transaction.gradebookItem.findUnique({
      where: { assessmentId: assessment.id },
      select: { id: true },
    });
    if (!item) return;
    const course = await transaction.course.findUnique({
      where: { id: assessment.courseId },
      select: { instructorId: true },
    });
    if (!course) throw new NotFoundException("Course not found.");
    const graderId = gradedById ?? course.instructorId;
    if (!graderId) {
      throw new BadRequestException("Assign a course instructor before recording grades.");
    }
    await transaction.grade.upsert({
      where: { itemId_studentId: { itemId: item.id, studentId } },
      create: {
        itemId: item.id,
        studentId,
        gradedById: graderId,
        score,
      },
      update: {
        gradedById: graderId,
        score,
        feedback: null,
      },
    });
  }

  private isPrismaUniqueConflict(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
  }

  private assertSameIds(currentIds: string[], requestedIds: string[], label: "module" | "lesson") {
    if (currentIds.length !== requestedIds.length) {
      throw new BadRequestException(`Reorder must include every ${label} exactly once.`);
    }
    const requested = new Set(requestedIds);
    if (requested.size !== requestedIds.length || currentIds.some((id) => !requested.has(id))) {
      throw new BadRequestException(`Reorder must include every ${label} exactly once.`);
    }
  }
}
