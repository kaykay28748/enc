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
import { useState } from "react";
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
    <section className="panel-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h3 className="font-semibold">Course content</h3>
          <p className="text-sm text-slate-500">
            {canManage
              ? "Build modules and lessons, then publish when ready."
              : "Published lessons for this course."}
          </p>
        </div>
        {canManage ? (
          <button
            type="button"
            onClick={openNewModule}
            className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800"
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
          className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-4 py-4 sm:flex-row sm:items-end"
        >
          <label className="flex-1 space-y-1 text-sm">
            <span className="font-medium text-slate-700">Module title</span>
            <input
              required
              maxLength={160}
              value={moduleTitle}
              onChange={(e) => setModuleTitle(e.target.value)}
              placeholder="e.g. Week 1: Navigation basics"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy || !moduleTitle.trim()}
              className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
            >
              {saveModule.isPending ? (
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              ) : null}
              Save
            </button>
            <button
              type="button"
              onClick={() => setModuleEditor(null)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-white"
            >
              <X aria-hidden="true" className="size-4" />
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {error ? (
        <p className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}

      {modulesQuery.isPending ? (
        <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500">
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
        <ul className="divide-y divide-navy-200">
          {modules.map((module, moduleIndex) => {
            const isOpen = expanded[module.id] ?? moduleIndex === 0;
            const lessonCount = module.lessons.length;
            const moduleNumber = String(moduleIndex + 1).padStart(2, "0");
            return (
              <li key={module.id} className={isOpen ? "bg-white" : "bg-white"}>
                <div className="flex items-start gap-3 px-4 py-4">
                  <button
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
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p className="text-[11px] font-semibold tracking-wide text-gold-700 uppercase tabular-nums">
                        Module {moduleNumber}
                      </p>
                      <span className="rounded-full bg-navy-100 px-2 py-0.5 text-[11px] font-medium text-navy-700 tabular-nums">
                        {lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}
                      </span>
                    </div>
                    <p className="mt-1 font-medium text-navy-900">{module.title}</p>
                    {!isOpen ? <p className="mt-1 text-xs text-navy-500">Collapsed</p> : null}
                  </div>
                  {canManage ? (
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        disabled={busy || moduleIndex === 0}
                        onClick={() => moveModule(moduleIndex, -1)}
                        className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        aria-label={`Move ${module.title} up`}
                      >
                        <ArrowUp aria-hidden="true" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy || moduleIndex === modules.length - 1}
                        onClick={() => moveModule(moduleIndex, 1)}
                        className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        aria-label={`Move ${module.title} down`}
                      >
                        <ArrowDown aria-hidden="true" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModule(module)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
                      >
                        <Trash2 aria-hidden="true" className="size-3.5" />
                        Delete
                      </button>
                    </div>
                  ) : null}
                </div>

                {isOpen ? (
                  <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 sm:pl-14">
                    {module.lessons.length > 0 ? (
                      <ul className="space-y-2">
                        {module.lessons.map((lesson, lessonIndex) => (
                          <li
                            key={lesson.id}
                            className="rounded-md border border-navy-200 bg-white px-3 py-3"
                          >
                            <div className="flex flex-wrap items-start gap-3">
                              <span className="mt-0.5 grid size-7 place-items-center rounded-md bg-navy-100 text-navy-700">
                                <BookOpenText aria-hidden="true" className="size-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-[11px] font-medium text-navy-500 tabular-nums">
                                    Lesson {String(lessonIndex + 1).padStart(2, "0")}
                                  </p>
                                  <span
                                    className={[
                                      "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                                      lesson.status === "PUBLISHED"
                                        ? "border-[#a7f3d0] bg-[#ecfdf5] text-[#065f46]"
                                        : "border-[#fde68a] bg-[#fffbeb] text-[#92400e]",
                                    ].join(" ")}
                                  >
                                    {lesson.status === "PUBLISHED" ? "Published" : "Draft"}
                                  </span>
                                </div>
                                <p className="mt-1 font-medium text-navy-900">{lesson.title}</p>
                                {lesson.content ? (
                                  <p className="mt-2 max-w-[70ch] whitespace-pre-wrap text-sm leading-6 text-slate-700">
                                    {lesson.content}
                                  </p>
                                ) : (
                                  <p className="mt-2 text-sm text-navy-400">No lesson text yet.</p>
                                )}
                              </div>
                              {canManage ? (
                                <div className="flex flex-wrap items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busy || lessonIndex === 0}
                                    onClick={() => moveLesson(module, lessonIndex, -1)}
                                    className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                    aria-label={`Move ${lesson.title} up`}
                                  >
                                    <ArrowUp aria-hidden="true" className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy || lessonIndex === module.lessons.length - 1}
                                    onClick={() => moveLesson(module, lessonIndex, 1)}
                                    className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                    aria-label={`Move ${lesson.title} down`}
                                  >
                                    <ArrowDown aria-hidden="true" className="size-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditLesson(module.id, lesson)}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
                                    className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40"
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
                      <p className="py-2 text-sm text-slate-500">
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
                        className="mt-3 space-y-3 rounded-md border border-navy-100 bg-white p-4"
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="space-y-1 text-sm sm:col-span-2">
                            <span className="font-medium text-slate-700">Lesson title</span>
                            <input
                              required
                              maxLength={160}
                              value={lessonTitle}
                              onChange={(e) => setLessonTitle(e.target.value)}
                              className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                            />
                          </label>
                          <label className="space-y-1 text-sm sm:col-span-2">
                            <span className="font-medium text-slate-700">Lesson content</span>
                            <textarea
                              rows={6}
                              maxLength={50000}
                              value={lessonContent}
                              onChange={(e) => setLessonContent(e.target.value)}
                              className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                              placeholder="Write the lesson text..."
                            />
                          </label>
                          <label className="space-y-1 text-sm">
                            <span className="font-medium text-slate-700">Status</span>
                            <select
                              value={lessonStatus}
                              onChange={(e) =>
                                setLessonStatus(e.target.value as "DRAFT" | "PUBLISHED")
                              }
                              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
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
                            className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-3 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
                          >
                            {saveLesson.isPending ? (
                              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                            ) : null}
                            Save lesson
                          </button>
                          <button
                            type="button"
                            onClick={() => setLessonEditor(null)}
                            className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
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
                        className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <FilePlus2 aria-hidden="true" className="size-4" />
                        Add lesson
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {modulesQuery.isSuccess && modules.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-slate-500">
          {canManage
            ? "No modules yet. Add one to start building course content."
            : "No published content is available yet."}
        </p>
      ) : null}
    </section>
  );
}
