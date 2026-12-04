import type {
  AuthUser,
  CreateLessonInput,
  CreateModuleInput,
  Lesson,
  Module,
  ModuleList,
  ReorderLessonsInput,
  ReorderModulesInput,
  UpdateLessonInput,
  UpdateModuleInput,
} from "@enc/contracts";
import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { writeAuditEvent } from "../common/audit-event.js";
import { CourseAccessService } from "../courses/course-access.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { lessonSelect, moduleInclude, toLesson, toModule } from "./content.mapper.js";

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

    return { items: modules.map(toModule) };
  }

  async createModule(
    actor: AuthUser,
    courseId: string,
    input: CreateModuleInput,
  ): Promise<Module> {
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
        await transaction.module.update({ where: { id: row.id }, data: { position: index + 100000 } });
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
        await transaction.lesson.update({ where: { id: row.id }, data: { position: index + 100000 } });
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

  private async assertCanViewCourse(actor: AuthUser, courseId: string): Promise<void> {
    if (actor.systemRole === "ADMIN") {
      const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
      if (!course) throw new NotFoundException("Course not found.");
      return;
    }

    const course = await this.prisma.course.findFirst({
      where: {
        id: courseId,
        OR: [
          { instructorId: actor.id },
          { enrollments: { some: { userId: actor.id, status: "ACTIVE" } } },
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
        ],
      },
      select: { id: true },
    });
    return Boolean(course);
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

  private assertSameIds(currentIds: string[], requestedIds: string[], label: "module" | "lesson") {
    if (currentIds.length !== requestedIds.length) {
      throw new BadRequestException(`Reorder must include every ${label} exactly once.`);
    }
    const current = new Set(currentIds);
    const requested = new Set(requestedIds);
    if (requested.size !== requestedIds.length || currentIds.some((id) => !requested.has(id))) {
      throw new BadRequestException(`Reorder must include every ${label} exactly once.`);
    }
  }

  private async reindexModules(
    transaction: Parameters<Parameters<PrismaService["$transaction"]>[0]>[0],
    courseId: string,
  ) {
    const modules = await transaction.module.findMany({
      where: { courseId },
      orderBy: { position: "asc" },
      select: { id: true },
    });
    await Promise.all(
      modules.map((module, index) =>
        transaction.module.update({ where: { id: module.id }, data: { position: index } }),
      ),
    );
  }

  private async reindexLessons(
    transaction: Parameters<Parameters<PrismaService["$transaction"]>[0]>[0],
    moduleId: string,
  ) {
    const lessons = await transaction.lesson.findMany({
      where: { moduleId },
      orderBy: { position: "asc" },
      select: { id: true },
    });
    await Promise.all(
      lessons.map((lesson, index) =>
        transaction.lesson.update({ where: { id: lesson.id }, data: { position: index } }),
      ),
    );
  }
}
