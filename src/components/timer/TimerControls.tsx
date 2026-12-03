import { useState } from 'react';
import { Pause, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../../context/auth-context';
import { MIN_SAVE_SECONDS, useTimerState, useTimerTick } from '../../context/timer-context';
import { formatDurationCompact } from '../../lib/time';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface TimerControlsProps {
  onStatusFeedback?: (msg: string | null) => void;
}

export function TimerControls({ onStatusFeedback }: TimerControlsProps) {
  const { profile } = useAuth();
  const minStreakMinutes = profile?.minimum_study_session_minutes ?? 15;
  const {
    phase,
    status,
    savingSession,
    soundEnabled,
    setSoundEnabled,
    start,
    pause,
    resume,
    stopAndSave,
    discard,
  } = useTimerState();
  const { elapsedMs } = useTimerTick();
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const canSave = phase === 'focus' && elapsedSeconds >= MIN_SAVE_SECONDS;
  const needsDiscardConfirm = phase === 'focus' && status !== 'idle' && elapsedSeconds > 0;

  const handleStopAndSave = async () => {
    const res = await stopAndSave();
    if (res.error && onStatusFeedback) {
      onStatusFeedback(res.error);
    }
  };

  const handleRequestDiscard = () => {
    if (needsDiscardConfirm) {
      setConfirmDiscardOpen(true);
      return;
    }
    onStatusFeedback?.(null);
    discard();
  };

  return (
    <div className="mt-6 flex w-full flex-col items-center gap-4">
      <div className="flex w-full flex-wrap items-center justify-center gap-2.5 sm:gap-3">
        {status === 'idle' ? (
          <button
            type="button"
            disabled={savingSession}
            onClick={() => {
              onStatusFeedback?.(null);
              start();
            }}
            className={`min-h-12 w-full gap-2.5 px-7 text-sm sm:w-auto ${
              phase === 'focus' ? 'ui-btn-primary' : 'ui-btn-success'
            }`}
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            {phase === 'focus' ? 'Start Focus' : 'Start Break'}
          </button>
        ) : null}

        {status === 'running' ? (
          <button
            type="button"
            onClick={pause}
            className="ui-btn-secondary min-h-12 flex-1 px-6 text-sm font-semibold sm:flex-initial"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
            Pause
          </button>
        ) : null}

        {status === 'paused' ? (
          <button
            type="button"
            onClick={resume}
            className="ui-btn-primary min-h-12 flex-1 px-6 text-sm sm:flex-initial"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            Resume
          </button>
        ) : null}

        {status !== 'idle' ? (
          <>
            {phase === 'focus' ? (
              <button
                type="button"
                disabled={savingSession}
                onClick={() => void handleStopAndSave()}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-success-border bg-success-soft px-5 text-sm font-semibold text-success-ink transition hover:opacity-90 disabled:opacity-50 sm:flex-initial"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {canSave ? 'Finish & Save' : 'Stop'}
              </button>
            ) : null}

            <button
              type="button"
              disabled={savingSession}
              onClick={handleRequestDiscard}
              aria-label="Reset timer without saving"
              className="ui-btn-secondary min-h-12 px-4 text-sm text-ink-secondary"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset
            </button>
          </>
        ) : null}
      </div>

      {status !== 'idle' && phase === 'focus' && !canSave ? (
        <p className="text-xs text-ink-muted tabular-nums">
          Focus for {MIN_SAVE_SECONDS}s+ to save this session to your log
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center text-xs text-ink-muted">
        <button
          type="button"
          aria-pressed={soundEnabled}
          onClick={() => setSoundEnabled(!soundEnabled)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-ink-secondary transition hover:bg-hover hover:text-ink"
        >
          {soundEnabled ? (
            <Volume2 className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
          ) : (
            <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {soundEnabled ? 'Chime On' : 'Chime Muted'}
        </button>
        <span aria-hidden="true" className="hidden sm:inline">
          •
        </span>
        <span>Sessions ≥ {minStreakMinutes}m count toward your daily streak</span>
      </div>

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Discard active focus session?"
        description={`You have ${formatDurationCompact(elapsedSeconds)} elapsed in this session. Resetting discards it without saving to your study log.`}
        confirmLabel="Discard Session"
        destructive
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onStatusFeedback?.(null);
          discard();
        }}
        onCancel={() => setConfirmDiscardOpen(false)}
      />
    </div>
  );
}
