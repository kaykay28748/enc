import { ArrowLeft, ShieldX } from "lucide-react";
import { Link } from "react-router-dom";

export function Forbidden() {
  return (
    <div className="grid min-h-[55vh] place-items-center py-12">
      <section className="panel-surface w-full max-w-xl px-6 py-10 text-center sm:px-10 sm:py-12">
        <span className="mx-auto grid size-12 place-items-center rounded-sm border border-navy-200 bg-navy-50 text-navy-700">
          <ShieldX aria-hidden="true" className="size-6" />
        </span>
        <h2 className="mt-5 text-3xl font-semibold tracking-tight text-navy-950">
          Access denied
        </h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-navy-600">
          Your account does not have permission to view this area. Contact an administrator if
          you need access.
        </p>
        <p className="mt-2 font-mono text-xs text-navy-500">Error 403</p>
        <Link to="/" className="btn btn-primary mt-7">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Return to dashboard
        </Link>
      </section>
    </div>
  );
}
