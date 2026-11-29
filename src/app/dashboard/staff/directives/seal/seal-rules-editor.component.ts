import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { AppLucideIconComponent } from '../../../../core/components/lucide-icon/lucide-icon.component';
import { SealAction, SealLayout, SealRule } from '../../../../services/directives.service';
import { MAX_SEAL_RULES, RULE_KIND_OPTIONS, ruleLabel, RuleKind, SEAL_ACTION_OPTIONS, SEAL_BASE_OPTIONS, selectorFor } from './seal.util';

let editors = 0;

/**
 * Las reglas del sello por página: se evalúan de arriba abajo y la primera que coincide gana; la última fila dice qué se hace con las demás. Se
 * reordenan arrastrando o con Alt + flechas. La usan la configuración (por tipo de documento) y el ajuste de un documento.
 */
@Component({
  selector: 'app-seal-rules-editor',
  imports: [AppLucideIconComponent, CdkDrag, CdkDragHandle, CdkDropList, FormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule, SelectModule, TagModule],
  templateUrl: './seal-rules-editor.component.html',
  styleUrl: './seal-rules-editor.component.css',
})
export class SealRulesEditorComponent {
  readonly rules = model.required<SealRule[]>();
  readonly layout = model.required<SealLayout>();
  /** La página que la hoja de firmas reemplaza: se muestra fija, porque nunca se sella. */
  readonly replacedPage = input<number | null>(null);
  readonly disabled = input(false);
  readonly max = input(MAX_SEAL_RULES);
  /** Con un botón «Agregar regla» bajo la lista; la configuración usa su botón flotante. */
  readonly addButton = input(true);

  readonly id = `seal-rules-${editors++}`;
  readonly actions = SEAL_ACTION_OPTIONS;
  readonly baseOptions = SEAL_BASE_OPTIONS;
  readonly kinds = RULE_KIND_OPTIONS;
  readonly label = ruleLabel;
  readonly full = computed(() => this.rules().length >= this.max());

  // «Agregar regla»
  readonly adding = signal(false);
  readonly kind = signal<RuleKind>('numbers');
  readonly text = signal('');
  readonly count = signal<number | null>(2);
  readonly action = signal<SealAction>('none');
  readonly selector = computed(() => selectorFor(this.kind(), this.text(), this.count()));

  setAction(index: number, action: SealAction): void {
    this.rules.update(rules => rules.map((rule, at) => (at === index ? { ...rule, action } : rule)));
  }

  remove(index: number): void {
    this.rules.update(rules => rules.filter((_, at) => at !== index));
  }

  drop(event: CdkDragDrop<SealRule[]>): void {
    this.move(event.previousIndex, event.currentIndex);
  }

  /** Alt + flecha en el asa: lo mismo que arrastrar, para quien usa el teclado. */
  step(index: number, delta: number, event: Event): void {
    event.preventDefault();
    const to = index + delta;
    if (this.disabled() || to < 0 || to >= this.rules().length) return;
    this.move(index, to);
    setTimeout(() => (document.querySelector(`[data-testid="${this.id}-grip-${to}"] button`) as HTMLElement | null)?.focus());
  }

  private move(from: number, to: number): void {
    this.rules.update(rules => {
      const next = [...rules];
      moveItemInArray(next, from, to);

      return next;
    });
  }

  openAdd(): void {
    if (this.disabled() || this.full()) return;
    this.kind.set('numbers');
    this.text.set('');
    this.count.set(2);
    this.action.set('none');
    this.adding.set(true);
  }

  confirmAdd(): void {
    const pages = this.selector();
    if (!pages || this.full()) return;
    this.rules.update(rules => [...rules, { pages, action: this.action() }]);
    this.adding.set(false);
  }
}
