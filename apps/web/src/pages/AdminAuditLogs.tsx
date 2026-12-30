import type { AuditLog, AuditLogQuery } from "@enc/contracts";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, ChevronDown, Copy, Search, X } from "lucide-react";
import { useState } from "react";
import { exportAuditLogs, fetchAuditLogs } from "../lib/api";

const actionGroups = [
  {
    label: "Users & roles",
    options: [
      { value: "user.created", label: "User created" },
      { value: "user.profile_updated", label: "Profile updated" },
      { value: "user.role_changed", label: "Role changed" },
      { value: "user.status_changed", label: "Account status changed" },
    ],
  },
  {
    label: "Authentication",
    options: [
      { value: "auth.credentials_reset", label: "Credentials reset" },
      { value: "auth.login_failed", label: "Failed sign-in" },
    ],
  },
  {
    label: "Platform",
    options: [
      { value: "audit.exported", label: "Audit log exported" },
      { value: "system.backup_triggered", label: "Backup triggered" },
    ],
  },
];
const actionOptions = actionGroups.flatMap((group) => group.options);

function toUtcIso(value: string) {
  return value ? new Date(value).toISOString() : undefined;
}

function JsonValue({ value }: { value: unknown }) {
  return (
    <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded border border-navy-200 bg-navy-50 p-3 text-xs leading-5 text-navy-800">
      {JSON.stringify(value, null, 2) ?? "No data"}
    </pre>
  );
}

export function AdminAuditLogs() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [actor, setActor] = useState("");
  const [targetId, setTargetId] = useState("");
  const [actions, setActions] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [notice, setNotice] = useState("");
  const pageSize = 25;
  const actionSummary =
    actions.length === 0
      ? "All action types"
      : actions.length === 1
        ? (actionOptions.find((option) => option.value === actions[0])?.label ?? "1 selected")
        : `${actions.length} selected`;

  const query: AuditLogQuery = {
    from: toUtcIso(from),
    to: toUtcIso(to),
    actor: actor.trim() || undefined,
    targetId: targetId.trim() || undefined,
    action: actions.length ? actions : undefined,
    page,
    pageSize,
  };
  const logs = useQuery({
    queryKey: ["admin", "audit-logs", query],
    queryFn: () => fetchAuditLogs(query),
    placeholderData: keepPreviousData,
  });
  const exportMutation = useMutation({
    mutationFn: () => exportAuditLogs({ ...query, page: 1, pageSize: 100 }),
    onSuccess: ({ csv }) => {
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "filtered-audit-logs.csv";
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("Filtered audit log exported. The export event was recorded.");
    },
  });
  const total = logs.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const filtersActive = Boolean(from || to || actor || targetId || actions.length);

  function clearFilters() {
    setFrom("");
    setTo("");
    setActor("");
    setTargetId("");
    setActions([]);
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="page-title">Audit logs</h2>
          <p className="page-lede mt-2">
            Immutable, read-only record of administrative and security events.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportMutation.mutate()}
          disabled={exportMutation.isPending}
          className="btn btn-secondary disabled:opacity-50"
        >
          <ArrowDownToLine aria-hidden="true" className="size-4" />{" "}
          {exportMutation.isPending ? "Exporting…" : "Export Filtered CSV"}
        </button>
      </header>

      {notice ? (
        <p role="status" className="notice notice-success">
          {notice}
        </p>
      ) : null}
      {exportMutation.isError ? (
        <div role="alert" className="notice notice-danger">
          {exportMutation.error instanceof Error ? exportMutation.error.message : "Export failed."}{" "}
          <button
            type="button"
            onClick={() => exportMutation.mutate()}
            className="ml-2 font-semibold underline"
          >
            Retry
          </button>
        </div>
      ) : null}

      <section className="panel-surface overflow-hidden">
        <div className="grid gap-3 border-b border-navy-200 p-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="field-label">
            From (GMT)
            <input
              type="datetime-local"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
              className="field-control mt-1 w-full"
            />
          </label>
          <label className="field-label">
            To (GMT)
            <input
              type="datetime-local"
              value={to}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
              className="field-control mt-1 w-full"
            />
          </label>
          <label className="field-label">
            Actor search
            <div className="relative mt-1">
              <Search
                aria-hidden="true"
                className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-navy-500"
              />
              <input
                value={actor}
                onChange={(event) => {
                  setActor(event.target.value);
                  setPage(1);
                }}
                className="field-control w-full pl-8"
                placeholder="Name or email"
              />
            </div>
          </label>
          <div className="field-label">
            <span>Action Type</span>
            <details className="group relative mt-1">
              <summary className="field-control flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-left font-normal text-navy-800">
                <span className="truncate">{actionSummary}</span>
                <ChevronDown
                  aria-hidden="true"
                  className="size-4 shrink-0 text-navy-500 transition-transform group-open:rotate-180"
                />
              </summary>
              <div className="absolute left-0 z-30 mt-1 max-h-80 w-72 max-w-[calc(100vw-2rem)] overflow-y-auto border border-navy-300 bg-white text-navy-800">
                <div className="sticky top-0 flex items-center justify-between border-b border-navy-200 bg-white px-3 py-2">
                  <span className="text-xs font-medium text-navy-500">
                    {actions.length ? `${actions.length} selected` : "Choose event types"}
                  </span>
                  <button
                    type="button"
                    disabled={actions.length === 0}
                    onClick={() => {
                      setActions([]);
                      setPage(1);
                    }}
                    className="text-xs font-semibold text-navy-900 underline disabled:text-navy-500 disabled:no-underline"
                  >
                    Clear
                  </button>
                </div>
                {actionGroups.map((group) => (
                  <fieldset
                    key={group.label}
                    className="border-b border-navy-100 px-3 py-2 last:border-b-0"
                  >
                    <legend className="pb-1 text-xs font-semibold text-navy-500">
                      {group.label}
                    </legend>
                    <div className="space-y-1">
                      {group.options.map((option) => (
                        <label
                          key={option.value}
                          className="flex cursor-pointer items-center gap-2 py-1 text-sm font-normal text-navy-700"
                        >
                          <input
                            type="checkbox"
                            checked={actions.includes(option.value)}
                            onChange={(event) => {
                              setActions((current) =>
                                event.target.checked
                                  ? [...current, option.value]
                                  : current.filter((action) => action !== option.value),
                              );
                              setPage(1);
                            }}
                            className="size-4 accent-navy-900"
                          />
                          {option.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            </details>
          </div>
          <label className="field-label">
            Target Entity ID
            <input
              value={targetId}
              onChange={(event) => {
                setTargetId(event.target.value);
                setPage(1);
              }}
              className="field-control mt-1 w-full"
              placeholder="Target ID"
            />
          </label>
          {filtersActive ? (
            <button
              type="button"
              onClick={clearFilters}
              className="btn btn-quiet min-h-11 justify-start px-0 text-left sm:col-span-2 xl:col-span-5"
            >
              Clear Filters
            </button>
          ) : null}
        </div>

        {logs.isError ? (
          <div role="alert" className="px-4 py-12 text-center text-sm text-red-700">
            <p>{logs.error instanceof Error ? logs.error.message : "Could not load audit logs."}</p>
            <button
              type="button"
              onClick={() => void logs.refetch()}
              className="mt-3 font-semibold underline"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table table-sticky-first">
                <thead className="bg-navy-50 text-xs font-semibold text-navy-600">
                  <tr>
                    <th className="px-4 py-3">Timestamp (GMT)</th>
                    <th className="px-4 py-3">Actor (Rank, Name &amp; Role)</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target Type &amp; ID</th>
                    <th className="px-4 py-3">Summary</th>
                    <th className="px-4 py-3">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {logs.data?.items.map((item) => (
                    <tr key={item.id} className="hover:bg-navy-50">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums">
                        {new Date(item.timestamp).toISOString().replace("T", " ").slice(0, 19)}
                      </td>
                      <td className="min-w-48 px-4 py-3">
                        <p>
                          {[item.actor.rank, item.actor.displayName].filter(Boolean).join(" ") ||
                            "System"}
                        </p>
                        <p className="text-xs text-navy-500">
                          {item.actor.role ?? item.actor.email ?? "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex rounded-sm border border-navy-300 bg-navy-50 px-2 py-1 text-xs">
                          {item.action}
                        </span>
                      </td>
                      <td className="min-w-40 px-4 py-3">
                        <span>{item.targetType}</span>
                        <span className="block break-all font-mono text-xs tabular-nums text-navy-500">
                          {item.targetId}
                        </span>
                      </td>
                      <td className="min-w-48 px-4 py-3 text-navy-700">{item.summary}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelected(item)}
                          className="btn btn-secondary min-h-9 px-3 py-1.5 text-xs"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {logs.isPending ? (
                <div role="status" aria-label="Loading audit logs" className="space-y-2 p-4">
                  {[0, 1, 2].map((row) => (
                    <div key={row} className="h-10 skeleton bg-navy-100" />
                  ))}
                </div>
              ) : null}
              {logs.data?.items.length === 0 ? (
                <div className="px-4 py-12 text-center text-sm text-navy-600">
                  No audit entries match the selected filters.
                  {filtersActive ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="ml-2 font-semibold text-navy-900 underline"
                    >
                      Clear filters
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div className="flex items-center justify-between border-t border-navy-200 px-4 py-3 text-xs text-navy-600">
              <span className="tabular-nums">
                Page {page} of {totalPages}, {total} events
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || logs.isFetching}
                  onClick={() => setPage((value) => value - 1)}
                  className="btn btn-secondary min-h-9 px-3 disabled:opacity-50"
                >
                  <ChevronLeftIcon />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || logs.isFetching}
                  onClick={() => setPage((value) => value + 1)}
                  className="btn btn-secondary min-h-9 px-3 disabled:opacity-50"
                >
                  Next
                  <ChevronRightIcon />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {selected ? <AuditDrawer event={selected} onClose={() => setSelected(null)} /> : null}
    </div>
  );
}

function ChevronLeftIcon() {
  return <span aria-hidden="true">‹</span>;
}
function ChevronRightIcon() {
  return <span aria-hidden="true">›</span>;
}

function AuditDrawer({ event, onClose }: { event: AuditLog; onClose: () => void }) {
  const [copyState, setCopyState] = useState("");
  const json = JSON.stringify(
    { beforeState: event.beforeState, afterState: event.afterState },
    null,
    2,
  );
  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close details"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/40"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Audit event details"
        className="relative ml-auto flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-navy-300 bg-white"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-navy-200 bg-white px-5 py-4">
          <div>
            <h3 className="font-semibold text-navy-900">Audit event details</h3>
            <p className="font-mono text-xs tabular-nums text-navy-500">{event.id}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="grid size-9 place-items-center rounded-sm border border-navy-300"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div className="space-y-5 p-5">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Detail label="IP Address" value={event.ipAddress} />
            <Detail label="Actor" value={event.actor.displayName ?? event.actor.email} />
            <Detail label="Role" value={event.actor.role} />
            <Detail
              label="Timestamp (GMT)"
              value={new Date(event.timestamp).toISOString()}
              tabular
            />
            <Detail label="User Agent" value={event.userAgent} />
            <Detail label="Reason" value={event.reason} />
          </dl>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-sm font-semibold">Before State vs. After State</h4>
              <button
                type="button"
                onClick={() => {
                  if (!navigator.clipboard?.writeText) {
                    setCopyState("Clipboard access is unavailable.");
                    return;
                  }
                  void navigator.clipboard.writeText(json).then(
                    () => setCopyState("JSON copied."),
                    () => setCopyState("Clipboard access failed."),
                  );
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-navy-900 underline"
              >
                <Copy aria-hidden="true" className="size-3.5" />
                Copy JSON
              </button>
            </div>
            {copyState ? (
              <p role="status" className="mb-2 text-xs text-navy-600">
                {copyState}
              </p>
            ) : null}
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-semibold text-navy-600">Before State</p>
                <JsonValue value={event.beforeState} />
              </div>
              <div>
                <p className="mb-1 text-xs font-semibold text-navy-600">After State</p>
                <JsonValue value={event.afterState} />
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

function Detail({
  label,
  value,
  tabular = false,
}: {
  label: string;
  value: string | null;
  tabular?: boolean;
}) {
  return (
    <div className="min-w-0 border border-navy-200 p-3">
      <dt className="text-xs font-semibold text-navy-500">{label}</dt>
      <dd
        className={`mt-1 break-words text-sm text-navy-800 ${tabular ? "font-mono tabular-nums" : ""}`}
      >
        {value ?? "—"}
      </dd>
    </div>
  );
}
