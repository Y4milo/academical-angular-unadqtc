import { Component, computed, inject } from '@angular/core';
import { TagModule } from 'primeng/tag';

import { RealtimeService } from './realtime.service';

/**
 * Says whether the screen is live: «En vivo» (green, with a dot that breathes) while the socket is up, «Revisando cada 15 s» while it is down
 * and the screen asks the API by itself, «Conectando…» while it opens. Without a realtime server it shows nothing (the screen behaves as before).
 */
@Component({
  selector: 'app-live-status',
  imports: [TagModule],
  template: `
    @if (state(); as current) {
      <p-tag [severity]="current.severity" styleClass="live-status" data-testid="live-status" [attr.data-state]="current.state">
        <span class="live-status__dot" [class.live-status__dot--on]="current.state === 'connected'" aria-hidden="true"></span>{{ current.label }}
      </p-tag>
    }
  `,
  styles: `
    :host { display: inline-flex; }
    :host ::ng-deep .live-status { display: inline-flex; align-items: center; gap: var(--space-2); }
    .live-status__dot { width: .5rem; height: .5rem; border-radius: 50%; background: currentColor; flex: none; }
    .live-status__dot--on { background: var(--p-green-500); animation: live-breathe 2.4s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) { .live-status__dot--on { animation: none; } }
  `,
})
export class LiveStatusComponent {
  private readonly realtime = inject(RealtimeService);

  readonly state = computed(() => {
    switch (this.realtime.status()) {
      case 'connected': return { state: 'connected', label: 'En vivo', severity: 'success' as const };
      case 'connecting': return { state: 'connecting', label: 'Conectando…', severity: 'secondary' as const };
      case 'unavailable': return { state: 'unavailable', label: 'Revisando cada 15 s', severity: 'secondary' as const };
      default: return null;
    }
  });
}
