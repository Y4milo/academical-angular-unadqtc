import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { AppLucideIconComponent } from '../../../../core/components/lucide-icon/lucide-icon.component';
import { ProgressState } from '../../../../services/directives.service';

export type TagSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary';

/** Una oficina de la ruta, ya lista para dibujar: el texto de sus etiquetas lo decide quien usa el componente. */
export interface SignatureStepView {
  key: string;
  person: string;
  office: string;
  state: ProgressState;
  role: { label: string; severity: TagSeverity } | null;
  status: { label: string; severity: TagSeverity };
  /** La persona que mira es quien tiene el turno en este paso: se añade la etiqueta «Tú». */
  mine?: boolean;
}

/** El ícono de cada estado: lo firmado, el turno, lo que espera y lo que se devolvió. */
const ICONS: Record<ProgressState, string> = { signed: 'check', active: 'pencil', waiting: 'clock', rejected: 'undo-2', skipped: 'minus' };

/**
 * El avance de las firmas de un documento: un nodo por oficina unido al siguiente por una línea (sólida y verde cuando ya firmó, de rayas cuando falta).
 * En pantallas anchas va en horizontal y en teléfono en vertical. Los colores siguen su significado, igual que en el resto del módulo.
 */
@Component({
  selector: 'app-signature-steps',
  imports: [AppLucideIconComponent, TagModule],
  templateUrl: './signature-steps.component.html',
  styleUrl: './signature-steps.component.css',
})
export class SignatureStepsComponent {
  readonly steps = input.required<SignatureStepView[]>();

  /** Lo que cambió en vivo después de abrir la pantalla: la oficina que firmó rebota a verde y la que sigue marca su turno con un anillo. */
  private readonly moved = signal<ReadonlyMap<string, 'pop' | 'ring'>>(new Map());
  private states: Map<string, ProgressState> | null = null;
  private movedTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const steps = this.steps();
      const before = this.states;
      this.states = new Map(steps.map(step => [step.key, step.state]));
      if (before === null) return;
      const moved = new Map<string, 'pop' | 'ring'>();
      for (const step of steps) {
        const was = before.get(step.key);
        if (was === undefined || was === step.state) continue;
        if (step.state === 'signed') moved.set(step.key, 'pop');
        else if (step.state === 'active') moved.set(step.key, 'ring');
      }
      if (moved.size === 0) return;
      this.moved.set(moved);
      if (this.movedTimer) clearTimeout(this.movedTimer);
      this.movedTimer = setTimeout(() => this.moved.set(new Map()), 2000);
    });
    inject(DestroyRef).onDestroy(() => this.movedTimer && clearTimeout(this.movedTimer));
  }

  movedAs(step: SignatureStepView): 'pop' | 'ring' | null {
    return this.moved().get(step.key) ?? null;
  }

  icon(state: ProgressState): string {
    return ICONS[state];
  }
}
