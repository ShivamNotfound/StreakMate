import { createContext, useContext } from 'react';
import type { StudySessionMode } from '../types/database';

export type TimerPhase = 'focus' | 'break';
export type TimerPreset = 'pomodoro_25' | 'pomodoro_50' | 'custom';
export type TimerStatus = 'idle' | 'running' | 'paused';

export const MIN_SAVE_SECONDS = 5;
export const MEANINGFUL_SESSION_SECONDS = 60;

export interface PendingSessionPayload {
  user_id: string;
  subject_id: string | null;
  syllabus_subject_id: string | null;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  planned_seconds: number;
  mode: StudySessionMode;
  local_date: string;
  notes: string | null;
}

export interface TimerTickValue {
  elapsedMs: number;
  remainingMs: number;
  progressPercent: number;
}

export interface TimerStateValue {
  phase: TimerPhase;
  preset: TimerPreset;
  status: TimerStatus;
  focusMinutes: number;
  breakMinutes: number;
  targetMs: number;
  subjectId: string | null;
  syllabusSubjectId: string | null;
  notes: string;
  soundEnabled: boolean;
  savingSession: boolean;
  saveError: string | null;
  pendingSave: PendingSessionPayload | null;
  lastSavedMessage: string | null;
  sessionVersion: number;
  selectPreset: (preset: TimerPreset) => void;
  setCustomDurations: (focusMin: number, breakMin: number) => void;
  setPhase: (phase: TimerPhase) => void;
  setSubjectSelection: (subjectId: string | null, syllabusSubjectId: string | null) => void;
  setNotes: (notes: string) => void;
  setSoundEnabled: (enabled: boolean) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  stopAndSave: () => Promise<{ saved: boolean; error?: string }>;
  discard: () => void;
  retryPendingSave: () => Promise<void>;
  dismissPendingSave: () => void;
  clearLastSavedMessage: () => void;
}

export type TimerContextValue = TimerStateValue & TimerTickValue;

export const TimerStateContext = createContext<TimerStateValue | undefined>(undefined);
export const TimerTickContext = createContext<TimerTickValue | undefined>(undefined);

export function useTimerState(): TimerStateValue {
  const ctx = useContext(TimerStateContext);
  if (!ctx) {
    throw new Error('useTimerState must be used within a TimerProvider');
  }
  return ctx;
}

export function useTimerTick(): TimerTickValue {
  const ctx = useContext(TimerTickContext);
  if (!ctx) {
    throw new Error('useTimerTick must be used within a TimerProvider');
  }
  return ctx;
}

export function useTimer(): TimerContextValue {
  return { ...useTimerState(), ...useTimerTick() };
}
