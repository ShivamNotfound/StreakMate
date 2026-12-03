import { useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Circle,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { HydratedChapter } from '../../lib/syllabusProgress';
import type { ProgressStatus } from '../../types/database';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ProgressBar } from '../ui/ProgressBar';

interface ChapterRowProps {
  chapter: HydratedChapter;
  accentColor: string;
  expanded: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggleExpand: () => void;
  onChangeStatus: (status: ProgressStatus, syncTopics?: boolean) => Promise<void>;
  onResetProgress: () => Promise<void>;
  onToggleTopic: (topicId: string, isCustom: boolean, nextCompleted: boolean) => Promise<void>;
  onSaveNotes: (notes: string) => Promise<void>;
  onRename: (nextName: string) => Promise<void>;
  onMove: (direction: 'up' | 'down') => Promise<void>;
  onHide: () => Promise<void>;
  onAddTopic: (name: string) => Promise<void>;
  onDeleteCustomTopic: (topicId: string) => Promise<void>;
  onDeleteCustomChapter: () => Promise<void>;
}

const STATUS_META: Record<
  ProgressStatus,
  { label: string; badgeClass: string }
> = {
  not_started: {
    label: 'Not Started',
    badgeClass: 'border-border-subtle bg-surface-subtle text-ink-muted',
  },
  in_progress: {
    label: 'In Progress',
    badgeClass: 'border-warning-border bg-warning-soft text-warning-ink',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'border-success-border bg-success-soft text-success-ink',
  },
};

export function ChapterRow({
  chapter,
  accentColor,
  expanded,
  canMoveUp,
  canMoveDown,
  onToggleExpand,
  onChangeStatus,
  onResetProgress,
  onToggleTopic,
  onSaveNotes,
  onRename,
  onMove,
  onHide,
  onAddTopic,
  onDeleteCustomTopic,
  onDeleteCustomChapter,
}: ChapterRowProps) {
  const [notesDraft, setNotesDraft] = useState(chapter.notes);
  const [prevPropNotes, setPrevPropNotes] = useState(chapter.notes);
  const [savingNotes, setSavingNotes] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(chapter.displayName);
  const [prevPropName, setPrevPropName] = useState(chapter.displayName);

  const [newTopicName, setNewTopicName] = useState('');
  const [addingTopic, setAddingTopic] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const renameInputRef = useRef<HTMLInputElement>(null);

  if (prevPropNotes !== chapter.notes) {
    setPrevPropNotes(chapter.notes);
    setNotesDraft(chapter.notes);
  }
  if (prevPropName !== chapter.displayName) {
    setPrevPropName(chapter.displayName);
    setNameDraft(chapter.displayName);
  }

  const meta = STATUS_META[chapter.status];
  const notesDirty = notesDraft.trim() !== chapter.notes.trim();

  const handleStatusClick = async (nextStatus: ProgressStatus) => {
    setBusy(true);
    try {
      const syncTopics = nextStatus === 'completed' && chapter.topics.length > 0;
      await onChangeStatus(nextStatus, syncTopics);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickCompleteToggle = async () => {
    const next: ProgressStatus = chapter.status === 'completed' ? 'in_progress' : 'completed';
    await handleStatusClick(next);
  };

  const handleResetProgress = async () => {
    setBusy(true);
    try {
      await onResetProgress();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNotesSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingNotes(true);
    try {
      await onSaveNotes(notesDraft);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleRenameSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    setBusy(true);
    try {
      await onRename(nameDraft);
      setEditingName(false);
    } finally {
      setBusy(false);
    }
  };

  const handleAddTopicSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newTopicName.trim()) return;
    setAddingTopic(true);
    try {
      await onAddTopic(newTopicName);
      setNewTopicName('');
    } finally {
      setAddingTopic(false);
    }
  };

  return (
    <div
      className={`rounded-[var(--radius-card)] border transition ${
        chapter.status === 'completed'
          ? 'border-success-border bg-surface'
          : 'border-border-subtle bg-surface'
      }`}
    >
      <div className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex min-w-0 flex-1 items-start gap-1.5">
          {/* 44px Quick Complete Touch Button */}
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleQuickCompleteToggle()}
            aria-label={
              chapter.status === 'completed'
                ? `Mark ${chapter.displayName} in progress`
                : `Mark ${chapter.displayName} completed`
            }
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition hover:bg-hover disabled:opacity-50"
          >
            {chapter.status === 'completed' ? (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-success-solid text-white">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            ) : (
              <Circle
                className={`h-5 w-5 ${
                  chapter.status === 'in_progress' ? 'text-warning-ink' : 'text-ink-muted'
                }`}
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={`chapter-panel-${chapter.id}`}
            onClick={onToggleExpand}
            className="flex min-h-11 min-w-0 flex-1 items-start gap-2 rounded-xl px-1.5 py-2 text-left transition hover:bg-hover"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {chapter.chapterNumber !== null ? (
                  <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium text-ink-muted tabular-nums ring-1 ring-border-subtle">
                    Ch {chapter.chapterNumber}
                  </span>
                ) : (
                  <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent-ink">
                    Custom
                  </span>
                )}
                <span
                  className={`text-sm font-medium leading-snug ${
                    chapter.status === 'completed' ? 'text-ink-secondary' : 'text-ink'
                  }`}
                >
                  {chapter.displayName}
                </span>
                {chapter.isRenamed ? (
                  <span className="text-[11px] text-ink-muted">(renamed)</span>
                ) : null}
              </div>

              {chapter.totalTopicsCount > 0 ? (
                <div className="mt-2 flex max-w-xs items-center gap-2.5">
                  <ProgressBar
                    percent={chapter.topicPercent}
                    label={`${chapter.displayName} topic progress`}
                    color={accentColor}
                    heightClass="h-1.5"
                  />
                  <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
                    {chapter.completedTopicsCount}/{chapter.totalTopicsCount} ({chapter.topicPercent}%)
                  </span>
                </div>
              ) : chapter.notes ? (
                <p className="mt-1 truncate text-xs text-ink-muted">{chapter.notes}</p>
              ) : null}
            </div>
            <ChevronDown
              aria-hidden="true"
              className={`mt-1 h-4 w-4 shrink-0 text-ink-muted transition-transform ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pl-2 sm:pl-0">
          <label htmlFor={`status-${chapter.id}`} className="visually-hidden">
            Status for {chapter.displayName}
          </label>
          <select
            id={`status-${chapter.id}`}
            disabled={busy}
            value={chapter.status}
            onChange={(e) => void handleStatusClick(e.target.value as ProgressStatus)}
            className={`min-h-10 rounded-xl border px-3 text-xs font-medium disabled:opacity-50 ${meta.badgeClass}`}
          >
            <option value="not_started">Not Started</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      {expanded ? (
        <div
          id={`chapter-panel-${chapter.id}`}
          className="space-y-5 border-t border-border-subtle bg-surface-subtle/60 px-4 py-4 sm:px-5"
        >
          {/* Quick Status + Customization Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {chapter.status !== 'completed' ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusClick('completed')}
                  className="ui-btn-success min-h-10 px-3.5 text-xs"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark Completed
                </button>
              ) : null}

              {chapter.status !== 'not_started' || chapter.completedTopicsCount > 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResetProgress()}
                  className="ui-btn-secondary min-h-10 px-3 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset Progress
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={busy || !canMoveUp}
                onClick={() => void onMove('up')}
                aria-label={`Move ${chapter.displayName} up`}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-surface text-ink-secondary transition hover:bg-hover disabled:opacity-35"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={busy || !canMoveDown}
                onClick={() => void onMove('down')}
                aria-label={`Move ${chapter.displayName} down`}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-surface text-ink-secondary transition hover:bg-hover disabled:opacity-35"
              >
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-expanded={editingName}
                onClick={() => {
                  setNameDraft(chapter.displayName);
                  const next = !editingName;
                  setEditingName(next);
                  if (next) {
                    window.setTimeout(() => renameInputRef.current?.focus(), 0);
                  }
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3 text-xs font-medium text-ink-secondary transition hover:bg-hover hover:text-ink"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Rename
              </button>

              {chapter.isCustom ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-danger-border bg-danger-soft px-3 text-xs font-medium text-danger-ink transition hover:opacity-90"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onHide()}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border-subtle bg-surface px-3 text-xs text-ink-muted transition hover:bg-hover hover:text-ink"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Hide
                </button>
              )}
            </div>
          </div>

          {editingName ? (
            <form
              onSubmit={handleRenameSubmit}
              className="flex flex-col gap-2 rounded-xl border border-border-strong bg-surface p-3 sm:flex-row sm:items-center"
            >
              <label htmlFor={`rename-${chapter.id}`} className="visually-hidden">
                Personal chapter name
              </label>
              <input
                ref={renameInputRef}
                id={`rename-${chapter.id}`}
                type="text"
                required
                maxLength={160}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="ui-input min-w-0 flex-1"
              />
              <div className="flex flex-wrap items-center gap-2">
                {chapter.isRenamed ? (
                  <button
                    type="button"
                    onClick={() => setNameDraft(chapter.defaultName)}
                    className="ui-btn-secondary min-h-10 text-xs"
                  >
                    Use ICAI title
                  </button>
                ) : null}
                <button
                  type="submit"
                  disabled={busy}
                  className="ui-btn-primary min-h-10 text-xs"
                >
                  Save Name
                </button>
                <button
                  type="button"
                  aria-label="Cancel rename"
                  onClick={() => setEditingName(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-hover hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          ) : null}

          {/* Topics / Subtopics */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Topics &amp; Units ({chapter.topics.length})
              </h3>
              {chapter.totalTopicsCount > 0 ? (
                <span className="text-xs text-ink-secondary tabular-nums">
                  {chapter.topicPercent}% done
                </span>
              ) : null}
            </div>

            {chapter.topics.length > 0 ? (
              <div className="space-y-1.5">
                {chapter.topics.map((topic) => (
                  <div
                    key={topic.id}
                    className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-1.5"
                  >
                    <label
                      htmlFor={`topic-${topic.id}`}
                      className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 py-1"
                    >
                      <input
                        id={`topic-${topic.id}`}
                        type="checkbox"
                        checked={topic.isCompleted}
                        onChange={(e) =>
                          void onToggleTopic(topic.id, topic.isCustom, e.target.checked)
                        }
                        className="h-5 w-5 shrink-0 cursor-pointer rounded border-border-strong"
                      />
                      <span
                        className={`text-sm leading-snug ${
                          topic.isCompleted ? 'text-ink-muted line-through' : 'text-ink'
                        }`}
                      >
                        {topic.name}
                      </span>
                      {topic.isCustom ? (
                        <span className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent-ink">
                          Custom
                        </span>
                      ) : null}
                    </label>
                    {topic.isCustom ? (
                      <button
                        type="button"
                        aria-label={`Delete custom topic ${topic.name}`}
                        onClick={() => void onDeleteCustomTopic(topic.id)}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-hover hover:text-danger-ink"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-ink-muted">
                No nested units seeded for this chapter. Add custom topics below if you want to
                break it down further.
              </p>
            )}

            <form onSubmit={handleAddTopicSubmit} className="flex flex-col gap-2 pt-1 sm:flex-row">
              <label htmlFor={`add-topic-${chapter.id}`} className="visually-hidden">
                Add custom topic to {chapter.displayName}
              </label>
              <input
                id={`add-topic-${chapter.id}`}
                type="text"
                maxLength={160}
                value={newTopicName}
                onChange={(e) => setNewTopicName(e.target.value)}
                placeholder="Add a custom subtopic or checklist item..."
                className="ui-input min-w-0 flex-1"
              />
              <button
                type="submit"
                disabled={addingTopic || !newTopicName.trim()}
                className="ui-btn-secondary text-xs sm:shrink-0"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Topic
              </button>
            </form>
          </div>

          {/* Personal Notes */}
          <form onSubmit={handleSaveNotesSubmit} className="space-y-2">
            <label
              htmlFor={`notes-${chapter.id}`}
              className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
            >
              Personal Study Notes
            </label>
            <textarea
              id={`notes-${chapter.id}`}
              rows={2}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Key sections, weak questions, RTP/MTP references, or revision reminders..."
              className="ui-input py-2.5"
            />
            {notesDirty ? (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingNotes}
                  className="ui-btn-primary text-xs"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  {savingNotes ? 'Saving...' : 'Save Notes'}
                </button>
              </div>
            ) : null}
          </form>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete custom chapter?"
        description={`This permanently deletes "${chapter.displayName}" and its custom topics from your personal syllabus.`}
        confirmLabel="Delete Chapter"
        destructive
        busy={busy}
        onConfirm={async () => {
          setBusy(true);
          try {
            await onDeleteCustomChapter();
            setConfirmDeleteOpen(false);
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
