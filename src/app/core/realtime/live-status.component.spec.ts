import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LiveStatusComponent } from './live-status.component';
import { RealtimeService, RealtimeStatus } from './realtime.service';

describe('LiveStatusComponent', () => {
  const status = signal<RealtimeStatus>('off');
  let fixture: ComponentFixture<LiveStatusComponent>;
  const tag = () => fixture.nativeElement.querySelector('[data-testid="live-status"]') as HTMLElement | null;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [LiveStatusComponent], providers: [{ provide: RealtimeService, useValue: { status } }] });
    fixture = TestBed.createComponent(LiveStatusComponent);
  });

  it('shows nothing where there is no realtime server', () => {
    status.set('off');
    fixture.detectChanges();

    expect(tag()).toBeNull();
  });

  it('says «En vivo» while the socket is up and that it checks every 15 s while it is down', () => {
    status.set('connected');
    fixture.detectChanges();
    expect(tag()!.textContent).toContain('En vivo');
    expect(tag()!.getAttribute('data-state')).toBe('connected');

    status.set('unavailable');
    fixture.detectChanges();
    expect(tag()!.textContent).toContain('Revisando cada 15 s');
  });
});
