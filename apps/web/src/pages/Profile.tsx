import { useCurrentUser } from "../auth/auth-hooks";

const detailLabels: Array<{
  key: "displayName" | "email" | "serviceNumber" | "rank";
  label: string;
}> = [
  { key: "displayName", label: "Name" },
  { key: "email", label: "Email" },
  { key: "serviceNumber", label: "Service or student number" },
  { key: "rank", label: "Rank" },
];

export function Profile() {
  const { data: user } = useCurrentUser();
  if (!user) return null;

  return (
    <div className="max-w-3xl space-y-6">
      <header>
        <h2 className="page-title">Profile</h2>
        <p className="page-lede mt-2">
          Your account details. Contact the registrar or an administrator for changes to official
          records.
        </p>
      </header>

      <section className="panel-surface overflow-hidden">
        <div className="grid gap-px bg-navy-200 sm:grid-cols-2">
          {detailLabels.map(({ key, label }) => {
            const value = user[key];
            if (!value) return null;
            return (
              <div key={key} className="bg-white px-5 py-4">
                <p className="text-xs font-semibold text-navy-500">{label}</p>
                <p className="mt-1 text-sm font-medium text-navy-950">{value}</p>
              </div>
            );
          })}
          <div className="bg-white px-5 py-4">
            <p className="text-xs font-semibold text-navy-500">Role</p>
            <p className="mt-1 text-sm font-medium text-navy-950">
              {(user.roles?.[0] ?? user.systemRole).replaceAll("_", " ")}
            </p>
          </div>
          <div className="bg-white px-5 py-4">
            <p className="text-xs font-semibold text-navy-500">Status</p>
            <p className="mt-1 text-sm font-medium text-navy-950">
              {user.isActive ? "Active" : "Inactive"}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
