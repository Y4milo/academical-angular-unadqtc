import { NavigationError } from '@angular/router';

const RELOAD_MARK = 'academical:stale-chunk-reload';
const RELOAD_WINDOW_MS = 30_000;

/**
 * True when a lazy chunk could not be loaded because a newer deploy replaced it.
 */
export function isStaleChunkError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '');

  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Loading chunk [\w-]+ failed|MIME type of "text\/html"/i.test(message);
}

/**
 * Reloads the page once so the browser picks up the new index.html.
 * A mark in sessionStorage prevents a reload loop if the chunk is genuinely missing.
 */
export function reloadOnceForStaleChunk(
  error: unknown,
  reload: () => void = () => window.location.reload(),
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage(),
  now: () => number = () => Date.now(),
): boolean {
  if (!isStaleChunkError(error)) {
    return false;
  }

  try {
    const last = Number(storage?.getItem(RELOAD_MARK) ?? 0);
    if (now() - last < RELOAD_WINDOW_MS) {
      return false;
    }
    storage?.setItem(RELOAD_MARK, String(now()));
  } catch {
    return false;
  }

  reload();

  return true;
}

/** Router hook: a tab left open across a deploy cannot load the next screen; it opens that address with a full load, which brings the new version. */
export function staleChunkNavigationHandler(event: NavigationError): void {
  reloadOnceForStaleChunk(event.error, () => window.location.assign(event.url));
}

function safeStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
