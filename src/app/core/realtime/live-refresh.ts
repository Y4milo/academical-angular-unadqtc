import { DestroyRef } from '@angular/core';

import { RealtimeService } from './realtime.service';

export interface LiveChannel {
  /** Name without the `private-` prefix, like the server writes it: `directives.36`. */
  name: string;
  /** The event as Echo writes it: `.changed` for an event named with `broadcastAs`. */
  event: string;
}

export interface LiveRefreshOptions {
  channels: LiveChannel[];
  /** Asks the API again and updates the screen, without a skeleton and without touching what the person is doing. */
  refresh: () => void;
  /** Notices that arrive together (a signature and the next turn) are joined into one refresh: wait this long after the last one... */
  debounceMs?: number;
  /** ...but never longer than this after the first one. */
  maxWaitMs?: number;
  /** Without the socket the screen asks now and then, so a lost notice never leaves it stale... */
  pollMs?: number;
  /** ...and with the socket open it only checks now and then, in case a notice was lost. */
  connectedPollMs?: number;
}

const DEFAULTS = { debounceMs: 400, maxWaitMs: 2000, pollMs: 15_000, connectedPollMs: 120_000 };

/**
 * Keeps a screen up to date with what the server announces (the same recipe as Events): it listens to the channels, joins the notices of a
 * burst into one refresh, refreshes when the connection comes back and when the person returns to the page, and checks now and then as a
 * safety net. Only an app that has a realtime server configured does the periodic check: without it the screen behaves as it always did.
 *
 * Everything is released when the screen is destroyed, or earlier with the function it returns.
 */
export function liveRefresh(realtime: RealtimeService, destroyRef: DestroyRef, options: LiveRefreshOptions): () => void {
  if (!realtime.enabled) {
    return () => undefined;
  }

  const debounceMs = options.debounceMs ?? DEFAULTS.debounceMs;
  const maxWaitMs = options.maxWaitMs ?? DEFAULTS.maxWaitMs;
  const pollMs = options.pollMs ?? DEFAULTS.pollMs;
  const connectedPollMs = options.connectedPollMs ?? DEFAULTS.connectedPollMs;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let firstNoticeAt = 0;
  let lastRunAt = Date.now();
  let destroyed = false;

  const run = (): void => {
    if (destroyed) {
      return;
    }

    timer = null;
    firstNoticeAt = 0;
    lastRunAt = Date.now();
    options.refresh();
  };

  const onNotice = (): void => {
    if (destroyed) {
      return;
    }

    const now = Date.now();

    firstNoticeAt = firstNoticeAt === 0 ? now : firstNoticeAt;

    if (timer !== null) {
      clearTimeout(timer);
    }

    timer = setTimeout(run, Math.max(0, Math.min(debounceMs, maxWaitMs - (now - firstNoticeAt))));
  };

  const stops = options.channels.map((channel) => realtime.listen(channel.name, channel.event, onNotice));
  const reconnection = realtime.reconnected$.subscribe(run);
  const check = setInterval(() => {
    if (Date.now() - lastRunAt >= (realtime.connected() ? connectedPollMs : pollMs)) {
      run();
    }
  }, 1000);
  const onVisible = (): void => {
    if (document.visibilityState === 'visible') {
      run();
    }
  };

  document.addEventListener('visibilitychange', onVisible);

  const release = (): void => {
    if (destroyed) {
      return;
    }

    destroyed = true;
    stops.forEach((stop) => stop());
    reconnection.unsubscribe();
    clearInterval(check);
    document.removeEventListener('visibilitychange', onVisible);

    if (timer !== null) {
      clearTimeout(timer);
    }
  };

  destroyRef.onDestroy(release);

  return release;
}
