import { ShieldX } from "lucide-react";
import { Link } from "react-router-dom";

export function Forbidden() {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-6 py-16 text-center">
      <ShieldX aria-hidden="true" className="mx-auto size-8 text-slate-400" />
      <p className="mt-4 text-sm font-semibold text-teal-700">403</p>
      <h2 className="mt-1 text-xl font-semibold">Access denied</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
        Your account does not have permission to view this area.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
