import { LoaderCircle } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useCurrentUser } from "./auth-hooks";

export function RequireAuth() {
  const location = useLocation();
  const { data, isPending, isError, refetch } = useCurrentUser();

  if (isPending) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">
        <div className="flex items-center gap-2 text-sm">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading your session
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 px-6">
        <div className="max-w-md rounded-lg border border-red-200 bg-white p-6 text-center">
          <h1 className="text-lg font-semibold">Could not reach the LMS API</h1>
          <p className="mt-2 text-sm text-slate-500">
            Make sure the API is running, then try again.
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-5 rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
