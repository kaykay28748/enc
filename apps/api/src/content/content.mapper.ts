import type { Lesson, Module } from "@enc/contracts";
import type { Prisma } from "@prisma/client";

export const lessonSelect = {
  id: true,
  moduleId: true,
  title: true,
  content: true,
  status: true,
  position: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.LessonSelect;

export const moduleInclude = {
  lessons: {
    orderBy: { position: "asc" },
    select: lessonSelect,
  },
} satisfies Prisma.ModuleInclude;

type ModuleWithLessons = Prisma.ModuleGetPayload<{
  include: typeof moduleInclude;
}>;

type LessonRow = ModuleWithLessons["lessons"][number];

export function toLesson(lesson: LessonRow): Lesson {
  return {
    id: lesson.id,
    moduleId: lesson.moduleId,
    title: lesson.title,
    content: lesson.content,
    status: lesson.status,
    position: lesson.position,
    createdAt: lesson.createdAt.toISOString(),
    updatedAt: lesson.updatedAt.toISOString(),
  };
}

export function toModule(module: ModuleWithLessons): Module {
  return {
    id: module.id,
    courseId: module.courseId,
    title: module.title,
    position: module.position,
    lessons: module.lessons.map(toLesson),
    createdAt: module.createdAt.toISOString(),
    updatedAt: module.updatedAt.toISOString(),
  };
}
