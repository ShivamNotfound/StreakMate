import { useState } from 'react';
import { LogOut, Moon, Sun } from 'lucide-react';
import { AdminAccessCard } from '../components/settings/AdminAccessCard';
import { ProfileSettingsCard } from '../components/settings/ProfileSettingsCard';
import { PageHeader } from '../components/layout/PageHeader';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useAuth } from '../context/auth-context';
import { useTheme } from '../context/theme-context';

export function SettingsPage() {
  const { signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your appearance, profile, timezone, streak threshold, and account."
        actions={
          <button
            type="button"
            onClick={() => setConfirmSignOut(true)}
            className="ui-btn-secondary w-full text-sm sm:w-auto"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </button>
        }
      />

      {/* Appearance Section */}
      <section className="ui-card p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">Appearance</h2>
            <p className="mt-0.5 text-sm text-ink-secondary">
              Choose between dark focus mode and clean daylight mode.
            </p>
          </div>

          <fieldset className="inline-grid grid-cols-2 gap-1.5 rounded-xl border border-border-subtle bg-surface-subtle p-1">
            <legend className="visually-hidden">Theme preference</legend>
            <label
              className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent has-[:focus-visible]:outline-offset-2 ${
                theme === 'dark'
                  ? 'bg-surface text-ink ring-1 ring-border-subtle'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <input
                type="radio"
                name="theme-preference"
                value="dark"
                checked={theme === 'dark'}
                onChange={() => setTheme('dark')}
                className="visually-hidden"
              />
              <Moon className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
              Dark
            </label>
            <label
              className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent has-[:focus-visible]:outline-offset-2 ${
                theme === 'light'
                  ? 'bg-surface text-ink ring-1 ring-border-subtle'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <input
                type="radio"
                name="theme-preference"
                value="light"
                checked={theme === 'light'}
                onChange={() => setTheme('light')}
                className="visually-hidden"
              />
              <Sun className="h-3.5 w-3.5 text-warning-ink" aria-hidden="true" />
              Light
            </label>
          </fieldset>
        </div>
      </section>

      <ProfileSettingsCard />
      <AdminAccessCard />

      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out of StreakMate?"
        description="Your study sessions, syllabus progress, revisions, and tasks remain synced in your account."
        confirmLabel="Sign Out"
        destructive
        onConfirm={() => {
          setConfirmSignOut(false);
          void signOut();
        }}
        onCancel={() => setConfirmSignOut(false)}
      />
    </div>
  );
}
