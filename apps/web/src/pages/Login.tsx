import type { SystemRole } from "@enc/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, LoaderCircle, LockKeyhole } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { authKeys, useAuthConfig, useCurrentUser } from "../auth/auth-hooks";
import { devLogin } from "../lib/api";
import { roleLabels, systemRoles } from "../lib/roles";

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const authConfig = useAuthConfig();
  const [email, setEmail] = useState("admin@example.edu");
  const [displayName, setDisplayName] = useState("Local Administrator");
  const [role, setRole] = useState<SystemRole>("ADMIN");

  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const login = useMutation({
    mutationFn: devLogin,
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.me, user);
      navigate(from, { replace: true });
    },
  });

  if (currentUser.data) {
    return <Navigate to={from} replace />;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    login.mutate({ email, displayName, role });
  }

  const ssoError = searchParams.has("sso_error");

  return (
    <main className="grid min-h-screen bg-slate-950 lg:grid-cols-[1.1fr_1fr]">
      <section className="hidden flex-col justify-between px-12 py-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-lg bg-white text-sm font-bold text-slate-950">
            ENC
          </span>
          <div>
            <p className="text-sm font-semibold">ENC LMS</p>
            <p className="text-xs text-slate-400">Learning platform</p>
          </div>
        </div>

        <div className="max-w-xl">
          <p className="text-sm font-medium text-teal-300">Identity milestone</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight">
            One account for every learner and instructor.
          </h1>
          <p className="mt-4 text-sm leading-6 text-slate-300">
            Sign in with your institution identity to reach courses, assignments, and grades. Local
            development sign-in is available until SSO is connected.
          </p>
        </div>

        <p className="text-xs text-slate-500">Secure sessions are stored server-side in Redis.</p>
      </section>

      <section className="flex items-center justify-center bg-slate-50 px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-9 place-items-center rounded-lg bg-slate-950 text-sm font-bold text-white">
              ENC
            </span>
            <p className="font-semibold">ENC LMS</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-full bg-teal-50 text-teal-700">
                <LockKeyhole aria-hidden="true" className="size-4" />
              </span>
              <div>
                <h2 className="font-semibold">Sign in</h2>
                <p className="text-sm text-slate-500">Use your institution account.</p>
              </div>
            </div>

            {ssoError ? (
              <div className="mt-5 flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                Institution sign-in did not complete. Please try again.
              </div>
            ) : null}

            {authConfig.data?.ssoEnabled ? (
              <a
                href="/api/v1/auth/sso/start"
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-950 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
              >
                Continue with institution SSO
                <ArrowRight aria-hidden="true" className="size-4" />
              </a>
            ) : null}

            {authConfig.data?.devAuthEnabled ? (
              <form
                onSubmit={handleSubmit}
                className={
                  authConfig.data?.ssoEnabled ? "mt-6 border-t border-slate-200 pt-6" : "mt-6"
                }
              >
                <div>
                  <label htmlFor="email" className="text-sm font-medium text-slate-700">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                  />
                </div>

                <div className="mt-4">
                  <label htmlFor="displayName" className="text-sm font-medium text-slate-700">
                    Display name
                  </label>
                  <input
                    id="displayName"
                    type="text"
                    required
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                  />
                </div>

                <div className="mt-4">
                  <label htmlFor="role" className="text-sm font-medium text-slate-700">
                    Development role
                  </label>
                  <select
                    id="role"
                    value={role}
                    onChange={(event) => setRole(event.target.value as SystemRole)}
                    className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                  >
                    {systemRoles.map((value) => (
                      <option key={value} value={value}>
                        {roleLabels[value]}
                      </option>
                    ))}
                  </select>
                </div>

                {login.isError ? (
                  <p className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                    {login.error instanceof Error ? login.error.message : "Sign-in failed."}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={login.isPending}
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {login.isPending ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : null}
                  Sign in for development
                </button>
                <p className="mt-3 text-xs leading-5 text-slate-500">
                  Development sign-in is disabled in production. Only use these roles locally.
                </p>
              </form>
            ) : null}

            {authConfig.isPending ? (
              <div className="mt-6 flex items-center gap-2 text-sm text-slate-500">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                Checking sign-in options
              </div>
            ) : null}

            {authConfig.isError ? (
              <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <p>Could not load sign-in options.</p>
                <button
                  type="button"
                  onClick={() => void authConfig.refetch()}
                  className="mt-2 font-medium underline"
                >
                  Try again
                </button>
              </div>
            ) : null}

            {authConfig.data && !authConfig.data.devAuthEnabled && !authConfig.data.ssoEnabled ? (
              <p className="mt-6 text-sm text-slate-500">
                No sign-in methods are configured. Ask an administrator to finish setup.
              </p>
            ) : null}
          </div>
        </div>
      </section>
    </main>
  );
}
