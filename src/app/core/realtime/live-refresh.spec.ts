import { DestroyRef, signal } from '@angular/core';
import { Subject } from 'rxjs';

import { liveRefresh } from './live-refresh';
import { RealtimeService } from './realtime.service';

describe('liveRefresh', () => {
  let stop: jasmine.Spy;
  let listen: jasmine.Spy;
  let refresh: jasmine.Spy;
  let reconnected: Subject<void>;
  const connected = signal(false);
  let enabled = true;
  let destroy: (() => void) | null = null;
  const destroyRef = { onDestroy: (callback: () => void) => (destroy = callback) } as unknown as DestroyRef;
  const realtime = () => ({ get enabled() { return enabled; }, listen, connected, reconnected$: reconnected.asObservable() }) as unknown as RealtimeService;
  const notify = () => (listen.calls.mostRecent().args[2] as () => void)();
  const start = () => liveRefresh(realtime(), destroyRef, { channels: [{ name: 'directives.36', event: '.changed' }], refresh });

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-11-29T15:00:00-05:00'));
    stop = jasmine.createSpy('stop');
    listen = jasmine.createSpy('listen').and.returnValue(stop);
    refresh = jasmine.createSpy('refresh');
    reconnected = new Subject<void>();
    connected.set(false);
    enabled = true;
  });

  afterEach(() => {
    destroy?.();
    destroy = null;
    jasmine.clock().uninstall();
  });

  it('does nothing when the app has no realtime server, so the screen behaves as it always did', () => {
    enabled = false;
    start();
    jasmine.clock().tick(60_000);

    expect(listen).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('joins a signature and the next turn into one refresh', () => {
    start();
    expect(listen).toHaveBeenCalledWith('directives.36', '.changed', jasmine.any(Function));

    notify();
    jasmine.clock().tick(200);
    notify();
    jasmine.clock().tick(399);
    expect(refresh).not.toHaveBeenCalled();

    jasmine.clock().tick(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshes when the connection comes back, because what happened meanwhile was never heard', () => {
    start();
    reconnected.next();

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('asks every 15 s while the socket is down and only every 2 min while it is up', () => {
    start();
    jasmine.clock().tick(15_000);
    expect(refresh).toHaveBeenCalledTimes(1);

    connected.set(true);
    jasmine.clock().tick(60_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    jasmine.clock().tick(60_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('stops listening and checking when the screen goes away', () => {
    const release = start();
    release();
    jasmine.clock().tick(60_000);

    expect(stop).toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});
