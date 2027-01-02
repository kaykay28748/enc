import { LoaderCircle } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useCurrentUser } from "./auth-hooks";

export function RequireAuth() {
  const location = useLocation();
  const { data, isPending, isError, refetch } = useCurrentUser();

  if (isPending) {
    return (
      <div className="grid min-h-screen place-items-center bg-navy-50 text-navy-500">
        <div className="flex items-center gap-2 text-sm">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading your session
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="grid min-h-screen place-items-center bg-navy-50 px-6">
        <div className="max-w-md rounded-sm border border-red-200 bg-white p-6 text-center">
          <h1 className="text-lg font-semibold">Could not reach the LMS API</h1>
          <p className="mt-2 text-sm text-navy-500">
            Make sure the API is running, then try again.
          </p>
          <button type="button" onClick={() => void refetch()} className="btn btn-primary mt-5">
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (data.mustChangePassword && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }

  return <Outlet />;
}
