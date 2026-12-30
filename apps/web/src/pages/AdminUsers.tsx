import type { AccountStatus, CreateAdminUserInput, UpdateAdminUserInput } from "@enc/contracts";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Copy, Search, UserRoundPlus, X } from "lucide-react";
import { type DragEvent, type FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useCurrentUser } from "../auth/auth-hooks";
import {
  acknowledgePinIssuance,
  changeAdminUserStatus,
  createAdminUser,
  fetchAdminUsers,
  importAdminUsers,
  reissueStudentPin,
  replaceAdminUserRoles,
  resetAdminCredentials,
  updateAdminUser,
  validateAdminImport,
} from "../lib/api";
import { rankOptions } from "../lib/ranks";
import { roleLabels } from "../lib/roles";

type AssignableRole =
  | "SYSTEM_ADMIN"
  | "ACADEMIC_REGISTRAR"
  | "EXAM_OFFICER"
  | "INSTRUCTOR"
  | "STUDENT";
type AdminUser = Awaited<ReturnType<typeof fetchAdminUsers>>["items"][number];
type UserModal =
  | { kind: "create" }
  | { kind: "edit"; user: AdminUser }
  | { kind: "roles"; user: AdminUser }
  | { kind: "status"; user: AdminUser }
  | { kind: "reset"; user: AdminUser }
  | { kind: "reissue"; user: AdminUser }
  | { kind: "import" }
  | null;

const roles: AssignableRole[] = [
  "STUDENT",
  "INSTRUCTOR",
  "EXAM_OFFICER",
  "ACADEMIC_REGISTRAR",
  "SYSTEM_ADMIN",
];
const pageSizes = [25, 50, 100];
const roleColors: Record<AssignableRole, string> = {
  SYSTEM_ADMIN: "border-navy-900 bg-navy-900 text-white",
  ACADEMIC_REGISTRAR: "border-indigo-200 bg-indigo-50 text-indigo-800",
  EXAM_OFFICER: "border-amber-200 bg-amber-50 text-amber-900",
  INSTRUCTOR: "border-blue-200 bg-blue-50 text-blue-800",
  STUDENT: "border-emerald-200 bg-emerald-50 text-emerald-800",
};

function accountStatus(user: AdminUser): AccountStatus {
  return user.status ?? (user.isActive ? "ACTIVE" : "SUSPENDED");
}

function isStudentOnly(user: AdminUser): boolean {
  return user.roles.length > 0 && user.roles.every((role) => role === "STUDENT");
}

function formatLastLogin(value: string | null): string {
  return value
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(new Date(value))
    : "Never";
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error("The CSV file contains an unclosed quoted field.");
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function downloadTemplate() {
  const csv = [
    "serviceNumber,rank,displayName,email,phone,roles,reason",
    "EN-0001,Leading Seaman,Alex Example,alex@example.edu,+1234567890,STUDENT,",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "users-template.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AdminUsers() {
  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUser();
  const permissions = currentUser?.permissions ?? [];
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get("status");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<AssignableRole | "">("");
  const [statusFilter, setStatusFilter] = useState<AccountStatus | "">(
    initialStatus === "PENDING" ||
      initialStatus === "ACTIVE" ||
      initialStatus === "SUSPENDED" ||
      initialStatus === "TRANSFERRED"
      ? initialStatus
      : "",
  );
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);
  const [openActionsUserId, setOpenActionsUserId] = useState<string | null>(null);
  const [modal, setModal] = useState<UserModal>(() => {
    const action = searchParams.get("action");
    return action === "create"
      ? { kind: "create" }
      : action === "import"
        ? { kind: "import" }
        : null;
  });
  const [notice, setNotice] = useState("");
  const [temporaryCredentials, setTemporaryCredentials] = useState<
    Array<{
      displayName: string;
      email: string;
      password?: string;
      pin?: string;
      issuanceId?: string;
    }>
  >([]);
  const [handoverAcknowledged, setHandoverAcknowledged] = useState(false);
  const [importRows, setImportRows] = useState<CreateAdminUserInput[]>([]);
  const [importRowErrors, setImportRowErrors] = useState<Array<{ row: number; message: string }>>(
    [],
  );
  const [importSourceRows, setImportSourceRows] = useState<number[]>([]);
  const [localImportErrors, setLocalImportErrors] = useState<
    Array<{ row: number; message: string }>
  >([]);
  const [importPreviewRows, setImportPreviewRows] = useState<
    Array<{ row: number; serviceNumber: string; displayName: string; roles: string[] }>
  >([]);
  const [validationReady, setValidationReady] = useState(false);
  const [importAcknowledged, setImportAcknowledged] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const users = useQuery({
    queryKey: ["admin", "users", debouncedSearch, roleFilter, statusFilter, page, pageSize],
    queryFn: () =>
      fetchAdminUsers({
        q: debouncedSearch || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        page,
        pageSize,
      }),
    placeholderData: keepPreviousData,
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "system-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "system-health"] }),
    ]);
  };
  const create = useMutation({
    mutationFn: createAdminUser,
    onSuccess: async (result) => {
      await refresh();
      setHandoverAcknowledged(false);
      setTemporaryCredentials(
        result.items.map((item) => ({
          displayName: item.user.displayName,
          email: item.user.email,
          password: item.temporaryPassword,
          pin: item.pin,
          issuanceId: item.issuanceId,
        })),
      );
      closeModal();
      setNotice("User account created.");
    },
  });
  const importUsers = useMutation({
    mutationFn: importAdminUsers,
    onSuccess: async (result) => {
      await refresh();
      setHandoverAcknowledged(false);
      setTemporaryCredentials(
        result.items.map((item) => ({
          displayName: item.user.displayName,
          email: item.user.email,
          password: item.temporaryPassword,
          pin: item.pin,
          issuanceId: item.issuanceId,
        })),
      );
      closeModal();
      setNotice(`${result.items.length} account(s) imported.`);
    },
  });
  const update = useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: UpdateAdminUserInput }) =>
      updateAdminUser(userId, input),
    onSuccess: async () => {
      await refresh();
      closeModal();
      setNotice("Profile updated.");
    },
  });
  const updateRoles = useMutation({
    mutationFn: ({
      userId,
      roles: assignedRoles,
      reason,
    }: {
      userId: string;
      roles: AssignableRole[];
      reason: string;
    }) => replaceAdminUserRoles(userId, { roles: assignedRoles, reason: reason || undefined }),
    onSuccess: async () => {
      await refresh();
      closeModal();
      setNotice("Roles updated.");
    },
  });
  const updateStatus = useMutation({
    mutationFn: ({
      userId,
      status,
      reason,
    }: {
      userId: string;
      status: Exclude<AccountStatus, "PENDING">;
      reason: string;
    }) => changeAdminUserStatus(userId, { status, reason }),
    onSuccess: async () => {
      await refresh();
      closeModal();
      setNotice("Account status updated. Active sessions were revoked where applicable.");
    },
  });
  const resetCredentials = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      resetAdminCredentials(userId, { reason }),
    onSuccess: async (result) => {
      await refresh();
      setTemporaryCredentials([
        {
          displayName: result.user.displayName,
          email: result.user.email,
          password: result.temporaryPassword,
        },
      ]);
      closeModal();
      setNotice("Temporary credentials reset and active sessions revoked.");
    },
  });
  const reissuePin = useMutation({
    mutationFn: ({
      userId,
      input,
    }: {
      userId: string;
      input: { reason: string; identityVerified: true; verificationReference: string };
    }) => reissueStudentPin(userId, input),
    onSuccess: async (result) => {
      await refresh();
      setHandoverAcknowledged(false);
      setTemporaryCredentials([
        {
          displayName: result.user.displayName,
          email: result.user.email,
          pin: result.pin,
          issuanceId: result.issuanceId,
        },
      ]);
      closeModal();
      setNotice("Student PIN reissued and all active sessions revoked.");
    },
  });
  const acknowledge = useMutation({
    mutationFn: (issuanceId: string) => acknowledgePinIssuance(issuanceId),
    onSuccess: () => {
      setTemporaryCredentials([]);
      setHandoverAcknowledged(false);
    },
  });
  const validateImport = useMutation({
    mutationFn: validateAdminImport,
    onSuccess: (result) => {
      const serverErrors = result.errors.map((error) => ({
        ...error,
        row: importSourceRows[error.row - 2] ?? error.row,
      }));
      setImportRowErrors([...localImportErrors, ...serverErrors]);
      setValidationReady(result.valid && localImportErrors.length === 0);
    },
    onError: (error) => {
      setImportRowErrors([
        ...localImportErrors,
        {
          row: 1,
          message: error instanceof Error ? error.message : "Server validation failed.",
        },
      ]);
    },
  });

  const closeModal = () => {
    setModal(null);
    setSearchParams(
      (current) => {
        current.delete("action");
        return current;
      },
      { replace: true },
    );
  };

  const total = users.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, total);
  const filtersActive = Boolean(search || roleFilter || statusFilter);
  const mutationError =
    create.error ??
    importUsers.error ??
    update.error ??
    updateRoles.error ??
    updateStatus.error ??
    resetCredentials.error ??
    reissuePin.error ??
    acknowledge.error ??
    validateImport.error;
  const errorMessage = mutationError instanceof Error ? mutationError.message : null;

  function clearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setRoleFilter("");
    setStatusFilter("");
    setPage(1);
    setSearchParams(
      (current) => {
        current.delete("status");
        return current;
      },
      { replace: true },
    );
  }

  function handleCsvFile(file: File) {
    setImportAcknowledged(false);
    setImportRows([]);
    setImportRowErrors([]);
    setImportSourceRows([]);
    setLocalImportErrors([]);
    setImportPreviewRows([]);
    setValidationReady(false);
    setNotice("");
    void file
      .text()
      .then((text) => {
        try {
          const [header, ...data] = parseCsv(text);
          const indexes = new Map(
            header.map((value, index) => [value.trim().toLowerCase(), index]),
          );
          const required = ["servicenumber", "rank", "displayname", "email", "roles"];
          const missing = required.filter((name) => !indexes.has(name));
          if (missing.length) throw new Error(`Missing CSV columns: ${missing.join(", ")}.`);
          const errors: Array<{ row: number; message: string }> = [];
          const preview: Array<{
            row: number;
            serviceNumber: string;
            displayName: string;
            roles: string[];
          }> = [];
          const parsed: CreateAdminUserInput[] = [];
          const sourceRows: number[] = [];
          const seenServiceNumbers = new Set<string>();
          const seenEmails = new Set<string>();
          data.forEach((columns, index) => {
            const value = (name: string) => columns[indexes.get(name) ?? -1] ?? "";
            const row = index + 2;
            const serviceNumber = value("servicenumber").toUpperCase();
            const rank = value("rank");
            const displayName = value("displayname");
            const email = value("email").toLowerCase();
            const assignedRoles = value("roles")
              .split("|")
              .map((role) => role.trim())
              .filter(Boolean);
            const invalidRoles = assignedRoles.filter(
              (role) => !roles.includes(role.toUpperCase() as AssignableRole),
            );
            const rowMessages: string[] = [];
            if (!serviceNumber || !rank || !displayName || !email)
              rowMessages.push("Service number, rank, full name, and email are required.");
            if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
              rowMessages.push("Invalid email address.");
            if (seenServiceNumbers.has(serviceNumber))
              rowMessages.push("Duplicate service number in this file.");
            if (seenEmails.has(email)) rowMessages.push("Duplicate email in this file.");
            if (invalidRoles.length)
              rowMessages.push(`Invalid role(s): ${invalidRoles.join(", ")}.`);
            if (!assignedRoles.length) rowMessages.push("At least one role is required.");
            if (
              assignedRoles.some((role) => role.toUpperCase() === "SYSTEM_ADMIN") &&
              !value("reason").trim()
            ) {
              rowMessages.push("A reason is required for the System Admin role.");
            }
            preview.push({ row, serviceNumber, displayName, roles: assignedRoles });
            seenServiceNumbers.add(serviceNumber);
            seenEmails.add(email);
            if (rowMessages.length) {
              errors.push({ row, message: rowMessages.join(" ") });
              return;
            }
            parsed.push({
              serviceNumber,
              rank,
              displayName,
              email,
              phone: value("phone") || null,
              roles: assignedRoles.map((role) => role.toUpperCase()) as AssignableRole[],
              reason: value("reason") || undefined,
            });
            sourceRows.push(row);
          });
          setImportRows(parsed);
          setImportRowErrors(errors);
          setLocalImportErrors(errors);
          setImportSourceRows(sourceRows);
          setImportPreviewRows(preview);
          if (parsed.length) {
            validateImport.mutate({ users: parsed });
          } else {
            setValidationReady(false);
          }
        } catch (error) {
          setImportRowErrors([
            {
              row: 1,
              message: error instanceof Error ? error.message : "Could not read the CSV file.",
            },
          ]);
        }
      })
      .catch((error: unknown) => {
        setImportRowErrors([
          {
            row: 1,
            message: error instanceof Error ? error.message : "Could not read the CSV file.",
          },
        ]);
      });
  }

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    const file = event.dataTransfer.files[0];
    if (file) handleCsvFile(file);
  };

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const chosenRoles = form.getAll("roles").map(String) as AssignableRole[];
    const reason = String(form.get("reason") || "").trim();
    if (!chosenRoles.length) {
      setNotice("Select at least one role.");
      return;
    }
    if (chosenRoles.includes("SYSTEM_ADMIN") && !reason) {
      setNotice("Enter a reason when assigning the System Admin role.");
      return;
    }
    create.mutate({
      serviceNumber: String(form.get("serviceNumber")).trim().toUpperCase(),
      rank: String(form.get("rank")),
      displayName: String(form.get("displayName")).trim(),
      email: String(form.get("email")).trim(),
      phone: String(form.get("phone") || "") || null,
      roles: chosenRoles,
      reason: reason || undefined,
    });
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="page-title">Users and roles</h2>
          <p className="page-lede mt-2">
            Manage account profiles, operational roles, and access status.
          </p>
        </div>
        {permissions.includes("user:create") ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setModal({ kind: "create" })}
              className="btn btn-primary"
            >
              <UserRoundPlus aria-hidden="true" className="size-4" /> Create user
            </button>
            <button
              type="button"
              onClick={() => setModal({ kind: "import" })}
              className="btn btn-secondary"
            >
              Import CSV
            </button>
          </div>
        ) : null}
      </header>

      {notice ? (
        <p role="status" className="notice notice-success">
          {notice}
        </p>
      ) : null}
      {errorMessage ? (
        <div role="alert" className="flex items-center justify-between notice notice-danger">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => {
              create.reset();
              importUsers.reset();
              update.reset();
              updateRoles.reset();
              updateStatus.reset();
              resetCredentials.reset();
              validateImport.reset();
            }}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <section className="panel-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-navy-200 p-4 xl:flex-row xl:items-center">
          <div className="relative min-w-56 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-navy-500"
            />
            <input
              type="search"
              aria-label="Search users"
              placeholder="Search service number, name, or email"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className="field-control w-full pl-9"
            />
          </div>
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(event) => {
              setRoleFilter(event.target.value as AssignableRole | "");
              setPage(1);
            }}
            className="field-control"
          >
            <option value="">All roles</option>
            {roles.map((role) => (
              <option key={role} value={role}>
                {roleLabels[role]}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as AccountStatus | "");
              setPage(1);
            }}
            className="field-control"
          >
            <option value="">All statuses</option>
            <option value="PENDING">Pending activation</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="TRANSFERRED">Transferred</option>
          </select>
          {filtersActive ? (
            <button type="button" onClick={clearFilters} className="btn btn-quiet min-h-11 px-2">
              Clear filters
            </button>
          ) : null}
          <label className="flex items-center gap-2 text-sm text-navy-600">
            Rows per page
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              className="field-control min-h-10 w-auto px-2 tabular-nums"
            >
              {pageSizes.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </div>

        {users.isError ? (
          <div role="alert" className="px-4 py-12 text-center">
            <p className="text-sm text-red-700">
              {users.error instanceof Error ? users.error.message : "Could not load users."}
            </p>
            <button
              type="button"
              onClick={() => void users.refetch()}
              className="mt-3 font-semibold text-navy-900 underline"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table table-sticky-first">
                <thead>
                  <tr>
                    <th scope="col">Service No.</th>
                    <th scope="col">Rank &amp; Full Name</th>
                    <th scope="col">Assigned Role(s)</th>
                    <th scope="col">Status</th>
                    <th scope="col">Last Login (GMT)</th>
                    <th scope="col" className="sticky right-0 bg-navy-50 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {users.data?.items.map((user) => {
                    const self = user.id === currentUser?.id;
                    const status = accountStatus(user);
                    const locked = Boolean(user.locked && status === "ACTIVE");
                    const statusLabel = locked
                      ? "Locked"
                      : status === "PENDING"
                        ? "Pending activation"
                        : status === "ACTIVE"
                          ? "Active"
                          : status === "SUSPENDED"
                            ? "Suspended"
                            : "Transferred";
                    const statusTone =
                      locked || status === "SUSPENDED"
                        ? "text-red-800"
                        : status === "PENDING"
                          ? "text-amber-900"
                          : status === "ACTIVE"
                            ? "text-emerald-800"
                            : "text-navy-700";
                    const statusDotTone =
                      locked || status === "SUSPENDED"
                        ? "bg-red-600"
                        : status === "PENDING"
                          ? "bg-amber-500"
                          : status === "ACTIVE"
                            ? "bg-emerald-600"
                            : "bg-navy-500";
                    return (
                      <tr key={user.id} className="hover:bg-navy-50">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-navy-700">
                          {user.serviceNumber ?? "—"}
                        </td>
                        <td className="min-w-52 px-4 py-3">
                          <p className="font-medium text-navy-900">
                            {user.rank ? `${user.rank} ` : ""}
                            {user.displayName}
                          </p>
                          <p className="text-xs text-navy-500">{user.email}</p>
                        </td>
                        <td className="min-w-48 px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {(user.roles.length ? user.roles : [user.systemRole]).map((role) => (
                              <span
                                key={role}
                                className={`rounded-sm border px-2 py-1 text-xs font-medium ${roleColors[role as AssignableRole] ?? "border-navy-300 bg-navy-100 text-navy-700"}`}
                              >
                                {roleLabels[role]}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-2 text-sm font-medium ${statusTone}`}
                          >
                            <span
                              aria-hidden="true"
                              className={`size-2 rounded-full ${statusDotTone}`}
                            />
                            {statusLabel}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-navy-600">
                          {formatLastLogin(user.lastLoginAt)}
                        </td>
                        <td
                          className={`sticky right-0 bg-white px-4 py-3 text-right ${openActionsUserId === user.id ? "z-30" : "z-0"}`}
                        >
                          <details
                            open={openActionsUserId === user.id}
                            onToggle={(event) => {
                              const isOpen = event.currentTarget.open;
                              setOpenActionsUserId((current) =>
                                isOpen ? user.id : current === user.id ? null : current,
                              );
                            }}
                            className="relative inline-block text-left"
                          >
                            <summary
                              aria-label={`Actions for ${user.displayName}`}
                              className="grid size-9 cursor-pointer list-none place-items-center rounded-sm border border-navy-300 text-lg hover:bg-navy-50"
                            >
                              ⋯
                            </summary>
                            <div className="absolute right-0 z-40 mt-1 w-48 border border-navy-200 bg-white py-1">
                              {permissions.includes("user:update") ? (
                                <MenuButton onClick={() => setModal({ kind: "edit", user })}>
                                  Edit profile
                                </MenuButton>
                              ) : null}
                              {permissions.includes("user:role_assign") ? (
                                <MenuButton
                                  disabled={self}
                                  title={self ? "You cannot modify your own roles" : undefined}
                                  onClick={() => setModal({ kind: "roles", user })}
                                >
                                  Assign roles
                                </MenuButton>
                              ) : null}
                              {permissions.includes("user:status_change") ? (
                                <MenuButton
                                  disabled={self}
                                  onClick={() => setModal({ kind: "status", user })}
                                >
                                  Account status
                                </MenuButton>
                              ) : null}
                              {permissions.includes("auth:pin_reissue") && isStudentOnly(user) ? (
                                <MenuButton onClick={() => setModal({ kind: "reissue", user })}>
                                  Reissue PIN
                                </MenuButton>
                              ) : null}
                              {permissions.includes("auth:reset_credentials") ? (
                                <MenuButton onClick={() => setModal({ kind: "reset", user })}>
                                  Reset credentials
                                </MenuButton>
                              ) : null}
                            </div>
                          </details>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {users.isPending ? (
                <div role="status" className="space-y-3 p-4" aria-label="Loading users">
                  {[0, 1, 2, 3].map((item) => (
                    <div key={item} className="h-12 skeleton bg-navy-100" />
                  ))}
                </div>
              ) : null}
              {users.data?.items.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <p className="text-sm text-navy-600">No users match these filters.</p>
                  {filtersActive ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-2 text-sm font-semibold text-navy-900 underline"
                    >
                      Clear filters
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div className="flex flex-col items-center justify-between gap-3 border-t border-navy-200 px-4 py-3 sm:flex-row">
              <p className="text-xs text-navy-600">
                Showing{" "}
                <span className="tabular-nums">
                  {firstItem}–{lastItem}
                </span>{" "}
                of <span className="tabular-nums">{total}</span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || users.isFetching}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  className="btn btn-secondary min-h-10 px-3 text-xs disabled:opacity-50"
                >
                  <ChevronLeft aria-hidden="true" className="size-4" /> Previous
                </button>
                <span className="px-2 text-xs tabular-nums text-navy-600">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || users.isFetching}
                  onClick={() => setPage((value) => value + 1)}
                  className="btn btn-secondary min-h-10 px-3 text-xs disabled:opacity-50"
                >
                  Next <ChevronRight aria-hidden="true" className="size-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {modal?.kind === "create" ? (
        <Dialog title="Create user account" onClose={closeModal}>
          <form onSubmit={submitCreate} className="space-y-4">
            <ProfileFields />
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Initial role(s)</legend>
              <RoleCheckboxes defaultValue={["STUDENT"]} />
            </fieldset>
            <label className="block text-sm">
              Reason (required for System Admin role)
              <textarea name="reason" rows={2} className="field-control mt-1 w-full" />
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" required className="mt-1 accent-navy-900" />I confirm this
              account creation and assigned roles are authorized.
            </label>
            <ModalActions
              onCancel={closeModal}
              pending={create.isPending}
              submitLabel="Create User"
            />
          </form>
        </Dialog>
      ) : null}

      {modal?.kind === "edit" ? (
        <Dialog title={`Edit profile — ${modal.user.displayName}`} onClose={closeModal}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              update.mutate({
                userId: modal.user.id,
                input: {
                  serviceNumber: String(form.get("serviceNumber")).toUpperCase(),
                  rank: String(form.get("rank")),
                  displayName: String(form.get("displayName")),
                  email: String(form.get("email")),
                  phone: String(form.get("phone") || "") || null,
                },
              });
            }}
            className="space-y-4"
          >
            <ProfileFields user={modal.user} />
            <ModalActions
              onCancel={closeModal}
              pending={update.isPending}
              submitLabel="Save Profile"
            />
          </form>
        </Dialog>
      ) : null}

      {modal?.kind === "roles" ? (
        <RolesDialog
          user={modal.user}
          pending={updateRoles.isPending}
          onClose={closeModal}
          onSubmit={(assignedRoles, reason) =>
            updateRoles.mutate({ userId: modal.user.id, roles: assignedRoles, reason })
          }
        />
      ) : null}

      {modal?.kind === "status" ? (
        <StatusDialog
          user={modal.user}
          pending={updateStatus.isPending}
          onClose={closeModal}
          onSubmit={(status, reason) =>
            updateStatus.mutate({ userId: modal.user.id, status, reason })
          }
        />
      ) : null}

      {modal?.kind === "reset" ? (
        <ResetDialog
          user={modal.user}
          pending={resetCredentials.isPending}
          onClose={closeModal}
          onSubmit={(reason) => resetCredentials.mutate({ userId: modal.user.id, reason })}
        />
      ) : null}

      {modal?.kind === "reissue" ? (
        <ReissuePinDialog
          user={modal.user}
          pending={reissuePin.isPending}
          onClose={closeModal}
          onSubmit={(input) => reissuePin.mutate({ userId: modal.user.id, input })}
        />
      ) : null}

      {modal?.kind === "import" ? (
        <Dialog title="Bulk CSV import" onClose={closeModal}>
          <div className="space-y-4">
            <label
              onDragOver={(event) => event.preventDefault()}
              onDrop={handleDrop}
              className="block cursor-pointer rounded-sm border-2 border-dashed border-navy-300 bg-navy-50 p-8 text-center text-sm text-navy-700 hover:bg-navy-100"
            >
              Drop a .csv file here or <span className="font-semibold underline">choose file</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) handleCsvFile(file);
                }}
              />
            </label>
            <button
              type="button"
              onClick={downloadTemplate}
              className="text-sm font-semibold text-navy-900 underline"
            >
              Download Sample CSV Template
            </button>
            <p className="text-xs text-navy-500">
              Use pipe-separated values in the roles column. Accepted headers: serviceNumber, rank,
              displayName, email, phone, roles, reason.
            </p>
            {validateImport.isPending ? (
              <p className="text-sm text-navy-600">Validating rows…</p>
            ) : null}
            {importPreviewRows.length ? (
              <div className="max-h-64 overflow-auto border border-navy-200">
                <table className="min-w-full text-left text-xs">
                  <thead className="sticky top-0 bg-navy-100">
                    <tr>
                      <th className="p-2">Row</th>
                      <th className="p-2">Service No.</th>
                      <th className="p-2">Name</th>
                      <th className="p-2">Role(s)</th>
                      <th className="p-2">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-navy-100">
                    {importPreviewRows.map((row) => {
                      const error = importRowErrors.find((entry) => entry.row === row.row);
                      return (
                        <tr
                          key={`${row.serviceNumber}-${row.row}`}
                          className={error ? "bg-red-50" : "bg-emerald-50/40"}
                        >
                          <td className="p-2 font-mono tabular-nums">{row.row}</td>
                          <td className="p-2 font-mono">{row.serviceNumber}</td>
                          <td className="p-2">{row.displayName}</td>
                          <td className="p-2">{row.roles.join(", ")}</td>
                          <td className={`p-2 ${error ? "text-red-700" : "text-emerald-800"}`}>
                            {error?.message ?? (validationReady ? "Valid" : "Checking")}
                          </td>
                        </tr>
                      );
                    })}
                    {importRowErrors
                      .filter((error) => error.row === 1)
                      .map((error) => (
                        <tr key="csv-error" className="bg-red-50">
                          <td className="p-2">—</td>
                          <td colSpan={4} className="p-2 text-red-700">
                            {error.message}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={importAcknowledged}
                onChange={(event) => setImportAcknowledged(event.target.checked)}
                className="mt-1 accent-navy-900"
              />
              I confirm this bulk account import is authorized.
            </label>
            <ModalActions
              onCancel={closeModal}
              pending={importUsers.isPending}
              submitLabel={`Confirm Import (${importRows.length})`}
              disabled={
                !validationReady ||
                importRowErrors.length > 0 ||
                !importRows.length ||
                !importAcknowledged
              }
              onSubmit={() => importUsers.mutate({ users: importRows })}
            />
          </div>
        </Dialog>
      ) : null}

      {temporaryCredentials.length ? (
        <Dialog
          title={
            temporaryCredentials.some((credential) => credential.pin)
              ? "One-time student PIN — record now"
              : "Temporary credentials — copy now"
          }
          onClose={() => setTemporaryCredentials([])}
        >
          <p className="mb-4 notice notice-warning">
            {temporaryCredentials.some((credential) => credential.pin)
              ? "These five-digit PINs are shown only once and are never stored in plain text. Hand them to the students and record the handover below."
              : "These passwords are shown only once. Deliver them securely and ask each account holder to sign in promptly."}
          </p>
          <div className="space-y-3">
            {temporaryCredentials.map((credential) => {
              const secret = credential.pin ?? credential.password ?? "";
              return (
                <div key={credential.email} className="border border-navy-200 p-3">
                  <p className="font-medium">
                    {credential.displayName}, {credential.email}
                  </p>
                  <code
                    className={`mt-2 block break-all rounded-sm bg-navy-100 p-2 text-sm tabular-nums ${credential.pin ? "text-center font-mono text-2xl tracking-[0.35em]" : ""}`}
                  >
                    {secret}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      if (!navigator.clipboard?.writeText) {
                        setNotice("Clipboard access is unavailable. Copy the credential manually.");
                        return;
                      }
                      void navigator.clipboard.writeText(secret).then(
                        () => setNotice("Credential copied."),
                        () =>
                          setNotice(
                            "Could not access the clipboard. Copy the credential manually.",
                          ),
                      );
                    }}
                    className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-navy-900 underline"
                  >
                    <Copy aria-hidden="true" className="size-4" /> Copy to Clipboard
                  </button>
                </div>
              );
            })}
          </div>
          {temporaryCredentials.some((credential) => credential.pin) ? (
            <label className="mt-4 flex items-start gap-2 text-sm text-navy-800">
              <input
                type="checkbox"
                checked={handoverAcknowledged}
                onChange={(event) => setHandoverAcknowledged(event.target.checked)}
                className="mt-1"
              />
              <span>I have handed over these PINs in person and verified student identity.</span>
            </label>
          ) : null}
          <div className="mt-5 flex justify-end gap-3">
            {temporaryCredentials.some((credential) => credential.pin) ? (
              <button
                type="button"
                disabled={
                  !handoverAcknowledged ||
                  acknowledge.isPending ||
                  temporaryCredentials.every((credential) => !credential.issuanceId)
                }
                onClick={() => {
                  const ids = temporaryCredentials
                    .map((credential) => credential.issuanceId)
                    .filter((id): id is string => Boolean(id));
                  if (ids.length) {
                    for (const id of ids) acknowledge.mutate(id);
                  } else {
                    setTemporaryCredentials([]);
                  }
                }}
                className="btn btn-primary disabled:opacity-50"
              >
                {acknowledge.isPending ? "Recording..." : "Confirm handover"}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setTemporaryCredentials([])}
              className="btn btn-primary"
            >
              Done
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

function MenuButton({
  children,
  onClick,
  disabled = false,
  title,
}: {
  children: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={(event) => {
        event.currentTarget.closest("details")?.removeAttribute("open");
        onClick();
      }}
      className="block w-full px-3 py-2 text-left text-sm text-navy-700 hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  );
}

function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/50"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative my-auto max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto border border-navy-300 bg-white p-5 sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h3 className="text-lg font-semibold text-navy-900">{title}</h3>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="grid size-9 shrink-0 place-items-center rounded-sm border border-navy-300 hover:bg-navy-50"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function ProfileFields({ user }: { user?: AdminUser }) {
  const initialRank = user?.rank ?? "";
  const isCustomInitialRank = Boolean(initialRank && !rankOptions.includes(initialRank));
  const [selectedRank, setSelectedRank] = useState(isCustomInitialRank ? "Other" : initialRank);
  const [customRank, setCustomRank] = useState(isCustomInitialRank);
  const [customRankValue, setCustomRankValue] = useState(isCustomInitialRank ? initialRank : "");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm">
        Service Number
        <input
          name="serviceNumber"
          required
          defaultValue={user?.serviceNumber ?? ""}
          onChange={(event) => {
            event.currentTarget.value = event.currentTarget.value.toUpperCase();
          }}
          className="field-control mt-1 w-full"
        />
      </label>
      <label className="text-sm">
        Rank
        <select
          value={selectedRank}
          onChange={(event) => {
            setSelectedRank(event.target.value);
            setCustomRank(event.target.value === "Other");
          }}
          className="field-control mt-1 w-full"
        >
          <option value="">Select rank</option>
          {rankOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
          <option value="Other">Other / custom</option>
        </select>
        {customRank ? (
          <input
            name="rank"
            required
            aria-label="Custom rank"
            value={customRankValue}
            onChange={(event) => setCustomRankValue(event.target.value)}
            className="field-control mt-2 w-full"
            placeholder="Enter rank"
          />
        ) : (
          <input type="hidden" name="rank" value={selectedRank} />
        )}
      </label>
      <label className="text-sm">
        Full Name
        <input
          name="displayName"
          required
          defaultValue={user?.displayName ?? ""}
          className="field-control mt-1 w-full"
        />
      </label>
      <label className="text-sm">
        Email
        <input
          name="email"
          type="email"
          required
          defaultValue={user?.email ?? ""}
          className="field-control mt-1 w-full"
        />
      </label>
      <label className="text-sm sm:col-span-2">
        Phone
        <input
          name="phone"
          type="tel"
          defaultValue={user?.phone ?? ""}
          className="field-control mt-1 w-full"
        />
      </label>
    </div>
  );
}

function RoleCheckboxes({
  defaultValue,
  disabled = false,
}: {
  defaultValue?: AssignableRole[];
  disabled?: boolean;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {roles.map((role) => (
        <label
          key={role}
          className={`flex items-start gap-2 rounded-sm border border-navy-200 p-3 ${disabled ? "opacity-50" : ""}`}
        >
          <input
            type="checkbox"
            name="roles"
            value={role}
            defaultChecked={defaultValue?.includes(role)}
            disabled={disabled}
            className="mt-1 accent-navy-900"
          />
          <span>
            <span className="block text-sm font-semibold">{roleLabels[role]}</span>
            <span className="block text-xs text-navy-500">{roleDescriptions[role]}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

const roleDescriptions: Record<AssignableRole, string> = {
  SYSTEM_ADMIN: "Accounts, authentication, health, backups, and audit review.",
  ACADEMIC_REGISTRAR: "Terms, courses, enrollments, and delivery schedules.",
  EXAM_OFFICER: "Assessment oversight and grading outcomes.",
  INSTRUCTOR: "Course delivery, assessment authoring, and grading.",
  STUDENT: "Course materials, assessments, submissions, and scores.",
};

function ModalActions({
  onCancel,
  pending,
  submitLabel,
  disabled = false,
  onSubmit,
}: {
  onCancel: () => void;
  pending: boolean;
  submitLabel: string;
  disabled?: boolean;
  onSubmit?: () => void;
}) {
  return (
    <div className="flex justify-end gap-2 border-t border-navy-200 pt-4">
      <button type="button" onClick={onCancel} className="btn btn-secondary">
        Cancel
      </button>
      <button
        type={onSubmit ? "button" : "submit"}
        onClick={onSubmit}
        disabled={pending || disabled}
        className="btn btn-primary disabled:opacity-50"
      >
        {pending ? "Working…" : submitLabel}
      </button>
    </div>
  );
}

function RolesDialog({
  user,
  pending,
  onClose,
  onSubmit,
}: {
  user: AdminUser;
  pending: boolean;
  onClose: () => void;
  onSubmit: (roles: AssignableRole[], reason: string) => void;
}) {
  const defaults = (user.roles.length ? user.roles : [user.systemRole]).filter(
    (role): role is AssignableRole => roles.includes(role as AssignableRole),
  );
  const [selected, setSelected] = useState<AssignableRole[]>(defaults);
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const requiresReason = selected.includes("SYSTEM_ADMIN") && !defaults.includes("SYSTEM_ADMIN");
  return (
    <Dialog title={`Assign roles — ${user.displayName}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(selected, reason);
        }}
        className="space-y-4"
      >
        {user.id ? <p className="text-sm text-navy-600">{user.displayName}</p> : null}
        <div className="grid gap-2 sm:grid-cols-2">
          {roles.map((role) => (
            <label
              key={role}
              className="flex items-start gap-2 rounded-sm border border-navy-200 p-3"
            >
              <input
                type="checkbox"
                checked={selected.includes(role)}
                onChange={(event) =>
                  setSelected((value) =>
                    event.target.checked ? [...value, role] : value.filter((item) => item !== role),
                  )
                }
                className="mt-1 accent-navy-900"
              />
              <span>
                <span className="block text-sm font-semibold">{roleLabels[role]}</span>
                <span className="text-xs text-navy-500">{roleDescriptions[role]}</span>
              </span>
            </label>
          ))}
        </div>
        {requiresReason ? (
          <label className="block text-sm">
            Reason for System Admin role{" "}
            <textarea
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={2}
              className="field-control mt-1 w-full"
            />
          </label>
        ) : null}
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => setAcknowledged(event.target.checked)}
            className="mt-1 accent-navy-900"
          />
          I confirm this role change is authorized.
        </label>
        <ModalActions
          onCancel={onClose}
          pending={pending}
          submitLabel="Save Roles"
          disabled={!acknowledged || !selected.length || (requiresReason && !reason.trim())}
        />
      </form>
    </Dialog>
  );
}

function StatusDialog({
  user,
  pending,
  onClose,
  onSubmit,
}: {
  user: AdminUser;
  pending: boolean;
  onClose: () => void;
  onSubmit: (status: Exclude<AccountStatus, "PENDING">, reason: string) => void;
}) {
  const [status, setStatus] = useState<AccountStatus>(accountStatus(user));
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  return (
    <Dialog title={`Account status — ${user.displayName}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (status !== "PENDING") onSubmit(status, reason);
        }}
        className="space-y-4"
      >
        <label className="block text-sm font-medium">
          Status
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as AccountStatus)}
            className="field-control mt-1 w-full"
          >
            {status === "PENDING" ? (
              <option value="PENDING" disabled>
                Pending activation
              </option>
            ) : null}
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="TRANSFERRED">Transferred</option>
          </select>
        </label>
        {status === "SUSPENDED" ? (
          <p className="notice notice-warning">Suspending immediately logs out active sessions.</p>
        ) : null}
        <label className="block text-sm">
          Reason{" "}
          <textarea
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            className="field-control mt-1 w-full"
          />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => setAcknowledged(event.target.checked)}
            className="mt-1 accent-navy-900"
          />
          I understand this account access change.
        </label>
        <ModalActions
          onCancel={onClose}
          pending={pending}
          submitLabel="Confirm Status Change"
          disabled={!acknowledged || !reason.trim() || status === accountStatus(user)}
        />
      </form>
    </Dialog>
  );
}

function ResetDialog({
  user,
  pending,
  onClose,
  onSubmit,
}: {
  user: AdminUser;
  pending: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  return (
    <Dialog title={`Reset credentials — ${user.displayName}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(reason);
        }}
        className="space-y-4"
      >
        <p className="notice notice-warning">
          This creates a new temporary password, clears lockout counters, and immediately revokes
          active sessions.
        </p>
        <label className="block text-sm">
          Reason{" "}
          <textarea
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            className="field-control mt-1 w-full"
          />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => setAcknowledged(event.target.checked)}
            className="mt-1 accent-navy-900"
          />
          I confirm this credential reset is authorized.
        </label>
        <ModalActions
          onCancel={onClose}
          pending={pending}
          submitLabel="Reset Password & Clear Lockout"
          disabled={!acknowledged || !reason.trim()}
        />
      </form>
    </Dialog>
  );
}

function ReissuePinDialog({
  user,
  pending,
  onClose,
  onSubmit,
}: {
  user: AdminUser;
  pending: boolean;
  onClose: () => void;
  onSubmit: (input: {
    reason: string;
    identityVerified: true;
    verificationReference: string;
  }) => void;
}) {
  const [reason, setReason] = useState("");
  const [verificationReference, setVerificationReference] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  return (
    <Dialog title={`Reissue student PIN — ${user.displayName}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({ reason, identityVerified: true, verificationReference });
        }}
        className="space-y-4"
      >
        <p className="notice notice-warning">
          A new five-digit PIN replaces the previous one immediately and revokes all active
          sessions. The old PIN cannot be retrieved; this is an assisted recovery after identity
          verification.
        </p>
        <label className="block text-sm">
          Identity verification reference (ID / registration record){" "}
          <input
            required
            maxLength={120}
            value={verificationReference}
            onChange={(event) => setVerificationReference(event.target.value)}
            className="field-control mt-1 w-full"
          />
        </label>
        <label className="block text-sm">
          Reason{" "}
          <textarea
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            className="field-control mt-1 w-full"
          />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => setAcknowledged(event.target.checked)}
            className="mt-1 accent-navy-900"
          />
          I have verified the student&apos;s identity in person and will record the handover.
        </label>
        <ModalActions
          onCancel={onClose}
          pending={pending}
          submitLabel="Reissue PIN"
          disabled={!acknowledged || !reason.trim() || !verificationReference.trim()}
        />
      </form>
    </Dialog>
  );
}
