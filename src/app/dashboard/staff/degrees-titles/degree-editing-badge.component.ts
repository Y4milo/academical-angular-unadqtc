import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
import {AvatarModule} from 'primeng/avatar';
import {TooltipModule} from 'primeng/tooltip';

/** «Luisa Ramos está editando»: initials and name of who holds an edit lock, under the name of the row. */
@Component({
  selector: 'app-degree-editing-badge',
  imports: [AvatarModule, TooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="editing-badge" data-testid="editing-tag" [pTooltip]="tooltip()" tooltipPosition="top">
      <p-avatar [label]="initials()" shape="circle" styleClass="editing-badge__avatar" aria-hidden="true" />
      <span class="editing-badge__text">{{ label() }}</span>
    </span>
  `,
  styles: `
    :host { display: block; }
    .editing-badge {
      align-items: center;
      background: color-mix(in srgb, var(--p-violet-500) 16%, transparent);
      border-radius: 6px;
      color: var(--p-violet-700);
      display: flex;
      font-size: 12px;
      font-weight: 600;
      gap: 6px;
      margin-top: 6px;
      padding: 4px 10px;
      white-space: nowrap;
      width: fit-content;
    }
    :host-context(.app-dark) .editing-badge { color: var(--p-violet-300); }
    :host ::ng-deep .editing-badge__avatar.p-avatar {
      background: currentColor;
      font-size: 10px;
      font-weight: 700;
      height: 18px;
      width: 18px;
    }
    :host ::ng-deep .editing-badge__avatar .p-avatar-label { color: var(--p-content-background); }
  `,
})
export class DegreeEditingBadgeComponent {
  /** Name of who edits, as the API sends it (first given name and father's last name). */
  readonly name = input.required<string>();
  /** The visible text: «X está editando» or «Lo tienes abierto en otra pestaña». */
  readonly label = input.required<string>();
  readonly tooltip = input<string>('');

  readonly initials = computed(() => this.name().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]!.toUpperCase()).join(''));
}
