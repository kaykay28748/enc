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
      <section className="flex min-h-[320px] flex-col justify-center bg-navy-950 px-6 py-12 text-white sm:px-10 lg:min-h-screen lg:px-16">
        <div className="max-w-xl">
          <div className="w-44 rounded-sm bg-white p-2">
            <img
              src="/images/eastern-naval-command-logo.png"
              alt="Eastern Naval Command"
              width={470}
              height={124}
              className="h-auto w-full"
            />
          </div>

          <h1 className="mt-10 text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl">
            Leadership Training School
          </h1>
          <p className="mt-3 text-lg font-medium text-gold-300">Eastern Naval Command</p>
          <p className="mt-6 max-w-lg text-base leading-7 text-white/75">
            The command&rsquo;s{" "}
            <span className="signal-mark text-white">learning portal</span> for courses,
            assessments, learning materials, and grades.
          </p>
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-10 lg:min-h-screen lg:border-l lg:border-navy-200">
        <div className="w-full max-w-sm">
          <div>
            <h2 className="page-title">Sign in</h2>
            <p className="mt-3 text-sm leading-6 text-navy-600">
              Use your institution account to continue to the learning portal.
            </p>
          </div>

          {ssoError ? (
            <div className="notice notice-danger mt-5 flex gap-2">
              <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              Institution sign-in did not complete. Please try again.
            </div>
          ) : null}

          {authConfig.data?.ssoEnabled ? (
            <a href="/api/v1/auth/sso/start" className="btn btn-primary mt-8 w-full">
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
                <label htmlFor="passwordEmail" className="field-label">
                  Email
                </label>
                <input
                  id="passwordEmail"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="field-control w-full"
                />
              </div>
              <div>
                <label htmlFor="password" className="field-label">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="field-control w-full"
                />
              </div>
              {passwordSignIn.isError ? (
                <p role="alert" className="notice notice-danger">
                  {passwordSignIn.error instanceof Error
                    ? passwordSignIn.error.message
                    : "Sign-in failed."}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={passwordSignIn.isPending}
                className="btn btn-primary w-full disabled:opacity-60"
              >
                {passwordSignIn.isPending ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : null}
                {passwordSignIn.isPending ? "Signing in…" : "Sign in"}
              </button>
            </form>
          ) : null}

          {authConfig.data?.devAuthEnabled ? (
            <form
              onSubmit={handleSubmit}
              className={
                authConfig.data?.ssoEnabled ? "mt-8 border-t border-navy-200 pt-6" : "mt-8"
              }
            >
              {authConfig.data?.ssoEnabled ? (
                <h3 className="mb-4 text-base font-semibold text-navy-900">
                  Development sign-in
                </h3>
              ) : null}
              <div className="space-y-4">
                <div>
                  <label htmlFor="email" className="field-label">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="field-control w-full"
                  />
                </div>

                <div>
                  <label htmlFor="displayName" className="field-label">
                    Display name
                  </label>
                  <input
                    id="displayName"
                    type="text"
                    required
                    autoComplete="name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="field-control w-full"
                  />
                </div>

                <div>
                  <label htmlFor="role" className="field-label">
                    Development role
                  </label>
                  <select
                    id="role"
                    value={role}
                    onChange={(event) => setRole(event.target.value as SystemRole)}
                    className="field-control w-full"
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
                <p className="notice notice-danger mt-4">
                  {login.error instanceof Error ? login.error.message : "Sign-in failed."}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={login.isPending}
                className="btn btn-primary mt-6 w-full disabled:opacity-60"
              >
                {login.isPending ? (
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                ) : null}
                {login.isPending ? "Signing in…" : "Sign in for development"}
              </button>
              <p className="mt-3 text-xs leading-5 text-navy-600">
                Development sign-in is disabled in production. Only use these roles locally.
              </p>
            </form>
          ) : null}

          {authConfig.isPending ? (
            <div className="mt-6 flex items-center gap-2 text-sm text-navy-600">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              Checking sign-in options
            </div>
          ) : null}

          {authConfig.isError ? (
            <div className="notice notice-danger mt-6">
              <p>Could not load sign-in options.</p>
              <button
                type="button"
                onClick={() => void authConfig.refetch()}
                className="mt-2 font-semibold underline"
              >
                Try again
              </button>
            </div>
          ) : null}

          {authConfig.data && !authConfig.data.devAuthEnabled && !authConfig.data.ssoEnabled ? (
            <p className="mt-6 text-sm text-navy-600">
              No sign-in methods are configured. Ask an administrator to finish setup.
            </p>
          ) : null}
        </div>
      </section>
    </main>
  );
}
