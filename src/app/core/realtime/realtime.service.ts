import { HttpClient } from '@angular/common/http';
import { Injectable, InjectionToken, Injector, computed, inject, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';

import { environment } from '../../../environments/environment';

/** Where the realtime server is. The key is public (the browser always sees it); the secret lives only on the server. */
export interface RealtimeConfig {
  key: string;
  /** By default the page host: nginx passes `/app` to Reverb. */
  host?: string;
  port?: number;
  scheme?: 'http' | 'https';
  path?: string;
}

/**
 * - off: the app has no realtime server configured; screens only ask the API now and then.
 * - connecting: opening the connection or trying to get it back.
 * - connected: notices arrive; screens can ask the API far less often.
 * - unavailable: the server cannot be reached; screens go back to asking the API as before.
 */
export type RealtimeStatus = 'off' | 'connecting' | 'connected' | 'unavailable';

/** The small part of Laravel Echo (and of the Pusher client under it) the service uses, so a spec can replace it. */
export interface EchoLike {
  private(name: string): EchoChannelLike;
  leave(name: string): void;
  disconnect(): void;
  connector: {
    pusher: {
      connection: {
        state: string;
        bind(event: 'state_change', callback: (states: { current: string; previous: string }) => void): void;
      };
    };
  };
}

export interface EchoChannelLike {
  listen(event: string, callback: (payload: unknown) => void): unknown;
  stopListening(event: string, callback?: (payload: unknown) => void): unknown;
}

/**
 * How a private channel proves who is listening: the API authorizes it with the session of the person (the same cookie as every other request),
 * through the HttpClient so the interceptors of the app apply.
 */
export type RealtimeAuthorizer = (channelName: string, socketId: string) => Promise<unknown>;

export const REALTIME_AUTHORIZER = new InjectionToken<RealtimeAuthorizer>('REALTIME_AUTHORIZER', {
  providedIn: 'root',
  factory: () => {
    const http = inject(HttpClient);

    return (channelName, socketId) => new Promise((resolve, reject) => {
      http.post(`${environment.apiUrl}/broadcasting/auth`, { channel_name: channelName, socket_id: socketId }).subscribe({ next: resolve, error: reject });
    });
  },
});

export type EchoFactory = (config: RealtimeConfig, authorize: RealtimeAuthorizer) => Promise<EchoLike>;

/** Echo and Pusher are loaded the first time something listens, so a screen that has no realtime never downloads them. */
async function defaultEchoFactory(config: RealtimeConfig, authorize: RealtimeAuthorizer): Promise<EchoLike> {
  const [{ default: Echo }, { default: Pusher }] = await Promise.all([import('laravel-echo'), import('pusher-js')]);
  const page = window.location;
  const scheme = config.scheme ?? (page.protocol === 'https:' ? 'https' : 'http');
  const port = config.port ?? (page.port !== '' ? Number(page.port) : scheme === 'https' ? 443 : 80);

  (window as unknown as { Pusher: unknown }).Pusher = Pusher;

  return new Echo({
    broadcaster: 'reverb',
    key: config.key,
    wsHost: config.host ?? page.hostname,
    wsPort: port,
    wssPort: port,
    wsPath: config.path ?? '',
    forceTLS: scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    channelAuthorization: {
      endpoint: `${environment.apiUrl}/broadcasting/auth`,
      transport: 'ajax',
      customHandler: (params: { channelName: string; socketId: string }, callback: (error: Error | null, data: unknown) => void) => {
        authorize(params.channelName, params.socketId).then((data) => callback(null, data), (error: unknown) => callback(error instanceof Error ? error : new Error('No autorizado'), null));
      },
    },
  } as never) as unknown as EchoLike;
}

/** The realtime section of the environment (undefined when the app has no realtime server, as in a server without Reverb). */
export const REALTIME_CONFIG = new InjectionToken<RealtimeConfig | undefined>('REALTIME_CONFIG', {
  providedIn: 'root',
  factory: () => (environment as { realtime?: RealtimeConfig | null }).realtime ?? undefined,
});

export const ECHO_FACTORY = new InjectionToken<EchoFactory>('ECHO_FACTORY', { providedIn: 'root', factory: () => defaultEchoFactory });

/**
 * The one door to the realtime server (the same recipe as Events). A screen listens to a channel and gets the notice; it never opens a socket
 * by itself and never depends on the notice for being right: the notice only says "ask the API now", and `connected` / `reconnected$` tell it
 * how often to ask the rest of the time.
 */
@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private readonly factory = inject(ECHO_FACTORY);
  private readonly config = inject(REALTIME_CONFIG);
  private readonly injector = inject(Injector);
  private readonly reconnected = new Subject<void>();
  private echo: Promise<EchoLike | null> | null = null;
  private readonly listeners = new Map<string, number>();
  private hasConnected = false;
  private hasDropped = false;

  readonly status = signal<RealtimeStatus>('off');
  readonly connected = computed(() => this.status() === 'connected');
  /** Emits every time the connection comes back after it was lost: what happened meanwhile was never heard. */
  readonly reconnected$: Observable<void> = this.reconnected.asObservable();

  get enabled(): boolean {
    return this.config !== undefined;
  }

  /**
   * Listens to one event of a private channel. Returns the function that stops listening. The API authorizes the channel with the session of
   * the person; if it is denied the screen simply keeps asking now and then, as without realtime.
   */
  listen<T>(channel: string, event: string, handler: (payload: T) => void): () => void {
    if (!this.enabled) {
      return () => undefined;
    }

    const callback = handler as (payload: unknown) => void;
    let listening = false;
    let cancelled = false;

    void this.connect().then((echo) => {
      if (echo === null || cancelled) {
        return;
      }

      echo.private(channel).listen(event, callback);
      listening = true;
      this.listeners.set(channel, (this.listeners.get(channel) ?? 0) + 1);
    });

    return () => {
      cancelled = true;

      if (!listening) {
        return;
      }

      listening = false;
      const remaining = (this.listeners.get(channel) ?? 1) - 1;

      void this.connect().then((echo) => {
        if (echo !== null) {
          echo.private(channel).stopListening(event, callback);
        }

        if (remaining <= 0) {
          this.listeners.delete(channel);
          echo?.leave(channel);
        } else {
          this.listeners.set(channel, remaining);
        }
      });
    };
  }

  private connect(): Promise<EchoLike | null> {
    this.echo ??= this.open();

    return this.echo;
  }

  private async open(): Promise<EchoLike | null> {
    const config = this.config;

    if (config === undefined) {
      return null;
    }

    this.status.set('connecting');

    try {
      const echo = await this.factory(config, this.injector.get(REALTIME_AUTHORIZER));
      const connection = echo.connector.pusher.connection;

      this.apply(connection.state);
      connection.bind('state_change', ({ current }) => this.apply(current));

      return echo;
    } catch {
      this.status.set('unavailable');

      return null;
    }
  }

  private apply(state: string): void {
    if (state === 'connected') {
      this.status.set('connected');

      if (this.hasDropped) {
        this.hasDropped = false;
        this.reconnected.next();
      }

      this.hasConnected = true;

      return;
    }

    if (this.hasConnected) {
      this.hasDropped = true;
    }

    this.status.set(state === 'unavailable' || state === 'failed' || state === 'disconnected' ? 'unavailable' : 'connecting');
  }
}
