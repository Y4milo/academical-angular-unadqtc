import { DestroyRef, Injectable, Component, OnInit, inject, signal } from '@angular/core';
import { BadgeModule } from 'primeng/badge';

import { STATUS } from '../../../core/constants/api-status.constants';
import { bumpOnChange } from '../../../core/realtime/live-marks';
import { liveRefresh } from '../../../core/realtime/live-refresh';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { DirectivesService } from '../../../services/directives.service';
import { LoginService } from '../../../services/login.service';

/**
 * Cuántos documentos esperan la firma de la persona, para el menú. Se pide una vez y luego cambia en vivo por el canal de la persona. Quien no
 * firma (la API responde que Core no lo autoriza) no vuelve a preguntar.
 */
@Injectable({ providedIn: 'root' })
export class DirectiveInboxStore {
  private readonly service = inject(DirectivesService);
  private readonly realtime = inject(RealtimeService);
  private readonly login = inject(LoginService);
  private readonly destroyRef = inject(DestroyRef);
  private started = false;
  private stop: (() => void) | null = null;

  readonly count = signal(0);

  start(): void {
    if (this.started) return;
    this.started = true;
    const userId = this.login.getUser()?.id;
    // Primero se escucha y después se pide: si la primera respuesta es un 403, ya hay algo que detener.
    if (userId) this.stop = liveRefresh(this.realtime, this.destroyRef, { channels: [{ name: `users.${userId}.directives`, event: '.changed' }], refresh: () => this.load() });
    this.load();
  }

  private load(): void {
    this.service.pending().subscribe({
      next: response => this.count.set(response.status === STATUS.success ? response.payload.data.length : 0),
      error: error => {
        this.count.set(0);
        // Core no lo autoriza a firmar: no hay nada que contar ni que seguir.
        if (error?.status === 403) this.stop?.();
      },
    });
  }
}

/** El número de documentos por firmar junto a «Documentos de gestión» en el menú; rebota cuando cambia en vivo y no se ve cuando es cero. */
@Component({
  selector: 'app-directive-inbox-badge',
  imports: [BadgeModule],
  template: `
    @if (store.count() > 0) {
      <p-badge [value]="store.count()" severity="danger" size="small" [class.live-bump]="bumped()" data-testid="directive-inbox-badge"
               [attr.aria-label]="store.count() + ' por firmar'"></p-badge>
    }
  `,
  styles: `:host { display: inline-flex; margin-left: auto; flex: none; }`,
})
export class DirectiveInboxBadgeComponent implements OnInit {
  readonly store = inject(DirectiveInboxStore);
  readonly bumped = bumpOnChange(() => this.store.count());

  ngOnInit(): void {
    this.store.start();
  }
}
