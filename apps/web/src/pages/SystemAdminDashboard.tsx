import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, Database, LoaderCircle, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import { exportAuditLogs, fetchSystemSummary, triggerSystemBackup } from "../lib/api";

function relativeTime(value: string | null) {
  if (!value) return "No backup recorded";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
}

function statusDot(status: string) {
  if (status === "ONLINE") return "bg-emerald-600";
  if (status === "DEGRADED") return "bg-amber-500";
  if (status === "UNAVAILABLE") return "bg-navy-400";
  return "bg-red-600";
}

export function SystemAdminDashboard() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const permissions = user?.permissions ?? [];
  const [utcNow, setUtcNow] = useState(() => new Date());
  const [notice, setNotice] = useState("");
  const summary = useQuery({
    queryKey: ["admin", "system-summary"],
    queryFn: fetchSystemSummary,
    refetchInterval: 30_000,
  });
  const backup = useMutation({
    mutationFn: triggerSystemBackup,
    onSuccess: async () => {
      setNotice("Database backup completed.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "system-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "system-health"] }),
      ]);
    },
  });
  const exportLogs = useMutation({
    mutationFn: () => exportAuditLogs({ page: 1, pageSize: 100 }),
    onSuccess: ({ csv }) => {
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "audit-logs.csv";
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("Audit log export downloaded and recorded.");
    },
  });

  useEffect(() => {
    const timer = window.setInterval(() => setUtcNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const data = summary.data;
  const lastBackup = data?.lastBackup;
  const backupIsHealthy = Boolean(
    lastBackup &&
      lastBackup.status === "SUCCEEDED" &&
      Date.now() - new Date(lastBackup.createdAt).getTime() < 24 * 60 * 60 * 1000,
  );

  return (
    <div className="space-y-9">
      <header className="flex flex-col justify-between gap-6 border-b border-navy-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h2 className="page-title">System administration</h2>
          <p className="page-lede mt-2">
            Platform status, security activity, and administrative actions.
          </p>
        </div>
        <div className="flex flex-col items-start gap-4 sm:items-end">
          <p className="font-mono text-sm tabular-nums text-navy-600">
            {utcNow.toISOString().slice(11, 16)} <span className="font-sans text-xs">GMT</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {permissions.includes("user:create") ? <Link
              to="/admin/users?action=create"
              className="inline-flex min-h-11 items-center gap-2 bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800"
            >
              <Plus aria-hidden="true" className="size-4" /> Create User
            </Link> : null}
            {permissions.includes("user:create") ? <Link
              to="/admin/users?action=import"
              className="inline-flex min-h-11 items-center border-b border-navy-400 px-3 py-2 text-sm font-semibold text-navy-900 hover:border-navy-900"
            >
              Import CSV
            </Link> : null}
            {permissions.includes("audit:read") ? <button
              type="button"
              onClick={() => exportLogs.mutate()}
              disabled={exportLogs.isPending}
              className="inline-flex min-h-11 items-center gap-2 border-b border-navy-400 px-3 py-2 text-sm font-semibold text-navy-900 hover:border-navy-900 disabled:opacity-60"
            >
              {exportLogs.isPending ? (
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <ArrowDownToLine aria-hidden="true" className="size-4" />
              )}
              Export Audit Logs
            </button> : null}
          </div>
        </div>
      </header>

      {notice ? (
        <p role="status" className="notice notice-success">
          {notice}
        </p>
      ) : null}
      {exportLogs.isError || backup.isError ? (
        <div
          role="alert"
          className="notice notice-danger flex items-center justify-between gap-4"
        >
          <span>
            {(exportLogs.error ?? backup.error) instanceof Error
              ? (exportLogs.error ?? backup.error)?.message
              : "The action failed."}
          </span>
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              if (backup.isError) backup.mutate();
              else exportLogs.mutate();
            }}
          >
            Retry
          </button>
        </div>
      ) : null}

      {summary.isError ? (
        <div role="alert" className="notice notice-danger p-5">
          <p>
            {summary.error instanceof Error
              ? summary.error.message
              : "Could not load system summary."}
          </p>
          <button
            type="button"
            onClick={() => void summary.refetch()}
            className="mt-2 font-semibold underline"
          >
            Retry
          </button>
        </div>
      ) : summary.isPending ? (
        <div
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          role="status" aria-label="Loading system metrics"
        >
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="skeleton h-32" />
          ))}
        </div>
      ) : data ? (
        <>
          <section
            aria-label="System KPIs"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <KpiMetric
              label="Active users"
              value={data.activeUsers.total}
              detail={`${data.activeUsers.candidates} candidates, ${data.activeUsers.staff} staff`}
            />
            {permissions.includes("user:read") ? (
              <Link to="/admin/users?status=SUSPENDED" className="block rounded-sm">
                <KpiMetric
                  label="Suspended or locked"
                  value={data.suspendedOrLocked}
                  alert={data.suspendedOrLocked > 0}
                  detail="Review affected accounts"
                />
              </Link>
            ) : (
              <KpiMetric
                label="Suspended or locked"
                value={data.suspendedOrLocked}
                alert={data.suspendedOrLocked > 0}
                detail="Accounts requiring attention"
              />
            )}
            <Link to="/admin/system-health" className="block rounded-sm">
              <KpiMetric
                label="Failed jobs, 24h"
                value={data.failedJobs24h ?? "—"}
                alert={data.failedJobs24h !== null && data.failedJobs24h > 0}
                detail={
                  data.failedJobs24h === null
                    ? "Queue metrics unavailable"
                    : "View system health"
                }
              />
            </Link>
            <KpiMetric
              label="Last backup"
              value={relativeTime(lastBackup?.createdAt ?? null)}
              alert={!backupIsHealthy}
              detail={backupIsHealthy ? "Healthy" : "Overdue"}
            />
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.8fr)]">
            <section className="panel-surface overflow-hidden">
              <header className="flex flex-wrap items-end justify-between gap-4 px-5 py-4">
                <div>
                  <h3 className="panel-title">Recent activity</h3>
                  <p className="meta-text mt-1">Latest audited administrative events.</p>
                </div>
                {permissions.includes("audit:read") ? (
                  <Link
                    to="/admin/audit-logs"
                    className="text-sm font-semibold text-navy-800 hover:text-navy-950 hover:underline"
                  >
                    View all
                  </Link>
                ) : null}
              </header>
              {permissions.includes("audit:read") && data.recentEvents.length ? (
                <div className="overflow-x-auto">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Time, GMT</th>
                        <th>Actor</th>
                        <th>Event</th>
                        <th>Target</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentEvents.map((event) => (
                        <tr key={event.id}>
                          <td className="font-mono text-xs whitespace-nowrap tabular-nums">
                            {new Date(event.timestamp)
                              .toISOString()
                              .replace("T", " ")
                              .slice(0, 19)}
                          </td>
                          <td>{event.actor.displayName ?? "System"}</td>
                          <td className="text-xs font-medium text-navy-900">{event.action}</td>
                          <td className="font-mono text-xs whitespace-nowrap tabular-nums">
                            {event.targetType}, {event.targetId.slice(0, 8)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="px-5 py-8 text-sm text-navy-600">
                  {permissions.includes("audit:read")
                    ? "No recent security events."
                    : "Audit event summaries are restricted to users with audit access."}
                </p>
              )}
            </section>

            <section className="panel-surface h-fit overflow-hidden">
              <header className="px-5 py-4">
                <h3 className="panel-title">Service status</h3>
                <p className="meta-text mt-1">Live checks from the platform status endpoint.</p>
              </header>
              <div className="divide-y divide-navy-100 px-5">
                {data.services.map((service) => (
                  <div
                    key={service.name}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-navy-800">{service.name}</p>
                      <p className="text-xs text-navy-500">
                        {service.detail ??
                          (service.latencyMs === null ? "" : `${service.latencyMs} ms`)}
                      </p>
                    </div>
                    <span className="flex shrink-0 items-center gap-2 text-xs font-semibold text-navy-700">
                      <span
                        aria-hidden="true"
                        className={`size-2 rounded-full ${statusDot(service.status)}`}
                      />
                      {service.status}
                    </span>
                  </div>
                ))}
              </div>
              <div className="px-5 py-4">
                <button
                  type="button"
                  disabled={backup.isPending}
                  onClick={() => backup.mutate()}
                  className="btn btn-primary disabled:opacity-60"
                >
                  {backup.isPending ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <Database aria-hidden="true" className="size-4" />
                  )}
                  {backup.isPending ? "Running backup…" : "Run backup"}
                </button>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

function KpiMetric({
  label,
  value,
  detail,
  alert = false,
}: {
  label: string;
  value: string | number;
  detail: string;
  alert?: boolean;
}) {
  return (
    <div className="panel-surface h-full min-h-32 p-5">
      <p className="text-sm text-navy-600">{label}</p>
      <p
        className={`mt-3 text-3xl font-semibold tracking-tight tabular-nums ${
          alert ? "text-red-700" : "text-navy-950"
        }`}
      >
        {value}
      </p>
      <p className="mt-1 text-xs text-navy-500">{detail}</p>
    </div>
  );
}
