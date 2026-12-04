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
      <aside className="border-b border-slate-200 bg-white lg:min-h-screen lg:border-r lg:border-b-0">
        <div className="flex items-center gap-3 px-6 py-5">
          <span className="grid size-9 place-items-center rounded-lg bg-navy-900 text-sm font-bold text-white">
            ENC
          </span>
          <div>
            <p className="text-sm font-semibold">ENC LMS</p>
            <p className="text-xs text-slate-500">Eastern Naval Command</p>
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
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                  isActive
                    ? "bg-navy-100 text-navy-900"
                    : "text-slate-600 hover:bg-navy-50 hover:text-navy-900",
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
              <div className="grid size-9 place-items-center rounded-full bg-navy-100 text-sm font-semibold text-navy-800">
                {user ? getInitials(user.displayName) : "?"}
              </div>
              <button
                type="button"
                title="Sign out"
                aria-label="Sign out"
                disabled={signOut.isPending}
                onClick={() => signOut.mutate()}
                className="grid size-9 place-items-center rounded-md border border-slate-200 text-slate-500 hover:bg-navy-50 hover:text-navy-900 disabled:opacity-50"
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
