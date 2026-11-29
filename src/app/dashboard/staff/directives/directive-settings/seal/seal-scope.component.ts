import { Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TagModule } from 'primeng/tag';
import { GENERAL_SCOPE, SealSettingsStore } from './seal-settings.store';

let cards = 0;

/** «Se configura para»: los valores generales o un tipo de documento, y si ese tipo usa los generales o valores propios. */
@Component({
  selector: 'app-seal-scope',
  imports: [FormsModule, CardModule, MessageModule, SelectModule, SelectButtonModule, TagModule],
  template: `
    <p-card styleClass="settings-card" data-testid="seal-scope">
      <div class="body">
        <div>
          <strong [id]="id">Se configura para</strong>
          <p class="hint">Cada tipo de documento puede tener sus reglas y su hoja. Los demás usan los valores generales.</p>
        </div>
        <div class="row">
          <p-select class="type" [options]="store().scopeOptions()" optionLabel="label" optionValue="value" [ngModel]="store().scope()" (ngModelChange)="store().scope.set($event)" [filter]="true" filterBy="label" [ariaLabelledBy]="id" appendTo="body" [fluid]="true" data-testid="seal-type"></p-select>
          @if (store().scope() === general) {
            <p-tag value="Vale para los tipos sin valores propios" severity="secondary"></p-tag>
          } @else {
            <p-selectbutton [options]="ownOptions" optionLabel="label" optionValue="value" [ngModel]="store().own()" (ngModelChange)="store().setOwn($event)" [allowEmpty]="false" ariaLabel="Qué valores usa este tipo" data-testid="seal-own"></p-selectbutton>
          }
        </div>
        @if (store().inherits()) {
          <p-message severity="info" data-testid="seal-inherits">Este tipo usa los valores generales. Elige «Propios» para cambiarlos.</p-message>
        }
      </div>
    </p-card>
  `,
  styles: `
    :host { display: block; }
    .body { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-3); }
    .hint { margin: var(--space-1) 0 0; color: var(--p-text-muted-color); font-size: var(--text-small); }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
    .type { flex: 1 1 16rem; max-width: 28rem; min-width: 0; }
    @media (max-width: 640px) { :host ::ng-deep .type .p-select-label { white-space: normal; } }
  `,
})
export class SealScopeComponent {
  readonly store = input.required<SealSettingsStore>();

  readonly general = GENERAL_SCOPE;
  readonly id = `seal-scope-${cards++}`;
  readonly ownOptions = [{ label: 'Como los generales', value: false }, { label: 'Propios', value: true }];
}
