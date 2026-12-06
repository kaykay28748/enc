import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, ArrowDownToLine, Database, LoaderCircle, Plus, ShieldCheck, Users } from "lucide-react";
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

function statusColor(status: string) {
  if (status === "ONLINE") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (status === "DEGRADED") return "border-amber-200 bg-amber-50 text-amber-900";
  return "border-red-200 bg-red-50 text-red-800";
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
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-semibold tracking-tight text-navy-950">
              System Administration
            </h2>
            <span className="rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs tabular-nums text-slate-700">
              {utcNow.toISOString().slice(11, 16)} GMT
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Platform access, security events, and infrastructure readiness.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {permissions.includes("user:create") ? <Link
            to="/admin/users?action=create"
            className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[#0F2744] px-4 py-2 text-sm font-semibold text-white hover:bg-[#18385e]"
          >
            <Plus aria-hidden="true" className="size-4" /> Create User
          </Link> : null}
          {permissions.includes("user:create") ? <Link
            to="/admin/users?action=import"
            className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0F2744] hover:bg-slate-50"
          >
            Import CSV
          </Link> : null}
          {permissions.includes("audit:read") ? <button
            type="button"
            onClick={() => exportLogs.mutate()}
            disabled={exportLogs.isPending}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0F2744] hover:bg-slate-50 disabled:opacity-60"
          >
            {exportLogs.isPending ? (
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <ArrowDownToLine aria-hidden="true" className="size-4" />
            )}
            Export Audit Logs
          </button> : null}
        </div>
      </header>

      {notice ? (
        <p role="status" className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {notice}
        </p>
      ) : null}
      {exportLogs.isError || backup.isError ? (
        <div role="alert" className="flex items-center justify-between border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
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
        <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <p>{summary.error instanceof Error ? summary.error.message : "Could not load system summary."}</p>
          <button type="button" onClick={() => void summary.refetch()} className="mt-2 font-semibold underline">
            Retry
          </button>
        </div>
      ) : summary.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading system metrics">
          {[0, 1, 2, 3].map((item) => <div key={item} className="h-32 animate-pulse border border-slate-200 bg-white" />)}
        </div>
      ) : data ? (
        <>
          <section aria-label="System KPIs" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard icon={<Users className="size-5" />} label="Active Users" value={data.activeUsers.total} detail={`${data.activeUsers.candidates} Candidates / ${data.activeUsers.staff} Staff`} />
            {permissions.includes("user:read") ? <Link to="/admin/users?status=SUSPENDED" className="block">
              <KpiCard icon={<AlertTriangle className="size-5" />} label="Suspended / Locked" value={data.suspendedOrLocked} alert={data.suspendedOrLocked > 0} detail="Open affected accounts" />
            </Link> : <KpiCard icon={<AlertTriangle className="size-5" />} label="Suspended / Locked" value={data.suspendedOrLocked} alert={data.suspendedOrLocked > 0} detail="Accounts requiring attention" />}
            <Link to="/admin/system-health" className="block">
              <KpiCard icon={<Activity className="size-5" />} label="Failed Sync / Jobs (24h)" value={data.failedJobs24h ?? "Unavailable"} alert={data.failedJobs24h !== null && data.failedJobs24h > 0} detail={data.failedJobs24h === null ? "Queue metrics unavailable" : "View system health"} />
            </Link>
            <KpiCard icon={<Database className="size-5" />} label="Last Backup" value={relativeTime(lastBackup?.createdAt ?? null)} alert={!backupIsHealthy} detail={backupIsHealthy ? "Healthy" : "Overdue"} />
          </section>

          <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
            <section className="border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck aria-hidden="true" className="size-4 text-slate-600" />
                  <h3 className="font-semibold text-[#0F2744]">Recent Security &amp; Role Activity</h3>
                </div>
                {permissions.includes("audit:read") ? <Link to="/admin/audit-logs" className="text-sm font-semibold text-[#0F2744] hover:underline">
                  View All →
                </Link> : null}
              </div>
              {permissions.includes("audit:read") && data.recentEvents.length ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                      <tr><th className="px-4 py-3">Timestamp (GMT)</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Event</th><th className="px-4 py-3">Target</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.recentEvents.map((event) => (
                        <tr key={event.id}>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-slate-600">{new Date(event.timestamp).toISOString().replace("T", " ").slice(0, 19)}</td>
                          <td className="px-4 py-3">{event.actor.displayName ?? "System"}</td>
                          <td className="px-4 py-3"><span className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-xs">{event.action}</span></td>
                          <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">{event.targetType} · {event.targetId.slice(0, 8)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="px-5 py-10 text-center text-sm text-slate-600">{permissions.includes("audit:read") ? "No recent security events." : "Audit event summaries are restricted to users with audit access."}</div>
              )}
            </section>

            <section className="border border-slate-200 bg-white">
              <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
                <Activity aria-hidden="true" className="size-4 text-slate-600" />
                <h3 className="font-semibold text-[#0F2744]">Infrastructure &amp; Sync Status</h3>
              </div>
              <div className="space-y-3 p-5">
                {data.services.map((service) => (
                  <div key={service.name} className="flex items-center justify-between gap-3 border border-slate-200 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">{service.name}</p>
                      <p className="text-xs text-slate-500">{service.detail ?? (service.latencyMs === null ? "" : `${service.latencyMs} ms`)}</p>
                    </div>
                    <span className={`shrink-0 rounded border px-2 py-1 text-xs font-semibold ${statusColor(service.status)}`}>
                      {service.status}
                      {service.latencyMs === null ? "" : ` · ${service.latencyMs} ms`}
                    </span>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={backup.isPending}
                  onClick={() => backup.mutate()}
                  className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#0F2744] px-4 py-2 text-sm font-semibold text-white hover:bg-[#18385e] disabled:opacity-60"
                >
                  {backup.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Database aria-hidden="true" className="size-4" />}
                  {backup.isPending ? "Running backup…" : "Run Backup Now"}
                </button>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  detail,
  alert = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  detail: string;
  alert?: boolean;
}) {
  return (
    <div className="h-full border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between text-slate-500">
        <p className="text-sm font-medium">{label}</p>
        {icon}
      </div>
      <p className={`mt-4 text-3xl font-semibold tabular-nums ${alert ? "text-red-700" : "text-[#0F2744]"}`}>{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  );
}
