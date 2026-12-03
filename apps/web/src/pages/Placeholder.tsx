import { ArrowLeft, Construction } from "lucide-react";
import { Link } from "react-router-dom";

export function Placeholder({ title }: { title: string }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
      <Construction aria-hidden="true" className="mx-auto size-8 text-slate-400" />
      <h2 className="mt-4 text-xl font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
        This area is planned for the next milestones. The current focus is the platform foundation.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-teal-700 hover:text-teal-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to dashboard
      </Link>
    </div>
  );
}
