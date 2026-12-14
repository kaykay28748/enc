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
  const showPassword = authConfig.data?.passwordAuthEnabled;
  const showDev = authConfig.data?.devAuthEnabled;
  const showSso = authConfig.data?.ssoEnabled;

  return (
    <main className="min-h-screen bg-navy-50 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <section className="flex flex-col justify-between bg-navy-950 px-6 py-10 text-white sm:px-10 lg:min-h-screen lg:px-16 lg:py-14">
        <div className="w-full max-w-[220px] rounded-sm bg-white p-2.5">
          <img
            src="/images/eastern-naval-command-logo.png"
            alt="Eastern Naval Command"
            width={470}
            height={124}
            className="h-auto w-full"
          />
        </div>

        <div className="my-12 max-w-xl lg:my-0">
          <div className="flex items-center gap-4">
            <img
              src="/images/ltslogo.png"
              alt="Leadership Training School crest"
              width={167}
              height={163}
              className="size-14 shrink-0 rounded-sm bg-white object-contain p-1 sm:size-16"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium tracking-[0.01em] text-white/70">
                Eastern Naval Command
              </p>
              <h1 className="mt-1 text-3xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl">
                Leadership Training School
              </h1>
            </div>
          </div>

          <p className="mt-8 max-w-lg text-base leading-7 text-white/78 sm:text-lg">
            The command&rsquo;s <span className="signal-mark text-white">learning portal</span> for
            courses, assessments, learning materials, and grades.
          </p>

          <dl className="mt-10 grid max-w-md gap-x-8 gap-y-4 border-t border-white/15 pt-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold text-white">Course work</dt>
              <dd className="mt-1 text-sm leading-6 text-white/65">
                Materials, assignments, and scheduled assessments.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-white">Records</dt>
              <dd className="mt-1 text-sm leading-6 text-white/65">
                Grades and official results in one place.
              </dd>
            </div>
          </dl>
        </div>

        <p className="text-sm text-white/55">Ghana Navy</p>
      </section>

      <section className="flex items-center justify-center px-6 py-10 sm:px-10 lg:min-h-screen lg:px-16">
        <div className="w-full max-w-[420px]">
          <div className="mb-8">
            <h2 className="text-3xl font-semibold tracking-tight text-navy-950">Sign in</h2>
            <p className="mt-3 max-w-sm text-base leading-7 text-navy-600">
              Use your assigned account to continue to the learning portal.
            </p>
          </div>

          {ssoError ? (
            <div className="notice notice-danger mb-6 flex gap-2" role="alert">
              <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              Institution sign-in did not complete. Please try again.
            </div>
          ) : null}

          {showSso ? (
            <a href="/api/v1/auth/sso/start" className="btn btn-primary w-full">
              Continue with institution SSO
              <ArrowRight aria-hidden="true" className="size-4" />
            </a>
          ) : null}

          {showSso && (showPassword || showDev) ? (
            <div className="my-6 flex items-center gap-3 text-xs font-medium text-navy-500">
              <span className="h-px flex-1 bg-navy-200" aria-hidden="true" />
              <span>or</span>
              <span className="h-px flex-1 bg-navy-200" aria-hidden="true" />
            </div>
          ) : null}

          {showPassword ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                passwordSignIn.mutate({ email, password });
              }}
              className="space-y-5"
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
                {passwordSignIn.isPending ? "Signing in..." : "Sign in"}
              </button>
            </form>
          ) : null}

          {showDev ? (
            <details className={showPassword || showSso ? "mt-8" : ""}>
              <summary className="cursor-pointer text-sm font-medium text-navy-700 hover:text-navy-950">
                Development sign-in
              </summary>
              <form
                onSubmit={handleSubmit}
                className="mt-4 border border-navy-200 bg-white p-4 sm:p-5"
              >
                <p className="mb-4 text-sm leading-6 text-navy-600">
                  Local-only access. Disabled in production.
                </p>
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
                      Role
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
                  <p className="notice notice-danger mt-4" role="alert">
                    {login.error instanceof Error ? login.error.message : "Sign-in failed."}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={login.isPending}
                  className="btn btn-secondary mt-5 w-full disabled:opacity-60"
                >
                  {login.isPending ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : null}
                  {login.isPending ? "Signing in..." : "Sign in for development"}
                </button>
              </form>
            </details>
          ) : null}

          {authConfig.isPending ? (
            <div className="mt-6 flex items-center gap-2 text-sm text-navy-600" role="status">
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              Checking sign-in options
            </div>
          ) : null}

          {authConfig.isError ? (
            <div className="notice notice-danger mt-6" role="alert">
              <p>Could not load sign-in options.</p>
              <button
                type="button"
                onClick={() => void authConfig.refetch()}
                className="btn btn-quiet mt-2 px-0"
              >
                Try again
              </button>
            </div>
          ) : null}

          {authConfig.data && !showDev && !showSso && !showPassword ? (
            <p className="mt-6 text-sm leading-6 text-navy-600">
              No sign-in methods are configured. Ask an administrator to finish setup.
            </p>
          ) : null}
        </div>
      </section>
    </main>
  );
}
