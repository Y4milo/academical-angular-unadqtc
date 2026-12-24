import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { ServiceOrderAuthority } from '../../../../services/service-orders.service';

export interface AuthorityRow {
  /** Qué papel cumple en los documentos: «Jefe de la oficina · firma el informe». */
  role: string;
  person: ServiceOrderAuthority | null;
  /** Texto cuando no hay persona que mostrar. */
  empty?: string;
}

/** Lista de solo lectura de las autoridades que Core tiene hoy: nadie las escribe en Academical. */
@Component({
  selector: 'app-authorities-list',
  imports: [TagModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="authorities">
      @for (row of rows(); track row.role) {
        <li class="authority">
          <div class="authority__main">
            <span class="authority__role">{{ row.role }}</span>
            @if (row.person; as person) {
              <strong>{{ person.name }}</strong>
              <span class="authority__title">{{ person.title }}{{ person.note ? ' · ' + person.note : '' }}</span>
            } @else {
              <strong>{{ row.empty ?? 'Sin designación en Core' }}</strong>
            }
          </div>
          <div class="authority__tags">
            @if (row.person; as person) {
              <p-tag [severity]="isActing(person) ? 'warn' : 'info'" [value]="conditionLabel(person)"></p-tag>
              <p-tag severity="success" value="De Core"></p-tag>
            } @else if (!row.empty) {
              <p-tag severity="danger" value="Falta en Core"></p-tag>
            } @else {
              <p-tag severity="success" value="De Core"></p-tag>
            }
          </div>
        </li>
      }
    </ul>
  `,
  styles: `
    .authorities { display: grid; margin: 0; padding: 0; list-style: none; border: 1px solid var(--p-content-border-color); border-radius: var(--radius-md); }
    .authority { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); }
    .authority + .authority { border-top: 1px solid var(--p-content-border-color); }
    .authority__main { display: grid; flex: 1 1 16rem; min-width: 0; gap: var(--space-1); }
    .authority__role, .authority__title { color: var(--p-text-muted-color); font-size: var(--text-small); }
    .authority__tags { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  `,
})
export class AuthoritiesListComponent {
  readonly rows = input.required<AuthorityRow[]>();

  isActing(person: ServiceOrderAuthority): boolean {
    return !!person.condition && person.condition !== 'titular';
  }

  /** «Titular» o «Encargado hasta 31/12/2026» (Core da el día en que deja de regir). */
  conditionLabel(person: ServiceOrderAuthority): string {
    if (!this.isActing(person)) {
      return 'Titular';
    }
    const label = person.condition!.charAt(0).toUpperCase() + person.condition!.slice(1);
    const until = person.expires_at ? new Date(new Date(person.expires_at).getTime() - 1) : null;

    return until ? `${label} hasta ${until.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Lima' })}` : label;
  }
}
