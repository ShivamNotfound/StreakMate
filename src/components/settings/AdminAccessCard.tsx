import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Shield, Trash2, UserCheck, UserPlus, UserX } from 'lucide-react';
import { useAuth } from '../../context/auth-context';
import { useToast } from '../../context/toast-context';
import { supabase } from '../../lib/supabase';
import type { AccessStatus, GroupInvite, Profile, UserRole } from '../../types/database';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorBanner } from '../ui/ErrorBanner';
import { UserAvatar } from '../ui/UserAvatar';

export function AdminAccessCard() {
  const { profile } = useAuth();
  const toast = useToast();
  const [members, setMembers] = useState<Profile[]>([]);
  const [invites, setInvites] = useState<GroupInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRevokeTarget, setConfirmRevokeTarget] = useState<Profile | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('member');
  const [inviting, setInviting] = useState(false);

  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    const client = supabase;
    if (!client || !isAdmin) return;

    let cancelled = false;
    void (async () => {
      const [membersRes, invitesRes] = await Promise.all([
        client
          .from('profiles')
          .select('id, email, username, full_name, avatar_url, timezone, role, access_status, daily_goal_minutes, minimum_study_session_minutes, include_custom_in_progress, created_at, updated_at')
          .order('created_at', { ascending: true }),
        client
          .from('group_invites')
          .select('id, email, role, invited_by, created_at')
          .order('created_at', { ascending: false }),
      ]);

      if (cancelled) return;
      if (membersRes.error) {
        setError(membersRes.error.message);
      } else {
        setError(null);
        setMembers((membersRes.data ?? []) as Profile[]);
      }

      if (invitesRes.error) {
        setError((prev) => prev ?? invitesRes.error.message);
      } else {
        setInvites((invitesRes.data ?? []) as GroupInvite[]);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [isAdmin, reloadNonce]);

  const reload = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  if (!isAdmin || !profile) {
    return null;
  }

  const handleUpdateAccess = async (memberId: string, access_status: AccessStatus) => {
    if (!supabase) return;
    setBusyId(memberId);
    setError(null);
    const { error: updateErr } = await supabase
      .from('profiles')
      .update({ access_status })
      .eq('id', memberId);

    if (updateErr) {
      setError(updateErr.message);
      toast.error(updateErr.message);
    } else {
      toast.success(access_status === 'approved' ? 'Member access approved.' : 'Member access revoked.');
      reload();
    }
    setBusyId(null);
  };

  const handleUpdateRole = async (memberId: string, role: UserRole) => {
    if (!supabase) return;
    setBusyId(memberId);
    setError(null);
    const { error: updateErr } = await supabase
      .from('profiles')
      .update({ role })
      .eq('id', memberId);

    if (updateErr) {
      setError(updateErr.message);
      toast.error(updateErr.message);
    } else {
      toast.success(`Role updated to ${role}.`);
      reload();
    }
    setBusyId(null);
  };

  const handleAddInvite = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) return;
    const trimmed = inviteEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Enter a valid email address to pre-approve.');
      return;
    }

    setInviting(true);
    setError(null);
    const { error: insertErr } = await supabase.from('group_invites').insert({
      email: trimmed,
      role: inviteRole,
      invited_by: profile.id,
    });

    if (insertErr) {
      setError(insertErr.message);
      toast.error(insertErr.message);
    } else {
      toast.success(`Pre-approved ${trimmed}.`);
      setInviteEmail('');
      reload();
    }
    setInviting(false);
  };

  const handleDeleteInvite = async (inviteId: string) => {
    if (!supabase) return;
    setBusyId(inviteId);
    const { error: delErr } = await supabase.from('group_invites').delete().eq('id', inviteId);
    if (delErr) {
      setError(delErr.message);
      toast.error(delErr.message);
    } else {
      toast.info('Pre-approval invite removed.');
      reload();
    }
    setBusyId(null);
  };

  const pendingCount = members.filter((m) => m.access_status === 'pending').length;

  return (
    <section className="ui-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent-soft text-accent-ink">
            <Shield className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-ink">
              Account Moderation (Admin)
            </h2>
            <p className="text-sm text-ink-secondary">
              Open registration is active — manage roles or revoke account access here if needed.
            </p>
          </div>
        </div>
        {pendingCount > 0 ? (
          <span className="rounded-full border border-warning-border bg-warning-soft px-3 py-1 text-xs font-medium text-warning-ink">
            {pendingCount} pending approval
          </span>
        ) : null}
      </div>

      {error ? (
        <div className="mt-4">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        </div>
      ) : null}

      <form
        onSubmit={handleAddInvite}
        className="ui-card-subtle mt-5 flex flex-col gap-3 p-3.5 sm:flex-row sm:items-end"
      >
        <div className="flex-1 space-y-1">
          <label htmlFor="invite-email" className="block text-xs font-medium text-ink">
            Pre-approve email role on signup
          </label>
          <input
            id="invite-email"
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="friend@example.com"
            className="ui-input"
          />
        </div>
        <div className="space-y-1 sm:w-32">
          <label htmlFor="invite-role" className="block text-xs font-medium text-ink">
            Role
          </label>
          <select
            id="invite-role"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as UserRole)}
            className="ui-input"
          >
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={inviting}
          className="ui-btn-primary text-xs sm:shrink-0"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          {inviting ? 'Adding...' : 'Pre-approve'}
        </button>
      </form>

      {invites.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Pre-approved Emails ({invites.length})
          </h3>
          <ul className="mt-2 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-subtle">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{invite.email}</span>
                  <span className="mt-0.5 inline-block rounded bg-surface px-1.5 py-0.5 text-[11px] capitalize text-ink-secondary">
                    {invite.role}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyId === invite.id}
                  onClick={() => void handleDeleteInvite(invite.id)}
                  aria-label={`Remove invite for ${invite.email}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-ink-muted transition hover:bg-hover hover:text-danger-ink"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-6">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Registered Members ({members.length})
        </h3>
        {loading ? (
          <div className="mt-3 space-y-2" aria-busy="true" aria-label="Loading members">
            {[0, 1].map((idx) => (
              <div key={idx} className="h-16 animate-pulse rounded-xl bg-surface-subtle" />
            ))}
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-subtle">
            {members.map((member) => {
              const isSelf = member.id === profile.id;
              return (
                <li
                  key={member.id}
                  className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      username={member.username}
                      avatarUrl={member.avatar_url}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">
                          {member.username}
                        </span>
                        {isSelf ? (
                          <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent-ink">
                            You
                          </span>
                        ) : null}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                            member.access_status === 'approved'
                              ? 'bg-success-soft text-success-ink'
                              : member.access_status === 'pending'
                                ? 'bg-warning-soft text-warning-ink'
                                : 'bg-danger-soft text-danger-ink'
                          }`}
                        >
                          {member.access_status}
                        </span>
                      </div>
                      <p className="truncate text-xs text-ink-muted">{member.email}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor={`role-${member.id}`} className="visually-hidden">
                      Role for {member.username}
                    </label>
                    <select
                      id={`role-${member.id}`}
                      disabled={busyId === member.id || isSelf}
                      value={member.role}
                      onChange={(e) =>
                        void handleUpdateRole(member.id, e.target.value as UserRole)
                      }
                      className="min-h-10 rounded-xl border border-border-subtle bg-surface px-3 text-xs text-ink disabled:opacity-50"
                    >
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                    </select>

                    {member.access_status !== 'approved' ? (
                      <button
                        type="button"
                        disabled={busyId === member.id}
                        aria-label={`Approve ${member.username}`}
                        onClick={() => void handleUpdateAccess(member.id, 'approved')}
                        className="ui-btn-success min-h-10 px-3 text-xs"
                      >
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve
                      </button>
                    ) : !isSelf ? (
                      <button
                        type="button"
                        disabled={busyId === member.id}
                        aria-label={`Revoke ${member.username}`}
                        onClick={() => setConfirmRevokeTarget(member)}
                        className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-danger-border bg-danger-soft px-3 text-xs font-medium text-danger-ink transition hover:opacity-90 disabled:opacity-50"
                      >
                        <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                        Revoke
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={confirmRevokeTarget !== null}
        title="Revoke member access?"
        description={
          confirmRevokeTarget
            ? `${confirmRevokeTarget.username} (${confirmRevokeTarget.email}) will immediately lose access until re-approved.`
            : ''
        }
        confirmLabel="Revoke Access"
        destructive
        busy={confirmRevokeTarget ? busyId === confirmRevokeTarget.id : false}
        onConfirm={() => {
          if (!confirmRevokeTarget) return;
          const targetId = confirmRevokeTarget.id;
          setConfirmRevokeTarget(null);
          void handleUpdateAccess(targetId, 'revoked');
        }}
        onCancel={() => setConfirmRevokeTarget(null)}
      />
    </section>
  );
}
