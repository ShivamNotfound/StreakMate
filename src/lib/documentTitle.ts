const DEFAULT_TITLE = 'StreakMate — Personal Study Productivity';

let baseTitle = DEFAULT_TITLE;
let timerPrefix: string | null = null;

function applyDocumentTitle(): void {
  if (typeof document === 'undefined') return;
  document.title = timerPrefix ? `${timerPrefix} | ${baseTitle}` : baseTitle;
}

export function setPageBaseTitle(pageName?: string | null): void {
  baseTitle = pageName?.trim() ? `${pageName.trim()} | StreakMate` : DEFAULT_TITLE;
  applyDocumentTitle();
}

export function setTimerTitlePrefix(prefix: string | null): void {
  timerPrefix = prefix;
  applyDocumentTitle();
}
