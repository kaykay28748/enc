import type { SystemRole } from "@enc/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { authKeys, useAuthConfig, useCurrentUser } from "../auth/auth-hooks";
import { devLogin, passwordLogin, pinLogin } from "../lib/api";
import { roleLabels, systemRoles } from "../lib/roles";

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const authConfig = useAuthConfig();

  const [loginMode, setLoginMode] = useState<"student" | "staff">("student");
  const [serviceNumber, setServiceNumber] = useState("");
  const [pin, setPin] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPin, setShowPin] = useState(false);

  const [devEmail, setDevEmail] = useState("admin@example.edu");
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
  const passwordSignIn = useMutation({
    mutationFn: passwordLogin,
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.me, user);
      navigate(from, { replace: true });
    },
  });
  const pinSignIn = useMutation({
    mutationFn: pinLogin,
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.me, user);
      navigate(from, { replace: true });
    },
  });

  if (currentUser.data) {
    return (
      <Navigate to={currentUser.data.mustChangePassword ? "/change-password" : from} replace />
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    login.mutate({ email: devEmail, displayName, role });
  }

  const ssoError = searchParams.has("sso_error");
  const pinAuthEnabled = authConfig.data?.pinAuthEnabled ?? true;
  const passwordAuthEnabled = authConfig.data?.passwordAuthEnabled ?? true;
  const ssoEnabled = authConfig.data?.ssoEnabled ?? false;
  const devAuthEnabled = authConfig.data?.devAuthEnabled ?? false;

  return (
    <main className="min-h-dvh bg-navy-50 text-navy-900">
      <header className="bg-navy-950 text-white">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-6 px-5 py-4 sm:px-8 lg:px-12">
          <div className="flex min-w-0 items-center gap-4">
            <div className="shrink-0 rounded-sm bg-white p-1.5">
              <img
                src="/images/ltslogo.png"
                alt="Leadership Training School crest"
                width={167}
                height={163}
                className="h-11 w-auto object-contain sm:h-12"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-semibold leading-tight tracking-tight text-white sm:text-2xl">
                Leadership Training School
              </p>
              <p className="mt-1 text-sm text-white/70">Eastern Naval Command</p>
            </div>
          </div>
          <div className="hidden shrink-0 rounded-sm bg-white px-3 py-2 sm:block">
            <img
              src="/images/eastern-naval-command-logo.png"
              alt="Eastern Naval Command"
              width={470}
              height={124}
              className="h-9 w-auto object-contain sm:h-10"
            />
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-col px-5 py-6 sm:px-8 sm:py-8 lg:px-12">
        <div className="grid flex-1 items-start gap-10 pt-2 pb-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-16 lg:pt-4 lg:pb-12">
          <section
            aria-label="Leadership Training School"
            className="order-2 max-w-2xl self-start lg:order-1 lg:pt-2"
          >
            <p className="login-reveal max-w-2xl text-[2.25rem] leading-[1.12] font-semibold tracking-tight text-balance text-navy-950 sm:text-5xl sm:leading-[1.1]">
              Learning, training materials, assessments and academic records.
            </p>

            <p className="login-reveal login-reveal-delay mt-6 max-w-xl text-lg leading-8 text-navy-700 sm:text-xl">
              Students sign in with a service number and PIN. Staff and administrators use their
              institutional account.
            </p>
          </section>

          <section
            aria-labelledby="sign-in-heading"
            className="order-1 w-full sm:mx-auto sm:max-w-md lg:order-2 lg:mx-0 lg:max-w-none lg:w-[400px] lg:justify-self-end"
          >
            <div className="border border-navy-200 border-t-2 border-t-navy-900 bg-white px-5 py-6 sm:px-6">
              <div className="flex items-center justify-between gap-3">
                <h1
                  id="sign-in-heading"
                  className="text-[1.75rem] font-semibold tracking-tight text-navy-950"
                >
                  Sign in
                </h1>
                {authConfig.isPending ? (
                  <LoaderCircle
                    aria-label="Checking sign-in options"
                    role="status"
                    className="size-4 animate-spin text-navy-500"
                  />
                ) : null}
              </div>
              <p className="mt-2 text-sm leading-6 text-navy-600">
                {pinAuthEnabled && loginMode === "student"
                  ? "Enter your service number and five-digit PIN."
                  : "Use your institutional email and password."}
              </p>

              {ssoError ? (
                <div className="notice notice-danger mt-6 flex gap-3" role="alert">
                  <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  <p>Institution sign-in did not complete. Please try again.</p>
                </div>
              ) : null}

              {authConfig.isError ? (
                <div className="notice notice-danger mt-6" role="alert">
                  <p>Could not load sign-in options.</p>
                  <button
                    type="button"
                    onClick={() => void authConfig.refetch()}
                    className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-navy-900 underline underline-offset-2"
                  >
                    Try again
                  </button>
                </div>
              ) : null}

              {pinAuthEnabled && passwordAuthEnabled ? (
                <fieldset className="mt-6 grid grid-cols-2 border border-navy-300">
                  <legend className="sr-only">Choose sign-in method</legend>
                  <button
                    type="button"
                    aria-pressed={loginMode === "student"}
                    onClick={() => {
                      setLoginMode("student");
                      passwordSignIn.reset();
                    }}
                    className={`min-h-11 text-sm font-semibold ${
                      loginMode === "student"
                        ? "bg-navy-900 text-white"
                        : "bg-white text-navy-700 hover:bg-navy-50"
                    }`}
                  >
                    Student (PIN)
                  </button>
                  <button
                    type="button"
                    aria-pressed={loginMode === "staff"}
                    onClick={() => {
                      setLoginMode("staff");
                      pinSignIn.reset();
                    }}
                    className={`min-h-11 text-sm font-semibold ${
                      loginMode === "staff"
                        ? "bg-navy-900 text-white"
                        : "bg-white text-navy-700 hover:bg-navy-50"
                    }`}
                  >
                    Staff &amp; Admin
                  </button>
                </fieldset>
              ) : null}

              {pinAuthEnabled && loginMode === "student" ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    pinSignIn.mutate({ serviceNumber, pin });
                  }}
                  className="mt-5"
                >
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="student-service-number" className="field-label">
                        Service number
                      </label>
                      <input
                        id="student-service-number"
                        name="serviceNumber"
                        type="text"
                        required
                        autoComplete="username"
                        autoCapitalize="characters"
                        spellCheck={false}
                        value={serviceNumber}
                        onChange={(event) => setServiceNumber(event.target.value)}
                        className="field-control mt-1.5 w-full"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor="student-pin" className="field-label mb-0">
                          Five-digit PIN
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowPin((value) => !value)}
                          className="pressable -mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-sm font-medium text-navy-700 hover:bg-navy-50 hover:text-navy-950"
                          aria-label={showPin ? "Hide PIN" : "Show PIN"}
                          aria-pressed={showPin}
                          aria-controls="student-pin"
                        >
                          {showPin ? (
                            <EyeOff aria-hidden="true" className="size-4" />
                          ) : (
                            <Eye aria-hidden="true" className="size-4" />
                          )}
                          <span>{showPin ? "Hide" : "Show"}</span>
                        </button>
                      </div>
                      <input
                        id="student-pin"
                        name="pin"
                        type={showPin ? "text" : "password"}
                        inputMode="numeric"
                        pattern="[0-9]{5}"
                        maxLength={5}
                        required
                        autoComplete="off"
                        value={pin}
                        onChange={(event) =>
                          setPin(event.target.value.replace(/\D/g, "").slice(0, 5))
                        }
                        className="field-control mt-1.5 w-full tracking-[0.35em]"
                      />
                    </div>
                  </div>

                  <p className="mt-3 text-sm leading-5 text-navy-500">
                    Your PIN is issued by the Registrar. Contact your training office if you need it
                    reissued.
                  </p>

                  {pinSignIn.isError ? (
                    <p role="alert" className="notice notice-danger mt-5">
                      {pinSignIn.error instanceof Error
                        ? pinSignIn.error.message
                        : "Sign-in failed. Check your service number and PIN."}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={pinSignIn.isPending}
                    className="btn btn-primary mt-5 min-h-11 w-full disabled:opacity-60"
                  >
                    {pinSignIn.isPending ? (
                      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                    ) : null}
                    {pinSignIn.isPending ? "Signing in..." : "Sign in with PIN"}
                  </button>
                </form>
              ) : null}

              {passwordAuthEnabled && (!pinAuthEnabled || loginMode === "staff") ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    passwordSignIn.mutate({ email: accountEmail, password });
                  }}
                  className="mt-5"
                >
                  <div className="space-y-4">
                    <div>
                      <label htmlFor="account-email" className="field-label">
                        Email or institutional account
                      </label>
                      <input
                        id="account-email"
                        name="email"
                        type="email"
                        required
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        value={accountEmail}
                        onChange={(event) => setAccountEmail(event.target.value)}
                        className="field-control mt-1.5 w-full"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor="account-password" className="field-label mb-0">
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowPassword((value) => !value)}
                          className="pressable -mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-sm font-medium text-navy-700 hover:bg-navy-50 hover:text-navy-950"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          aria-pressed={showPassword}
                          aria-controls="account-password"
                        >
                          {showPassword ? (
                            <EyeOff aria-hidden="true" className="size-4" />
                          ) : (
                            <Eye aria-hidden="true" className="size-4" />
                          )}
                          <span>{showPassword ? "Hide" : "Show"}</span>
                        </button>
                      </div>
                      <input
                        id="account-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        className="field-control mt-1.5 w-full"
                      />
                    </div>
                  </div>

                  {passwordSignIn.isError ? (
                    <p role="alert" className="notice notice-danger mt-5">
                      {passwordSignIn.error instanceof Error
                        ? passwordSignIn.error.message
                        : "Sign-in failed. Check your details and try again."}
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    disabled={passwordSignIn.isPending}
                    className="btn btn-primary mt-5 min-h-11 w-full disabled:opacity-60"
                  >
                    {passwordSignIn.isPending ? (
                      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                    ) : null}
                    {passwordSignIn.isPending ? "Signing in..." : "Sign in"}
                  </button>
                </form>
              ) : null}

              {ssoEnabled && passwordAuthEnabled && loginMode === "staff" ? (
                <div className="mt-6">
                  <div className="mb-5 flex items-center gap-4">
                    <span className="h-px flex-1 bg-navy-200" aria-hidden="true" />
                    <span className="text-sm text-navy-500">or</span>
                    <span className="h-px flex-1 bg-navy-200" aria-hidden="true" />
                  </div>
                  <a href="/api/v1/auth/sso/start" className="btn btn-secondary min-h-12 w-full">
                    Continue with institution SSO
                  </a>
                  <p className="mt-3 text-sm leading-6 text-navy-500">
                    Use the sign-in method provided by your institution.
                  </p>
                </div>
              ) : null}

              {authConfig.data &&
              !devAuthEnabled &&
              !ssoEnabled &&
              !passwordAuthEnabled &&
              !pinAuthEnabled ? (
                <p className="mt-8 text-sm leading-7 text-navy-600" role="status">
                  No sign-in methods are configured. Contact an administrator for access.
                </p>
              ) : null}
            </div>

            {devAuthEnabled ? (
              <details className="mt-4 border border-navy-200 bg-white px-5 py-4">
                <summary className="cursor-pointer py-2 text-sm font-medium text-navy-700 hover:text-navy-950">
                  Development sign-in
                </summary>
                <div className="mt-4 border-t border-navy-200 pt-4">
                  <p className="text-sm leading-6 text-navy-600">
                    For local development only. This option is not shown in production.
                  </p>
                  <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                    <div>
                      <label htmlFor="dev-email" className="field-label">
                        Email
                      </label>
                      <input
                        id="dev-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={devEmail}
                        onChange={(event) => setDevEmail(event.target.value)}
                        className="field-control w-full"
                      />
                    </div>
                    <div>
                      <label htmlFor="dev-display-name" className="field-label">
                        Display name
                      </label>
                      <input
                        id="dev-display-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={displayName}
                        onChange={(event) => setDisplayName(event.target.value)}
                        className="field-control w-full"
                      />
                    </div>
                    <div>
                      <label htmlFor="dev-role" className="field-label">
                        Role
                      </label>
                      <select
                        id="dev-role"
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

                    {login.isError ? (
                      <p className="notice notice-danger" role="alert">
                        {login.error instanceof Error ? login.error.message : "Sign-in failed."}
                      </p>
                    ) : null}

                    <button
                      type="submit"
                      disabled={login.isPending}
                      className="btn btn-secondary w-full disabled:opacity-60"
                    >
                      {login.isPending ? (
                        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                      ) : null}
                      {login.isPending ? "Signing in..." : "Sign in for development"}
                    </button>
                  </form>
                </div>
              </details>
            ) : null}
          </section>
        </div>
      </div>
    </main>
  );
}
