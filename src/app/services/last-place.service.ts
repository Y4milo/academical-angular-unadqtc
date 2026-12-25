import {Injectable, inject} from '@angular/core';
import {ActivatedRouteSnapshot, NavigationEnd, Router} from '@angular/router';
import {filter} from 'rxjs';
import {navigateAfterLogin, safeReturnUrl as safe} from '../core/utils/return-url.util';
import {ROLE} from '../core/constants/app-roles.constants';
import {LoginService} from './login.service';

const LAST_KEY = 'academical-last-place';
const REQUESTED_KEY = 'academical-requested-place';

/**
 * The last screen of the person in this browser, so signing in again (the session ended, they signed out, they came back through Core) continues
 * where they were. It is kept with the id of the person: whoever signs in next on a shared computer goes to their own start screen. Only screens
 * behind a guard are remembered, never the sign-in or a public page. `request` keeps the address asked for without a session (a link of an email)
 * for this tab, also across the trip to Core.
 */
@Injectable({providedIn: 'root'})
export class LastPlaceService {
  private readonly router = inject(Router);
  private readonly loginService = inject(LoginService);

  start(): void {
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd)).subscribe((event) => this.remember(event.urlAfterRedirects));
  }

  /** The address asked for without a session, for after the sign-in in this tab. */
  request(url: string | null | undefined): void {
    const place = safe(url);
    if (place) this.write(sessionStorage, REQUESTED_KEY, place);
  }

  /** After signing in: the address asked for, else the last screen of this person, else `home`. */
  open(home: string): void {
    navigateAfterLogin(this.router, this.take(), home);
  }

  /** The screen to open after signing in, or null for the start screen. It is used once: a screen the person can no longer open is not tried twice. */
  take(): string | null {
    const requested = safe(this.read(sessionStorage, REQUESTED_KEY));
    this.write(sessionStorage, REQUESTED_KEY, null);
    if (requested) return requested;

    const last = this.read(localStorage, LAST_KEY);
    this.write(localStorage, LAST_KEY, null);
    const separator = last?.indexOf(' ') ?? -1;

    return last !== null && separator > 0 && last.slice(0, separator) === this.person() ? safe(last.slice(separator + 1)) : null;
  }

  private remember(url: string): void {
    const person = this.person();
    if (!person || !this.guarded()) return;

    const place = safe(url);
    // On the start screen there is nothing to go back to.
    this.write(localStorage, LAST_KEY, place ? `${person} ${place}` : null);
  }

  /** Staff and students have separate ids. */
  private person(): string | null {
    const user = this.loginService.getUser();

    return user?.id ? `${user.role?.value === ROLE.student ? 'student' : 'staff'}:${user.id}` : null;
  }

  /** The screen on display is behind a guard. */
  private guarded(): boolean {
    let route: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    while (route) {
      if (route.routeConfig?.canActivate?.length) return true;
      route = route.firstChild;
    }

    return false;
  }

  private read(storage: Storage, key: string): string | null {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  }

  private write(storage: Storage, key: string, value: string | null): void {
    try {
      if (value === null) {
        storage.removeItem(key);
      } else {
        storage.setItem(key, value);
      }
    } catch {
      // Without storage the person simply lands on the start screen.
    }
  }
}
