import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DirectiveEvent } from '../../../../services/directives.service';
import { DirectiveTrackingComponent } from './directive-tracking.component';

@Component({
  imports: [DirectiveTrackingComponent],
  template: '<app-directive-tracking [events]="events()" emptyText="Sin movimientos aún." [(open)]="open"></app-directive-tracking>',
})
class HostComponent {
  readonly events = signal<DirectiveEvent[]>([]);
  readonly open = signal(false);
}

describe('DirectiveTrackingComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  const find = (testId: string) => fixture.nativeElement.querySelector(`[data-testid="${testId}"]`) ?? document.body.querySelector(`[data-testid="${testId}"]`);
  const event = (type: string, data: Record<string, unknown> = {}): DirectiveEvent => ({ type, version: 1, at: '2026-11-10T18:37:00Z', by: { id: 1, nick: 'yp', name: 'Yamil Peña', office: 'OTI' }, data });

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent], providers: [] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
  });

  it('shows a small button with the number of movements and the drawer closed', () => {
    fixture.componentInstance.events.set([event('created'), event('edited', { changes: { title: { before: 'A', after: 'B' } } })]);
    fixture.detectChanges();

    expect(find('tracking-button')!.textContent).toContain('Seguimiento');
    expect(find('tracking-count')!.textContent!.trim()).toBe('2');
    expect(find('tracking-button')!.getAttribute('aria-expanded')).toBe('false');
    expect(find('directive-event')).toBeNull();
  });

  it('opens the drawer with who, where, when and the before and after of each change', async () => {
    fixture.componentInstance.events.set([event('edited', { changes: { title: { before: 'A', after: 'B' } } })]);
    find('tracking-button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.open()).toBeTrue();
    expect(find('directive-event')!.textContent).toContain('Corrigió los datos');
    expect(find('directive-event')!.textContent).toContain('Yamil Peña · OTI');
    expect(find('event-change')!.textContent).toContain('Título');
    expect(find('event-change')!.textContent).toContain('A');
    expect(find('event-change')!.textContent).toContain('B');
  });

  it('shows the newest movement first and marks a simulated signature', async () => {
    fixture.componentInstance.events.set([
      event('sent'),
      event('signed', { office: 'OTI', simulated: true }),
      event('signed', { office: 'OGC' }),
    ]);
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const rows = [...document.body.querySelectorAll('[data-testid="directive-event"]')] as HTMLElement[];
    expect(rows.length).toBe(3);
    expect(rows[0].textContent).toContain('OGC');
    expect(rows[0].querySelector('[data-testid="event-simulated"]')).toBeNull();
    expect(rows[1].textContent).toContain('OTI');
    expect(rows[1].querySelector('[data-testid="event-simulated"]')!.textContent).toContain('Firma simulada');
    expect(rows[2].querySelector('[data-testid="event-simulated"]')).toBeNull();
  });

  it('says there is nothing yet when the directive has no movements', async () => {
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(find('tracking-count')!.textContent!.trim()).toBe('0');
    expect(find('tracking-empty')!.textContent).toContain('Sin movimientos aún.');
  });

  describe('live marks', () => {
    const instance = () => fixture.debugElement.query(By.directive(DirectiveTrackingComponent)).componentInstance as DirectiveTrackingComponent;
    const at = (type: string, when: string) => ({ ...event(type), at: when });

    beforeEach(() => jasmine.clock().install());
    afterEach(() => jasmine.clock().uninstall());

    it('marks nothing in what the screen first shows, and only what arrives afterwards', () => {
      const created = at('created', '2026-11-10T18:00:00Z');
      const signed = at('signed', '2026-11-10T18:05:00Z');
      fixture.componentInstance.events.set([created]);
      fixture.detectChanges();
      expect(instance().isFresh(created)).toBeFalse();

      fixture.componentInstance.events.set([created, signed]);
      fixture.detectChanges();

      expect(instance().isFresh(signed)).toBeTrue();
      expect(instance().isFresh(created)).toBeFalse();
    });

    it('fades the tint after four and a half seconds', () => {
      const created = at('created', '2026-11-10T18:00:00Z');
      const signed = at('signed', '2026-11-10T18:05:00Z');
      fixture.componentInstance.events.set([created]);
      fixture.detectChanges();
      fixture.componentInstance.events.set([created, signed]);
      fixture.detectChanges();

      jasmine.clock().tick(4499);
      expect(instance().isFresh(signed)).toBeTrue();
      jasmine.clock().tick(1);
      expect(instance().isFresh(signed)).toBeFalse();
    });

    it('does not tint what was already there when the same list is loaded again', () => {
      const created = at('created', '2026-11-10T18:00:00Z');
      fixture.componentInstance.events.set([created]);
      fixture.detectChanges();
      fixture.componentInstance.events.set([{ ...created }]);
      fixture.detectChanges();

      expect(instance().isFresh(created)).toBeFalse();
    });

    it('puts the class on the entry of the open drawer', async () => {
      const created = at('created', '2026-11-10T18:00:00Z');
      fixture.componentInstance.events.set([created]);
      fixture.componentInstance.open.set(true);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.componentInstance.events.set([created, at('signed', '2026-11-10T18:05:00Z')]);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.body.querySelectorAll('[data-testid="directive-event"].live-fresh').length).toBe(1);
    });
  });
});
