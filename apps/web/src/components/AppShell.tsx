import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Settings,
} from "lucide-react";
import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { authKeys, useCurrentUser } from "../auth/auth-hooks";
import { logout } from "../lib/api";
import { roleLabels } from "../lib/roles";

const baseNavigation = [
  { label: "Dashboard", to: "/", icon: LayoutDashboard, adminOnly: false },
  { label: "Courses", to: "/courses", icon: BookOpen, adminOnly: false },
  { label: "Assignments", to: "/assignments", icon: ClipboardList, adminOnly: false },
  { label: "Tests & quizzes", to: "/quizzes", icon: ClipboardCheck, adminOnly: false },
  { label: "Gradebook", to: "/gradebook", icon: GraduationCap, adminOnly: false },
  { label: "Admin", to: "/admin", icon: Settings, adminOnly: true },
];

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
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const signOut = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(authKeys.me, null);
      navigate("/login", { replace: true });
    },
  });

  const navigation = baseNavigation.filter(
    (item) => !item.adminOnly || user?.systemRole === "ADMIN",
  );

  return (
    <div className="min-h-screen bg-navy-50 text-navy-900 lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-navy-800 bg-navy-950 text-white lg:min-h-screen lg:border-r lg:border-b-0">
        <div className="px-6 py-5">
          <div className="mb-3 rounded-sm bg-white p-2">
            <img
              src="/images/eastern-naval-command-logo.png"
              alt="Eastern Naval Command logo"
              className="h-auto w-full"
            />
          </div>
          <div>
            <p className="text-sm font-semibold">Leadership Training School</p>
            <p className="text-xs text-white/60">Eastern Naval Command</p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex gap-1 overflow-x-auto px-3 pb-4 lg:block">
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                [
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap",
                  isActive
                    ? "bg-navy-700 text-white"
                    : "text-white/70 hover:bg-navy-800 hover:text-white",
                ].join(" ")
              }
            >
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="min-w-0">
        <header className="border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                {user ? roleLabels[user.systemRole] : "Workspace"}
              </p>
              <h1 className="text-lg font-semibold">Workspace</h1>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium">{user?.displayName ?? "Loading"}</p>
                <p className="text-xs text-slate-500">{user?.email ?? ""}</p>
              </div>
              <div className="grid size-9 place-items-center rounded-full bg-gold-100 text-sm font-semibold text-navy-900">
                {user ? getInitials(user.displayName) : "?"}
              </div>
              <button
                type="button"
                title="Sign out"
                aria-label="Sign out"
                disabled={signOut.isPending}
                onClick={() => signOut.mutate()}
                className="grid size-9 place-items-center rounded-md border border-slate-200 text-slate-500 hover:border-gold-300 hover:bg-gold-50 hover:text-navy-900 disabled:opacity-50"
              >
                <LogOut aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
