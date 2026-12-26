import React, { useEffect, useState } from 'react';
import { KeyRound, Plus, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { adminApiFetch } from '../api';
import {
  formatShortDate,
  ROLE_LABELS,
  type CrmRole,
  type TeamAccountRecord,
  type TeamMemberRecord,
} from '../crmTypes';

export const TeamModule: React.FC<{ role: CrmRole }> = ({ role }) => {
  const isOwner = role === 'owner';
  const [members, setMembers] = useState<TeamMemberRecord[]>([]);
  const [accounts, setAccounts] = useState<TeamAccountRecord[]>([]);
  const [tab, setTab] = useState<'directory' | 'accounts'>('directory');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showMemberModal, setShowMemberModal] = useState(false);
  const [memberForm, setMemberForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: 'team_member' as CrmRole,
    jobTitle: '',
    department: 'Delivery',
    capacityHoursPerWeek: 40,
    skills: '',
    notes: '',
  });

  const [showAccountModal, setShowAccountModal] = useState(false);
  const [accountForm, setAccountForm] = useState({
    username: '',
    password: '',
    displayName: '',
    email: '',
    role: 'team_member' as 'account_manager' | 'team_member' | 'finance',
    department: '',
    phone: '',
  });

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 3500);
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const mRes = await adminApiFetch<{ teamMembers: TeamMemberRecord[] }>('/api/v1/team-members');
      setMembers(mRes.teamMembers);
      if (isOwner) {
        const aRes = await adminApiFetch<{ accounts: TeamAccountRecord[] }>('/api/v1/team/accounts');
        setAccounts(aRes.accounts);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load team data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [isOwner]);

  const submitMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await adminApiFetch<{ teamMember: TeamMemberRecord }>('/api/v1/team-members', {
        method: 'POST',
        body: {
          ...memberForm,
          skills: memberForm.skills.split(',').map((s) => s.trim()).filter(Boolean),
        },
      });
      setMembers((prev) => [{ ...res.teamMember, workload: { openTasks: 0, completedTasks: 0, activeProjects: 0, openRequests: 0 } }, ...prev]);
      setShowMemberModal(false);
      setMemberForm({ fullName: '', email: '', phone: '', role: 'team_member', jobTitle: '', department: 'Delivery', capacityHoursPerWeek: 40, skills: '', notes: '' });
      flash(`Added ${res.teamMember.fullName} to the team directory.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add team member.');
    }
  };

  const submitAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await adminApiFetch<{ account: TeamAccountRecord }>('/api/v1/team/accounts', {
        method: 'POST',
        body: accountForm,
      });
      setAccounts((prev) => [res.account, ...prev]);
      setShowAccountModal(false);
      setAccountForm({ username: '', password: '', displayName: '', email: '', role: 'team_member', department: '', phone: '' });
      flash(`Created ${ROLE_LABELS[res.account.role]} login for "${res.account.username}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create login account.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-[var(--ink-primary)]">Team Management</h2>
          <p className="text-sm text-[var(--ink-muted)]">
            Manage team profiles, roles, live workload across tasks/projects, and role-scoped login accounts.
          </p>
        </div>
        {isOwner && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowMemberModal(true)} className="crm-btn-primary">
              <Plus className="w-3.5 h-3.5" /> Add Member
            </button>
            <button type="button" onClick={() => setShowAccountModal(true)} className="crm-btn-secondary">
              <KeyRound className="w-3.5 h-3.5" /> Create Login
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-4 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-300">
          {error}
        </div>
      )}

      {isOwner && (
        <div className="flex gap-2 border-b border-[var(--border-subtle)] pb-2">
          <button
            type="button"
            onClick={() => setTab('directory')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'directory' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-secondary)]'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Team Directory ({members.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('accounts')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'accounts' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--ink-secondary)]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Role Login Accounts ({accounts.length})
          </button>
        </div>
      )}

      {loading ? (
        <div className="crm-card p-10 text-center text-sm text-[var(--ink-muted)]">Loading team...</div>
      ) : tab === 'directory' ? (
        members.length === 0 ? (
          <div className="crm-card p-10 text-center text-sm text-[var(--ink-muted)]">
            No team members added yet. Add members to assign leads, deals, projects, tasks, and client requests.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {members.map((m) => {
              const wl = m.workload || { openTasks: 0, completedTasks: 0, activeProjects: 0, openRequests: 0 };
              const loadPct = Math.min(100, Math.round(((wl.openTasks + wl.openRequests) / Math.max(1, 8)) * 100));
              return (
                <div key={m.id} className="crm-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-[10px] uppercase font-bold text-[var(--accent)]">
                        {ROLE_LABELS[m.role] || m.role} · {m.department}
                      </p>
                      <h3 className="text-base font-bold text-[var(--ink-primary)] mt-0.5">{m.fullName}</h3>
                      <p className="text-xs text-[var(--ink-muted)]">{m.jobTitle || m.email}</p>
                    </div>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApiFetch(`/api/v1/team-members/${m.id}`, { method: 'DELETE' });
                          setMembers((prev) => prev.filter((x) => x.id !== m.id));
                        }}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        title="Remove member"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs bg-[var(--bg-page)] rounded-lg p-2.5">
                    <div>
                      <p className="font-bold tabular-nums text-[var(--ink-primary)]">{wl.openTasks}</p>
                      <p className="text-[10px] text-[var(--ink-muted)]">Open Tasks</p>
                    </div>
                    <div>
                      <p className="font-bold tabular-nums text-[var(--ink-primary)]">{wl.activeProjects}</p>
                      <p className="text-[10px] text-[var(--ink-muted)]">Projects</p>
                    </div>
                    <div>
                      <p className="font-bold tabular-nums text-[var(--ink-primary)]">{wl.openRequests}</p>
                      <p className="text-[10px] text-[var(--ink-muted)]">Requests</p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono text-[var(--ink-muted)]">
                      <span>Workload</span>
                      <span>{loadPct}% · {m.capacityHoursPerWeek}h/wk</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${loadPct >= 80 ? 'bg-rose-500' : loadPct >= 50 ? 'bg-amber-500' : 'bg-[var(--accent)]'}`}
                        style={{ width: `${loadPct}%` }}
                      />
                    </div>
                  </div>

                  {m.skills && m.skills.length > 0 && (
                    <p className="text-[11px] text-[var(--ink-secondary)] pt-1 border-t border-[var(--border-subtle)]">
                      {m.skills.join(' · ')}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="crm-card overflow-x-auto">
          {accounts.length === 0 ? (
            <p className="p-10 text-center text-sm text-[var(--ink-muted)]">
              No team login accounts created yet. Click &ldquo;Create Login&rdquo; to give an Account Manager, Team Member, or Finance user role-scoped access.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-page)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                <tr>
                  <th className="p-3">Display Name</th>
                  <th className="p-3">Username</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Created</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {accounts.map((a) => (
                  <tr key={a.id}>
                    <td className="p-3 font-semibold text-[var(--ink-primary)]">{a.displayName}</td>
                    <td className="p-3 font-mono">{a.username}</td>
                    <td className="p-3">
                      <select
                        value={a.role}
                        onChange={async (e) => {
                          const res = await adminApiFetch<{ account: TeamAccountRecord }>(`/api/v1/team/accounts/${a.id}`, {
                            method: 'PATCH',
                            body: { role: e.target.value },
                          });
                          setAccounts((prev) => prev.map((x) => (x.id === a.id ? { ...x, ...res.account } : x)));
                        }}
                        className="crm-input crm-input-sm w-auto"
                      >
                        <option value="account_manager">Account Manager</option>
                        <option value="team_member">Team Member</option>
                        <option value="finance">Finance</option>
                      </select>
                    </td>
                    <td className={`p-3 font-mono text-[10px] uppercase font-bold ${a.isActive ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {a.isActive ? 'Active' : 'Disabled'}
                    </td>
                    <td className="p-3 font-mono text-[11px] text-[var(--ink-muted)]">{formatShortDate(a.createdAt)}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await adminApiFetch<{ account: TeamAccountRecord }>(`/api/v1/team/accounts/${a.id}`, {
                            method: 'PATCH',
                            body: { isActive: !a.isActive },
                          });
                          setAccounts((prev) => prev.map((x) => (x.id === a.id ? { ...x, ...res.account } : x)));
                        }}
                        className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {a.isActive ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {showMemberModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={submitMember} className="crm-card crm-modal-enter max-w-lg w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold">Add Team Member</h3>
              <button type="button" onClick={() => setShowMemberModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="min-w-0"><label className="crm-label">Full Name *</label><input required className="crm-input" value={memberForm.fullName} onChange={(e) => setMemberForm({ ...memberForm, fullName: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Email *</label><input required type="email" className="crm-input" value={memberForm.email} onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Phone</label><input className="crm-input" value={memberForm.phone} onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })} /></div>
              <div className="min-w-0">
                <label className="crm-label">Role</label>
                <select className="crm-input" value={memberForm.role} onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value as CrmRole })}>
                  <option value="account_manager">Account Manager</option>
                  <option value="team_member">Team Member</option>
                  <option value="finance">Finance</option>
                  <option value="owner">Owner</option>
                </select>
              </div>
              <div className="min-w-0"><label className="crm-label">Job Title</label><input className="crm-input" placeholder="e.g. AI Engineer" value={memberForm.jobTitle} onChange={(e) => setMemberForm({ ...memberForm, jobTitle: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Department</label><input className="crm-input" value={memberForm.department} onChange={(e) => setMemberForm({ ...memberForm, department: e.target.value })} /></div>
              <div className="min-w-0"><label className="crm-label">Weekly Capacity (hrs)</label><input type="number" min={1} max={100} className="crm-input" value={memberForm.capacityHoursPerWeek} onChange={(e) => setMemberForm({ ...memberForm, capacityHoursPerWeek: Number(e.target.value) })} /></div>
              <div className="min-w-0"><label className="crm-label">Skills (comma separated)</label><input className="crm-input" placeholder="React, AI Agents" value={memberForm.skills} onChange={(e) => setMemberForm({ ...memberForm, skills: e.target.value })} /></div>
            </div>
            <div className="min-w-0"><label className="crm-label">Notes</label><textarea rows={2} className="crm-input" value={memberForm.notes} onChange={(e) => setMemberForm({ ...memberForm, notes: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowMemberModal(false)} className="crm-btn-secondary">Cancel</button>
              <button type="submit" className="crm-btn-primary">Save Member</button>
            </div>
          </form>
        </div>
      )}

      {showAccountModal && (
        <div className="crm-backdrop-fade fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <form onSubmit={submitAccount} className="crm-card crm-modal-enter max-w-md w-full max-h-[88dvh] overflow-y-auto my-4 sm:my-auto p-5 sm:p-6 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold">Create Team Login Account</h3>
              <button type="button" onClick={() => setShowAccountModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="min-w-0"><label className="crm-label">Display Name *</label><input required className="crm-input" value={accountForm.displayName} onChange={(e) => setAccountForm({ ...accountForm, displayName: e.target.value })} /></div>
            <div className="min-w-0"><label className="crm-label">Username *</label><input required minLength={3} className="crm-input" value={accountForm.username} onChange={(e) => setAccountForm({ ...accountForm, username: e.target.value })} /></div>
            <div className="min-w-0"><label className="crm-label">Role *</label><select className="crm-input" value={accountForm.role} onChange={(e) => setAccountForm({ ...accountForm, role: e.target.value as typeof accountForm.role })}><option value="account_manager">Account Manager</option><option value="team_member">Team Member</option><option value="finance">Finance</option></select></div>
            <div className="min-w-0"><label className="crm-label">Password (10+ chars, letters + number/symbol) *</label><input required type="password" minLength={10} className="crm-input" value={accountForm.password} onChange={(e) => setAccountForm({ ...accountForm, password: e.target.value })} /></div>
            <div className="min-w-0"><label className="crm-label">Email (optional)</label><input type="email" className="crm-input" value={accountForm.email} onChange={(e) => setAccountForm({ ...accountForm, email: e.target.value })} /></div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAccountModal(false)} className="crm-btn-secondary">Cancel</button>
              <button type="submit" className="crm-btn-primary">Create Account</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
