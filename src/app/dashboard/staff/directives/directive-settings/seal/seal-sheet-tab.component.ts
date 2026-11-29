import { Component, computed, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TagModule } from 'primeng/tag';
import { TimelineModule } from 'primeng/timeline';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { RouteOfficeRow } from '../route-offices/route-offices.util';
import { SHEET_NUMBERING_OPTIONS, SHEET_PLACE_OPTIONS } from '../../seal/seal.util';
import { SealScopeComponent } from './seal-scope.component';
import { GENERAL_SCOPE, SealSettingsStore } from './seal-settings.store';
import { ONE_COLUMN, PreviewSigner, SealSheetPreviewComponent, SHEET_CAPACITY } from './seal-sheet-preview.component';

const SIMULATED = [4, 8, 10, 12, 14];

const SHEET_RULES = [
  { title: 'Una sola página', text: 'El documento ya tiene su paginación: nunca se agrega una segunda hoja.' },
  { title: 'Una o dos columnas', text: `Una columna hasta ${ONE_COLUMN} firmas; con más, dos columnas hasta ${SHEET_CAPACITY}.` },
  { title: 'Si no caben', text: 'El Firmador lo avisa al enviar a firma y el documento sigue en borrador.' },
  { title: 'Orden', text: 'De arriba abajo en el orden de «Oficinas y roles», con el origen al final. La firma va al revés: primero el origen.' },
  { title: 'Nombre y cargo', text: 'Primero el nombre y debajo el cargo, tal como los designa Core. Nunca se cortan.' },
];

/** La pestaña «Hoja de firmas»: cómo queda la hoja, dónde va, su título y su numeración, para los valores generales o un tipo de documento. */
@Component({
  selector: 'app-seal-sheet-tab',
  imports: [FormsModule, CardModule, InputNumberModule, InputTextModule, MessageModule, SelectButtonModule, TagModule, TimelineModule, ToggleSwitchModule, SealScopeComponent, SealSheetPreviewComponent],
  templateUrl: './seal-sheet-tab.component.html',
  styleUrl: './seal-tab.css',
})
export class SealSheetTabComponent {
  readonly store = input.required<SealSettingsStore>();
  /** Las oficinas de la ruta como están en la pestaña «Oficinas y roles». */
  readonly offices = input<RouteOfficeRow[]>([]);
  readonly coreDown = input(false);

  readonly places = SHEET_PLACE_OPTIONS;
  readonly rules = SHEET_RULES;
  readonly general = GENERAL_SCOPE;
  readonly stampOptions = [{ label: 'Con sellos', value: true }, { label: 'Pendientes', value: false }];
  readonly nameOptions = [{ label: 'Cortos', value: false }, { label: 'Largos', value: true }];

  readonly values = computed(() => this.store().current());
  /** Las firmas simuladas; sin elegir, las de la ruta de hoy. */
  readonly chosen = signal<number | null>(null);
  readonly stamped = signal(true);
  readonly longNames = signal(false);

  readonly routeSize = computed(() => this.offices().length + 1);
  readonly count = computed(() => this.chosen() ?? this.routeSize());
  readonly countOptions = computed(() => [...new Set([this.routeSize(), ...SIMULATED])].sort((a, b) => a - b).map(value => ({ label: value === this.routeSize() ? `${value} (la ruta)` : `${value}`, value })));
  readonly numberingOptions = computed(() => {
    const first = this.offices()[0]?.acronym;

    return SHEET_NUMBERING_OPTIONS.map(option => ({ ...option, label: option.value === 'position' ? `${option.label}${first ? ` (${first} = 1)` : ''}` : `${option.label} (origen = 1)` }));
  });
  /** De arriba abajo: las oficinas de la ruta, las que falten para la simulación y el origen al final. */
  readonly signers = computed<PreviewSigner[]>(() => {
    const long = this.longNames();
    const offices = this.offices().slice(0, this.count() - 1).map(office => {
      const missing = !office.holder && !office.isNew && !this.coreDown();
      const name = office.holder?.name ?? (missing ? 'Sin titular en Core' : 'Nombre de quien firma');
      const title = office.holder?.title ?? `Cargo en ${office.label}`;

      return { name: long && !missing ? `${name} Segundo Apellido Compuesto` : name, title: long ? `${title} de la ${office.label}` : title, missing };
    });
    const extra = Array.from({ length: Math.max(0, this.count() - 1 - offices.length) }, (_, index) => ({
      name: long ? `Nombre y apellidos largos de quien firma ${index + 1}` : `Firmante adicional ${index + 1}`,
      title: long ? 'Jefatura encargada de una oficina con un nombre extenso de ejemplo' : 'Cargo de ejemplo',
      missing: false,
    }));
    const origin = { name: long ? 'Nombre y apellidos largos de quien crea el documento' : 'Quien crea el documento', title: 'Jefatura de la oficina de origen', missing: false };

    return [...offices, ...extra, origin];
  });
  readonly missing = computed(() => this.offices().filter(office => !office.holder && !office.isNew && !this.coreDown()).map(office => office.acronym));
  readonly layoutTag = computed<{ label: string; severity: 'info' | 'warn' | 'danger' }>(() => {
    if (this.count() > SHEET_CAPACITY) return { label: 'No cabe', severity: 'danger' };

    return this.count() > ONE_COLUMN ? { label: `2 columnas · hasta ${SHEET_CAPACITY}`, severity: 'warn' } : { label: `1 columna · hasta ${ONE_COLUMN}`, severity: 'info' };
  });
  readonly placeText = computed(() => {
    const values = this.values();
    if (!values) return '';
    if (!values.sheet) return 'La hoja está desactivada: el documento solo lleva el sello en sus páginas.';
    const place = { end: 'Va al final del documento', second: 'Va como segunda página', custom: `Va como página ${values.sheet_page}`, replace: `Reemplaza a la página ${values.sheet_page} del documento` }[values.sheet_pos];

    return `Plantilla institucional, A4. ${place}. Siempre es una sola página.`;
  });
}
