import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, model, signal } from '@angular/core';
import { PrimeTemplate } from 'primeng/api';
import { TagModule } from 'primeng/tag';
import { TimelineModule } from 'primeng/timeline';
import { DirectiveEvent } from '../../../../services/directives.service';
import { DirectiveLogDrawerComponent } from './directive-log-drawer.component';
import { eventAuthor, eventChanges, eventDetail, eventLabel, eventSimulated } from './directive-events';
import {AppLucideIconComponent} from '../../../../core/components/lucide-icon/lucide-icon.component';

/** Cuánto dura el tinte de un hecho que llegó en vivo. */
const FRESH_MS = 4500;

/** Un hecho se reconoce por lo que dice y cuándo: así se sabe cuáles llegaron después. */
function eventKey(event: DirectiveEvent): string {
  return `${event.type}|${event.at}|${event.version}|${JSON.stringify(event.data ?? {})}`;
}

/**
 * El seguimiento de una directiva: un botón pequeño y en negrita con el número de movimientos y, al pulsarlo, un cajón que entra por la derecha con la
 * línea de tiempo (quién, en qué oficina, cuándo y el antes y el después de cada cambio). Es el mismo botón en todas las pantallas de directivas.
 */
@Component({
  selector: 'app-directive-tracking',
  imports: [AppLucideIconComponent, DatePipe, DirectiveLogDrawerComponent, PrimeTemplate, TagModule, TimelineModule],
  templateUrl: './directive-tracking.component.html',
  styleUrl: './directive-tracking.component.css',
})
export class DirectiveTrackingComponent {
  readonly events = input<DirectiveEvent[]>([]);
  /** Lo que dice el cajón cuando todavía no hay movimientos (una directiva que aún no se guardó). */
  readonly emptyText = input('Todavía no hay movimientos.');
  /** Abierto o cerrado; la pantalla puede abrirlo y leer su estado. */
  readonly open = model(false);
  /** Lo más reciente arriba: la API los da del más antiguo al más nuevo. */
  readonly newestFirst = computed(() => [...this.events()].reverse());

  readonly label = eventLabel;
  readonly author = eventAuthor;
  readonly detail = eventDetail;
  readonly changes = eventChanges;

  /** Los hechos que llegaron en vivo después de abrir la pantalla: entran bajando y quedan teñidos unos segundos (ver `.live-fresh`). */
  private readonly fresh = signal<ReadonlySet<string>>(new Set());
  private seen: Set<string> | null = null;
  private freshTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const keys = this.events().map(eventKey);
      if (this.seen === null) {
        if (keys.length > 0) this.seen = new Set(keys);

        return;
      }
      const added = keys.filter(key => !this.seen!.has(key));
      keys.forEach(key => this.seen!.add(key));
      if (added.length === 0) return;
      this.fresh.set(new Set(added));
      if (this.freshTimer) clearTimeout(this.freshTimer);
      this.freshTimer = setTimeout(() => this.fresh.set(new Set()), FRESH_MS);
    });
    inject(DestroyRef).onDestroy(() => this.freshTimer && clearTimeout(this.freshTimer));
  }

  isFresh(event: DirectiveEvent): boolean {
    return this.fresh().has(eventKey(event));
  }
  readonly simulated = eventSimulated;
}
