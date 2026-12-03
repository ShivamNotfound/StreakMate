import { useRef, useState, type FormEvent } from 'react';
import { Plus, SlidersHorizontal, X } from 'lucide-react';
import { useTimerState, type TimerPreset } from '../../context/timer-context';
import { useToast } from '../../context/toast-context';
import { SUBJECT_COLORS, SUBJECT_COLOR_NAMES } from '../../hooks/useSubjects';
import type { Subject, SyllabusSubject } from '../../types/database';

interface TimerConfigProps {
  subjects: Subject[];
  syllabusSubjects: SyllabusSubject[];
  onCreateSubject: (
    name: string,
    color: string,
  ) => Promise<{ data: Subject | null; error: string | null }>;
}

const PRESETS: { id: TimerPreset; label: string; detail: string }[] = [
  { id: 'pomodoro_25', label: '25 / 5', detail: 'Pomodoro' },
  { id: 'pomodoro_50', label: '50 / 10', detail: 'Deep Work' },
  { id: 'custom', label: 'Custom', detail: 'Flexible' },
];

export function TimerConfig({
  subjects,
  syllabusSubjects,
  onCreateSubject,
}: TimerConfigProps) {
  const toast = useToast();
  const {
    preset,
    status,
    focusMinutes,
    breakMinutes,
    subjectId,
    syllabusSubjectId,
    notes,
    selectPreset,
    setCustomDurations,
    setSubjectSelection,
    setNotes,
  } = useTimerState();

  const [customFocus, setCustomFocus] = useState(String(focusMinutes));
  const [customBreak, setCustomBreak] = useState(String(breakMinutes));
  const [customError, setCustomError] = useState<string | null>(null);
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectColor, setNewSubjectColor] = useState<string>(SUBJECT_COLORS[0]);
  const [creatingSubject, setCreatingSubject] = useState(false);
  const [subjectError, setSubjectError] = useState<string | null>(null);

  const quickSubjectInputRef = useRef<HTMLInputElement>(null);

  const isLocked = status !== 'idle';

  const selectValue = syllabusSubjectId
    ? `syllabus:${syllabusSubjectId}`
    : subjectId
      ? `custom:${subjectId}`
      : '';

  const handleSubjectSelectChange = (rawVal: string) => {
    if (!rawVal) {
      setSubjectSelection(null, null);
    } else if (rawVal.startsWith('syllabus:')) {
      setSubjectSelection(null, rawVal.slice('syllabus:'.length));
    } else if (rawVal.startsWith('custom:')) {
      setSubjectSelection(rawVal.slice('custom:'.length), null);
    }
  };

  const handleApplyCustom = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCustomError(null);
    const f = Number(customFocus);
    const b = Number(customBreak);
    if (!Number.isFinite(f) || f < 1 || f > 240) {
      setCustomError('Focus duration must be between 1 and 240 minutes.');
      return;
    }
    if (!Number.isFinite(b) || b < 0 || b > 60) {
      setCustomError('Break duration must be between 0 and 60 minutes.');
      return;
    }
    setCustomDurations(f, b);
    toast.success(`Custom timer set (${Math.round(f)}m focus / ${Math.round(b)}m break).`);
  };

  const handleQuickAddSubject = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubjectError(null);
    setCreatingSubject(true);
    try {
      const res = await onCreateSubject(newSubjectName, newSubjectColor);
      if (res.error) {
        setSubjectError(res.error);
      } else if (res.data) {
        setSubjectSelection(res.data.id, null);
        setNewSubjectName('');
        setShowAddSubject(false);
        toast.success(`Added subject "${res.data.name}".`);
      }
    } finally {
      setCreatingSubject(false);
    }
  };

  return (
    <div className="ui-card space-y-5 p-4 sm:p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Session Setup</h2>
          {isLocked ? (
            <span className="text-xs text-ink-muted">Reset timer to change duration</span>
          ) : null}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Timer preset">
          {PRESETS.map((item) => {
            const active = preset === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={isLocked}
                aria-pressed={active}
                onClick={() => {
                  setCustomError(null);
                  selectPreset(item.id);
                  if (item.id === 'custom') {
                    setCustomFocus(String(focusMinutes));
                    setCustomBreak(String(breakMinutes));
                  }
                }}
                className={`min-h-14 rounded-xl border px-2.5 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-60 sm:px-3 ${
                  active
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-border-subtle bg-surface-subtle text-ink-secondary hover:border-border-strong'
                }`}
              >
                <div className="text-sm font-semibold text-ink tabular-nums">{item.label}</div>
                <div className="truncate text-[11px] text-ink-muted">{item.detail}</div>
              </button>
            );
          })}
        </div>

        {preset === 'custom' ? (
          <form
            onSubmit={handleApplyCustom}
            noValidate
            className="ui-card-subtle mt-3 space-y-2.5 p-3"
          >
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="min-w-[88px] flex-1">
                <label htmlFor="custom-focus-min" className="block text-xs text-ink-secondary">
                  Focus (min)
                </label>
                <input
                  id="custom-focus-min"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={240}
                  disabled={isLocked}
                  value={customFocus}
                  onChange={(e) => {
                    setCustomFocus(e.target.value);
                    if (customError) setCustomError(null);
                  }}
                  className="ui-input mt-1 tabular-nums"
                />
              </div>
              <div className="min-w-[88px] flex-1">
                <label htmlFor="custom-break-min" className="block text-xs text-ink-secondary">
                  Break (min)
                </label>
                <input
                  id="custom-break-min"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  disabled={isLocked}
                  value={customBreak}
                  onChange={(e) => {
                    setCustomBreak(e.target.value);
                    if (customError) setCustomError(null);
                  }}
                  className="ui-input mt-1 tabular-nums"
                />
              </div>
              <button
                type="submit"
                disabled={isLocked}
                className="ui-btn-secondary w-full text-xs sm:w-auto"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Apply
              </button>
            </div>
            {customError ? (
              <p role="alert" className="text-xs text-danger-ink">
                {customError}
              </p>
            ) : null}
          </form>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="focus-subject" className="block text-sm font-medium text-ink">
            Subject / Paper
          </label>
          <button
            type="button"
            aria-expanded={showAddSubject}
            onClick={() => {
              setSubjectError(null);
              const next = !showAddSubject;
              setShowAddSubject(next);
              if (next) {
                window.setTimeout(() => quickSubjectInputRef.current?.focus(), 0);
              }
            }}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-accent-ink transition hover:bg-hover"
          >
            {showAddSubject ? (
              <>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Quick add
              </>
            )}
          </button>
        </div>

        <select
          id="focus-subject"
          value={selectValue}
          onChange={(e) => handleSubjectSelectChange(e.target.value)}
          className="ui-input"
        >
          <option value="">General / Unassigned</option>
          {syllabusSubjects.length > 0 ? (
            <optgroup label="CA Intermediate Papers">
              {syllabusSubjects.map((paper) => (
                <option key={paper.id} value={`syllabus:${paper.id}`}>
                  {paper.code}: {paper.name}
                </option>
              ))}
            </optgroup>
          ) : null}
          {subjects.length > 0 ? (
            <optgroup label="Custom Subjects">
              {subjects.map((sub) => (
                <option key={sub.id} value={`custom:${sub.id}`}>
                  {sub.name}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>

        {showAddSubject ? (
          <form
            onSubmit={handleQuickAddSubject}
            className="ui-card-subtle mt-2 space-y-3 p-3"
          >
            {subjectError ? (
              <p role="alert" className="text-xs text-danger-ink">
                {subjectError}
              </p>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row">
              <label htmlFor="quick-subject-name" className="visually-hidden">
                New subject name
              </label>
              <input
                ref={quickSubjectInputRef}
                id="quick-subject-name"
                type="text"
                required
                maxLength={80}
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder="e.g. Mock Test Practice"
                className="ui-input min-w-0 flex-1"
              />
              <button
                type="submit"
                disabled={creatingSubject}
                className="ui-btn-primary text-xs sm:shrink-0"
              >
                {creatingSubject ? 'Adding...' : 'Add'}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-xs text-ink-muted">Tag:</span>
              {SUBJECT_COLORS.map((c) => {
                const colorName = SUBJECT_COLOR_NAMES[c] ?? c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${colorName}`}
                    aria-pressed={newSubjectColor === c}
                    onClick={() => setNewSubjectColor(c)}
                    className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-hover"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-5 w-5 rounded-full ${
                        newSubjectColor === c
                          ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface-subtle'
                          : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  </button>
                );
              })}
            </div>
          </form>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="focus-notes" className="block text-sm font-medium text-ink">
          Session goal / note{' '}
          <span className="text-xs font-normal text-ink-muted">(optional)</span>
        </label>
        <input
          id="focus-notes"
          type="text"
          maxLength={200}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="What are you aiming to finish in this block?"
          className="ui-input"
        />
      </div>
    </div>
  );
}
