import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { SaveTaskInput } from '../../hooks/useTasks';
import type { HydratedSubject } from '../../lib/syllabusProgress';
import { addDaysToDateString } from '../../lib/time';
import type { DailyTask, Subject, TaskPriority } from '../../types/database';

interface TaskFormProps {
  initialTask?: DailyTask | null;
  defaultDueDate: string;
  syllabusSubjects: HydratedSubject[];
  customSubjects: Subject[];
  onSubmit: (input: SaveTaskInput) => Promise<string | null>;
  onCancel: () => void;
}

const PRIORITY_OPTIONS: Array<{ value: TaskPriority; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

export function TaskForm({
  initialTask,
  defaultDueDate,
  syllabusSubjects,
  customSubjects,
  onSubmit,
  onCancel,
}: TaskFormProps) {
  const initialSubjectKey = initialTask?.syllabus_subject_id
    ? `syllabus:${initialTask.syllabus_subject_id}`
    : initialTask?.subject_id
      ? `custom:${initialTask.subject_id}`
      : '';

  const initialChapterKey = initialTask?.chapter_id
    ? `template:${initialTask.chapter_id}`
    : initialTask?.custom_chapter_id
      ? `custom:${initialTask.custom_chapter_id}`
      : '';

  const [title, setTitle] = useState(initialTask?.title ?? '');
  const [description, setDescription] = useState(initialTask?.description ?? '');
  const [subjectKey, setSubjectKey] = useState(initialSubjectKey);
  const [chapterKey, setChapterKey] = useState(initialChapterKey);
  const [dueDate, setDueDate] = useState(initialTask?.due_date ?? defaultDueDate);
  const [priority, setPriority] = useState<TaskPriority>(initialTask?.priority ?? 'medium');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<'title' | 'dueDate' | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const dueDateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    titleInputRef.current?.focus({ preventScroll: true });
  }, []);

  const selectedSyllabusSubjectId = subjectKey.startsWith('syllabus:')
    ? subjectKey.slice('syllabus:'.length)
    : null;
  const selectedCustomSubjectId = subjectKey.startsWith('custom:')
    ? subjectKey.slice('custom:'.length)
    : null;

  const activeSyllabusSubject = selectedSyllabusSubjectId
    ? syllabusSubjects.find((s) => s.id === selectedSyllabusSubjectId) ?? null
    : null;

  const tomorrowStr = addDaysToDateString(defaultDueDate, 1);
  const nextWeekStr = addDaysToDateString(defaultDueDate, 7);

  const handleSubjectChange = (nextKey: string) => {
    setSubjectKey(nextKey);
    setChapterKey('');
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setInvalidField(null);

    if (!title.trim()) {
      setError('Enter a task title.');
      setInvalidField('title');
      titleInputRef.current?.focus();
      return;
    }
    if (!dueDate) {
      setError('Choose a due date.');
      setInvalidField('dueDate');
      dueDateInputRef.current?.focus();
      return;
    }

    const chapter_id = chapterKey.startsWith('template:')
      ? chapterKey.slice('template:'.length)
      : null;
    const custom_chapter_id = chapterKey.startsWith('custom:')
      ? chapterKey.slice('custom:'.length)
      : null;

    setSubmitting(true);
    try {
      const err = await onSubmit({
        title: title.trim(),
        description: description.trim() || null,
        subject_id: selectedCustomSubjectId,
        syllabus_subject_id: selectedSyllabusSubjectId,
        chapter_id,
        custom_chapter_id,
        due_date: dueDate,
        priority,
      });
      if (err) {
        setError(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      className="ui-card space-y-4 border-accent/40 p-4 sm:p-5"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">
          {initialTask ? 'Edit Study Task' : 'New Study Task'}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close task form"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted transition hover:bg-hover hover:text-ink"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {error ? (
        <div
          id="task-form-error"
          role="alert"
          className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger-ink"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="task-title" className="block text-xs font-medium text-ink">
            Task title <span aria-hidden="true" className="text-accent-ink">*</span>
          </label>
          <input
            ref={titleInputRef}
            id="task-title"
            type="text"
            required
            maxLength={180}
            aria-invalid={invalidField === 'title' ? 'true' : undefined}
            aria-describedby={invalidField === 'title' && error ? 'task-form-error' : undefined}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (invalidField === 'title') setInvalidField(null);
            }}
            placeholder="e.g. Solve 20 Costing questions on Standard Costing"
            className="ui-input"
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="task-desc" className="block text-xs font-medium text-ink-secondary">
            Notes / details <span className="text-ink-muted">(optional)</span>
          </label>
          <textarea
            id="task-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Specific question numbers, RTP pages, or target score..."
            className="ui-input py-2.5"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="task-subject" className="block text-xs font-medium text-ink-secondary">
            Subject / Paper <span className="text-ink-muted">(optional)</span>
          </label>
          <select
            id="task-subject"
            value={subjectKey}
            onChange={(e) => handleSubjectChange(e.target.value)}
            className="ui-input"
          >
            <option value="">No subject</option>
            {syllabusSubjects.length > 0 ? (
              <optgroup label="CA Intermediate Papers">
                {syllabusSubjects.map((paper) => (
                  <option key={paper.id} value={`syllabus:${paper.id}`}>
                    {paper.code}: {paper.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {customSubjects.length > 0 ? (
              <optgroup label="Custom Subjects">
                {customSubjects.map((sub) => (
                  <option key={sub.id} value={`custom:${sub.id}`}>
                    {sub.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="task-chapter" className="block text-xs font-medium text-ink-secondary">
            Related Chapter <span className="text-ink-muted">(optional)</span>
          </label>
          <select
            id="task-chapter"
            disabled={!activeSyllabusSubject}
            value={chapterKey}
            onChange={(e) => setChapterKey(e.target.value)}
            className="ui-input disabled:opacity-50"
          >
            <option value="">
              {activeSyllabusSubject ? 'Any chapter' : 'Select a CA Inter paper first'}
            </option>
            {activeSyllabusSubject?.chapters.map((ch) => (
              <option
                key={ch.id}
                value={ch.isCustom ? `custom:${ch.id}` : `template:${ch.id}`}
              >
                {ch.chapterNumber ? `Ch ${ch.chapterNumber}: ` : ''}
                {ch.displayName}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="task-due-date" className="block text-xs font-medium text-ink-secondary">
            Due date
          </label>
          <input
            ref={dueDateInputRef}
            id="task-due-date"
            type="date"
            required
            aria-invalid={invalidField === 'dueDate' ? 'true' : undefined}
            aria-describedby={invalidField === 'dueDate' && error ? 'task-form-error' : undefined}
            value={dueDate}
            onChange={(e) => {
              setDueDate(e.target.value);
              if (invalidField === 'dueDate') setInvalidField(null);
            }}
            className="ui-input"
          />
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'Today', date: defaultDueDate },
              { label: 'Tomorrow', date: tomorrowStr },
              { label: '+1 week', date: nextWeekStr },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setDueDate(chip.date)}
                className={`min-h-8 rounded-lg border px-2.5 text-xs font-medium transition ${
                  dueDate === chip.date
                    ? 'border-accent bg-accent-soft text-accent-ink'
                    : 'border-border-subtle bg-surface-subtle text-ink-secondary hover:text-ink'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="block text-xs font-medium text-ink-secondary">Priority</legend>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border-subtle bg-surface-subtle p-1">
            {PRIORITY_OPTIONS.map((opt) => {
              const selected = priority === opt.value;
              return (
                <label
                  key={opt.value}
                  className={`flex min-h-9 cursor-pointer items-center justify-center rounded-lg text-xs font-medium transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent has-[:focus-visible]:outline-offset-2 ${
                    selected
                      ? 'bg-surface text-ink ring-1 ring-border-subtle'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  <input
                    type="radio"
                    name="task-priority"
                    value={opt.value}
                    checked={selected}
                    onChange={() => setPriority(opt.value)}
                    className="visually-hidden"
                  />
                  {opt.label}
                </label>
              );
            })}
          </div>
        </fieldset>
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className="ui-btn-secondary text-xs">
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="ui-btn-primary text-xs">
          {submitting ? 'Saving...' : initialTask ? 'Save Task' : 'Create Task'}
        </button>
      </div>
    </form>
  );
}
