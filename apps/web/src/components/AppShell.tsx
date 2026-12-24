import type { SystemRole } from "@enc/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  FileWarning,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { authKeys, useCurrentUser } from "../auth/auth-hooks";
import { logout } from "../lib/api";
import { hasAnyRole } from "../lib/roles";

const baseNavigation: Array<{
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  roles: SystemRole[];
}> = [
  {
    label: "Dashboard",
    to: "/",
    icon: LayoutDashboard,
    roles: ["SYSTEM_ADMIN", "ACADEMIC_REGISTRAR", "EXAM_OFFICER", "INSTRUCTOR", "STUDENT", "ADMIN"],
  },
  {
    label: "Courses",
    to: "/courses",
    icon: BookOpen,
    roles: ["ACADEMIC_REGISTRAR", "EXAM_OFFICER", "INSTRUCTOR", "STUDENT", "ADMIN"],
  },
  {
    label: "Assignments",
    to: "/assignments",
    icon: ClipboardList,
    roles: ["INSTRUCTOR", "STUDENT"],
  },
  {
    label: "Tests & quizzes",
    to: "/quizzes",
    icon: ClipboardCheck,
    roles: ["ACADEMIC_REGISTRAR", "EXAM_OFFICER", "INSTRUCTOR", "STUDENT"],
  },
  {
    label: "Gradebook",
    to: "/gradebook",
    icon: GraduationCap,
    roles: ["EXAM_OFFICER", "INSTRUCTOR", "STUDENT"],
  },
  {
    label: "Official Results",
    to: "/official-results",
    icon: Award,
    roles: ["STUDENT"],
  },
  {
    label: "User management",
    to: "/admin",
    icon: Settings,
    roles: ["SYSTEM_ADMIN", "ADMIN"],
  },
];

const adminNavigation = [
  { label: "Dashboard", to: "/", icon: LayoutDashboard, permission: "system:health_read" },
  { label: "Users & Roles", to: "/admin/users", icon: Users, permission: "user:read" },
  { label: "Audit Logs", to: "/admin/audit-logs", icon: ShieldCheck, permission: "audit:read" },
  {
    label: "System Health",
    to: "/admin/system-health",
    icon: Activity,
    permission: "system:health_read",
  },
] as const;

const registrarNavigation = [
  {
    label: "Registrar Dashboard",
    to: "/registrar",
    icon: LayoutDashboard,
    permission: "course:structure_read" as const,
  },
  {
    label: "Student Registration",
    to: "/registrar/students",
    icon: Users,
    permission: "candidate:register" as const,
  },
  {
    label: "Promotional Courses & Subjects",
    to: "/registrar/courses",
    icon: BookOpen,
    permission: "course:structure_manage" as const,
    wrap: true,
  },
  {
    label: "Enrollments",
    to: "/registrar/enrollments",
    icon: UserCheck,
    permission: "enrollment:manage" as const,
  },
  {
    label: "Instructor Assignments",
    to: "/registrar/assignments",
    icon: ClipboardList,
    permission: "course:structure_read" as const,
  },
  {
    label: "Exam Schedule",
    to: "/registrar/exam-schedule",
    icon: CalendarClock,
    permission: "exam:schedule" as const,
  },
  {
    label: "Course Results",
    to: "/registrar/results",
    icon: GraduationCap,
    permission: "results:read" as const,
  },
] as const;

const examOfficerNavigation = [
  {
    label: "Exam Officer Dashboard",
    to: "/exam-officer",
    icon: LayoutDashboard,
    permission: "assessment:approve" as const,
    wrap: true,
  },
  {
    label: "Assessment Approvals",
    to: "/exam-officer/approvals",
    icon: ClipboardCheck,
    permission: "assessment:approve" as const,
    wrap: true,
  },
  {
    label: "Exam Schedule",
    to: "/exam-officer/exam-schedule",
    icon: CalendarClock,
    permission: "exam:schedule" as const,
  },
  {
    label: "Course Results Submissions",
    to: "/exam-officer/results-submissions",
    icon: ClipboardList,
    permission: "results:read" as const,
    wrap: true,
  },
  {
    label: "Final Grade Management",
    to: "/exam-officer/final-grades",
    icon: GraduationCap,
    permission: "results:verify" as const,
    wrap: true,
  },
  {
    label: "Correction Requests",
    to: "/exam-officer/corrections",
    icon: FileWarning,
    permission: "results:verify" as const,
    wrap: true,
  },
  {
    label: "Results Verification & Approval",
    to: "/exam-officer/results-approval",
    icon: ShieldCheck,
    permission: "results:approve" as const,
    wrap: true,
  },
  {
    label: "Examination Reports",
    to: "/exam-officer/reports",
    icon: BarChart3,
    permission: "results:read" as const,
  },
  {
    label: "Audit Trail",
    to: "/exam-officer/audit",
    icon: Activity,
    permission: "audit:read" as const,
  },
] as const;

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const [collapsed, setCollapsed] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const signOut = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(authKeys.me, null);
      navigate("/login", { replace: true });
    },
  });

  const isAdminWorkspace = user?.permissions?.includes("system:health_read") ?? false;
  const navigation = isAdminWorkspace
    ? adminNavigation.filter((item) => user?.permissions?.includes(item.permission))
    : hasAnyRole(user, ["ACADEMIC_REGISTRAR"])
      ? registrarNavigation.filter((item) => user?.permissions?.includes(item.permission))
      : hasAnyRole(user, ["EXAM_OFFICER"])
        ? examOfficerNavigation.filter((item) => user?.permissions?.includes(item.permission))
        : baseNavigation.filter((item) => hasAnyRole(user, item.roles));
  const currentPage =
    navigation
      .filter((item) =>
        item.to === "/"
          ? location.pathname === "/"
          : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
      )
      .sort((a, b) => b.to.length - a.to.length)[0]?.label ?? "Workspace";

  return (
    <div
      className={[
        "min-h-screen bg-navy-50 text-navy-900 lg:grid lg:h-dvh lg:overflow-hidden",
        collapsed ? "lg:grid-cols-[76px_1fr]" : "lg:grid-cols-[248px_1fr]",
      ].join(" ")}
    >
      <a
        href="#main-content"
        className="sr-only z-50 bg-gold-300 px-4 py-2 font-semibold text-navy-950 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      <aside className="border-b border-navy-800 bg-navy-950 text-white lg:flex lg:h-dvh lg:min-h-0 lg:flex-col lg:border-r lg:border-b-0">
        <div className={["px-4 py-5 lg:px-5 lg:shrink-0", collapsed ? "lg:px-3" : ""].join(" ")}>
          <div className="flex items-start justify-between gap-3">
            <div className={["min-w-0", collapsed ? "lg:hidden" : ""].join(" ")}>
              <div className="mb-4 w-full max-w-[188px] rounded-sm bg-white p-2">
                <img
                  src="/images/eastern-naval-command-logo.png"
                  alt="Eastern Naval Command"
                  width={470}
                  height={124}
                  className="h-auto w-full"
                />
              </div>
              <div className="flex items-center gap-3">
                <img
                  src="/images/ltslogo.png"
                  alt="Leadership Training School crest"
                  width={167}
                  height={163}
                  className="size-9 shrink-0 rounded-sm bg-white object-contain p-0.5"
                />
                <div className="min-w-0">
                  <p className="text-[15px] leading-snug font-semibold">
                    Leadership Training School
                  </p>
                  <p className="mt-0.5 text-[13px] text-white/65">Eastern Naval Command</p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCollapsed((value) => !value)}
              className="pressable hidden size-11 shrink-0 place-items-center rounded-sm border border-white/15 text-white/70 hover:bg-navy-800 hover:text-white lg:grid"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen aria-hidden="true" className="size-4" />
              ) : (
                <PanelLeftClose aria-hidden="true" className="size-4" />
              )}
            </button>
          </div>
          {collapsed ? (
            <div className="mt-2 hidden justify-center lg:flex">
              <div className="grid size-11 place-items-center rounded-sm bg-white p-1.5">
                <img
                  src="/images/eastern-naval-command-logo.png"
                  alt="Eastern Naval Command"
                  width={470}
                  height={124}
                  className="h-auto w-full"
                />
              </div>
            </div>
          ) : null}
        </div>

        <nav
          aria-label="Main navigation"
          className="flex gap-1 overflow-x-auto px-3 pb-3 lg:block lg:min-h-0 lg:flex-1 lg:space-y-1 lg:overflow-y-auto lg:px-3 lg:pb-5"
        >
          {navigation.map(({ label, to, icon: Icon, ...item }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/" || to === "/registrar" || to === "/exam-officer"}
              title={label}
              className={({ isActive }) =>
                [
                  "pressable group flex min-h-11 items-center gap-3 rounded-sm px-3 py-2 text-sm font-medium",
                  "wrap" in item && item.wrap ? "whitespace-normal" : "whitespace-nowrap",
                  collapsed ? "lg:justify-center lg:px-0" : "",
                  isActive
                    ? "bg-white text-navy-950"
                    : "text-white/75 hover:bg-navy-800 hover:text-white",
                ].join(" ")
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    aria-hidden="true"
                    className={[
                      "size-4 shrink-0",
                      isActive ? "text-gold-700" : "text-white/55 group-hover:text-gold-300",
                    ].join(" ")}
                  />
                  <span
                    className={[
                      "min-w-0",
                      collapsed ? "lg:sr-only" : "",
                      "wrap" in item && item.wrap ? "break-words" : "",
                    ].join(" ")}
                  >
                    {label}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 lg:flex lg:h-dvh lg:min-h-0 lg:flex-col">
        <header className="border-b border-navy-200 bg-white px-4 py-4 sm:px-6 lg:shrink-0">
          <div className="mx-auto flex max-w-[1360px] items-center justify-end gap-4">
            <h1 className="sr-only">{currentPage}</h1>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm leading-tight font-semibold text-navy-900">
                  {user?.displayName ?? "Loading"}
                </p>
                <p className="mt-0.5 text-xs text-navy-600">{user?.email ?? ""}</p>
              </div>
              <div
                className="grid size-10 place-items-center rounded-sm border border-navy-200 bg-navy-50 text-sm font-semibold text-navy-800"
                role="img"
                aria-label={user?.displayName ?? "User"}
              >
                {user ? getInitials(user.displayName) : "?"}
              </div>
              <button
                type="button"
                title="Sign out"
                aria-label="Sign out"
                disabled={signOut.isPending}
                onClick={() => setConfirmSignOut(true)}
                className="pressable grid size-11 place-items-center rounded-sm border border-navy-200 text-navy-600 hover:border-navy-400 hover:bg-navy-50 hover:text-navy-950 disabled:opacity-50"
              >
                <LogOut aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
        </header>

        {confirmSignOut ? (
          <div className="fixed inset-0 z-50 grid place-items-center p-4">
            <button
              type="button"
              aria-label="Close dialog"
              onClick={() => {
                if (!signOut.isPending) setConfirmSignOut(false);
              }}
              className="absolute inset-0 cursor-default bg-black/40"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="sign-out-title"
              className="relative w-full max-w-sm border border-navy-200 bg-white p-6"
            >
              <h2 id="sign-out-title" className="text-lg font-semibold text-navy-950">
                Sign out?
              </h2>
              <p className="mt-2 text-sm leading-6 text-navy-600">
                You will need to sign in again to access the learning portal.
              </p>
              {signOut.isError ? (
                <p className="notice notice-danger mt-4">Sign out failed. Please try again.</p>
              ) : null}
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={signOut.isPending}
                  onClick={() => setConfirmSignOut(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={signOut.isPending}
                  onClick={() => signOut.mutate()}
                >
                  {signOut.isPending ? "Signing out…" : "Sign out"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        <main
          id="main-content"
          className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 sm:py-8 lg:min-h-0 lg:w-full lg:flex-1 lg:overflow-y-auto"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
