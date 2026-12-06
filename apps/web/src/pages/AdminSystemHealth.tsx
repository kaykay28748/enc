import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Database, HardDrive, LoaderCircle, RefreshCw, Server } from "lucide-react";
import { useState } from "react";
import { useCurrentUser } from "../auth/auth-hooks";
import { fetchSystemHealth, triggerSystemBackup } from "../lib/api";

const serviceIcons: Record<string, typeof Database> = {
  PostgreSQL: Database,
  Redis: Server,
  "File Storage": HardDrive,
};

function badgeColor(status: string) {
  if (status === "ONLINE" || status === "SUCCEEDED") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (status === "DEGRADED" || status === "RUNNING") return "border-amber-200 bg-amber-50 text-amber-900";
  return "border-red-200 bg-red-50 text-red-800";
}

function bytes(value: number | null) {
  if (value === null) return "—";
  if (value < 1024) return `${value} B`;
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 ** 2).toFixed(1)} MB`;
}

function uptime(value: number | null) {
  if (value === null) return "Unavailable";
  const days = Math.floor(value / 86_400);
  const hours = Math.floor((value % 86_400) / 3_600);
  const minutes = Math.floor((value % 3_600) / 60);
  return days ? `${days}d ${hours}h` : hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function AdminSystemHealth() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const canTriggerBackup = user?.permissions.includes("system:backup_trigger") ?? false;
  const [notice, setNotice] = useState("");
  const health = useQuery({
    queryKey: ["admin", "system-health"],
    queryFn: fetchSystemHealth,
    refetchInterval: 30_000,
  });
  const backup = useMutation({
    mutationFn: triggerSystemBackup,
    onSuccess: async () => {
      setNotice("Manual database backup completed.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "system-health"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "system-summary"] }),
      ]);
    },
  });

  const data = health.data;
  const serviceCards = data?.services.filter((service) => serviceIcons[service.name]) ?? [];
  const offlineSync = data?.services.find((service) => service.name === "Offline Sync Queue");

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#0F2744]">System Health</h2>
          <p className="mt-1 text-sm text-slate-600">Infrastructure diagnostics, background jobs, and backup history.</p>
        </div>
        {canTriggerBackup ? <button type="button" onClick={() => backup.mutate()} disabled={backup.isPending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#0F2744] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {backup.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Database aria-hidden="true" className="size-4" />}
          {backup.isPending ? "Creating backup…" : "Trigger Manual Backup"}
        </button> : null}
      </header>
      {notice ? <p role="status" className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p> : null}
      {backup.isError ? <div role="alert" className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{backup.error instanceof Error ? backup.error.message : "Backup failed."} <button type="button" onClick={() => backup.mutate()} className="ml-2 font-semibold underline">Retry</button></div> : null}

      {health.isError ? (
        <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <p>{health.error instanceof Error ? health.error.message : "Could not load system health."}</p>
          <button type="button" onClick={() => void health.refetch()} className="mt-2 font-semibold underline">Retry</button>
        </div>
      ) : health.isPending ? (
        <div aria-label="Loading service health" className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((item) => <div key={item} className="h-36 animate-pulse border border-slate-200 bg-white" />)}</div>
      ) : data ? (
        <>
          <section aria-label="Service health cards" className="grid gap-4 md:grid-cols-3">
            {serviceCards.map((service) => {
              const Icon = serviceIcons[service.name] ?? Server;
              return (
                <article key={service.name} className="border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between">
                    <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Infrastructure</p><h3 className="mt-1 text-lg font-semibold text-[#0F2744]">{service.name}</h3></div>
                    <Icon aria-hidden="true" className="size-5 text-slate-500" />
                  </div>
                  <span className={`mt-4 inline-flex rounded border px-2.5 py-1 text-xs font-semibold ${badgeColor(service.status)}`}>{service.status}</span>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div><p className="text-xs text-slate-500">Ping latency</p><p className="mt-1 font-mono tabular-nums">{service.latencyMs === null ? "—" : `${service.latencyMs} ms`}</p></div>
                    <div><p className="text-xs text-slate-500">Uptime</p><p className="mt-1 font-mono text-xs tabular-nums">{uptime(service.uptimeSeconds)}</p></div>
                  </div>
                </article>
              );
            })}
          </section>

          <section className="border border-slate-200 bg-white">
            <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div><h3 className="font-semibold text-[#0F2744]">Offline Sync Queue</h3><p className="mt-1 text-xs text-slate-500">Packet contents and candidate answers are never exposed here.</p></div>
              <span className={`rounded border px-2 py-1 text-xs font-semibold ${badgeColor(offlineSync?.status ?? "UNAVAILABLE")}`}>{offlineSync?.status ?? "UNAVAILABLE"}</span>
            </header>
            {offlineSync?.status === "UNAVAILABLE" ? (
              <div className="px-5 py-10 text-center text-sm text-slate-600">
                <p>Offline sync queue is not configured in this deployment.</p>
                {offlineSync.detail ? <p className="mt-1 text-xs">{offlineSync.detail}</p> : null}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600"><tr><th className="px-4 py-3">Packet ID</th><th className="px-4 py-3">Candidate Service No.</th><th className="px-4 py-3">Sync Type</th><th className="px-4 py-3">Error Message</th><th className="px-4 py-3">Retry Count</th><th className="px-4 py-3">Timestamp (GMT)</th><th className="px-4 py-3">Action</th></tr></thead>
                  <tbody><tr><td colSpan={7} className="px-4 py-10 text-center text-slate-600">No queued or failed packets.</td></tr></tbody>
                </table>
              </div>
            )}
          </section>

          <section className="border border-slate-200 bg-white">
            <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div><h3 className="font-semibold text-[#0F2744]">Backup History</h3><p className="mt-1 text-xs text-slate-500">Database snapshots created by authorized administrators.</p></div>
              <button type="button" onClick={() => void health.refetch()} className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F2744]"><RefreshCw aria-hidden="true" className="size-3.5" />Refresh</button>
            </header>
            {data.backupHistory.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600"><tr><th className="px-4 py-3">Backup ID</th><th className="px-4 py-3">Triggered By</th><th className="px-4 py-3">Size</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Timestamp (GMT)</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{data.backupHistory.map((item) => <tr key={item.id}>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{item.id}</td><td className="px-4 py-3">{item.triggeredBy}</td><td className="px-4 py-3 font-mono tabular-nums">{bytes(item.sizeBytes)}</td><td className="px-4 py-3"><span className={`rounded border px-2 py-1 text-xs font-semibold ${badgeColor(item.status)}`}>{item.status}</span></td><td className="px-4 py-3 font-mono text-xs tabular-nums">{new Date(item.createdAt).toISOString().replace("T", " ").slice(0, 19)}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            ) : <div className="px-5 py-10 text-center text-sm text-slate-600">No database backups have been created.</div>}
          </section>
          {data.failedJobs24h === null ? <p className="text-xs text-amber-800">Background queue metrics are unavailable; queue count is not reported as zero.</p> : null}
        </>
      ) : null}
    </div>
  );
}
