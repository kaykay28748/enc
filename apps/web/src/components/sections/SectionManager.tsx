import type { CreateSectionInput, Section } from "@enc/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers, LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { useId, useState } from "react";
import { createSection, deleteSection, fetchSections, updateSection } from "../../lib/api";

type SectionEditor = Section | "new" | null;

interface SectionManagerProps {
  courseId: string;
}

export function SectionManager({ courseId }: SectionManagerProps) {
  const queryClient = useQueryClient();
  const nameId = useId();
  const [editor, setEditor] = useState<SectionEditor>(null);
  const [name, setName] = useState("");

  const sections = useQuery({
    queryKey: ["sections", courseId],
    queryFn: () => fetchSections(courseId),
  });

  async function refreshSections() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["sections", courseId] }),
      queryClient.invalidateQueries({ queryKey: ["courses"] }),
      queryClient.invalidateQueries({ queryKey: ["enrollments", courseId] }),
    ]);
  }

  const saveMutation = useMutation({
    mutationFn: ({ sectionId, input }: { sectionId?: string; input: CreateSectionInput }) =>
      sectionId ? updateSection(courseId, sectionId, input) : createSection(courseId, input),
    onSuccess: async () => {
      setEditor(null);
      setName("");
      await refreshSections();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (sectionId: string) => deleteSection(courseId, sectionId),
    onSuccess: async (_result, sectionId) => {
      if (editor !== "new" && editor?.id === sectionId) {
        setEditor(null);
      }
      await refreshSections();
    },
  });

  const items = sections.data?.items ?? [];
  const error =
    saveMutation.error instanceof Error
      ? saveMutation.error.message
      : deleteMutation.error instanceof Error
        ? deleteMutation.error.message
        : null;
  const isSaving = saveMutation.isPending;
  const deletingId = deleteMutation.isPending ? deleteMutation.variables : null;

  function openNewSection() {
    saveMutation.reset();
    deleteMutation.reset();
    setName("");
    setEditor("new");
  }

  function openEditor(section: Section) {
    saveMutation.reset();
    deleteMutation.reset();
    setName(section.name);
    setEditor(section);
  }

  function closeEditor() {
    saveMutation.reset();
    setEditor(null);
    setName("");
  }

  function submitName() {
    const trimmed = name.trim();

    if (!trimmed) {
      return;
    }

    if (editor === "new") {
      saveMutation.mutate({ input: { name: trimmed } });
    } else if (editor) {
      saveMutation.mutate({ sectionId: editor.id, input: { name: trimmed } });
    }
  }

  function removeSection(section: Section) {
    if (
      !window.confirm(
        `Delete ${section.name}? This cannot be undone. Move enrollments first if needed.`,
      )
    ) {
      return;
    }

    deleteMutation.reset();
    deleteMutation.mutate(section.id);
  }

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h3 className="font-semibold">Sections</h3>
          <p className="text-sm text-slate-500">Group enrollments by lab, cohort, or meeting.</p>
        </div>
        <button
          type="button"
          onClick={openNewSection}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-950 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus aria-hidden="true" className="size-4" />
          Add section
        </button>
      </div>

      {editor ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submitName();
          }}
          className="border-b border-slate-200 bg-slate-50 px-4 py-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label htmlFor={nameId} className="flex-1 space-y-1 text-sm">
              <span className="font-medium text-slate-700">Section name</span>
              <input
                id={nameId}
                required
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Lab A"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </label>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={isSaving || !name.trim()}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-950 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSaving ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : null}
                Save
              </button>
              <button
                type="button"
                onClick={closeEditor}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-white"
              >
                <X aria-hidden="true" className="size-4" />
                Cancel
              </button>
            </div>
          </div>
        </form>
      ) : null}

      {error ? (
        <p className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}

      {sections.isError ? (
        <div className="px-4 py-8 text-center text-sm text-red-700">
          <p>
            {sections.error instanceof Error ? sections.error.message : "Could not load sections."}
          </p>
          <button
            type="button"
            onClick={() => void sections.refetch()}
            className="mt-3 font-medium text-teal-700 underline"
          >
            Try again
          </button>
        </div>
      ) : null}

      {sections.isPending ? (
        <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-slate-500">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading sections
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="divide-y divide-slate-100">
          {items.map((section) => (
            <li
              key={section.id}
              className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-8 place-items-center rounded-md bg-teal-50 text-teal-700">
                  <Layers aria-hidden="true" className="size-4" />
                </span>
                <div>
                  <p className="font-medium">{section.name}</p>
                  <p className="text-xs text-slate-500">
                    {section.enrollmentCount}{" "}
                    {section.enrollmentCount === 1 ? "enrollment" : "enrollments"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditor(section)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Pencil aria-hidden="true" className="size-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={section.enrollmentCount > 0 || deleteMutation.isPending}
                  onClick={() => removeSection(section)}
                  title={
                    section.enrollmentCount > 0
                      ? "Move enrollments before deleting this section"
                      : undefined
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {deletingId === section.id ? (
                    <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                  ) : (
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  )}
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {sections.isSuccess && items.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-slate-500">
          No sections yet. Add one to organize enrollment.
        </p>
      ) : null}
    </section>
  );
}
