import type { CreateTermInput, Term } from "@enc/contracts";
import { useId, useState } from "react";
import { fromDateTimeLocal, toDateTimeLocal } from "../../lib/dates";

interface TermFormProps {
  term?: Term;
  entityLabel?: string;
  isPending: boolean;
  error: string | null;
  onSubmit: (input: CreateTermInput) => void;
  onCancel: () => void;
}

export function TermForm({
  term,
  entityLabel = "term",
  isPending,
  error,
  onSubmit,
  onCancel,
}: TermFormProps) {
  const titleId = useId();
  const [name, setName] = useState(term?.name ?? "");
  const [startsAt, setStartsAt] = useState(term ? toDateTimeLocal(term.startsAt) : "");
  const [endsAt, setEndsAt] = useState(term ? toDateTimeLocal(term.endsAt) : "");

  return (
    <form
      aria-labelledby={titleId}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({
          name: name.trim(),
          startsAt: fromDateTimeLocal(startsAt),
          endsAt: fromDateTimeLocal(endsAt),
        });
      }}
      className="space-y-4 border-b border-slate-200 bg-slate-50 px-4 py-5"
    >
      <div className="flex items-center justify-between gap-4">
        <h3 id={titleId} className="font-semibold">
          {term ? `Edit ${entityLabel}` : `New ${entityLabel}`}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm font-medium text-slate-600 hover:text-navy-900"
        >
          Cancel
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-700">Name</span>
          <input
            required
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Fall 2026"
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          />
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-700">Starts</span>
          <input
            required
            type="datetime-local"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          />
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-slate-700">Ends</span>
          <input
            required
            type="datetime-local"
            min={startsAt || undefined}
            value={endsAt}
            onChange={(event) => setEndsAt(event.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          />
        </label>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isPending}
          className="rounded-md bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Saving" : term ? "Save changes" : `Create ${entityLabel}`}
        </button>
      </div>
    </form>
  );
}
