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
    return { dot: "bg-navy-400", text: "text-navy-600" };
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
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <h2 className="page-title">System health</h2>
          <p className="page-lede mt-2">
            Infrastructure diagnostics, background jobs, and backup history.
          </p>
        </div>
        {canTriggerBackup ? (
          <button
            type="button"
            onClick={() => backup.mutate()}
            disabled={backup.isPending}
            className="btn btn-primary disabled:opacity-60"
          >
            {backup.isPending ? (
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <Database aria-hidden="true" className="size-4" />
            )}
            {backup.isPending ? "Creating backup…" : "Create backup"}
          </button>
        ) : null}
      </header>
      {notice ? (
        <p role="status" className="notice notice-success">
          {notice}
        </p>
      ) : null}
      {backup.isError ? (
        <div role="alert" className="notice notice-danger">
          {backup.error instanceof Error ? backup.error.message : "Backup failed."}{" "}
          <button
            type="button"
            onClick={() => backup.mutate()}
            className="ml-2 font-semibold underline"
          >
            Retry
          </button>
        </div>
      ) : null}

      {health.isError ? (
        <div role="alert" className="notice notice-danger p-5">
          <p>
            {health.error instanceof Error
              ? health.error.message
              : "Could not load system health."}
          </p>
          <button
            type="button"
            onClick={() => void health.refetch()}
            className="mt-2 font-semibold underline"
          >
            Retry
          </button>
        </div>
      ) : health.isPending ? (
        <div
          role="status" aria-label="Loading service health"
          className="grid gap-4 md:grid-cols-3"
        >
          {[0, 1, 2].map((item) => (
            <div key={item} className="skeleton h-36" />
          ))}
        </div>
      ) : data ? (
        <>
          <section aria-label="Core service health" className="panel-surface overflow-hidden">
            <header className="flex flex-wrap items-end justify-between gap-3 px-5 py-4">
              <div>
                <h3 className="panel-title">Core services</h3>
                <p className="meta-text mt-1">Checks refresh every 30 seconds.</p>
              </div>
            </header>
            <div className="grid divide-y divide-navy-100 md:grid-cols-3 md:divide-x md:divide-y-0">
              {coreServices.map((service) => (
                <article key={service.name} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-semibold text-navy-900">{service.name}</h4>
                    <StatusIndicator status={service.status} />
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs font-semibold text-navy-500">Latency</p>
                      <p className="mt-1 font-mono text-2xl tabular-nums text-navy-900">
                        {service.latencyMs === null ? "—" : `${service.latencyMs} ms`}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-navy-500">Uptime</p>
                      <p className="mt-2 font-mono text-sm tabular-nums text-navy-700">
                        {uptime(service.uptimeSeconds)}
                      </p>
                    </div>
                  </div>
                  {service.detail ? (
                    <p className="mt-3 text-xs text-navy-500">{service.detail}</p>
                  ) : null}
                </article>
              ))}
            </div>
          </section>

          <section className="panel-surface overflow-hidden">
            <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div>
                <h3 className="panel-title">Offline sync queue</h3>
                <p className="meta-text mt-1">
                  Packet contents and candidate answers are never exposed here.
                </p>
              </div>
              <StatusIndicator status={offlineSync?.status ?? "UNAVAILABLE"} />
            </header>
            {offlineSync?.status === "UNAVAILABLE" ? (
              <p className="px-5 pb-5 text-sm text-navy-600">
                {offlineSync.detail ?? "Offline sync is not configured in this deployment."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Packet ID</th>
                      <th>Candidate service no.</th>
                      <th>Sync type</th>
                      <th>Error message</th>
                      <th>Retry count</th>
                      <th>Timestamp, GMT</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-navy-600">
                        No queued or failed packets.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel-surface overflow-hidden">
            <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div>
                <h3 className="panel-title">Backup history</h3>
                <p className="meta-text mt-1">
                  Database snapshots created by authorized administrators.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator.vibrate === "function") navigator.vibrate(10);
                  void health.refetch();
                }}
                disabled={health.isFetching}
                aria-busy={health.isFetching}
                aria-label={
                  health.isFetching ? "Refreshing system health" : "Refresh system health"
                }
                className="btn btn-quiet min-h-9 px-3 text-xs"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`size-3.5 ${health.isFetching ? "animate-spin" : ""}`}
                />
                {health.isFetching ? "Refreshing…" : "Refresh"}
              </button>
            </header>
            {data.backupHistory.length ? (
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Backup ID</th>
                      <th>Triggered by</th>
                      <th>Size</th>
                      <th>Status</th>
                      <th>Timestamp, GMT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.backupHistory.map((item) => (
                      <tr key={item.id}>
                        <td className="font-mono text-xs tabular-nums">{item.id}</td>
                        <td>{item.triggeredBy}</td>
                        <td className="font-mono tabular-nums">{bytes(item.sizeBytes)}</td>
                        <td>
                          <StatusIndicator status={item.status} />
                        </td>
                        <td className="font-mono text-xs whitespace-nowrap tabular-nums">
                          {new Date(item.createdAt)
                            .toISOString()
                            .replace("T", " ")
                            .slice(0, 19)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-5 pb-5 text-sm text-navy-600">
                No database backups have been created.
              </p>
            )}
          </section>
          {data.failedJobs24h === null ? (
            <p className="notice notice-warning text-xs">
              Background queue metrics are unavailable; queue count is not reported as zero.
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
