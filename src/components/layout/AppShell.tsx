import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen,
  CalendarCheck2,
  CheckSquare,
  Flame,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { useTheme } from '../../context/theme-context';
import { useTimerState, useTimerTick } from '../../context/timer-context';
import { formatClockMs } from '../../lib/time';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { OfflineNotice } from '../ui/OfflineNotice';
import { UserAvatar } from '../ui/UserAvatar';

interface NavItem {
  to: string;
  label: string;
  mobileLabel: string;
  icon: typeof LayoutDashboard;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
  { to: '/focus', label: 'Focus', mobileLabel: 'Focus', icon: Timer },
  { to: '/syllabus', label: 'Syllabus', mobileLabel: 'Syllabus', icon: BookOpen },
  { to: '/revisions', label: 'Revisions', mobileLabel: 'Revisions', icon: CalendarCheck2 },
  { to: '/tasks', label: 'Tasks', mobileLabel: 'Tasks', icon: CheckSquare },
];

const SIDEBAR_STORAGE_KEY = 'streakmate:sidebar-collapsed';

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function LiveTimerChip({
  variant = 'sidebar',
  onNavigate,
}: {
  variant?: 'sidebar' | 'collapsed' | 'header';
  onNavigate?: () => void;
}) {
  const { status, phase } = useTimerState();
  const { remainingMs } = useTimerTick();

  if (status === 'idle') return null;

  const formatted = formatClockMs(remainingMs);
  const phaseLabel = phase === 'focus' ? 'Focusing' : 'Break';
  const accessibleLabel = `${phaseLabel}${status === 'paused' ? ' (paused)' : ''}: ${formatted} remaining — Open Focus Timer`;

  if (variant === 'header') {
    return (
      <Link
        to="/focus"
        aria-label={accessibleLabel}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-accent/30 bg-accent-soft px-2.5 text-xs font-semibold text-accent-ink tabular-nums transition hover:opacity-90"
      >
        <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
        {formatted}
      </Link>
    );
  }

  if (variant === 'collapsed') {
    return (
      <Link
        to="/focus"
        title={accessibleLabel}
        aria-label={accessibleLabel}
        className="flex min-h-10 items-center justify-center rounded-xl border border-accent/30 bg-accent-soft px-1.5 text-[11px] font-semibold text-accent-ink tabular-nums transition hover:opacity-90"
      >
        {formatted.slice(0, 5)}
      </Link>
    );
  }

  return (
    <Link
      to="/focus"
      onClick={onNavigate}
      aria-label={accessibleLabel}
      className="flex items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent-soft px-3 py-2 text-xs font-medium text-accent-ink transition hover:opacity-90"
    >
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-accent" />
        {phaseLabel}
      </span>
      <span className="font-semibold tabular-nums">{formatted}</span>
    </Link>
  );
}

function FocusActiveDot() {
  const { status } = useTimerState();
  if (status === 'idle') return null;
  return (
    <span
      aria-hidden="true"
      className="absolute right-2.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent ring-2 ring-surface"
    />
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => readSidebarCollapsed());

  const moreDialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = moreDialogRef.current;
    if (!dialog) return;

    if (moreOpen && !dialog.open) {
      dialog.showModal();
    } else if (!moreOpen && dialog.open) {
      dialog.close();
    }
  }, [moreOpen]);

  const isPointerOutsideDialog = (clientX: number, clientY: number, dialog: HTMLDialogElement) => {
    const rect = dialog.getBoundingClientRect();
    return (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    );
  };

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const sidebarItems: NavItem[] = [
    ...PRIMARY_NAV_ITEMS,
    { to: '/settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-dvh bg-canvas text-ink lg:flex">
      <a
        href="#main-content"
        className="visually-hidden fixed left-3 top-3 z-50 rounded-lg bg-accent-solid px-3 py-2 text-sm font-semibold text-white shadow-[var(--shadow-elevated)]"
      >
        Skip to main content
      </a>

      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-border-subtle bg-surface transition-[width] duration-200 lg:block ${
          collapsed ? 'w-[74px]' : 'w-60'
        }`}
      >
        <div className="sticky top-0 flex h-dvh flex-col justify-between overflow-y-auto overscroll-contain p-3">
          <div className="space-y-5">
            <div
              className={`flex items-center ${
                collapsed ? 'flex-col gap-2' : 'justify-between px-1.5'
              }`}
            >
              <Link
                to="/"
                className="flex items-center gap-2.5 rounded-xl py-1"
                aria-label="StreakMate Home"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border-strong bg-accent-soft text-accent-ink">
                  <Flame className="h-4 w-4" aria-hidden="true" />
                </div>
                {!collapsed ? (
                  <span className="text-base font-semibold tracking-tight text-ink">
                    StreakMate
                  </span>
                ) : null}
              </Link>

              <button
                type="button"
                onClick={handleToggleCollapse}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted transition hover:bg-hover hover:text-ink"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <LiveTimerChip variant={collapsed ? 'collapsed' : 'sidebar'} />

            <nav aria-label="Primary" className="space-y-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    title={collapsed ? item.label : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `group flex min-h-10 items-center rounded-xl text-sm font-medium transition ${
                        collapsed ? 'justify-center px-2' : 'gap-3 px-3'
                      } ${
                        isActive
                          ? 'bg-active text-ink ring-1 ring-border-subtle'
                          : 'text-ink-secondary hover:bg-hover hover:text-ink'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-accent-ink' : 'text-ink-muted group-hover:text-ink'
                          }`}
                          aria-hidden="true"
                        />
                        {!collapsed ? <span className="truncate">{item.label}</span> : null}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 border-t border-border-subtle pt-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className={`flex min-h-10 w-full items-center rounded-xl text-xs font-medium text-ink-secondary transition hover:bg-hover hover:text-ink ${
                collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
              }`}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 shrink-0 text-warning-ink" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 shrink-0 text-accent-ink" aria-hidden="true" />
              )}
              {!collapsed ? (
                <span>{theme === 'dark' ? 'Light appearance' : 'Dark appearance'}</span>
              ) : null}
            </button>

            {profile ? (
              <Link
                to="/settings"
                title={collapsed ? `${profile.username} — Settings` : undefined}
                aria-label={collapsed ? `${profile.username} — Account settings` : undefined}
                className={`flex items-center rounded-xl border border-border-subtle bg-surface-subtle transition hover:border-border-strong ${
                  collapsed ? 'justify-center p-1.5' : 'gap-2.5 p-2.5'
                }`}
              >
                <UserAvatar
                  username={profile.username}
                  avatarUrl={profile.avatar_url}
                  size="sm"
                />
                {!collapsed ? (
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-ink">{profile.username}</p>
                    <p className="truncate text-[11px] capitalize text-ink-muted">
                      {profile.role}
                    </p>
                  </div>
                ) : null}
              </Link>
            ) : null}
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="pt-safe sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border-subtle bg-canvas/90 px-4 backdrop-blur lg:hidden">
        <Link to="/" className="flex items-center gap-2 rounded-lg py-0.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-border-strong bg-accent-soft text-accent-ink">
            <Flame className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-base font-semibold tracking-tight text-ink">StreakMate</span>
        </Link>

        <div className="flex items-center gap-2">
          <LiveTimerChip variant="header" />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-surface text-ink-secondary transition hover:bg-hover hover:text-ink"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-warning-ink" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-accent-ink" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            aria-label="Open More menu"
            aria-expanded={moreOpen}
            aria-controls="mobile-more-sheet"
            onClick={() => setMoreOpen(true)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-surface text-ink transition hover:bg-hover"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Mobile More Menu Sheet (Native modal <dialog> for focus lock, Esc, and inert backdrop) */}
      <dialog
        ref={moreDialogRef}
        id="mobile-more-sheet"
        aria-labelledby="mobile-more-title"
        onPointerDown={(e) => {
          const dialog = moreDialogRef.current;
          if (!dialog) return;
          pressedOutsideRef.current = isPointerOutsideDialog(e.clientX, e.clientY, dialog);
        }}
        onPointerUp={(e) => {
          const dialog = moreDialogRef.current;
          if (!dialog) return;
          if (pressedOutsideRef.current && isPointerOutsideDialog(e.clientX, e.clientY, dialog)) {
            setMoreOpen(false);
          }
          pressedOutsideRef.current = false;
        }}
        onClose={() => {
          if (moreDialogRef.current) {
            moreDialogRef.current.returnValue = '';
          }
          setMoreOpen(false);
        }}
        className="pb-safe mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl border-t border-border-strong bg-surface-elevated p-5 text-ink shadow-[var(--shadow-elevated)] lg:hidden"
      >
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <h1 id="mobile-more-title" className="text-sm font-semibold text-ink">
            Account &amp; More
          </h1>
          <button
            type="button"
            autoFocus
            aria-label="Close menu"
            onClick={() => setMoreOpen(false)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted transition hover:bg-hover hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {profile ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-border-subtle bg-surface-subtle p-3">
            <UserAvatar
              username={profile.username}
              avatarUrl={profile.avatar_url}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{profile.username}</p>
              <p className="truncate text-xs text-ink-secondary">{profile.email}</p>
            </div>
          </div>
        ) : null}

        <div className="mt-4 space-y-2">
          <Link
            to="/settings"
            onClick={() => setMoreOpen(false)}
            className="flex min-h-11 items-center gap-3 rounded-xl border border-border-subtle bg-surface px-3.5 text-sm font-medium text-ink transition hover:bg-hover"
          >
            <Settings className="h-4 w-4 text-accent-ink" aria-hidden="true" />
            Settings &amp; Preferences
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex min-h-11 w-full items-center justify-between rounded-xl border border-border-subtle bg-surface px-3.5 text-sm font-medium text-ink transition hover:bg-hover"
          >
            <span className="flex items-center gap-3">
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-warning-ink" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-accent-ink" aria-hidden="true" />
              )}
              Appearance
            </span>
            <span className="text-xs capitalize text-ink-secondary">{theme}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setConfirmSignOut(true);
            }}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-danger-border bg-danger-soft px-3.5 text-sm font-medium text-danger-ink transition hover:opacity-90"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </dialog>

      {/* Main Content Area (leaves bottom clearance for mobile bottom bar + safe area) */}
      <main
        id="main-content"
        tabIndex={-1}
        className="min-w-0 flex-1 pb-[calc(5.25rem+env(safe-area-inset-bottom))] outline-none lg:pb-8"
      >
        <div className="mx-auto max-w-6xl px-3.5 py-5 sm:px-6 lg:px-8 lg:py-7">
          <OfflineNotice />
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-surface/95 backdrop-blur lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `relative flex min-h-[54px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition ${
                    isActive ? 'text-accent-ink' : 'text-ink-muted hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {item.to === '/focus' ? <FocusActiveDot /> : null}
                    <Icon
                      className={`h-[18px] w-[18px] ${
                        isActive ? 'text-accent-ink' : 'text-current'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="max-w-full truncate leading-none">{item.mobileLabel}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out of StreakMate?"
        description="Your active local timer state stays preserved on this device, and synced records remain safe in your account."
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
