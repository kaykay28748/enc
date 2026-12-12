import { useCurrentUser } from "../auth/auth-hooks";

export function Profile() {
  const { data: user } = useCurrentUser();
  if (!user) return null;
  return (
    <div className="space-y-6 max-w-2xl">
      <p className="text-sm leading-6 text-navy-600">Your account details. Contact the registrar or administrator for changes to official records.</p>
      <div className="panel-surface p-5 space-y-4">
        <div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Name</p><p className="mt-1 text-sm text-navy-900">{user.displayName}</p></div>
        <div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Email</p><p className="mt-1 text-sm text-navy-900">{user.email}</p></div>
        <div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Role</p><p className="mt-1 text-sm text-navy-900">{(user.roles?.[0] ?? user.systemRole).replaceAll('_',' ')}</p></div>
        {user.serviceNumber ? <div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Service / Student number</p><p className="mt-1 text-sm text-navy-900">{user.serviceNumber}</p></div> : null}
        {user.rank ? <div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Rank</p><p className="mt-1 text-sm text-navy-900">{user.rank}</p></div> : null}
        <div><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Status</p><p className="mt-1 text-sm text-navy-900">{user.isActive ? 'Active' : 'Inactive'}</p></div>
      </div>
    </div>
  );
}
