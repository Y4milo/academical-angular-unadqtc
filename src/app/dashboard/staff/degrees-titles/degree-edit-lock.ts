import {DestroyRef} from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import {Observable, catchError, map, of} from 'rxjs';

import {DegreeEditLockInfo, DegreeEditLockType, DegreesTitlesService} from '../../../services/degrees-titles.service';

/** How often the open dialog tells the API it is still there (the API frees a lock two minutes after the last renewal). */
export const LOCK_RENEW_MS = 30_000;

export type LockOwner = 'this-tab' | 'other-tab' | 'other';

export type LockResult = {held: true} | {held: false; message: string; lock: DegreeEditLockInfo | null};

/** Whose lock it is, seen from this tab: this very dialog, the same person in another tab, or somebody else. */
export function lockOwner(lock: DegreeEditLockInfo, editTab: string, userId: string | number | null | undefined): LockOwner {
  if (lock.tab === editTab) return 'this-tab';
  if (userId !== null && userId !== undefined && String(lock.user_id) === String(userId)) return 'other-tab';
  return 'other';
}

/** A lock that blocks this tab (somebody else, or the same person in another tab), or null. */
export function blockingLock(lock: DegreeEditLockInfo | null | undefined, editTab: string, userId: string | number | null | undefined): DegreeEditLockInfo | null {
  if (!lock || lockExpired(lock)) return null;
  return lockOwner(lock, editTab, userId) === 'this-tab' ? null : lock;
}

export function lockExpired(lock: DegreeEditLockInfo, now = Date.now()): boolean {
  return !!lock.expires_at && Date.parse(lock.expires_at) <= now;
}

/** «Luisa Ramos está editando» or «Lo tienes abierto en otra pestaña». */
export function lockLabel(lock: DegreeEditLockInfo, editTab: string, userId: string | number | null | undefined): string {
  return lockOwner(lock, editTab, userId) === 'other-tab' ? 'Lo tienes abierto en otra pestaña' : `${lock.name} está editando`;
}

/** The help of the locked pencil: who, since when, and that it frees itself. */
export function lockTooltip(lock: DegreeEditLockInfo, what: string, editTab: string, userId: string | number | null | undefined): string {
  if (lockOwner(lock, editTab, userId) === 'other-tab') {
    return 'Ya lo tienes abierto en otra pestaña. Ciérralo allí para editar aquí.';
  }
  const since = lock.since ? ` desde las ${new Date(lock.since).toLocaleTimeString('es-PE', {hour: '2-digit', minute: '2-digit', hour12: false})}` : '';

  const verb = /\besta\b/.test(what) ? 'editarla' : 'editarlo';

  return `${lock.name} está editando ${what}${since}. Podrás ${verb} cuando termine.`;
}

/** Milliseconds until the first of these locks frees itself, so the screen can look again then; null when there is none. */
export function nextLockExpiry(locks: (DegreeEditLockInfo | null | undefined)[], now = Date.now()): number | null {
  const times = locks.filter((lock): lock is DegreeEditLockInfo => !!lock?.expires_at)
    .map(lock => Date.parse(lock.expires_at!) - now)
    .filter(ms => ms > 0);

  return times.length ? Math.min(...times) : null;
}

/** The message and the lock of a 409 «locked» answer of the API, or null when the error is something else. */
export function lockedError(error: unknown): {message: string; lock: DegreeEditLockInfo | null} | null {
  if (!(error instanceof HttpErrorResponse) || error.status !== 409) return null;
  const payload = error.error?.payload;

  return payload?.code === 'locked' ? {message: String(payload.message ?? 'Otra persona lo está editando.'), lock: payload.lock ?? null} : null;
}

/** The fresh data of a 409 «stale» answer (somebody saved after the dialog read), or null. */
export function staleError<T>(error: unknown): {data: T; updatedBy: string | null} | null {
  if (!(error instanceof HttpErrorResponse) || error.status !== 409) return null;
  const payload = error.error?.payload;

  return payload?.code === 'stale' && payload.data ? {data: payload.data as T, updatedBy: payload.updated_by_name ?? null} : null;
}

/**
 * Holds the edit lock of one call or one student while its dialog is open: takes it, renews it every 30 seconds and lets it go when the
 * dialog closes or the screen goes away. If the renewal finds that somebody took it (the lock expired while the computer slept), it says so.
 */
export class DegreeEditLockKeeper {
  private held: {type: DegreeEditLockType; id: number} | null = null;
  private renewal: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly service: DegreesTitlesService, destroyRef: DestroyRef, private readonly onLost?: (message: string) => void) {
    // Closing or reloading the page lets the lock go too (best effort: if the request does not leave, the lock expires by itself).
    const onPageHide = (): void => this.release();
    window.addEventListener('pagehide', onPageHide);
    destroyRef.onDestroy(() => {
      window.removeEventListener('pagehide', onPageHide);
      this.release();
    });
  }

  get current(): {type: DegreeEditLockType; id: number} | null {
    return this.held;
  }

  acquire(type: DegreeEditLockType, id: number): Observable<LockResult> {
    this.release();

    return this.service.acquireEditLock(type, id).pipe(
      map((): LockResult => {
        this.held = {type, id};
        this.renewal = setInterval(() => this.renew(), LOCK_RENEW_MS);

        return {held: true};
      }),
      catchError((error: unknown) => {
        const locked = lockedError(error);

        return of<LockResult>(locked
          ? {held: false, message: locked.message, lock: locked.lock}
          : {held: false, message: 'No se pudo reservar la edición. Inténtelo de nuevo.', lock: null});
      }),
    );
  }

  release(): void {
    if (this.renewal !== null) {
      clearInterval(this.renewal);
      this.renewal = null;
    }
    if (!this.held) return;
    const {type, id} = this.held;
    this.held = null;
    this.service.releaseEditLock(type, id).subscribe({error: () => undefined});
  }

  private renew(): void {
    if (!this.held) return;
    this.service.acquireEditLock(this.held.type, this.held.id).subscribe({
      error: (error: unknown) => {
        const locked = lockedError(error);
        if (locked && this.onLost) this.onLost(locked.message);
      },
    });
  }
}
