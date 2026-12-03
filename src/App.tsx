import { Suspense, lazy, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthScreen } from './components/auth/AuthScreen';
import { PendingAccessScreen } from './components/auth/PendingAccessScreen';
import { SetupRequiredScreen } from './components/auth/SetupRequiredScreen';
import { AppShell } from './components/layout/AppShell';
import { ErrorBanner } from './components/ui/ErrorBanner';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/auth-context';
import { ThemeProvider } from './context/ThemeContext';
import { TimerProvider } from './context/TimerContext';
import { ToastProvider } from './context/ToastContext';
import { setPageBaseTitle } from './lib/documentTitle';
import { isSupabaseConfigured } from './lib/supabase';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const FocusPage = lazy(() =>
  import('./pages/FocusPage').then((m) => ({ default: m.FocusPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const SyllabusPage = lazy(() =>
  import('./pages/SyllabusPage').then((m) => ({ default: m.SyllabusPage })),
);
const SubjectDetailPage = lazy(() =>
  import('./pages/SubjectDetailPage').then((m) => ({ default: m.SubjectDetailPage })),
);
const RevisionsPage = lazy(() =>
  import('./pages/RevisionsPage').then((m) => ({ default: m.RevisionsPage })),
);
const TasksPage = lazy(() =>
  import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })),
);

function RouteFallback() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading view">
      <div className="space-y-2 border-b border-border-subtle pb-4 sm:pb-5">
        <div className="h-7 w-48 animate-pulse rounded-lg bg-surface" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded-lg bg-surface" />
      </div>
      <div className="h-32 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-24 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface"
          />
        ))}
      </div>
    </div>
  );
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/focus': 'Focus Timer',
  '/syllabus': 'Syllabus',
  '/revisions': 'Revisions',
  '/tasks': 'Daily Tasks',
  '/settings': 'Settings',
};

function RouteTitleSync() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname.startsWith('/syllabus/')) {
      setPageBaseTitle('Paper Syllabus');
      return;
    }
    setPageBaseTitle(ROUTE_TITLES[pathname] ?? 'Dashboard');
  }, [pathname]);
  return null;
}

function AuthenticatedWorkspace({ userId }: { userId: string }) {
  return (
    <TimerProvider key={userId}>
      <RouteTitleSync />
      <AppShell>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/focus" element={<FocusPage />} />
          <Route path="/syllabus" element={<SyllabusPage />} />
          <Route path="/syllabus/:subjectId" element={<SubjectDetailPage />} />
          <Route path="/revisions" element={<RevisionsPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AppShell>
    </TimerProvider>
  );
}

function AppGate() {
  const { session, profile, loading, profileError, refreshProfile, signOut } = useAuth();

  if (!isSupabaseConfigured) {
    return <SetupRequiredScreen />;
  }

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-canvas text-ink-secondary">
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-accent-ink" aria-hidden="true" />
          <span>Loading your workspace...</span>
        </div>
      </main>
    );
  }

  if (!session) {
    return <AuthScreen />;
  }

  if (!profile) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-8">
        <div className="ui-card w-full max-w-md space-y-4 p-5 sm:p-6">
          <h1 className="text-base font-semibold text-ink">Workspace Profile Unavailable</h1>
          <ErrorBanner
            message={profileError ?? 'Loading your profile...'}
            onRetry={() => void refreshProfile()}
          />
          <button
            type="button"
            onClick={() => void signOut()}
            className="ui-btn-secondary w-full text-sm"
          >
            Sign Out
          </button>
        </div>
      </main>
    );
  }

  if (profile.access_status !== 'approved') {
    return <PendingAccessScreen />;
  }

  return <AuthenticatedWorkspace userId={profile.id} />;
}

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <BrowserRouter>
            <AuthProvider>
              <AppGate />
            </AuthProvider>
          </BrowserRouter>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
