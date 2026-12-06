import type { SystemRole } from "@enc/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, LoaderCircle } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { authKeys, useAuthConfig, useCurrentUser } from "../auth/auth-hooks";
import { devLogin, passwordLogin } from "../lib/api";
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
  const [password, setPassword] = useState("");

  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const login = useMutation({
    mutationFn: devLogin,
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.me, user);
      navigate(from, { replace: true });
    },
  });
  const passwordSignIn = useMutation({
    mutationFn: passwordLogin,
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
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      <section className="flex min-h-[320px] flex-col justify-center bg-navy-950 px-6 py-10 text-white sm:px-10 lg:min-h-screen lg:px-16">
        <div className="max-w-xl">
          <div className="w-40 rounded-sm bg-white p-2">
            <img
              src="/images/eastern-naval-command-logo.png"
              alt="Eastern Naval Command logo"
              className="h-auto w-full"
            />
          </div>

          <p className="mt-10 text-xs font-semibold tracking-[0.16em] text-gold-300 uppercase">
            Eastern Naval Command
          </p>
          <h1 className="mt-4 text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
            Leadership Training School
          </h1>
          <div className="mt-6 h-px w-12 bg-gold-400" />
          <p className="mt-5 max-w-lg text-sm leading-6 text-white/75 sm:text-base">
            Learning portal for courses, assessments, learning materials, and grades.
          </p>
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-10 lg:min-h-screen lg:border-l lg:border-slate-200">
        <div className="w-full max-w-sm">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-navy-950">
              Sign in
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Use your institution account to continue to the learning portal.
            </p>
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
              className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-md bg-navy-900 px-4 py-3 text-sm font-semibold text-white hover:bg-navy-800"
            >
              Continue with institution SSO
              <ArrowRight aria-hidden="true" className="size-4" />
            </a>
          ) : null}

          {authConfig.data?.passwordAuthEnabled ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                passwordSignIn.mutate({ email, password });
              }}
              className="mt-8 space-y-4"
            >
              <div>
                <label htmlFor="passwordEmail" className="text-sm font-medium text-slate-700">Email</label>
                <input id="passwordEmail" type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-950 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100" />
              </div>
              <div>
                <label htmlFor="password" className="text-sm font-medium text-slate-700">Password</label>
                <input id="password" type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-950 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100" />
              </div>
              {passwordSignIn.isError ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{passwordSignIn.error instanceof Error ? passwordSignIn.error.message : "Sign-in failed."}</p> : null}
              <button type="submit" disabled={passwordSignIn.isPending} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-navy-900 px-4 py-3 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60">
                {passwordSignIn.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
                Sign in
              </button>
            </form>
          ) : null}

          {authConfig.data?.devAuthEnabled ? (
            <form
              onSubmit={handleSubmit}
              className={
                authConfig.data?.ssoEnabled ? "mt-8 border-t border-slate-200 pt-6" : "mt-8"
              }
            >
              {authConfig.data?.ssoEnabled ? (
                <p className="mb-4 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Development sign-in
                </p>
              ) : null}
              <div className="space-y-4">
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
                    className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-950 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                  />
                </div>

                <div>
                  <label htmlFor="displayName" className="text-sm font-medium text-slate-700">
                    Display name
                  </label>
                  <input
                    id="displayName"
                    type="text"
                    required
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-950 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                  />
                </div>

                <div>
                  <label htmlFor="role" className="text-sm font-medium text-slate-700">
                    Development role
                  </label>
                  <select
                    id="role"
                    value={role}
                    onChange={(event) => setRole(event.target.value as SystemRole)}
                    className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-950 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
                  >
                    {systemRoles.map((value) => (
                      <option key={value} value={value}>
                        {roleLabels[value]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {login.isError ? (
                <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {login.error instanceof Error ? login.error.message : "Sign-in failed."}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={login.isPending}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md bg-navy-900 px-4 py-3 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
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
      </section>
    </main>
  );
}
