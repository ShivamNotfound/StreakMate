import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './auth-context';
import {
  MIN_SAVE_SECONDS,
  TimerStateContext,
  TimerTickContext,
  type PendingSessionPayload,
  type TimerPhase,
  type TimerPreset,
  type TimerStateValue,
  type TimerStatus,
  type TimerTickValue,
} from './timer-context';
import { playCompletionChime } from '../lib/sound';
import { setTimerTitlePrefix } from '../lib/documentTitle';
import { supabase } from '../lib/supabase';
import { formatClockMs, getLocalDateString } from '../lib/time';
import type { StudySession } from '../types/database';

interface PersistedTimerState {
  phase: TimerPhase;
  preset: TimerPreset;
  status: TimerStatus;
  focusMinutes: number;
  breakMinutes: number;
  targetMs: number;
  sessionStartAt: number | null;
  segmentStartAt: number | null;
  accumulatedMs: number;
  subjectId: string | null;
  syllabusSubjectId: string | null;
  notes: string;
  soundEnabled: boolean;
  pendingSave: PendingSessionPayload | null;
}

const DEFAULT_FOCUS_MIN = 25;
const DEFAULT_BREAK_MIN = 5;

function createInitialState(): PersistedTimerState {
  return {
    phase: 'focus',
    preset: 'pomodoro_25',
    status: 'idle',
    focusMinutes: DEFAULT_FOCUS_MIN,
    breakMinutes: DEFAULT_BREAK_MIN,
    targetMs: DEFAULT_FOCUS_MIN * 60 * 1000,
    sessionStartAt: null,
    segmentStartAt: null,
    accumulatedMs: 0,
    subjectId: null,
    syllabusSubjectId: null,
    notes: '',
    soundEnabled: true,
    pendingSave: null,
  };
}

function getStorageKey(userId: string): string {
  return `streakmate:timer:v1:${userId}`;
}

function readStoredState(userId: string): PersistedTimerState {
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      focusMinutes:
        typeof parsed.focusMinutes === 'number' && parsed.focusMinutes >= 1
          ? Math.min(240, parsed.focusMinutes)
          : base.focusMinutes,
      breakMinutes:
        typeof parsed.breakMinutes === 'number' && parsed.breakMinutes >= 0
          ? Math.min(60, parsed.breakMinutes)
          : base.breakMinutes,
      targetMs:
        typeof parsed.targetMs === 'number' && parsed.targetMs >= 60_000
          ? parsed.targetMs
          : base.targetMs,
      accumulatedMs:
        typeof parsed.accumulatedMs === 'number' && parsed.accumulatedMs >= 0
          ? parsed.accumulatedMs
          : 0,
    };
  } catch {
    return createInitialState();
  }
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth();
  const userId = user?.id ?? null;
  const userTimezone = profile?.timezone ?? 'UTC';

  const [state, setState] = useState<PersistedTimerState>(() =>
    userId ? readStoredState(userId) : createInitialState(),
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [savingSession, setSavingSession] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedMessage, setLastSavedMessage] = useState<string | null>(null);
  const [sessionVersion, setSessionVersion] = useState(0);

  const completionLockRef = useRef<number | null>(null);
  const lastSecondRef = useRef<number | null>(null);

  useEffect(() => {
    if (!userId) return;
    try {
      window.localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state, userId]);

  const persistSessionToDb = useCallback(
    async (payload: PendingSessionPayload): Promise<{ ok: boolean; error?: string }> => {
      if (!supabase) {
        return { ok: false, error: 'Supabase client unavailable.' };
      }

      setSavingSession(true);
      setSaveError(null);
      try {
        const { data, error } = await supabase
          .from('study_sessions')
          .insert(payload)
          .select('id, duration_seconds')
          .single();

        if (error) {
          setSaveError(error.message);
          return { ok: false, error: error.message };
        }

        const saved = data as Pick<StudySession, 'id' | 'duration_seconds'>;
        const mins = Math.floor(saved.duration_seconds / 60);
        const secs = saved.duration_seconds % 60;
        const label = mins > 0 ? `${mins}m ${secs > 0 ? `${secs}s` : ''}`.trim() : `${secs}s`;
        setLastSavedMessage(`Saved ${label} focus session.`);
        setSessionVersion((v) => v + 1);
        return { ok: true };
      } finally {
        setSavingSession(false);
      }
    },
    [],
  );

  const computeElapsedMs = useCallback((s: PersistedTimerState, refNow: number): number => {
    if (s.status === 'running' && s.segmentStartAt !== null) {
      return s.accumulatedMs + Math.max(0, refNow - s.segmentStartAt);
    }
    return s.accumulatedMs;
  }, []);

  const handlePhaseCompletion = useCallback(
    async (snapshot: PersistedTimerState) => {
      if (!userId) return;
      const lockId = snapshot.sessionStartAt ?? Date.now();
      if (completionLockRef.current === lockId) return;
      completionLockRef.current = lockId;

      if (snapshot.soundEnabled) {
        playCompletionChime();
      }

      if (snapshot.phase === 'focus') {
        const startedAtMs = snapshot.sessionStartAt ?? Date.now() - snapshot.targetMs;
        const remainingAtSegStart = Math.max(0, snapshot.targetMs - snapshot.accumulatedMs);
        const rawEndMs =
          snapshot.segmentStartAt !== null
            ? snapshot.segmentStartAt + remainingAtSegStart
            : Date.now();
        const endedAtMs = Math.max(startedAtMs, rawEndMs);
        const durationSeconds = Math.max(1, Math.round(snapshot.targetMs / 1000));

        const payload: PendingSessionPayload = {
          user_id: userId,
          subject_id: snapshot.subjectId,
          syllabus_subject_id: snapshot.syllabusSubjectId ?? null,
          started_at: new Date(startedAtMs).toISOString(),
          ended_at: new Date(endedAtMs).toISOString(),
          duration_seconds: durationSeconds,
          planned_seconds: durationSeconds,
          mode: snapshot.preset,
          local_date: getLocalDateString(endedAtMs, userTimezone),
          notes: snapshot.notes.trim() || null,
        };

        const nextPhase: TimerPhase = snapshot.breakMinutes > 0 ? 'break' : 'focus';
        const nextMinutes = nextPhase === 'break' ? snapshot.breakMinutes : snapshot.focusMinutes;

        setState((prev) => ({
          ...prev,
          phase: nextPhase,
          status: 'idle',
          targetMs: Math.max(1, nextMinutes) * 60 * 1000,
          sessionStartAt: null,
          segmentStartAt: null,
          accumulatedMs: 0,
          notes: '',
          pendingSave: payload,
        }));

        const res = await persistSessionToDb(payload);
        if (res.ok) {
          setState((prev) => ({ ...prev, pendingSave: null }));
        }
      } else {
        setState((prev) => ({
          ...prev,
          phase: 'focus',
          status: 'idle',
          targetMs: prev.focusMinutes * 60 * 1000,
          sessionStartAt: null,
          segmentStartAt: null,
          accumulatedMs: 0,
        }));
        setLastSavedMessage('Break complete. Ready for your next focus block.');
      }

      completionLockRef.current = null;
    },
    [persistSessionToDb, userId, userTimezone],
  );

  useEffect(() => {
    if (state.status !== 'running') {
      lastSecondRef.current = null;
      return;
    }

    const tick = () => {
      const current = Date.now();
      const elapsed = computeElapsedMs(state, current);
      if (elapsed >= state.targetMs) {
        lastSecondRef.current = 0;
        setNowMs(current);
        void handlePhaseCompletion(state);
        return;
      }

      const remainingSec = Math.max(0, Math.ceil((state.targetMs - elapsed) / 1000));
      if (lastSecondRef.current !== remainingSec) {
        lastSecondRef.current = remainingSec;
        setNowMs(current);
      }
    };

    const initialTimerId = window.setTimeout(tick, 0);
    const timerId = window.setInterval(tick, 250);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        lastSecondRef.current = null;
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearTimeout(initialTimerId);
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [computeElapsedMs, handlePhaseCompletion, state]);

  const elapsedMs = useMemo(() => computeElapsedMs(state, nowMs), [computeElapsedMs, nowMs, state]);
  const remainingMs = Math.max(0, state.targetMs - elapsedMs);
  const progressPercent = state.targetMs > 0 ? Math.min(100, (elapsedMs / state.targetMs) * 100) : 0;

  useEffect(() => {
    if (state.status === 'idle') {
      setTimerTitlePrefix(null);
      return;
    }
    const prefix = state.phase === 'focus' ? 'Focus' : 'Break';
    const pauseTag = state.status === 'paused' ? ' (Paused)' : '';
    setTimerTitlePrefix(`${formatClockMs(remainingMs)} • ${prefix}${pauseTag}`);
    return () => {
      setTimerTitlePrefix(null);
    };
  }, [remainingMs, state.phase, state.status]);

  const selectPreset = useCallback((preset: TimerPreset) => {
    setState((prev) => {
      if (prev.status !== 'idle') return prev;
      const focusMin =
        preset === 'pomodoro_25' ? 25 : preset === 'pomodoro_50' ? 50 : prev.focusMinutes;
      const breakMin =
        preset === 'pomodoro_25' ? 5 : preset === 'pomodoro_50' ? 10 : prev.breakMinutes;
      const activeMin = prev.phase === 'focus' ? focusMin : Math.max(1, breakMin);
      return {
        ...prev,
        preset,
        focusMinutes: focusMin,
        breakMinutes: breakMin,
        targetMs: activeMin * 60 * 1000,
        accumulatedMs: 0,
      };
    });
  }, []);

  const setCustomDurations = useCallback((focusMin: number, breakMin: number) => {
    const safeFocus = Math.max(1, Math.min(240, Math.round(focusMin)));
    const safeBreak = Math.max(0, Math.min(60, Math.round(breakMin)));
    setState((prev) => {
      if (prev.status !== 'idle') return prev;
      const activeMin = prev.phase === 'focus' ? safeFocus : Math.max(1, safeBreak);
      return {
        ...prev,
        preset: 'custom',
        focusMinutes: safeFocus,
        breakMinutes: safeBreak,
        targetMs: activeMin * 60 * 1000,
        accumulatedMs: 0,
      };
    });
  }, []);

  const setPhase = useCallback((phase: TimerPhase) => {
    setState((prev) => {
      if (prev.status !== 'idle') return prev;
      const minutes = phase === 'focus' ? prev.focusMinutes : Math.max(1, prev.breakMinutes);
      return {
        ...prev,
        phase,
        targetMs: minutes * 60 * 1000,
        accumulatedMs: 0,
      };
    });
  }, []);

  const setSubjectSelection = useCallback(
    (subjectId: string | null, syllabusSubjectId: string | null) => {
      setState((prev) => ({ ...prev, subjectId, syllabusSubjectId }));
    },
    [],
  );

  const setNotes = useCallback((notes: string) => {
    setState((prev) => ({ ...prev, notes }));
  }, []);

  const setSoundEnabled = useCallback((soundEnabled: boolean) => {
    setState((prev) => ({ ...prev, soundEnabled }));
  }, []);

  const start = useCallback(() => {
    const now = Date.now();
    setLastSavedMessage(null);
    setSaveError(null);
    setNowMs(now);
    setState((prev) => {
      if (prev.status === 'running') return prev;
      return {
        ...prev,
        status: 'running',
        sessionStartAt: prev.sessionStartAt ?? now,
        segmentStartAt: now,
      };
    });
  }, []);

  const pause = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => {
      if (prev.status !== 'running' || prev.segmentStartAt === null) return prev;
      const nextAccumulated = prev.accumulatedMs + Math.max(0, now - prev.segmentStartAt);
      return {
        ...prev,
        status: 'paused',
        segmentStartAt: null,
        accumulatedMs: nextAccumulated,
      };
    });
  }, []);

  const resume = useCallback(() => {
    const now = Date.now();
    setNowMs(now);
    setState((prev) => {
      if (prev.status !== 'paused') return prev;
      return {
        ...prev,
        status: 'running',
        segmentStartAt: now,
      };
    });
  }, []);

  const discard = useCallback(() => {
    setSaveError(null);
    setState((prev) => ({
      ...prev,
      status: 'idle',
      targetMs:
        (prev.phase === 'focus' ? prev.focusMinutes : Math.max(1, prev.breakMinutes)) * 60 * 1000,
      sessionStartAt: null,
      segmentStartAt: null,
      accumulatedMs: 0,
      notes: '',
    }));
  }, []);

  const stopAndSave = useCallback(async (): Promise<{ saved: boolean; error?: string }> => {
    const now = Date.now();
    const totalMs = computeElapsedMs(state, now);
    const totalSeconds = Math.floor(totalMs / 1000);

    if (state.phase === 'break') {
      discard();
      return { saved: false };
    }

    if (totalSeconds < MIN_SAVE_SECONDS) {
      discard();
      return {
        saved: false,
        error: `Session under ${MIN_SAVE_SECONDS} seconds was discarded.`,
      };
    }

    if (!userId) {
      return { saved: false, error: 'You must be signed in.' };
    }

    const clampedSeconds = Math.min(totalSeconds, Math.round(state.targetMs / 1000));
    const startedAtMs = state.sessionStartAt ?? now - clampedSeconds * 1000;
    const endedAtMs = Math.max(startedAtMs, now);

    const payload: PendingSessionPayload = {
      user_id: userId,
      subject_id: state.subjectId,
      syllabus_subject_id: state.syllabusSubjectId ?? null,
      started_at: new Date(startedAtMs).toISOString(),
      ended_at: new Date(endedAtMs).toISOString(),
      duration_seconds: clampedSeconds,
      planned_seconds: Math.round(state.targetMs / 1000),
      mode: state.preset,
      local_date: getLocalDateString(endedAtMs, userTimezone),
      notes: state.notes.trim() || null,
    };

    setState((prev) => ({
      ...prev,
      status: 'idle',
      targetMs: prev.focusMinutes * 60 * 1000,
      sessionStartAt: null,
      segmentStartAt: null,
      accumulatedMs: 0,
      notes: '',
      pendingSave: payload,
    }));

    const res = await persistSessionToDb(payload);
    if (res.ok) {
      setState((prev) => ({ ...prev, pendingSave: null }));
      return { saved: true };
    }
    return { saved: false, error: res.error };
  }, [computeElapsedMs, discard, persistSessionToDb, state, userId, userTimezone]);

  const retryPendingSave = useCallback(async () => {
    if (!state.pendingSave) return;
    const res = await persistSessionToDb(state.pendingSave);
    if (res.ok) {
      setState((prev) => ({ ...prev, pendingSave: null }));
    }
  }, [persistSessionToDb, state.pendingSave]);

  const dismissPendingSave = useCallback(() => {
    setSaveError(null);
    setState((prev) => ({ ...prev, pendingSave: null }));
  }, []);

  const clearLastSavedMessage = useCallback(() => {
    setLastSavedMessage(null);
  }, []);

  const stateValue = useMemo<TimerStateValue>(
    () => ({
      phase: state.phase,
      preset: state.preset,
      status: state.status,
      focusMinutes: state.focusMinutes,
      breakMinutes: state.breakMinutes,
      targetMs: state.targetMs,
      subjectId: state.subjectId,
      syllabusSubjectId: state.syllabusSubjectId ?? null,
      notes: state.notes,
      soundEnabled: state.soundEnabled,
      savingSession,
      saveError,
      pendingSave: state.pendingSave,
      lastSavedMessage,
      sessionVersion,
      selectPreset,
      setCustomDurations,
      setPhase,
      setSubjectSelection,
      setNotes,
      setSoundEnabled,
      start,
      pause,
      resume,
      stopAndSave,
      discard,
      retryPendingSave,
      dismissPendingSave,
      clearLastSavedMessage,
    }),
    [
      state,
      savingSession,
      saveError,
      lastSavedMessage,
      sessionVersion,
      selectPreset,
      setCustomDurations,
      setPhase,
      setSubjectSelection,
      setNotes,
      setSoundEnabled,
      start,
      pause,
      resume,
      stopAndSave,
      discard,
      retryPendingSave,
      dismissPendingSave,
      clearLastSavedMessage,
    ],
  );

  const tickValue = useMemo<TimerTickValue>(
    () => ({
      elapsedMs,
      remainingMs,
      progressPercent,
    }),
    [elapsedMs, remainingMs, progressPercent],
  );

  return (
    <TimerStateContext.Provider value={stateValue}>
      <TimerTickContext.Provider value={tickValue}>{children}</TimerTickContext.Provider>
    </TimerStateContext.Provider>
  );
}
