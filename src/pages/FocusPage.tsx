import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, RefreshCw } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { SessionHistoryList } from '../components/timer/SessionHistoryList';
import { TimerConfig } from '../components/timer/TimerConfig';
import { TimerControls } from '../components/timer/TimerControls';
import { TimerDisplay } from '../components/timer/TimerDisplay';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { useAuth } from '../context/auth-context';
import { useTimerState } from '../context/timer-context';
import { useToast } from '../context/toast-context';
import { useSubjects } from '../hooks/useSubjects';
import { useTodayDate } from '../hooks/useTodayDate';
import { supabase } from '../lib/supabase';
import { formatDurationCompact } from '../lib/time';
import type { StudySession } from '../types/database';

export function FocusPage() {
  const { user, profile } = useAuth();
  const toast = useToast();
  const {
    subjectId,
    syllabusSubjectId,
    sessionVersion,
    saveError,
    pendingSave,
    lastSavedMessage,
    retryPendingSave,
    dismissPendingSave,
    clearLastSavedMessage,
  } = useTimerState();

  const { subjects, syllabusSubjects, createQuickSubject } = useSubjects();
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [todaySeconds, setTodaySeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const tz = profile?.timezone ?? 'UTC';
  const todayLocalDate = useTodayDate(tz);
  const userId = user?.id ?? null;
  const activeSyllabusSubject = syllabusSubjects.find((s) => s.id === syllabusSubjectId) ?? null;
  const activeCustomSubject = subjects.find((s) => s.id === subjectId) ?? null;
  const activeSubjectName = activeSyllabusSubject
    ? `${activeSyllabusSubject.code}: ${activeSyllabusSubject.name}`
    : (activeCustomSubject?.name ?? null);
  const activeSubjectColor = activeSyllabusSubject?.color ?? activeCustomSubject?.color ?? null;

  useEffect(() => {
    const client = supabase;
    if (!client || !userId) return;

    let cancelled = false;
    void (async () => {
      const [recentRes, todayRes] = await Promise.all([
        client
          .from('study_sessions')
          .select(
            'id, user_id, subject_id, syllabus_subject_id, started_at, ended_at, duration_seconds, planned_seconds, mode, local_date, notes, created_at, subjects(id, name, color), syllabus_subjects(id, paper_number, code, name, color)',
          )
          .eq('user_id', userId)
          .order('started_at', { ascending: false })
          .limit(25),
        client
          .from('daily_activity')
          .select('focused_seconds')
          .eq('user_id', userId)
          .eq('activity_date', todayLocalDate)
          .maybeSingle(),
      ]);

      if (cancelled) return;
      if (recentRes.error) {
        setLoadError(recentRes.error.message);
      } else {
        setLoadError(null);
        setSessions((recentRes.data ?? []) as unknown as StudySession[]);
      }

      if (!todayRes.error) {
        setTodaySeconds(todayRes.data?.focused_seconds ?? 0);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadNonce, sessionVersion, todayLocalDate, userId]);

  const refreshSessions = useCallback(() => {
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  const handleDeleteSession = async (sessionId: string) => {
    if (!supabase) return;
    const { error } = await supabase.from('study_sessions').delete().eq('id', sessionId);
    if (error) {
      toast.error(error.message);
      setLoadError(error.message);
      return;
    }
    toast.success('Study session removed.');
    refreshSessions();
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Focus Timer"
        description="Timestamp-accurate study sessions synced to your activity log."
        actions={
          <div className="ui-card-subtle inline-flex min-h-10 items-center gap-2 px-3.5 text-sm">
            <Clock className="h-4 w-4 text-accent-ink" aria-hidden="true" />
            <span className="text-ink-secondary">Today:</span>
            <span className="font-semibold text-ink tabular-nums">
              {formatDurationCompact(todaySeconds)}
            </span>
          </div>
        }
      />

      {pendingSave ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-border bg-warning-soft px-4 py-3 text-sm text-warning-ink"
        >
          <span>
            Unsaved session ({formatDurationCompact(pendingSave.duration_seconds)}) could not sync:{' '}
            {saveError ?? 'network error'}.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void retryPendingSave()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry Save
            </button>
            <button
              type="button"
              onClick={dismissPendingSave}
              className="min-h-10 rounded-lg px-2.5 text-xs font-medium text-warning-ink hover:bg-hover"
            >
              Discard
            </button>
          </div>
        </div>
      ) : null}

      {lastSavedMessage ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-success-border bg-success-soft px-4 py-3 text-sm text-success-ink"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {lastSavedMessage}
          </span>
          <button
            type="button"
            onClick={clearLastSavedMessage}
            className="min-h-9 rounded-lg px-2 text-xs font-medium hover:underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {feedback ? (
        <ErrorBanner message={feedback} onDismiss={() => setFeedback(null)} />
      ) : null}

      {loadError ? (
        <ErrorBanner message={loadError} onRetry={refreshSessions} />
      ) : null}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="ui-card flex flex-col items-center justify-center px-4 py-7 sm:px-6 sm:py-8 lg:col-span-7">
          <TimerDisplay
            subjectName={activeSubjectName}
            subjectColor={activeSubjectColor}
          />
          <TimerControls onStatusFeedback={setFeedback} />
        </div>

        <div className="lg:col-span-5">
          <TimerConfig
            subjects={subjects}
            syllabusSubjects={syllabusSubjects}
            onCreateSubject={createQuickSubject}
          />
        </div>
      </div>

      <SessionHistoryList
        sessions={sessions}
        loading={loading}
        onDeleteSession={handleDeleteSession}
      />
    </div>
  );
}
