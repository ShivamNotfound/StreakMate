import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Eye,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { ChapterRow } from '../components/syllabus/ChapterRow';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { ProgressBar } from '../components/ui/ProgressBar';
import { useToast } from '../context/toast-context';
import { useSyllabus } from '../hooks/useSyllabus';
import { setPageBaseTitle } from '../lib/documentTitle';
import type { HydratedChapter } from '../lib/syllabusProgress';
import type { ProgressStatus } from '../types/database';

type StatusFilter = 'all' | ProgressStatus;

export function SubjectDetailPage() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const toast = useToast();
  const {
    summary,
    loading,
    error,
    refresh,
    setChapterStatus,
    resetChapterProgress,
    toggleTopic,
    saveChapterNotes,
    renameChapter,
    setChapterHidden,
    addCustomChapter,
    deleteCustomChapter,
    addCustomTopic,
    deleteCustomTopic,
    reorderChapters,
  } = useSyllabus();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [showAddChapter, setShowAddChapter] = useState(false);
  const [newChapterName, setNewChapterName] = useState('');
  const [newChapterSectionId, setNewChapterSectionId] = useState<string>('');
  const [addingChapter, setAddingChapter] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const newChapterInputRef = useRef<HTMLInputElement>(null);

  const subject = useMemo(
    () => summary.subjects.find((s) => s.id === subjectId) ?? null,
    [subjectId, summary.subjects],
  );

  useEffect(() => {
    if (subject) {
      setPageBaseTitle(`${subject.code}: ${subject.name}`);
    } else if (!loading) {
      setPageBaseTitle('Paper Not Found');
    }
  }, [loading, subject]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasActiveFilter = statusFilter !== 'all' || normalizedQuery.length > 0;

  const matchesFilter = (ch: HydratedChapter): boolean => {
    if (statusFilter !== 'all' && ch.status !== statusFilter) return false;
    if (normalizedQuery) {
      const nameMatch = ch.displayName.toLowerCase().includes(normalizedQuery);
      const topicMatch = ch.topics.some((t) => t.name.toLowerCase().includes(normalizedQuery));
      if (!nameMatch && !topicMatch) return false;
    }
    return true;
  };

  const filteredChapters = subject ? subject.chapters.filter(matchesFilter) : [];

  const allExpanded =
    filteredChapters.length > 0 && filteredChapters.every((ch) => expandedIds.has(ch.id));

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(filteredChapters.map((ch) => ch.id)));
    }
  };

  const toggleChapterExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearFilters = () => {
    setStatusFilter('all');
    setSearchQuery('');
  };

  const handleAddChapterSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!subject || !newChapterName.trim()) return;
    setActionError(null);
    setAddingChapter(true);
    try {
      const targetSectionId =
        subject.sections.length > 0
          ? newChapterSectionId || subject.sections[0]!.id
          : null;
      const maxSort = subject.chapters.reduce((max, c) => Math.max(max, c.sortOrder), 0);
      const err = await addCustomChapter(subject.id, targetSectionId, newChapterName, maxSort);
      if (err) {
        setActionError(err);
        toast.error(err);
      } else {
        toast.success(`Added chapter "${newChapterName.trim()}".`);
        setNewChapterName('');
        setShowAddChapter(false);
      }
    } finally {
      setAddingChapter(false);
    }
  };

  const handleMoveInList = async (
    scopeList: HydratedChapter[],
    index: number,
    direction: 'up' | 'down',
  ) => {
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= scopeList.length) return;
    const reordered = scopeList.slice();
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(swapIndex, 0, moved);
    const err = await reorderChapters(reordered);
    if (err) setActionError(err);
  };

  if (loading && !subject) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading paper details">
        <div className="h-24 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface" />
        <div className="h-64 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface" />
      </div>
    );
  }

  if (!subject) {
    return (
      <div className="space-y-6">
        <Link
          to="/syllabus"
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-accent-ink hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to CA Intermediate Syllabus
        </Link>
        <PageHeader title="Paper Not Found" />
        {error ? (
          <ErrorBanner message={error} onRetry={refresh} />
        ) : (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="Could not find this paper"
            description="This paper may have moved or the syllabus has not been seeded yet."
            action={
              <Link to="/syllabus" className="ui-btn-primary text-xs">
                Browse All Papers
              </Link>
            }
          />
        )}
      </div>
    );
  }

  const renderChapterList = (list: HydratedChapter[], fullScopeList: HydratedChapter[]) => {
    if (list.length === 0) {
      return (
        <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-xs text-ink-muted">
          No chapters in this section yet.
        </p>
      );
    }

    return (
      <div className="space-y-2.5">
        {list.map((ch) => {
          const scopeIndex = fullScopeList.findIndex((item) => item.id === ch.id);
          return (
            <ChapterRow
              key={ch.id}
              chapter={ch}
              accentColor={subject.color}
              expanded={expandedIds.has(ch.id)}
              canMoveUp={scopeIndex > 0}
              canMoveDown={scopeIndex >= 0 && scopeIndex < fullScopeList.length - 1}
              onToggleExpand={() => toggleChapterExpanded(ch.id)}
              onChangeStatus={async (status, syncTopics) => {
                const err = await setChapterStatus(ch, status, syncTopics);
                if (err) {
                  setActionError(err);
                  toast.error(err);
                } else if (status === 'completed' && ch.status !== 'completed') {
                  toast.success('Chapter completed — Day 1, 3, 7, 21 revisions scheduled.');
                }
              }}
              onResetProgress={async () => {
                const err = await resetChapterProgress(ch);
                if (err) {
                  setActionError(err);
                  toast.error(err);
                } else {
                  toast.info('Chapter progress reset.');
                }
              }}
              onToggleTopic={async (topicId, isCustom, nextCompleted) => {
                const err = await toggleTopic(ch, topicId, isCustom, nextCompleted);
                if (err) setActionError(err);
              }}
              onSaveNotes={async (notes) => {
                const err = await saveChapterNotes(ch, notes);
                if (err) {
                  setActionError(err);
                  toast.error(err);
                } else {
                  toast.success('Study notes saved.');
                }
              }}
              onRename={async (nextName) => {
                const err = await renameChapter(ch, nextName);
                if (err) {
                  setActionError(err);
                  toast.error(err);
                } else {
                  toast.success('Chapter renamed.');
                }
              }}
              onMove={async (dir) => {
                if (scopeIndex >= 0) {
                  await handleMoveInList(fullScopeList, scopeIndex, dir);
                }
              }}
              onHide={async () => {
                const err = await setChapterHidden(ch.id, true);
                if (err) setActionError(err);
                else toast.info('Chapter hidden from list.');
              }}
              onAddTopic={async (name) => {
                const err = await addCustomTopic(ch, name);
                if (err) setActionError(err);
                else toast.success('Topic added.');
              }}
              onDeleteCustomTopic={async (topicId) => {
                const err = await deleteCustomTopic(topicId);
                if (err) setActionError(err);
                else toast.info('Topic removed.');
              }}
              onDeleteCustomChapter={async () => {
                const err = await deleteCustomChapter(ch.id);
                if (err) setActionError(err);
                else toast.info('Custom chapter deleted.');
              }}
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <Link
          to="/syllabus"
          className="mb-2 inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-ink-secondary transition hover:text-accent-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All CA Intermediate Papers
        </Link>

        <PageHeader
          title={`${subject.code}: ${subject.name}`}
          description={`${subject.completedCount} of ${subject.totalCount} chapters completed • ${subject.inProgressCount} in progress • ${subject.notStartedCount} not started`}
          actions={
            <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
              <span className="ui-card-subtle inline-flex min-h-11 items-center px-3.5 text-sm font-semibold text-ink tabular-nums">
                {subject.percent}% Complete
              </span>
              <button
                type="button"
                aria-expanded={showAddChapter}
                onClick={() => {
                  setNewChapterSectionId(subject.sections[0]?.id ?? '');
                  const next = !showAddChapter;
                  setShowAddChapter(next);
                  if (next) {
                    window.setTimeout(() => newChapterInputRef.current?.focus(), 0);
                  }
                }}
                className="ui-btn-primary flex-1 text-xs sm:flex-initial"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Chapter
              </button>
            </div>
          }
        />
      </div>

      <ProgressBar
        percent={subject.percent}
        label={`${subject.name} overall progress`}
        color={subject.color}
        heightClass="h-2.5"
      />

      {error ? <ErrorBanner message={error} onRetry={refresh} /> : null}
      {actionError ? (
        <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />
      ) : null}

      {showAddChapter ? (
        <form
          onSubmit={handleAddChapterSubmit}
          className="ui-card flex flex-col gap-3 border-accent/40 p-4 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1">
            <label htmlFor="custom-chapter-name" className="block text-xs font-medium text-ink">
              New personal chapter title
            </label>
            <input
              ref={newChapterInputRef}
              id="custom-chapter-name"
              type="text"
              required
              maxLength={160}
              value={newChapterName}
              onChange={(e) => setNewChapterName(e.target.value)}
              placeholder="e.g. RTP & MTP Practice Questions"
              className="ui-input"
            />
          </div>

          {subject.sections.length > 0 ? (
            <div className="space-y-1 sm:w-64">
              <label
                htmlFor="custom-chapter-section"
                className="block text-xs font-medium text-ink"
              >
                Section
              </label>
              <select
                id="custom-chapter-section"
                value={newChapterSectionId}
                onChange={(e) => setNewChapterSectionId(e.target.value)}
                className="ui-input"
              >
                {subject.sections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.code}: {sec.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={addingChapter}
              className="ui-btn-primary flex-1 text-xs sm:flex-initial"
            >
              {addingChapter ? 'Adding...' : 'Add Chapter'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddChapter(false)}
              className="ui-btn-secondary text-xs"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {/* Search & Status Filter Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <search className="relative flex-1 lg:max-w-md">
          <label htmlFor="chapter-search" className="visually-hidden">
            Search chapters and topics
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            id="chapter-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chapters or topics (e.g. AS 15, GST)..."
            className={`ui-input search-input-custom pl-9 ${searchQuery ? 'pr-10' : 'pr-3'}`}
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Clear chapter search"
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted transition hover:bg-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </search>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter chapters by status"
            className="inline-flex w-full flex-wrap gap-1 rounded-xl border border-border-subtle bg-surface-subtle p-1 sm:w-auto"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'not_started', label: 'Not Started' },
                { id: 'in_progress', label: 'In Progress' },
                { id: 'completed', label: 'Completed' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={statusFilter === f.id}
                onClick={() => setStatusFilter(f.id)}
                className={`min-h-9 flex-1 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition sm:flex-initial ${
                  statusFilter === f.id
                    ? 'bg-surface text-ink ring-1 ring-border-subtle'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={filteredChapters.length === 0}
            aria-expanded={allExpanded}
            onClick={toggleExpandAll}
            className="ui-btn-secondary text-xs"
          >
            {allExpanded ? 'Collapse all' : 'Expand all'}
          </button>
        </div>
      </div>

      {/* Chapters (Grouped by Section if subject has sections) */}
      {hasActiveFilter && filteredChapters.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No chapters match your filters"
          description="Try clearing your search query or switching the chapter status filter."
          action={
            <button type="button" onClick={clearFilters} className="ui-btn-secondary text-xs">
              Clear filters
            </button>
          }
        />
      ) : subject.sections.length > 0 ? (
        <div className="space-y-8">
          {subject.sections.map((section) => {
            const sectionFiltered = section.chapters.filter(matchesFilter);
            if (hasActiveFilter && sectionFiltered.length === 0) return null;
            return (
              <section key={section.id} className="space-y-3">
                <div className="ui-card-subtle flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">
                      {section.code}: {section.name}
                    </h2>
                    <p className="text-xs text-ink-secondary tabular-nums">
                      {section.completedCount} / {section.totalCount} chapters ({section.percent}%)
                    </p>
                  </div>
                  <div className="w-32 sm:w-40">
                    <ProgressBar
                      percent={section.percent}
                      label={`${section.name} completion`}
                      color={subject.color}
                      heightClass="h-1.5"
                    />
                  </div>
                </div>
                {renderChapterList(sectionFiltered, section.chapters)}
              </section>
            );
          })}
        </div>
      ) : (
        renderChapterList(filteredChapters, subject.chapters)
      )}

      {/* Hidden Chapters Recovery Drawer */}
      {subject.hiddenChapters.length > 0 ? (
        <section className="ui-card p-4">
          <button
            type="button"
            aria-expanded={showHidden}
            onClick={() => setShowHidden((prev) => !prev)}
            className="flex min-h-10 w-full items-center justify-between text-xs font-medium text-ink-secondary hover:text-ink"
          >
            <span>Hidden Chapters ({subject.hiddenChapters.length})</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showHidden ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {showHidden ? (
            <ul className="mt-3 divide-y divide-border-subtle">
              {subject.hiddenChapters.map((hc) => (
                <li key={hc.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                  <span className="min-w-0 truncate text-ink">{hc.displayName}</span>
                  <button
                    type="button"
                    onClick={() => void setChapterHidden(hc.id, false)}
                    className="ui-btn-secondary min-h-9 shrink-0 text-xs"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Show again
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
