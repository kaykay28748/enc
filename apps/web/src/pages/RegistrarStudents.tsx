import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Search, UserRoundPlus } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import {
  acknowledgePinIssuance,
  fetchRegistrarStudents,
  registerRegistrarStudent,
} from "../lib/api";
import { rankOptions } from "../lib/ranks";

const pageSize = 25;

export function RegistrarStudents() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [serviceNumber, setServiceNumber] = useState("");
  const [rank, setRank] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notice, setNotice] = useState("");
  const [revealedPin, setRevealedPin] = useState<{
    pin: string;
    serviceNumber: string;
    displayName: string;
    issuanceId?: string;
  } | null>(null);
  const [handoverConfirmed, setHandoverConfirmed] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const students = useQuery({
    queryKey: ["registrar", "students", debouncedSearch, page],
    queryFn: () =>
      fetchRegistrarStudents({
        q: debouncedSearch || undefined,
        page,
        pageSize,
      }),
    placeholderData: keepPreviousData,
  });

  const register = useMutation({
    mutationFn: registerRegistrarStudent,
    onSuccess: async (result) => {
      setServiceNumber("");
      setRank("");
      setDisplayName("");
      setEmail("");
      setPhone("");
      setHandoverConfirmed(false);
      setRevealedPin({
        pin: result.pin,
        serviceNumber: result.user.serviceNumber ?? "",
        displayName: result.user.displayName,
        issuanceId: result.issuanceId,
      });
      setNotice(
        `${result.user.displayName} registered and is active. Record the PIN handover below.`,
      );
      setPage(1);
      await queryClient.invalidateQueries({ queryKey: ["registrar", "students"] });
    },
  });

  const acknowledge = useMutation({
    mutationFn: (issuanceId: string) => acknowledgePinIssuance(issuanceId),
    onSuccess: () => {
      setRevealedPin(null);
      setHandoverConfirmed(false);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    register.mutate({
      serviceNumber: serviceNumber.trim(),
      rank: rank.trim(),
      displayName: displayName.trim(),
      email: email.trim(),
      phone: phone.trim() || null,
    });
  }

  const data = students.data;
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));

  return (
    <div className="space-y-6">
      <header>
        <h2 className="page-title">Student registration</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-navy-600">
          Register the candidate and hand over their one-time five-digit PIN, which they use with
          their service number to sign in. The PIN is shown only once and cannot be retrieved later.
        </p>
      </header>

      {notice ? (
        <div role="status" className="notice notice-success">
          {notice}
        </div>
      ) : null}

      <section className="panel-surface">
        <div className="border-b border-navy-200 px-5 py-4">
          <h3 className="font-semibold">Register a candidate</h3>
          <p className="mt-1 text-sm text-navy-600">
            The system assigns the Student role, activates the account, and generates a five-digit
            PIN.
          </p>
        </div>
        <form onSubmit={submit} className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium">
              Service number
              <input
                required
                maxLength={40}
                value={serviceNumber}
                onChange={(event) => setServiceNumber(event.target.value.toUpperCase())}
                className="mt-1 min-h-10 w-full border border-navy-300 px-3 font-mono"
                autoComplete="off"
              />
            </label>
            <label className="text-sm font-medium">
              Current rank
              <select
                required
                value={rank}
                onChange={(event) => setRank(event.target.value)}
                className="mt-1 min-h-10 w-full border border-navy-300 bg-white px-3"
              >
                <option value="">Select rank</option>
                {rankOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium">
              Full name
              <input
                required
                maxLength={120}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                className="mt-1 min-h-10 w-full border border-navy-300 px-3"
                autoComplete="name"
              />
            </label>
            <label className="text-sm font-medium">
              Email
              <input
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 min-h-10 w-full border border-navy-300 px-3"
                autoComplete="email"
              />
            </label>
            <label className="text-sm font-medium">
              Phone <span className="font-normal text-navy-500">(optional)</span>
              <input
                type="tel"
                maxLength={40}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="mt-1 min-h-10 w-full border border-navy-300 px-3"
                autoComplete="tel"
              />
            </label>
          </div>

          {register.isError ? (
            <div role="alert" className="notice notice-danger">
              {register.error instanceof Error
                ? register.error.message
                : "Could not register candidate."}
            </div>
          ) : null}

          <div className="flex justify-end border-t border-navy-100 pt-4">
            <button
              type="submit"
              disabled={register.isPending}
              className="inline-flex min-h-11 items-center gap-2 bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              <UserRoundPlus aria-hidden="true" className="size-4" />
              {register.isPending ? "Saving profile..." : "Register candidate"}
            </button>
          </div>
        </form>
      </section>

      <section className="panel-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-200 px-5 py-4">
          <div>
            <h3 className="font-semibold">Candidate directory</h3>
            <p className="mt-1 text-sm text-navy-600">Profiles available for course enrollment.</p>
          </div>
          <label className="relative w-full sm:max-w-sm">
            <span className="sr-only">Search candidates</span>
            <Search aria-hidden="true" className="absolute left-3 top-3 size-4 text-navy-500" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search service number, name, or email"
              className="min-h-10 w-full border border-navy-300 pl-9 pr-3 text-sm"
            />
          </label>
        </div>

        {students.isLoading ? (
          <div role="status" aria-label="Loading candidate directory" className="space-y-2 p-5">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-12 skeleton bg-navy-100" />
            ))}
          </div>
        ) : students.isError ? (
          <div role="alert" className="px-5 py-10 text-center text-sm text-red-800">
            <p>Unable to load candidate records.</p>
            <button
              type="button"
              onClick={() => void students.refetch()}
              className="mt-2 font-semibold underline"
            >
              Retry
            </button>
          </div>
        ) : data?.items.length ? (
          <>
            <div className="table-scroll">
              <table className="w-full text-left text-sm">
                <thead className="bg-navy-50 text-xs text-navy-600">
                  <tr>
                    <th className="px-4 py-3">Service No.</th>
                    <th className="px-4 py-3">Rank &amp; full name</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Account access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {data.items.map((student) => (
                    <tr key={student.id}>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums">
                        {student.serviceNumber ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        {student.rank ? `${student.rank} ` : ""}
                        {student.displayName}
                      </td>
                      <td className="px-4 py-3">
                        <p>{student.email}</p>
                        {student.phone ? (
                          <p className="text-xs text-navy-500">{student.phone}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        {student.status === "PENDING" ? (
                          <span className="inline-flex border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900">
                            Pending activation
                          </span>
                        ) : (
                          <span className="inline-flex border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-900">
                            Active
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-navy-100 px-5 py-3">
              <span className="text-xs text-navy-600 tabular-nums">{data.total} candidates</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || students.isFetching}
                  onClick={() => setPage((current) => current - 1)}
                  aria-label="Previous page"
                  className="grid size-9 place-items-center border border-navy-300 disabled:opacity-40"
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </button>
                <span className="text-xs tabular-nums">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || students.isFetching}
                  onClick={() => setPage((current) => current + 1)}
                  aria-label="Next page"
                  className="grid size-9 place-items-center border border-navy-300 disabled:opacity-40"
                >
                  <ChevronRight aria-hidden="true" className="size-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="px-5 py-12 text-center">
            <p className="font-semibold text-navy-900">No candidate profiles found</p>
            <p className="mt-1 text-sm text-navy-600">
              Register a candidate above or clear the search filter.
            </p>
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="mt-3 text-sm font-semibold underline"
              >
                Clear search
              </button>
            ) : null}
          </div>
        )}
      </section>

      {revealedPin ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pin-reveal-title"
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-navy-950/60 p-4"
        >
          <div className="my-auto w-full max-w-md border border-navy-200 bg-white p-6 shadow-xl">
            <h3 id="pin-reveal-title" className="text-lg font-semibold text-navy-950">
              One-time student PIN
            </h3>
            <p className="mt-2 text-sm leading-6 text-navy-600">
              Give this PIN to <strong>{revealedPin.displayName}</strong> (
              {revealedPin.serviceNumber}
              ). It is displayed once and is never stored in plain text. The student signs in with
              their service number and this PIN.
            </p>
            <div className="mt-5 border border-navy-200 bg-navy-50 px-4 py-5 text-center">
              <p className="text-xs font-medium tracking-wide text-navy-500 uppercase">
                Five-digit PIN
              </p>
              <p className="mt-2 font-mono text-4xl font-semibold tracking-[0.35em] text-navy-950">
                {revealedPin.pin}
              </p>
            </div>
            <p className="mt-4 text-xs text-navy-600">
              If email or SMS delivery is unavailable, record the handover before closing this
              notice. Lost PINs are reissued after identity verification by an authorised officer.
            </p>
            {acknowledge.isError ? (
              <div role="alert" className="notice notice-danger mt-4">
                {acknowledge.error instanceof Error
                  ? acknowledge.error.message
                  : "Could not record the handover acknowledgement."}
              </div>
            ) : null}
            <label className="mt-5 flex items-start gap-2 text-sm text-navy-800">
              <input
                type="checkbox"
                checked={handoverConfirmed}
                onChange={(event) => setHandoverConfirmed(event.target.checked)}
                className="mt-1"
              />
              <span>
                I have handed this PIN to the student in person and recorded the handover.
              </span>
            </label>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                className="btn btn-primary min-h-10 disabled:opacity-50"
                disabled={!handoverConfirmed || acknowledge.isPending || !revealedPin.issuanceId}
                onClick={() => {
                  if (revealedPin.issuanceId) {
                    acknowledge.mutate(revealedPin.issuanceId);
                  } else {
                    setRevealedPin(null);
                  }
                }}
              >
                {acknowledge.isPending ? "Recording..." : "Confirm handover"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
