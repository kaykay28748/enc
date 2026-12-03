import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <div className="py-16 text-center">
      <p className="text-sm font-semibold text-teal-700">404</p>
      <h2 className="mt-2 text-2xl font-semibold">Page not found</h2>
      <p className="mt-2 text-sm text-slate-500">The page you are looking for does not exist.</p>
      <Link
        to="/"
        className="mt-6 inline-flex rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white"
      >
        Go to dashboard
      </Link>
    </div>
  );
}
