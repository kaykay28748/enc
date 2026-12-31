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
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { authKeys, useCurrentUser } from "../auth/auth-hooks";
import { logout } from "../lib/api";
import { hasAnyRole } from "../lib/roles";
import { ActiveNavIndicator, TactileButton } from "./motion";
import { MOTION_EASE } from "./motion/transitions";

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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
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

  useEffect(() => {
    void location.pathname;
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen && !confirmSignOut) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileNavOpen, confirmSignOut]);

  useEffect(() => {
    if (!mobileNavOpen && !confirmSignOut) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (confirmSignOut && !signOut.isPending) setConfirmSignOut(false);
      else setMobileNavOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen, confirmSignOut, signOut.isPending]);

  useEffect(() => {
    if (mobileNavOpen) mobileCloseRef.current?.focus();
  }, [mobileNavOpen]);

  return (
    <div className="min-h-dvh bg-navy-50 text-navy-900 lg:grid lg:h-dvh lg:grid-cols-[auto_1fr] lg:overflow-hidden">
      <a
        href="#main-content"
        className="sr-only z-[60] bg-gold-300 px-4 py-2 font-semibold text-navy-950 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 76 : 248 }}
        transition={{ duration: 0.24, ease: MOTION_EASE }}
        className="hidden overflow-hidden border-r border-navy-800 bg-navy-950 text-white lg:flex lg:h-dvh lg:min-h-0 lg:flex-col"
      >
        <div
          className={[
            "shrink-0 py-5",
            collapsed ? "px-3" : "px-5",
          ].join(" ")}
        >
          <div className={collapsed ? "flex justify-center" : "flex justify-end"}>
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
            <motion.div
              key="sidebar-brand-collapsed"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="mt-3 flex justify-center"
            >
              <div className="grid size-11 place-items-center rounded-sm bg-white p-1.5">
                <img
                  src="/images/eastern-naval-command-logo.png"
                  alt="Eastern Naval Command"
                  width={470}
                  height={124}
                  className="h-auto w-full"
                />
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="sidebar-brand-expanded"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="mt-4 min-w-0"
            >
              <div className="w-full rounded-sm bg-white p-2">
                <img
                  src="/images/eastern-naval-command-logo.png"
                  alt="Eastern Naval Command"
                  width={470}
                  height={124}
                  className="h-auto w-full"
                />
              </div>
              <div className="mt-4 flex items-center gap-3">
                <img
                  src="/images/ltslogo.png"
                  alt="Leadership Training School crest"
                  width={167}
                  height={163}
                  className="block size-10 shrink-0 rounded-sm bg-white object-contain p-0.5"
                />
                <div className="min-w-0">
                  <p className="text-[15px] leading-snug font-semibold">
                    Leadership Training School
                  </p>
                  <p className="mt-0.5 text-[13px] leading-snug text-white/65">Eastern Naval Command</p>
                </div>
              </div>
            </motion.div>
          )}
        </div>

        <LayoutGroup id="app-sidebar">
          <nav
            aria-label="Main navigation"
            className="flex-1 space-y-1 overflow-y-auto px-3 pb-5 lg:min-h-0"
          >
            {navigation.map(({ label, to, icon: Icon, ...item }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/" || to === "/registrar" || to === "/exam-officer"}
                title={label}
                className={({ isActive }) =>
                  [
                    "pressable group relative flex min-h-11 items-center gap-3 overflow-hidden rounded-sm px-3 py-2 text-sm font-medium",
                    isActive ? "text-navy-950" : "text-white/75 hover:bg-navy-800 hover:text-white",
                  ].join(" ")
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive ? (
                      <ActiveNavIndicator className="absolute inset-0 rounded-sm bg-white" />
                    ) : null}
                    <Icon
                      aria-hidden="true"
                      className={[
                        "relative z-10 size-4 shrink-0",
                        isActive ? "text-gold-700" : "text-white/55 group-hover:text-gold-300",
                      ].join(" ")}
                    />
                    <motion.span
                      initial={false}
                      animate={{ opacity: collapsed ? 0 : 1, maxWidth: collapsed ? 0 : 180 }}
                      transition={{ duration: 0.2, ease: MOTION_EASE }}
                      aria-hidden={collapsed}
                      className={[
                        "relative z-10 min-w-0 overflow-hidden",
                        "wrap" in item && item.wrap ? "break-words" : "whitespace-nowrap",
                      ].join(" ")}
                    >
                      {label}
                    </motion.span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </LayoutGroup>
      </motion.aside>

      <AnimatePresence>
        {mobileNavOpen ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.button
              type="button"
              aria-hidden="true"
              tabIndex={-1}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="absolute inset-0 bg-navy-950/45"
              onClick={() => setMobileNavOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.24, ease: MOTION_EASE }}
              className="relative flex h-dvh w-[min(84vw,320px)] flex-col border-r border-navy-800 bg-navy-950 text-white"
            >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-sm bg-white p-1.5">
                  <img
                    src="/images/ltslogo.png"
                    alt="Leadership Training School crest"
                    width={167}
                    height={163}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">Leadership Training School</p>
                  <p className="truncate text-xs text-white/65">Eastern Naval Command</p>
                </div>
              </div>
              <button
                ref={mobileCloseRef}
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="pressable grid size-11 shrink-0 place-items-center rounded-sm border border-white/15 text-white/75 hover:bg-navy-800 hover:text-white"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            <LayoutGroup id="app-mobile-nav">
              <nav
                id="mobile-navigation"
                aria-label="Main navigation"
                className="flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4"
              >
                {navigation.map(({ label, to, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === "/" || to === "/registrar" || to === "/exam-officer"}
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) =>
                      [
                        "pressable relative flex min-h-11 items-center gap-3 rounded-sm px-3 py-2 text-sm font-medium",
                        isActive
                          ? "text-navy-950"
                          : "text-white/75 hover:bg-navy-800 hover:text-white",
                      ].join(" ")
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive ? (
                          <ActiveNavIndicator className="absolute inset-0 rounded-sm bg-white" />
                        ) : null}
                        <Icon
                          aria-hidden="true"
                          className={[
                            "relative z-10 size-4 shrink-0",
                            isActive ? "text-gold-700" : "text-white/55",
                          ].join(" ")}
                        />
                        <span className="relative z-10 min-w-0 break-words">{label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </nav>
            </LayoutGroup>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <div className="min-w-0 lg:flex lg:h-dvh lg:min-h-0 lg:flex-col">
        <header className="sticky top-0 z-20 border-b border-navy-200 bg-white px-4 py-3 sm:px-6 lg:static lg:py-4 lg:shrink-0">
          <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-3 lg:justify-end lg:gap-4">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <button
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={mobileNavOpen}
                aria-controls="mobile-navigation"
                onClick={() => setMobileNavOpen(true)}
                className="pressable grid size-11 shrink-0 place-items-center rounded-sm border border-navy-200 text-navy-700 hover:bg-navy-50 hover:text-navy-950"
              >
                <Menu aria-hidden="true" className="size-5" />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-navy-500">
                  LTS Portal
                </p>
                <h1 className="truncate text-base font-semibold text-navy-950">{currentPage}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm leading-tight font-semibold text-navy-900">
                  {user?.displayName ?? "Loading"}
                </p>
                <p className="mt-0.5 text-xs text-navy-600">{user?.email ?? ""}</p>
              </div>
              <NavLink
                to="/profile"
                title="Profile"
                aria-label="Profile"
                className="pressable grid size-11 place-items-center rounded-sm border border-navy-900 bg-navy-900 text-sm font-semibold text-white hover:border-navy-800 hover:bg-navy-800"
              >
                {user ? getInitials(user.displayName) : "?"}
              </NavLink>
              <button
                type="button"
                title="Sign out"
                aria-label="Sign out"
                disabled={signOut.isPending}
                onClick={() => setConfirmSignOut(true)}
                className="pressable btn-danger inline-flex size-11 items-center justify-center gap-2 rounded-sm border border-red-900 text-sm font-semibold sm:w-auto sm:px-3.5 disabled:opacity-50"
              >
                <LogOut aria-hidden="true" className="size-4 shrink-0" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </header>

        {confirmSignOut ? (
          <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
            <button
              type="button"
              aria-label="Close dialog"
              onClick={() => {
                if (!signOut.isPending) setConfirmSignOut(false);
              }}
              className="fixed inset-0 cursor-default bg-black/40"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="sign-out-title"
              className="relative my-auto w-full max-w-sm border border-navy-200 bg-white p-6"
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
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <TactileButton
                  type="button"
                  className="btn btn-secondary"
                  disabled={signOut.isPending}
                  onClick={() => setConfirmSignOut(false)}
                >
                  Cancel
                </TactileButton>
                <TactileButton
                  type="button"
                  className="btn btn-primary"
                  disabled={signOut.isPending}
                  onClick={() => signOut.mutate()}
                >
                  {signOut.isPending ? "Signing out…" : "Sign out"}
                </TactileButton>
              </div>
            </div>
          </div>
        ) : null}

        <main
          id="main-content"
          className="mx-auto max-w-[1360px] px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-8 sm:pb-[calc(2rem+env(safe-area-inset-bottom))] lg:min-h-0 lg:w-full lg:flex-1 lg:overflow-y-auto"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
