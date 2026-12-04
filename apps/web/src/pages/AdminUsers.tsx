import type { SystemRole } from "@enc/contracts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
} from "lucide-react";
import { useDeferredValue, useState } from "react";
import { authKeys, useCurrentUser } from "../auth/auth-hooks";
import { fetchUsers, updateUserRole, updateUserStatus } from "../lib/api";
import { roleLabels, systemRoles } from "../lib/roles";

const pageSize = 20;

function formatLastLogin(value: string | null): string {
  if (!value) {
    return "Never";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function AdminUsers() {
  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUser();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<SystemRole | "">("");
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search);

  const users = useQuery({
    queryKey: ["users", deferredSearch, roleFilter, page],
    queryFn: () =>
      fetchUsers({
        q: deferredSearch.trim() || undefined,
        role: roleFilter || undefined,
        page,
        pageSize,
      }),
    placeholderData: keepPreviousData,
  });

  async function refreshUsers() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["users"] }),
      queryClient.invalidateQueries({ queryKey: authKeys.me }),
    ]);
  }

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: SystemRole }) =>
      updateUserRole(userId, role),
    onSuccess: () => {
      void refreshUsers();
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      updateUserStatus(userId, isActive),
    onSuccess: () => {
      void refreshUsers();
    },
  });

  const total = users.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, total);
  const actionError = roleMutation.error ?? statusMutation.error;
  const actionPending = roleMutation.isPending || statusMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-navy-700">Administration</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">Users and roles</h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage who can sign in and what they can access.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
          <ShieldCheck aria-hidden="true" className="size-4 text-navy-600" />
          {total} {total === 1 ? "account" : "accounts"}
        </div>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              aria-label="Search users"
              placeholder="Search by name or email"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-slate-300 py-2 pr-3 pl-9 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
            />
          </div>

          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(event) => {
              setRoleFilter(event.target.value as SystemRole | "");
              setPage(1);
            }}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"
          >
            <option value="">All roles</option>
            {systemRoles.map((role) => (
              <option key={role} value={role}>
                {roleLabels[role]}
              </option>
            ))}
          </select>
        </div>

        {actionError instanceof Error ? (
          <div className="border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {actionError.message}
          </div>
        ) : null}

        {users.isError ? (
          <div className="px-4 py-12 text-center">
            <p className="text-sm text-red-700">
              {users.error instanceof Error ? users.error.message : "Could not load users."}
            </p>
            <button
              type="button"
              onClick={() => void users.refetch()}
              className="mt-3 text-sm font-medium text-navy-700 underline"
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium tracking-wide text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    User
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Role
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Last sign-in
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.data?.items.map((user) => {
                  const isSelf = user.id === currentUser?.id;

                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-medium">{user.displayName}</p>
                        <p className="text-xs text-slate-500">{user.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role for ${user.displayName}`}
                          value={user.systemRole}
                          disabled={actionPending}
                          onChange={(event) =>
                            roleMutation.mutate({
                              userId: user.id,
                              role: event.target.value as SystemRole,
                            })
                          }
                          className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100 disabled:opacity-60"
                        >
                          {systemRoles.map((role) => (
                            <option key={role} value={role}>
                              {roleLabels[role]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={[
                            "inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium",
                            user.isActive
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600",
                          ].join(" ")}
                        >
                          <span
                            className={[
                              "size-1.5 rounded-full",
                              user.isActive ? "bg-emerald-500" : "bg-slate-400",
                            ].join(" ")}
                          />
                          {user.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatLastLogin(user.lastLoginAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={actionPending || (isSelf && user.isActive)}
                          onClick={() =>
                            statusMutation.mutate({
                              userId: user.id,
                              isActive: !user.isActive,
                            })
                          }
                          className={[
                            "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50",
                            user.isActive
                              ? "border-red-200 text-red-700 hover:bg-red-50"
                              : "border-emerald-200 text-emerald-700 hover:bg-emerald-50",
                          ].join(" ")}
                        >
                          {user.isActive ? (
                            <UserX aria-hidden="true" className="size-3.5" />
                          ) : (
                            <UserCheck aria-hidden="true" className="size-3.5" />
                          )}
                          {user.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {users.data && users.data.items.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-slate-500">
                No users match these filters.
              </div>
            ) : null}

            {users.isPending ? (
              <div className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-slate-500">
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                Loading users
              </div>
            ) : null}
          </div>
        )}

        <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row">
          <p className="text-xs text-slate-500">
            Showing {firstItem}-{lastItem} of {total}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || users.isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft aria-hidden="true" className="size-3.5" />
              Previous
            </button>
            <span className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || users.isFetching}
              onClick={() => setPage((current) => current + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
