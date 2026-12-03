import { Clock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/auth-context';
import { setPageBaseTitle } from '../../lib/documentTitle';

export function PendingAccessScreen() {
  const { profile, signOut, refreshProfile } = useAuth();
  const [checking, setChecking] = useState(false);

  const isRevoked = profile?.access_status === 'revoked';

  useEffect(() => {
    setPageBaseTitle(isRevoked ? 'Access Revoked' : 'Awaiting Approval');
  }, [isRevoked]);

  const handleCheckAgain = async () => {
    setChecking(true);
    try {
      await refreshProfile();
    } finally {
      setChecking(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <div className="ui-card w-full max-w-md p-6 text-center shadow-[var(--shadow-elevated)] sm:p-7">
        <div
          className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border ${
            isRevoked
              ? 'border-danger-border bg-danger-soft text-danger-ink'
              : 'border-warning-border bg-warning-soft text-warning-ink'
          }`}
        >
          {isRevoked ? (
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          ) : (
            <Clock className="h-6 w-6" aria-hidden="true" />
          )}
        </div>

        <h1 className="mt-4 text-xl font-semibold text-ink">
          {isRevoked ? 'Access Revoked' : 'Awaiting Group Approval'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          {isRevoked
            ? 'Your access to this StreakMate workspace has been revoked by an administrator.'
            : 'An administrator must approve your account before you can track study sessions.'}
        </p>

        {profile ? (
          <dl className="ui-card-subtle mt-5 space-y-1.5 px-4 py-3 text-left text-xs text-ink-secondary">
            <div className="flex justify-between gap-2">
              <dt>Username</dt>
              <dd className="truncate font-medium text-ink">{profile.username}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Email</dt>
              <dd className="truncate font-medium text-ink">{profile.email}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt>Status</dt>
              <dd className="font-medium capitalize text-ink">{profile.access_status}</dd>
            </div>
          </dl>
        ) : null}

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          {!isRevoked ? (
            <button
              type="button"
              disabled={checking}
              onClick={handleCheckAgain}
              className="ui-btn-primary flex-1 text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
              {checking ? 'Checking...' : 'Check Status'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void signOut()}
            className="ui-btn-secondary flex-1 text-sm"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>
    </main>
  );
}
