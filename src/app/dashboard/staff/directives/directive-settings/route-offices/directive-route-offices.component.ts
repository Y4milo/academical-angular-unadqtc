import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ConfirmPopupModule } from 'primeng/confirmpopup';
import { DialogModule } from 'primeng/dialog';
import { ListboxModule } from 'primeng/listbox';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TagModule } from 'primeng/tag';
import { TimelineModule } from 'primeng/timeline';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { AppLucideIconComponent } from '../../../../../core/components/lucide-icon/lucide-icon.component';
import { CoreUnit, RouteOfficeRole } from '../../../../../services/directives.service';
import { conditionTag, groupsOf, MAX_ROUTE_OFFICES, moveBlock, moveChild, regroup, RouteOfficeBlock, RouteOfficeRow, toBlocks } from './route-offices.util';

export const ROUTE_ROLE_OPTIONS: { label: string; value: RouteOfficeRole }[] = [{ label: 'Visto bueno', value: 'visto_bueno' }, { label: 'Aprueba', value: 'aprobacion' }];

/** Una oficina de Core en el diálogo «Agregar oficina». */
interface UnitOption {
  code: string;
  label: string;
  inRoute: boolean;
}

/**
 * La lista de oficinas de la ruta de firmas, en orden jerárquico: la hoja sale en este orden y la firma va al revés (primero la oficina de origen,
 * después la lista de abajo hacia arriba). De qué oficina depende cada una lo dice Core: una principal se arrastra con las que dependen de ella y
 * esas solo se mueven entre sí. Quién firma por cada oficina, su cargo y su condición vienen de Core; aquí no se escriben. La pantalla guarda la
 * lista entera con la barra de la configuración.
 */
@Component({
  selector: 'app-directive-route-offices',
  imports: [AppLucideIconComponent, NgTemplateOutlet, CdkDrag, CdkDragHandle, CdkDropList, FormsModule, ButtonModule, CardModule, ConfirmPopupModule, DialogModule, ListboxModule, MessageModule, SelectModule, SelectButtonModule, TagModule, TimelineModule, ToggleSwitchModule],
  providers: [ConfirmationService],
  templateUrl: './directive-route-offices.component.html',
  styleUrl: './directive-route-offices.component.css',
})
export class DirectiveRouteOfficesComponent {
  private readonly confirmation = inject(ConfirmationService);

  /** La lista que se edita; la pantalla la compara con la guardada. */
  readonly rows = model.required<RouteOfficeRow[]>();
  /** Las oficinas vigentes de Core; null mientras no llegan o si Core no respondió. */
  readonly catalog = input<CoreUnit[] | null>(null);
  /** Core no respondió: la lista se ve como está guardada y no se puede cambiar. */
  readonly coreDown = input(false);
  readonly max = input(MAX_ROUTE_OFFICES);
  readonly retry = output<void>();

  readonly roleOptions = ROUTE_ROLE_OPTIONS;
  readonly blocks = computed<RouteOfficeBlock[]>(() => toBlocks(this.rows()));
  readonly full = computed(() => this.rows().length >= this.max());
  /** El número de cada oficina en la hoja (de arriba abajo). */
  readonly numbers = computed(() => new Map(this.rows().map((row, index) => [row.unit, index + 1])));

  /** «Simular la oficina de origen»: '' es otra oficina que no está en la lista. */
  readonly origin = signal('');
  readonly originOptions = computed(() => [{ label: 'Otra oficina (no está en la lista)', value: '' }, ...this.rows().map(row => ({ label: `${row.acronym} · ${row.label}`, value: row.unit }))]);
  /** El orden de la hoja: la lista sin la oficina de origen (firma una sola vez, como autora) y el origen al final. */
  readonly sheet = computed(() => {
    const origin = this.origin();
    const rows = this.rows().filter(row => row.unit !== origin);
    const originRow = this.rows().find(row => row.unit === origin);

    return [
      ...rows.map((row, index) => ({ n: index + 1, label: row.acronym, hint: row.parent ? `dentro de ${this.acronym(row.parent)}` : row.only_if_quality ? 'solo en procesos de calidad' : '' })),
      { n: rows.length + 1, label: originRow ? `Oficina de origen · ${originRow.acronym}` : 'Oficina de origen', hint: originRow ? `${originRow.acronym} es el origen: firma una sola vez, como autora` : 'la de quien crea el documento, con su nombre y cargo' },
    ];
  });

  // «Agregar oficina»
  readonly adding = signal(false);
  readonly addUnit = signal<string | null>(null);
  readonly addRole = signal<RouteOfficeRole>('visto_bueno');
  readonly addQuality = signal(false);
  readonly unitOptions = computed<UnitOption[]>(() => {
    const inRoute = new Set(this.rows().map(row => row.unit));

    return (this.catalog() ?? []).map(unit => ({ code: unit.code, label: `${unit.acronym ?? unit.code} · ${unit.name}`, inRoute: inRoute.has(unit.code) }));
  });
  /** Lo que dice Core de la oficina elegida: dentro de cuál irá o si irá como principal. */
  readonly dependency = computed(() => {
    const code = this.addUnit();
    const catalog = this.catalog() ?? [];
    const unit = catalog.find(item => item.code === code);
    if (!unit) return 'Elige una oficina de la lista.';

    const group = groupsOf([...this.rows().map(row => row.unit), unit.code], catalog)[unit.code];
    if (group) return `En Core depende de ${this.acronym(group)}, que está en la ruta: irá dentro de ${this.acronym(group)}, justo debajo, y firmará antes que ella.`;

    const up = catalog.find(item => item.code === unit.parent_code);
    if (!up) return 'En Core no depende de ninguna oficina: irá como oficina principal, al final de la lista.';

    return up.parent_code
      ? `En Core depende de ${up.acronym ?? up.code}, que no está en la ruta: irá como oficina principal, al final de la lista. Luego puedes moverla.`
      : `En Core depende de ${up.acronym ?? up.code} (la cabeza de la institución): irá como oficina principal, al final de la lista. Luego puedes moverla.`;
  });

  condition = conditionTag;

  acronym(unit: string): string {
    return this.rows().find(row => row.unit === unit)?.acronym ?? this.catalog()?.find(item => item.code === unit)?.acronym ?? unit.toUpperCase();
  }

  setRole(unit: string, role: RouteOfficeRole | null): void {
    if (role) this.update(unit, { role });
  }

  setQuality(unit: string, onlyIfQuality: boolean): void {
    this.update(unit, { only_if_quality: onlyIfQuality });
  }

  private update(unit: string, change: Partial<RouteOfficeRow>): void {
    this.rows.update(rows => rows.map(row => (row.unit === unit ? { ...row, ...change } : row)));
  }

  dropBlock(event: CdkDragDrop<RouteOfficeBlock[]>): void {
    this.rows.update(rows => moveBlock(rows, event.previousIndex, event.currentIndex));
  }

  dropChild(parent: string, event: CdkDragDrop<RouteOfficeRow[]>): void {
    this.rows.update(rows => moveChild(rows, parent, event.previousIndex, event.currentIndex));
  }

  /** Alt + flecha en el asa: la misma regla que el arrastre, para quien usa el teclado. */
  step(row: RouteOfficeRow, delta: number, event: Event): void {
    event.preventDefault();
    if (this.coreDown()) return;

    if (row.parent) {
      const children = this.blocks().find(block => block.principal.unit === row.parent)?.children ?? [];
      const index = children.findIndex(child => child.unit === row.unit);
      this.rows.update(rows => moveChild(rows, row.parent!, index, index + delta));
    } else {
      const index = this.blocks().findIndex(block => block.principal.unit === row.unit);
      this.rows.update(rows => moveBlock(rows, index, index + delta));
    }

    setTimeout(() => (document.querySelector(`[data-testid="grip-${row.unit}"] button`) as HTMLElement | null)?.focus());
  }

  confirmRemove(row: RouteOfficeRow, event: Event): void {
    this.confirmation.confirm({
      target: event.currentTarget as EventTarget,
      message: `Se quitará ${row.acronym} de la ruta. Los documentos que ya están en firma no cambian.`,
      acceptLabel: 'Quitar',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger', size: 'small' },
      rejectButtonProps: { severity: 'secondary', outlined: true, size: 'small' },
      accept: () => this.remove(row.unit),
    });
  }

  remove(unit: string): void {
    if (this.origin() === unit) this.origin.set('');
    this.rows.update(rows => regroup(rows.filter(row => row.unit !== unit), this.catalog()));
  }

  openAdd(): void {
    this.addUnit.set(null);
    this.addRole.set('visto_bueno');
    this.addQuality.set(false);
    this.adding.set(true);
  }

  confirmAdd(): void {
    const unit = (this.catalog() ?? []).find(item => item.code === this.addUnit());
    if (!unit || this.full() || this.rows().some(row => row.unit === unit.code)) return;

    const added: RouteOfficeRow = { unit: unit.code, label: unit.name, acronym: unit.acronym ?? unit.code.toUpperCase(), parent: null, role: this.addRole(), only_if_quality: this.addQuality(), holder: null, isNew: true };
    this.rows.update(rows => regroup([...rows, added], this.catalog()));
    this.adding.set(false);
    // The new office goes to the end (or under the one it depends on): bring it into view.
    setTimeout(() => document.querySelector(`[data-testid="office-${unit.code}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  }
}
