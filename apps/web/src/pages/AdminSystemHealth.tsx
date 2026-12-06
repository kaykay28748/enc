import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Database, LoaderCircle, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useCurrentUser } from "../auth/auth-hooks";
import { fetchSystemHealth, triggerSystemBackup } from "../lib/api";

function statusLabel(status: string) {
  const label = status.replace(/_/g, " ").toLowerCase();
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function statusTone(status: string) {
  if (["ONLINE", "SUCCEEDED", "HEALTHY"].includes(status)) {
    return { dot: "bg-emerald-600", text: "text-emerald-800" };
  }
  if (["DEGRADED", "RUNNING", "PENDING", "QUEUED"].includes(status)) {
    return { dot: "bg-amber-500", text: "text-amber-900" };
  }
  if (["UNAVAILABLE", "UNKNOWN"].includes(status)) {
    return { dot: "bg-slate-400", text: "text-slate-600" };
  }
  return { dot: "bg-red-600", text: "text-red-800" };
}

function StatusIndicator({ status }: { status: string }) {
  const tone = statusTone(status);
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-medium ${tone.text}`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${tone.dot}`} />
      {statusLabel(status)}
    </span>
  );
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
  const coreServices = data?.services.filter((service) => service.name !== "Offline Sync Queue") ?? [];
  const offlineSync = data?.services.find((service) => service.name === "Offline Sync Queue");

  return (
    <div className="space-y-9">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="border-l-[3px] border-gold-500 pl-2 text-[10px] font-semibold tracking-[0.16em] text-slate-500 uppercase">Operations / Readiness</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#0F2744]">System Health</h2>
          <p className="mt-1 text-sm text-slate-600">Infrastructure diagnostics, background jobs, and backup history.</p>
        </div>
        {canTriggerBackup ? <button type="button" onClick={() => backup.mutate()} disabled={backup.isPending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#0F2744] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {backup.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Database aria-hidden="true" className="size-4" />}
          {backup.isPending ? "Creating backup…" : "Create backup"}
        </button> : null}
      </header>
      {notice ? <p role="status" className="border-l-4 border-emerald-600 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900">{notice}</p> : null}
      {backup.isError ? <div role="alert" className="border-l-4 border-red-600 bg-red-50/70 px-4 py-3 text-sm text-red-800">{backup.error instanceof Error ? backup.error.message : "Backup failed."} <button type="button" onClick={() => backup.mutate()} className="ml-2 font-semibold underline">Retry</button></div> : null}

      {health.isError ? (
        <div role="alert" className="border-l-4 border-red-600 bg-red-50/70 p-5 text-sm text-red-800">
          <p>{health.error instanceof Error ? health.error.message : "Could not load system health."}</p>
          <button type="button" onClick={() => void health.refetch()} className="mt-2 font-semibold underline">Retry</button>
        </div>
      ) : health.isPending ? (
        <div aria-label="Loading service health" className="grid divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0">{[0, 1, 2].map((item) => <div key={item} className="h-32 animate-pulse bg-slate-100/70 md:px-5" />)}</div>
      ) : data ? (
        <>
          <section aria-label="Core service health" className="border-y border-slate-300">
            <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 py-4">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.16em] text-slate-500 uppercase">01 / Infrastructure</p>
                <h3 className="mt-1 text-lg font-semibold text-[#0F2744]">Core services</h3>
              </div>
              <p className="text-xs text-slate-500">Checks refresh every 30 seconds</p>
            </header>
            <div className="grid divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0">
              {coreServices.map((service) => (
                <article key={service.name} className="py-5 md:px-6 md:first:pl-0 md:last:pr-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-semibold text-slate-900">{service.name}</h4>
                    <StatusIndicator status={service.status} />
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">Latency</p>
                      <p className="mt-1 font-mono text-2xl tabular-nums text-[#0F2744]">{service.latencyMs === null ? "—" : `${service.latencyMs} ms`}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">Uptime</p>
                      <p className="mt-2 font-mono text-sm tabular-nums text-slate-700">{uptime(service.uptimeSeconds)}</p>
                    </div>
                  </div>
                  {service.detail ? <p className="mt-3 text-xs text-slate-500">{service.detail}</p> : null}
                </article>
              ))}
            </div>
          </section>

          <section className="border-t border-slate-300">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-4">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.16em] text-slate-500 uppercase">02 / Synchronization</p>
                <h3 className="mt-1 font-semibold text-[#0F2744]">Offline sync queue</h3>
                <p className="mt-1 text-xs text-slate-500">Packet contents and candidate answers are never exposed here.</p>
              </div>
              <StatusIndicator status={offlineSync?.status ?? "UNAVAILABLE"} />
            </header>
            {offlineSync?.status === "UNAVAILABLE" ? (
              <p className="py-7 text-sm text-slate-600">{offlineSync.detail ?? "Offline sync is not configured in this deployment."}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600"><tr><th className="px-4 py-3">Packet ID</th><th className="px-4 py-3">Candidate Service No.</th><th className="px-4 py-3">Sync Type</th><th className="px-4 py-3">Error Message</th><th className="px-4 py-3">Retry Count</th><th className="px-4 py-3">Timestamp (GMT)</th><th className="px-4 py-3">Action</th></tr></thead>
                  <tbody><tr><td colSpan={7} className="px-4 py-10 text-center text-slate-600">No queued or failed packets.</td></tr></tbody>
                </table>
              </div>
            )}
          </section>

          <section className="border-t border-slate-300">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-4">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.16em] text-slate-500 uppercase">03 / Recovery</p>
                <h3 className="mt-1 font-semibold text-[#0F2744]">Backup history</h3>
                <p className="mt-1 text-xs text-slate-500">Database snapshots created by authorized administrators.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator.vibrate === "function") navigator.vibrate(10);
                  void health.refetch();
                }}
                disabled={health.isFetching}
                aria-busy={health.isFetching}
                aria-label={health.isFetching ? "Refreshing system health" : "Refresh system health"}
                className="inline-flex min-h-9 items-center gap-1 border-b border-slate-400 px-2 text-xs font-semibold text-[#0F2744] transition-[transform,border-color] hover:border-[#0F2744] active:scale-95 disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none"
              >
                <RefreshCw aria-hidden="true" className={`size-3.5 ${health.isFetching ? "animate-spin" : ""}`} />
                {health.isFetching ? "Refreshing…" : "Refresh"}
              </button>
            </header>
            {data.backupHistory.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-left text-xs font-semibold uppercase text-slate-600"><tr><th className="py-3 pr-4">Backup ID</th><th className="px-4 py-3">Triggered By</th><th className="px-4 py-3">Size</th><th className="px-4 py-3">Status</th><th className="py-3 pl-4">Timestamp (GMT)</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{data.backupHistory.map((item) => <tr key={item.id}>
                    <td className="py-3 pr-4 font-mono text-xs tabular-nums">{item.id}</td><td className="px-4 py-3">{item.triggeredBy}</td><td className="px-4 py-3 font-mono tabular-nums">{bytes(item.sizeBytes)}</td><td className="px-4 py-3"><StatusIndicator status={item.status} /></td><td className="whitespace-nowrap py-3 pl-4 font-mono text-xs tabular-nums">{new Date(item.createdAt).toISOString().replace("T", " ").slice(0, 19)}</td>
                  </tr>)}</tbody>
                </table>
              </div>
            ) : <p className="py-7 text-sm text-slate-600">No database backups have been created.</p>}
          </section>
          {data.failedJobs24h === null ? <p className="border-l-4 border-amber-500 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">Background queue metrics are unavailable; queue count is not reported as zero.</p> : null}
        </>
      ) : null}
    </div>
  );
}
