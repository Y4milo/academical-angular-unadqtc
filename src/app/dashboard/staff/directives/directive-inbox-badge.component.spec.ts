import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';

import { RealtimeService } from '../../../core/realtime/realtime.service';
import { DirectivesService } from '../../../services/directives.service';
import { LoginService } from '../../../services/login.service';
import { DirectiveInboxBadgeComponent, DirectiveInboxStore } from './directive-inbox-badge.component';

describe('DirectiveInboxStore and badge', () => {
  let pending: jasmine.Spy;
  let listen: jasmine.Spy;
  let stop: jasmine.Spy;
  let enabled: boolean;
  const ok = (rows: number) => of({ status: 'success', payload: { data: Array.from({ length: rows }, (_, id) => ({ id })) } });
  const notify = () => (listen.calls.mostRecent().args[2] as () => void)();

  beforeEach(() => {
    jasmine.clock().install();
    enabled = true;
    pending = jasmine.createSpy('pending').and.returnValue(ok(2));
    stop = jasmine.createSpy('stop');
    listen = jasmine.createSpy('listen').and.returnValue(stop);
    TestBed.configureTestingModule({
      providers: [
        { provide: DirectivesService, useValue: { pending } },
        { provide: RealtimeService, useValue: { get enabled() { return enabled; }, listen, connected: signal(false), reconnected$: new Subject<void>().asObservable() } },
        { provide: LoginService, useValue: { getUser: () => ({ id: 7 }) } },
      ],
    });
  });
  afterEach(() => jasmine.clock().uninstall());

  it('counts what waits for the signature of the person and listens to the channel of that person', () => {
    const store = TestBed.inject(DirectiveInboxStore);
    store.start();

    expect(store.count()).toBe(2);
    expect(listen).toHaveBeenCalledWith('users.7.directives', '.changed', jasmine.any(Function));
  });

  it('asks again when a notice arrives, joined with the ones of the same burst', () => {
    const store = TestBed.inject(DirectiveInboxStore);
    store.start();
    pending.and.returnValue(ok(3));

    notify();
    notify();
    jasmine.clock().tick(400);

    expect(pending).toHaveBeenCalledTimes(2);
    expect(store.count()).toBe(3);
  });

  it('starts only once, however many screens ask', () => {
    const store = TestBed.inject(DirectiveInboxStore);
    store.start();
    store.start();

    expect(pending).toHaveBeenCalledTimes(1);
    expect(listen).toHaveBeenCalledTimes(1);
  });

  it('counts zero and stops following when Core does not authorize the person to sign', () => {
    pending.and.returnValue(throwError(() => ({ status: 403 })));
    const store = TestBed.inject(DirectiveInboxStore);
    store.start();

    expect(store.count()).toBe(0);
    expect(stop).toHaveBeenCalled();
  });

  it('does not listen when the app has no realtime server, and still counts once', () => {
    enabled = false;
    const store = TestBed.inject(DirectiveInboxStore);
    store.start();

    expect(store.count()).toBe(2);
    expect(listen).not.toHaveBeenCalled();
  });

  it('shows the number in the menu badge and hides it when it is zero', () => {
    const fixture = TestBed.createComponent(DirectiveInboxBadgeComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="directive-inbox-badge"]')?.getAttribute('aria-label')).toBe('2 por firmar');

    pending.and.returnValue(ok(0));
    notify();
    jasmine.clock().tick(400);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="directive-inbox-badge"]')).toBeNull();
  });
});
