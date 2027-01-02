import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, LoaderCircle, LogOut } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { authKeys, useCurrentUser } from "../auth/auth-hooks";
import { changePassword, logout } from "../lib/api";

const passwordRules = [
  { label: "At least 12 characters", test: (value: string) => value.length >= 12 },
  {
    label: "Uppercase and lowercase letters",
    test: (value: string) => /[A-Z]/.test(value) && /[a-z]/.test(value),
  },
  { label: "A number", test: (value: string) => /\d/.test(value) },
  { label: "A symbol", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];

export function ChangePassword() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [validationError, setValidationError] = useState("");

  const signingOut = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.setQueryData(authKeys.me, null);
      navigate("/login", { replace: true });
    },
  });

  const mutation = useMutation({
    mutationFn: changePassword,
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.me, user);
      void queryClient.invalidateQueries();
      navigate("/", { replace: true });
    },
  });

  if (!currentUser.data) {
    return null;
  }

  if (!currentUser.data.mustChangePassword) {
    return <Navigate to="/" replace />;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError("");

    if (newPassword === currentPassword) {
      setValidationError("Choose a new password different from your temporary password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setValidationError("The new password and confirmation do not match.");
      return;
    }
    if (passwordRules.some((rule) => !rule.test(newPassword))) {
      setValidationError("The new password does not meet all requirements.");
      return;
    }

    mutation.mutate({ currentPassword, newPassword });
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-navy-50 px-5 py-10">
      <div className="w-full max-w-lg border border-navy-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-navy-500">
          Leadership Training School
        </p>
        <h1 className="mt-3 text-2xl font-semibold text-navy-950">Set your password</h1>
        <p className="mt-2 text-sm leading-6 text-navy-600">
          You are signing in with a temporary password. Choose a personal password before accessing
          the LMS.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="current-password" className="field-label">
              Temporary password
            </label>
            <input
              id="current-password"
              name="currentPassword"
              type={showPasswords ? "text" : "password"}
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="field-control mt-1.5 w-full"
            />
          </div>

          <div>
            <label htmlFor="new-password" className="field-label">
              New password
            </label>
            <input
              id="new-password"
              name="newPassword"
              type={showPasswords ? "text" : "password"}
              required
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="field-control mt-1.5 w-full"
            />
          </div>

          <div>
            <label htmlFor="confirm-password" className="field-label">
              Confirm new password
            </label>
            <input
              id="confirm-password"
              name="confirmPassword"
              type={showPasswords ? "text" : "password"}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="field-control mt-1.5 w-full"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowPasswords((value) => !value)}
            className="pressable inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-navy-700 hover:text-navy-950"
            aria-pressed={showPasswords}
          >
            {showPasswords ? (
              <EyeOff aria-hidden="true" className="size-4" />
            ) : (
              <Eye aria-hidden="true" className="size-4" />
            )}
            {showPasswords ? "Hide passwords" : "Show passwords"}
          </button>

          <ul className="space-y-1 text-xs text-navy-600">
            {passwordRules.map((rule) => (
              <li key={rule.label} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${rule.test(newPassword) ? "bg-emerald-600" : "bg-navy-300"}`}
                />
                {rule.label}
              </li>
            ))}
          </ul>

          {validationError ? (
            <p role="alert" className="notice notice-danger">
              {validationError}
            </p>
          ) : null}

          {mutation.isError ? (
            <p role="alert" className="notice notice-danger">
              {mutation.error instanceof Error
                ? mutation.error.message
                : "Could not update your password. Try again."}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={mutation.isPending || signingOut.isPending}
            className="btn btn-primary min-h-11 w-full disabled:opacity-60"
          >
            {mutation.isPending ? (
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            ) : null}
            {mutation.isPending ? "Saving..." : "Set password and continue"}
          </button>

          <button
            type="button"
            disabled={mutation.isPending || signingOut.isPending}
            onClick={() => signingOut.mutate()}
            className="btn btn-secondary min-h-11 w-full"
          >
            <LogOut aria-hidden="true" className="size-4" />
            Sign out
          </button>
        </form>
      </div>
    </main>
  );
}
