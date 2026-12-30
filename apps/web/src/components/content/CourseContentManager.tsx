import type { Lesson, Module } from "@enc/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  BookOpenText,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import { useRef, useState } from "react";
import {
  createLesson,
  createModule,
  deleteLesson,
  deleteModule,
  fetchModules,
  reorderLessons,
  reorderModules,
  updateLesson,
  updateModule,
} from "../../lib/api";
import {
  Collapsible,
  ReadingProgressBar,
  SharedElementDrawer,
  StickyLessonHeader,
  TactileButton,
} from "../motion";

interface CourseContentManagerProps {
  courseId: string;
  canManage: boolean;
}

type ModuleEditor = Module | "new" | null;
type LessonEditor = { moduleId: string; lesson?: Lesson } | null;

export function CourseContentManager({ courseId, canManage }: CourseContentManagerProps) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [moduleEditor, setModuleEditor] = useState<ModuleEditor>(null);
  const [moduleTitle, setModuleTitle] = useState("");
  const [lessonEditor, setLessonEditor] = useState<LessonEditor>(null);
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonContent, setLessonContent] = useState("");
  const [lessonStatus, setLessonStatus] = useState<"DRAFT" | "PUBLISHED">("DRAFT");
  const [previewModuleId, setPreviewModuleId] = useState<string | null>(null);
  const readerRef = useRef<HTMLDivElement>(null);

  const modulesQuery = useQuery({
    queryKey: ["modules", courseId],
    queryFn: () => fetchModules(courseId),
  });

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["modules", courseId] }),
      queryClient.invalidateQueries({ queryKey: ["courses"] }),
    ]);
  }

  const saveModule = useMutation({
    mutationFn: (payload: { moduleId?: string; title: string }) =>
      payload.moduleId
        ? updateModule(courseId, payload.moduleId, { title: payload.title })
        : createModule(courseId, { title: payload.title }),
    onSuccess: async () => {
      setModuleEditor(null);
      setModuleTitle("");
      await refresh();
    },
  });

  const removeModule = useMutation({
    mutationFn: (moduleId: string) => deleteModule(courseId, moduleId),
    onSuccess: refresh,
  });

  const moveModules = useMutation({
    mutationFn: (moduleIds: string[]) => reorderModules(courseId, { moduleIds }),
    onSuccess: refresh,
  });

  const saveLesson = useMutation({
    mutationFn: (payload: {
      moduleId: string;
      lessonId?: string;
      title: string;
      content: string;
      status: "DRAFT" | "PUBLISHED";
    }) =>
      payload.lessonId
        ? updateLesson(courseId, payload.moduleId, payload.lessonId, {
            title: payload.title,
            content: payload.content,
            status: payload.status,
          })
        : createLesson(courseId, payload.moduleId, {
            title: payload.title,
            content: payload.content,
            status: payload.status,
          }),
    onSuccess: async (_, vars) => {
      setLessonEditor(null);
      setExpanded((current) => ({ ...current, [vars.moduleId]: true }));
      await refresh();
    },
  });

  const removeLesson = useMutation({
    mutationFn: (payload: { moduleId: string; lessonId: string }) =>
      deleteLesson(courseId, payload.moduleId, payload.lessonId),
    onSuccess: refresh,
  });

  const moveLessons = useMutation({
    mutationFn: (payload: { moduleId: string; lessonIds: string[] }) =>
      reorderLessons(courseId, payload.moduleId, { lessonIds: payload.lessonIds }),
    onSuccess: refresh,
  });

  const modules = modulesQuery.data?.items ?? [];
  const previewModule = modules.find((module) => module.id === previewModuleId) ?? null;
  const busy =
    saveModule.isPending ||
    removeModule.isPending ||
    moveModules.isPending ||
    saveLesson.isPending ||
    removeLesson.isPending ||
    moveLessons.isPending;
  const error =
    [
      saveModule.error,
      removeModule.error,
      moveModules.error,
      saveLesson.error,
      removeLesson.error,
      moveLessons.error,
    ].find((value): value is Error => value instanceof Error)?.message ?? null;

  function toggle(moduleId: string) {
    setExpanded((current) => ({ ...current, [moduleId]: !current[moduleId] }));
  }

  function openNewModule() {
    setModuleEditor("new");
    setModuleTitle("");
  }

  function openEditModule(module: Module) {
    setModuleEditor(module);
    setModuleTitle(module.title);
  }

  function openNewLesson(moduleId: string) {
    setLessonEditor({ moduleId });
    setLessonTitle("");
    setLessonContent("");
    setLessonStatus("DRAFT");
  }

  function openEditLesson(moduleId: string, lesson: Lesson) {
    setLessonEditor({ moduleId, lesson });
    setLessonTitle(lesson.title);
    setLessonContent(lesson.content);
    setLessonStatus(lesson.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT");
  }

  function moveModule(index: number, direction: -1 | 1) {
    const next = [...modules];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    moveModules.mutate(next.map((module) => module.id));
  }

  function moveLesson(module: Module, index: number, direction: -1 | 1) {
    const next = [...module.lessons];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    moveLessons.mutate({ moduleId: module.id, lessonIds: next.map((lesson) => lesson.id) });
  }

  return (
    <>
      <section className="panel-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-200 px-4 py-3">
          <div>
            <h3 className="font-semibold">Course content</h3>
            <p className="text-sm text-navy-500">
              {canManage
                ? "Build modules and lessons, then publish when ready."
                : "Published lessons for this course."}
            </p>
          </div>
          {canManage ? (
            <button
              type="button"
              onClick={openNewModule}
              className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800"
            >
              <Plus aria-hidden="true" className="size-4" />
              Add module
            </button>
          ) : null}
        </div>

        {moduleEditor ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const title = moduleTitle.trim();
              if (!title) return;
              saveModule.mutate({
                moduleId: moduleEditor === "new" ? undefined : moduleEditor.id,
                title,
              });
            }}
            className="flex flex-col gap-3 border-b border-navy-200 bg-navy-50 px-4 py-4 sm:flex-row sm:items-end"
          >
            <label className="flex-1 space-y-1 text-sm">
              <span className="font-medium text-navy-700">Module title</span>
              <input
                required
                maxLength={160}
                value={moduleTitle}
                onChange={(e) => setModuleTitle(e.target.value)}
                placeholder="e.g. Week 1: Navigation basics"
                className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy || !moduleTitle.trim()}
                className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
              >
                {saveModule.isPending ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : null}
                Save
              </button>
              <button
                type="button"
                onClick={() => setModuleEditor(null)}
                className="inline-flex items-center gap-1.5 rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-white"
              >
                <X aria-hidden="true" className="size-4" />
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {error ? (
          <p className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        {modulesQuery.isPending ? (
          <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-navy-500">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            Loading content
          </div>
        ) : null}

        {modulesQuery.isError ? (
          <div className="px-4 py-10 text-center text-sm text-red-700">
            <p>
              {modulesQuery.error instanceof Error
                ? modulesQuery.error.message
                : "Could not load content."}
            </p>
            <button
              type="button"
              onClick={() => void modulesQuery.refetch()}
              className="mt-3 font-medium text-navy-700 underline"
            >
              Try again
            </button>
          </div>
        ) : null}

        {modules.length > 0 ? (
          <LayoutGroup id={`course-modules-${courseId}`}>
            <ul className="divide-y divide-navy-200">
              {modules.map((module, moduleIndex) => {
                const isOpen = expanded[module.id] ?? moduleIndex === 0;
                const lessonCount = module.lessons.length;
                const publishedCount = module.lessons.filter(
                  (lesson) => lesson.status === "PUBLISHED",
                ).length;
                const progress = lessonCount ? (publishedCount / lessonCount) * 100 : 0;
                const moduleNumber = String(moduleIndex + 1).padStart(2, "0");
                const isPreviewing = previewModule?.id === module.id;
                return (
                  <li key={module.id} className="bg-white">
                    <div className="flex items-start gap-3 px-4 py-4">
                      <TactileButton
                        type="button"
                        onClick={() => toggle(module.id)}
                        className="mt-0.5 rounded p-1 text-navy-500 hover:bg-navy-100 hover:text-navy-900"
                        aria-label={isOpen ? `Collapse ${module.title}` : `Expand ${module.title}`}
                      >
                        {isOpen ? (
                          <ChevronDown aria-hidden="true" className="size-4" />
                        ) : (
                          <ChevronRight aria-hidden="true" className="size-4" />
                        )}
                      </TactileButton>
                      <motion.div
                        layoutId={isPreviewing ? undefined : `shared-card-module-${module.id}`}
                        className="min-w-0 flex-1"
                      >
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <p className="text-xs font-semibold text-gold-700 tabular-nums">
                            Module {moduleNumber}
                          </p>
                          <span className="rounded-sm bg-navy-100 px-2 py-0.5 text-xs font-medium text-navy-700 tabular-nums">
                            {lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}
                          </span>
                        </div>
                        <motion.p
                          layoutId={isPreviewing ? undefined : `shared-title-module-${module.id}`}
                          className="mt-1 font-medium text-navy-900"
                        >
                          {module.title}
                        </motion.p>
                        {lessonCount > 0 ? (
                          <div className="mt-2 h-1 w-full max-w-xs overflow-hidden rounded-full bg-navy-100">
                            <motion.div
                              layoutId={
                                isPreviewing ? undefined : `shared-progress-module-${module.id}`
                              }
                              className="h-full rounded-full bg-gold-500"
                              style={{ width: `${Math.round(progress)}%` }}
                            />
                          </div>
                        ) : null}
                        {!isOpen ? <p className="mt-1 text-xs text-navy-500">Collapsed</p> : null}
                      </motion.div>
                      <TactileButton
                        type="button"
                        onClick={() => setPreviewModuleId(module.id)}
                        className="pressable inline-flex items-center gap-1.5 rounded-sm border border-navy-300 px-2.5 py-1.5 text-xs font-medium text-navy-700 hover:bg-navy-50"
                        aria-label={`Read ${module.title}`}
                      >
                        <BookOpenText aria-hidden="true" className="size-3.5" />
                        Read
                      </TactileButton>
                      {canManage ? (
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            disabled={busy || moduleIndex === 0}
                            onClick={() => moveModule(moduleIndex, -1)}
                            className="icon-button rounded-sm border border-navy-300 text-navy-600 hover:bg-navy-50 disabled:opacity-40"
                            aria-label={`Move ${module.title} up`}
                          >
                            <ArrowUp aria-hidden="true" className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || moduleIndex === modules.length - 1}
                            onClick={() => moveModule(moduleIndex, 1)}
                            className="icon-button rounded-sm border border-navy-300 text-navy-600 hover:bg-navy-50 disabled:opacity-40"
                            aria-label={`Move ${module.title} down`}
                          >
                            <ArrowDown aria-hidden="true" className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModule(module)}
                            className="inline-flex items-center gap-1 rounded-sm border border-navy-300 px-2.5 py-1.5 text-xs font-medium text-navy-700 hover:bg-navy-50"
                          >
                            <Pencil aria-hidden="true" className="size-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              if (window.confirm(`Delete "${module.title}" and all its lessons?`))
                                removeModule.mutate(module.id);
                            }}
                            className="inline-flex items-center gap-1 rounded-sm border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
                          >
                            <Trash2 aria-hidden="true" className="size-3.5" />
                            Delete
                          </button>
                        </div>
                      ) : null}
                    </div>

                    <Collapsible open={isOpen}>
                      <div className="border-t border-navy-100 bg-navy-50/60 px-4 py-3 sm:pl-14">
                        {module.lessons.length > 0 ? (
                          <ul className="space-y-2">
                            {module.lessons.map((lesson, lessonIndex) => (
                              <li
                                key={lesson.id}
                                className="rounded-sm border border-navy-200 bg-white px-3 py-3"
                              >
                                <div className="flex flex-wrap items-start gap-3">
                                  <span className="mt-0.5 grid size-7 place-items-center rounded-sm bg-navy-100 text-navy-700">
                                    <BookOpenText aria-hidden="true" className="size-4" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="text-xs font-medium text-navy-500 tabular-nums">
                                        Lesson {String(lessonIndex + 1).padStart(2, "0")}
                                      </p>
                                      <span
                                        className={[
                                          "inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium",
                                          lesson.status === "PUBLISHED"
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                            : "border-amber-200 bg-amber-50 text-amber-900",
                                        ].join(" ")}
                                      >
                                        {lesson.status === "PUBLISHED" ? "Published" : "Draft"}
                                      </span>
                                    </div>
                                    <p className="mt-1 font-medium text-navy-900">{lesson.title}</p>
                                    {lesson.content ? (
                                      <p className="mt-2 max-w-[70ch] whitespace-pre-wrap break-words text-sm leading-6 text-navy-700">
                                        {lesson.content}
                                      </p>
                                    ) : (
                                      <p className="mt-2 text-sm text-navy-500">
                                        No lesson text yet.
                                      </p>
                                    )}
                                  </div>
                                  {canManage ? (
                                    <div className="flex flex-wrap items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={busy || lessonIndex === 0}
                                        onClick={() => moveLesson(module, lessonIndex, -1)}
                                        className="icon-button rounded-sm border border-navy-300 text-navy-600 hover:bg-navy-50 disabled:opacity-40"
                                        aria-label={`Move ${lesson.title} up`}
                                      >
                                        <ArrowUp aria-hidden="true" className="size-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy || lessonIndex === module.lessons.length - 1}
                                        onClick={() => moveLesson(module, lessonIndex, 1)}
                                        className="icon-button rounded-sm border border-navy-300 text-navy-600 hover:bg-navy-50 disabled:opacity-40"
                                        aria-label={`Move ${lesson.title} down`}
                                      >
                                        <ArrowDown aria-hidden="true" className="size-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openEditLesson(module.id, lesson)}
                                        className="inline-flex items-center gap-1 rounded-sm border border-navy-300 px-2.5 py-1.5 text-xs font-medium text-navy-700 hover:bg-navy-50"
                                      >
                                        <Pencil aria-hidden="true" className="size-3.5" />
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => {
                                          if (window.confirm(`Delete lesson "${lesson.title}"?`))
                                            removeLesson.mutate({
                                              moduleId: module.id,
                                              lessonId: lesson.id,
                                            });
                                        }}
                                        className="inline-flex items-center gap-1 rounded-sm border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
                                      >
                                        <Trash2 aria-hidden="true" className="size-3.5" />
                                        Delete
                                      </button>
                                    </div>
                                  ) : null}
                                </div>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="py-2 text-sm text-navy-500">
                            {canManage
                              ? "No lessons in this module yet."
                              : "No published lessons in this module yet."}
                          </p>
                        )}

                        {canManage && lessonEditor?.moduleId === module.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const title = lessonTitle.trim();
                              if (!title) return;
                              saveLesson.mutate({
                                moduleId: module.id,
                                lessonId: lessonEditor.lesson?.id,
                                title,
                                content: lessonContent,
                                status: lessonStatus,
                              });
                            }}
                            className="mt-3 space-y-3 rounded-sm border border-navy-100 bg-white p-4"
                          >
                            <div className="grid gap-3 sm:grid-cols-2">
                              <label className="space-y-1 text-sm sm:col-span-2">
                                <span className="font-medium text-navy-700">Lesson title</span>
                                <input
                                  required
                                  maxLength={160}
                                  value={lessonTitle}
                                  onChange={(e) => setLessonTitle(e.target.value)}
                                  className="w-full rounded-sm border border-navy-300 px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                                />
                              </label>
                              <label className="space-y-1 text-sm sm:col-span-2">
                                <span className="font-medium text-navy-700">Lesson content</span>
                                <textarea
                                  rows={6}
                                  maxLength={50000}
                                  value={lessonContent}
                                  onChange={(e) => setLessonContent(e.target.value)}
                                  className="w-full rounded-sm border border-navy-300 px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                                  placeholder="Write the lesson text..."
                                />
                              </label>
                              <label className="space-y-1 text-sm">
                                <span className="font-medium text-navy-700">Status</span>
                                <select
                                  value={lessonStatus}
                                  onChange={(e) =>
                                    setLessonStatus(e.target.value as "DRAFT" | "PUBLISHED")
                                  }
                                  className="w-full rounded-sm border border-navy-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                                >
                                  <option value="DRAFT">Draft</option>
                                  <option value="PUBLISHED">Published</option>
                                </select>
                              </label>
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="submit"
                                disabled={busy || !lessonTitle.trim()}
                                className="inline-flex items-center gap-1.5 rounded-sm bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
                              >
                                {saveLesson.isPending ? (
                                  <LoaderCircle
                                    aria-hidden="true"
                                    className="size-4 animate-spin"
                                  />
                                ) : null}
                                Save lesson
                              </button>
                              <button
                                type="button"
                                onClick={() => setLessonEditor(null)}
                                className="rounded-sm border border-navy-300 px-3 py-2 text-sm font-medium text-navy-700 hover:bg-navy-50"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : null}

                        {canManage && lessonEditor?.moduleId !== module.id ? (
                          <button
                            type="button"
                            onClick={() => openNewLesson(module.id)}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-sm border border-navy-300 bg-white px-3 py-2 text-sm font-medium text-navy-700 hover:bg-navy-50"
                          >
                            <FilePlus2 aria-hidden="true" className="size-4" />
                            Add lesson
                          </button>
                        ) : null}
                      </div>
                    </Collapsible>
                  </li>
                );
              })}
            </ul>
          </LayoutGroup>
        ) : null}

        {modulesQuery.isSuccess && modules.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-navy-500">
            {canManage
              ? "No modules yet. Add one to start building course content."
              : "No published content is available yet."}
          </p>
        ) : null}
      </section>
      <SharedElementDrawer
        id={previewModule ? `module-${previewModule.id}` : "module"}
        open={Boolean(previewModule)}
        eyebrow={
          previewModule
            ? `Module ${String(modules.findIndex((m) => m.id === previewModule.id) + 1).padStart(2, "0")}`
            : undefined
        }
        title={previewModule?.title ?? ""}
        meta={
          previewModule
            ? `${previewModule.lessons.filter((l) => l.status === "PUBLISHED").length} of ${previewModule.lessons.length} lessons published`
            : undefined
        }
        progress={
          previewModule && previewModule.lessons.length
            ? (previewModule.lessons.filter((l) => l.status === "PUBLISHED").length /
                previewModule.lessons.length) *
              100
            : previewModule
              ? 0
              : undefined
        }
        onClose={() => setPreviewModuleId(null)}
        scrollRef={readerRef}
      >
        {previewModule ? (
          <>
            <ReadingProgressBar scrollContainerRef={readerRef} />
            <StickyLessonHeader
              eyebrow="Module reader"
              title={previewModule.title}
              scrollContainerRef={readerRef}
              className="-mx-5 sm:-mx-6"
            />
            <ul className="space-y-4">
              {previewModule.lessons.map((lesson, lessonIndex) => (
                <li key={lesson.id} className="rounded-sm border border-navy-200 bg-white p-4">
                  <p className="text-xs font-medium text-navy-500 tabular-nums">
                    Lesson {String(lessonIndex + 1).padStart(2, "0")}
                  </p>
                  <h4 className="mt-1 text-base font-semibold text-navy-900">{lesson.title}</h4>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-navy-700">
                    {lesson.content || "No lesson text yet."}
                  </p>
                </li>
              ))}
            </ul>
            {previewModule.lessons.length === 0 ? (
              <p className="text-sm text-navy-500">No lessons in this module yet.</p>
            ) : null}
          </>
        ) : null}
      </SharedElementDrawer>
    </>
  );
}
