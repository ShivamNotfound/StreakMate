import { useEffect } from 'react';
import { Database, KeyRound, Terminal } from 'lucide-react';
import { setPageBaseTitle } from '../../lib/documentTitle';

export function SetupRequiredScreen() {
  useEffect(() => {
    setPageBaseTitle('Setup Required');
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12 text-ink">
      <div className="ui-card w-full max-w-xl p-6 shadow-[var(--shadow-elevated)] sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/30 bg-accent-soft text-accent-ink">
            <Database className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-ink">
              Connect Supabase to launch StreakMate
            </h1>
            <p className="text-sm text-ink-secondary">
              Environment variables are missing or still set to placeholders.
            </p>
          </div>
        </div>

        <ol className="mt-6 space-y-4 text-sm text-ink-secondary">
          <li className="ui-card-subtle p-4">
            <div className="flex items-center gap-2 font-medium text-ink">
              <Terminal className="h-4 w-4 text-accent-ink" aria-hidden="true" />
              1. Run the database migrations
            </div>
            <p className="mt-1.5 leading-relaxed">
              Open your Supabase project SQL Editor and run the files inside{' '}
              <code className="rounded bg-surface px-1.5 py-0.5 text-xs text-accent-ink">
                supabase/migrations/
              </code>{' '}
              in numerical order (001 through 005).
            </p>
          </li>

          <li className="ui-card-subtle p-4">
            <div className="flex items-center gap-2 font-medium text-ink">
              <KeyRound className="h-4 w-4 text-success-ink" aria-hidden="true" />
              2. Add your local <code className="text-xs">.env</code> file
            </div>
            <p className="mt-1.5 leading-relaxed">
              Copy <code className="rounded bg-surface px-1.5 py-0.5 text-xs">.env.example</code>{' '}
              to <code className="rounded bg-surface px-1.5 py-0.5 text-xs">.env</code> and fill in
              your Project URL and Publishable key:
            </p>
            <pre
              role="region"
              aria-label="Environment variable template"
              tabIndex={0}
              className="mt-2.5 overflow-x-auto rounded-lg border border-border-subtle bg-surface p-3 text-xs text-ink"
            >
              <code>
{`VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...`}
              </code>
            </pre>
            <p className="mt-2 text-xs text-ink-muted">
              Restart the Vite dev server after updating <code className="text-ink">.env</code>.
            </p>
          </li>
        </ol>
      </div>
    </main>
  );
}
