import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { ECHO_FACTORY, EchoLike, REALTIME_AUTHORIZER, REALTIME_CONFIG, RealtimeAuthorizer, RealtimeService } from './realtime.service';

describe('RealtimeService', () => {
  let stateChange: ((states: { current: string; previous: string }) => void) | null;
  let channel: { listen: jasmine.Spy; stopListening: jasmine.Spy };
  let echo: EchoLike & { private: jasmine.Spy; leave: jasmine.Spy };

  const setup = (config: { key: string } | undefined) => {
    stateChange = null;
    channel = { listen: jasmine.createSpy('listen'), stopListening: jasmine.createSpy('stopListening') };
    echo = {
      private: jasmine.createSpy('private').and.returnValue(channel),
      leave: jasmine.createSpy('leave'),
      disconnect: jasmine.createSpy('disconnect'),
      connector: { pusher: { connection: { state: 'connecting', bind: (_event: string, callback: (states: { current: string; previous: string }) => void) => (stateChange = callback) } } },
    } as unknown as EchoLike & { private: jasmine.Spy; leave: jasmine.Spy };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: REALTIME_CONFIG, useValue: config },
        { provide: ECHO_FACTORY, useValue: () => Promise.resolve(echo) },
      ],
    });

    return TestBed.inject(RealtimeService);
  };

  it('is off and listens to nothing when the app has no realtime server', async () => {
    const service = setup(undefined);
    service.listen('directives.36', '.changed', () => undefined);
    await Promise.resolve();

    expect(service.enabled).toBeFalse();
    expect(service.status()).toBe('off');
  });

  it('listens to the private channel and follows the state of the connection', async () => {
    const service = setup({ key: 'academical-local' });
    const handler = jasmine.createSpy('handler');
    const stop = service.listen('directives.36', '.changed', handler);
    await new Promise(resolve => setTimeout(resolve));

    expect(echo.private).toHaveBeenCalledWith('directives.36');
    expect(channel.listen).toHaveBeenCalledWith('.changed', handler);
    expect(service.status()).toBe('connecting');

    stateChange!({ current: 'connected', previous: 'connecting' });
    expect(service.connected()).toBeTrue();

    stateChange!({ current: 'unavailable', previous: 'connected' });
    expect(service.status()).toBe('unavailable');

    let reconnected = false;
    service.reconnected$.subscribe(() => (reconnected = true));
    stateChange!({ current: 'connected', previous: 'unavailable' });
    expect(reconnected).toBeTrue();

    stop();
    await new Promise(resolve => setTimeout(resolve));
    expect(channel.stopListening).toHaveBeenCalledWith('.changed', handler);
    expect(echo.leave).toHaveBeenCalledWith('directives.36');
  });

  it('authorizes a private channel with the session of the person, through the API', async () => {
    setup({ key: 'academical-local' });
    const authorize: RealtimeAuthorizer = TestBed.inject(REALTIME_AUTHORIZER);
    const http = TestBed.inject(HttpTestingController);

    const answer = authorize('private-directives.36', '1234.5678');
    const request = http.expectOne(req => req.url.endsWith('/broadcasting/auth'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ channel_name: 'private-directives.36', socket_id: '1234.5678' });
    request.flush({ auth: 'academical-local:firma' });

    expect(await answer).toEqual({ auth: 'academical-local:firma' });
  });
});
