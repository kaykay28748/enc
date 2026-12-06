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
  if (status === "UNAVAILABLE") return "bg-slate-400";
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
      <header className="flex flex-col justify-between gap-6 border-b-[3px] border-[#0F2744] pb-6 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-3 text-[11px] font-semibold tracking-[0.16em] text-slate-500 uppercase">
            <span className="border-l-[3px] border-gold-500 pl-2">Operations desk</span>
            <span aria-hidden="true" className="text-slate-300">/</span>
            <span>System oversight</span>
          </div>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-navy-950 sm:text-4xl">
            System Administration
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            A live operational picture of access, security, and platform readiness.
          </p>
        </div>
        <div className="flex flex-col items-start gap-4 sm:items-end">
          <p className="font-mono text-sm tabular-nums text-slate-600">
            {utcNow.toISOString().slice(11, 16)} <span className="font-sans text-xs tracking-wider">GMT</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {permissions.includes("user:create") ? <Link
              to="/admin/users?action=create"
              className="inline-flex min-h-11 items-center gap-2 bg-[#0F2744] px-4 py-2 text-sm font-semibold text-white hover:bg-[#18385e]"
            >
              <Plus aria-hidden="true" className="size-4" /> Create User
            </Link> : null}
            {permissions.includes("user:create") ? <Link
              to="/admin/users?action=import"
              className="inline-flex min-h-11 items-center border-b border-slate-400 px-3 py-2 text-sm font-semibold text-[#0F2744] hover:border-[#0F2744]"
            >
              Import CSV
            </Link> : null}
            {permissions.includes("audit:read") ? <button
              type="button"
              onClick={() => exportLogs.mutate()}
              disabled={exportLogs.isPending}
              className="inline-flex min-h-11 items-center gap-2 border-b border-slate-400 px-3 py-2 text-sm font-semibold text-[#0F2744] hover:border-[#0F2744] disabled:opacity-60"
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
        <p role="status" className="border-l-4 border-emerald-600 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900">
          {notice}
        </p>
      ) : null}
      {exportLogs.isError || backup.isError ? (
        <div role="alert" className="flex items-center justify-between border-l-4 border-red-600 bg-red-50/70 px-4 py-3 text-sm text-red-800">
          <span>{(exportLogs.error ?? backup.error) instanceof Error ? (exportLogs.error ?? backup.error)?.message : "The action failed."}</span>
          <button type="button" className="font-semibold underline" onClick={() => {
            if (backup.isError) backup.mutate();
            else exportLogs.mutate();
          }}>
            Retry
          </button>
        </div>
      ) : null}

      {summary.isError ? (
        <div role="alert" className="border-l-4 border-red-600 bg-red-50/70 p-5 text-sm text-red-800">
          <p>{summary.error instanceof Error ? summary.error.message : "Could not load system summary."}</p>
          <button type="button" onClick={() => void summary.refetch()} className="mt-2 font-semibold underline">
            Retry
          </button>
        </div>
      ) : summary.isPending ? (
        <div className="grid grid-cols-2 gap-x-6 xl:grid-cols-4" aria-label="Loading system metrics">
          {[0, 1, 2, 3].map((item) => <div key={item} className="h-28 animate-pulse border-t border-slate-200 bg-slate-100/70" />)}
        </div>
      ) : data ? (
        <>
          <section aria-label="System KPIs" className="grid grid-cols-2 gap-x-5 border-b border-slate-300 sm:gap-x-8 xl:grid-cols-4">
            <KpiMetric label="Active users" value={data.activeUsers.total} detail={`${data.activeUsers.candidates} candidates · ${data.activeUsers.staff} staff`} />
            {permissions.includes("user:read") ? <Link to="/admin/users?status=SUSPENDED" className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2744]">
              <KpiMetric label="Suspended / locked" value={data.suspendedOrLocked} alert={data.suspendedOrLocked > 0} detail="Review affected accounts" />
            </Link> : <KpiMetric label="Suspended / locked" value={data.suspendedOrLocked} alert={data.suspendedOrLocked > 0} detail="Accounts requiring attention" />}
            <Link to="/admin/system-health" className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2744]">
              <KpiMetric label="Failed jobs · 24h" value={data.failedJobs24h ?? "—"} alert={data.failedJobs24h !== null && data.failedJobs24h > 0} detail={data.failedJobs24h === null ? "Queue metrics unavailable" : "View system health"} />
            </Link>
            <KpiMetric label="Last backup" value={relativeTime(lastBackup?.createdAt ?? null)} alert={!backupIsHealthy} detail={backupIsHealthy ? "Healthy" : "Overdue"} />
          </section>

          <div className="grid gap-10 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.8fr)]">
            <section className="min-w-0">
              <div className="mb-4 flex items-end justify-between gap-4 border-b border-slate-300 pb-3">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-slate-500 uppercase">01 / Security</p>
                  <h3 className="mt-1 text-lg font-semibold text-[#0F2744]">Recent activity</h3>
                </div>
                {permissions.includes("audit:read") ? <Link to="/admin/audit-logs" className="text-sm font-semibold text-[#0F2744] hover:underline">
                  View all <span aria-hidden="true">→</span>
                </Link> : null}
              </div>
              {permissions.includes("audit:read") && data.recentEvents.length ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="border-b border-slate-300 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                      <tr><th className="py-2 pr-4">Time · GMT</th><th className="px-3 py-2">Actor</th><th className="px-3 py-2">Event</th><th className="py-2 pl-3">Target</th></tr>
                    </thead>
                    <tbody>
                      {data.recentEvents.map((event) => (
                        <tr key={event.id} className="border-b border-slate-100 last:border-slate-300">
                          <td className="whitespace-nowrap py-3 pr-4 font-mono text-xs tabular-nums text-slate-600">{new Date(event.timestamp).toISOString().replace("T", " ").slice(0, 19)}</td>
                          <td className="px-3 py-3 text-slate-800">{event.actor.displayName ?? "System"}</td>
                          <td className="px-3 py-3 text-xs font-medium text-[#0F2744]">{event.action}</td>
                          <td className="whitespace-nowrap py-3 pl-3 font-mono text-xs tabular-nums text-slate-600">{event.targetType} · {event.targetId.slice(0, 8)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-8 text-sm text-slate-600">{permissions.includes("audit:read") ? "No recent security events." : "Audit event summaries are restricted to users with audit access."}</p>
              )}
            </section>

            <section className="border-t border-slate-300 pt-7 xl:border-t-0 xl:border-l xl:pl-8 xl:pt-0">
              <div className="mb-4 border-b border-slate-300 pb-3">
                <p className="text-[10px] font-semibold tracking-[0.16em] text-slate-500 uppercase">02 / Infrastructure</p>
                <h3 className="mt-1 text-lg font-semibold text-[#0F2744]">Service status</h3>
              </div>
              <div className="divide-y divide-slate-200 border-y border-slate-200">
                {data.services.map((service) => (
                  <div key={service.name} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">{service.name}</p>
                      <p className="text-xs text-slate-500">{service.detail ?? (service.latencyMs === null ? "" : `${service.latencyMs} ms`)}</p>
                    </div>
                    <span className="flex shrink-0 items-center gap-2 text-xs font-semibold text-slate-700">
                      <span aria-hidden="true" className={`size-2 rounded-full ${statusDot(service.status)}`} />
                      {service.status}
                      {service.latencyMs === null ? "" : ` · ${service.latencyMs} ms`}
                    </span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={backup.isPending}
                onClick={() => backup.mutate()}
                className="mt-5 inline-flex min-h-11 items-center gap-2 bg-[#0F2744] px-4 py-2 text-sm font-semibold text-white hover:bg-[#18385e] disabled:opacity-60"
              >
                {backup.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Database aria-hidden="true" className="size-4" />}
                {backup.isPending ? "Running backup…" : "Run backup"}
              </button>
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
  const content = (
    <>
      <p className="text-[10px] font-semibold tracking-[0.12em] text-slate-500 uppercase">{label}</p>
      <p className={`mt-3 text-3xl font-semibold tracking-tight tabular-nums ${alert ? "text-red-700" : "text-[#0F2744]"}`}>{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </>
  );
  const className = "block min-h-28 border-t border-slate-300 py-4 xl:border-l xl:border-slate-200 xl:px-5 xl:first:border-l-0 xl:first:pl-0 xl:last:pr-0";

  return <div className={className}>{content}</div>;
}
