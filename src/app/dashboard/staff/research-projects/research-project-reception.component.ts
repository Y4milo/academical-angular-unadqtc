import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { LucideClassPipe } from '../../../core/pipes/lucide-class.pipe';
import { ExpedienteReception, ExpedienteStep } from '../../../services/research-projects.service';
import { destinationLabel, momentText } from './research-project-status';

/** Up to this many steps are all shown; from the next one on, the middle ones fold. */
const SHOWN = 4;

/** Where the expediente is in the SGD: its route, and who gets the signed document or who still has to receive it. */
@Component({
  selector: 'app-research-project-reception',
  imports: [NgTemplateOutlet, ButtonModule, MessageModule, LucideClassPipe],
  templateUrl: './research-project-reception.component.html',
  styleUrl: './research-project-reception.component.css',
})
export class ResearchProjectReceptionComponent {
  readonly reception = input.required<ExpedienteReception>();
  /** Already inscribed: it only informs, because the reception was checked when it was registered. */
  readonly registered = input(false);
  /** The signed document goes in the report the SGD makes for the headship, instead of joining the expediente. */
  readonly makesReport = input(false);
  readonly checking = input(false);
  /** Said after asking again without news. */
  readonly checkNote = input('');
  readonly recheck = output<void>();

  readonly open = signal(false);
  readonly folds = computed(() => this.reception().route.length > SHOWN);
  readonly hidden = computed(() => this.reception().route.length - 3);
  readonly first = computed(() => (this.folds() ? this.reception().route.slice(0, 1) : this.reception().route));
  readonly middle = computed(() => (this.folds() && this.open() ? this.reception().route.slice(1, -2) : []));
  readonly last = computed(() => (this.folds() ? this.reception().route.slice(-2) : []));
  readonly received = computed(() => this.reception().state === 'received');
  readonly destination = computed(() => destinationLabel(this.reception().destination));

  when(step: ExpedienteStep): string {
    const moment = momentText(step.date);
    if (step.received) return moment ? `Recibido el ${moment}` : 'Recibido';
    const sent = step.kind === 'person' ? 'Asignado' : 'Enviado';

    return moment ? `${sent} el ${moment} · Falta recibir` : 'Falta recibir';
  }
}
