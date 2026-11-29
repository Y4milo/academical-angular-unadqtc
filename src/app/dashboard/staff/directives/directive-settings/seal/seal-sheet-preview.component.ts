import { Component, computed, input } from '@angular/core';
import { SealValues } from '../../../../../services/directives.service';

/** Firmas que caben en la hoja del Firmador: una columna hasta 8 y dos columnas hasta 12. */
export const ONE_COLUMN = 8;
export const SHEET_CAPACITY = 12;

/** Una fila de la hoja, de arriba abajo; el origen es la última. */
export interface PreviewSigner {
  name: string;
  title: string;
  /** Core no tiene a nadie designado en esa oficina. */
  missing: boolean;
}

interface PlacedSigner extends PreviewSigner {
  number: number;
  top: number;
  left: number;
  width: number;
  signed: boolean;
}

/** Milímetros del Firmador (`PdfStamper`): las filas empiezan bajo el arte de la plantilla y terminan a 14 mm del borde derecho. */
const FIRST_ROW = 54;
const ROW = 23;
const CELL = 31;
const RIGHT = 196;
const GAP = 4;

/**
 * La hoja de firmas dibujada a escala con las medidas del Firmador, para ver cómo queda la configuración. Es una vista referencial: el PDF que genera el
 * Firmador es el único válido.
 */
@Component({
  selector: 'app-seal-sheet-preview',
  template: `
    <div class="paper" role="img" [attr.aria-label]="'Vista referencial de la hoja de firmas con ' + signers().length + ' firmas'" data-testid="sheet-preview">
      <div class="page">
        <img class="art" src="directives/hoja-de-firmas.svg" alt="" />
        @if (strip()) { <div class="strip"><i></i><b></b></div> }
        <div class="heading">
          <div class="title">{{ (values().sheet_title.trim() || 'Hoja de firmas').toUpperCase() }}</div>
          <div class="subtitle">Nombre del documento.pdf</div>
          <div class="note">El sello de cada firma aparece junto a su nombre.</div>
        </div>
        @for (item of placed(); track $index) {
          <div class="signer" [class.signer--cell]="twoColumns()" [style.--top]="item.top" [style.--left]="item.left" [style.--width]="item.width" data-testid="sheet-signer">
            <span class="number">{{ item.number }}</span>
            <span class="who"><strong [class.missing]="item.missing">{{ item.name }}</strong><span>{{ item.title }}</span></span>
            <span class="slot">@if (item.signed) { <span class="stamp">Firmado digitalmente por<b>{{ item.name }}</b></span> }</span>
          </div>
        }
        @if (over() > 0) { <div class="banner">No caben {{ over() }} firmas en la hoja: el Firmador rechaza el envío.</div> }
      </div>
    </div>
  `,
  styles: `
    :host { display: block; }
    /* container-type: every measure is a millimetre of the page, whatever the width of the card. */
    .paper { container-type: inline-size; width: 100%; max-width: 30rem; margin-inline: auto; background: #fff; color: #222; box-shadow: 0 2px 14px rgb(0 0 0 / 25%); }
    .page { --mm: calc(100cqw / 210); position: relative; width: 100%; aspect-ratio: 210 / 297; overflow: hidden; font-family: 'Montserrat', var(--font-sans); }
    .art { position: absolute; inset: 0; width: 100%; height: 100%; }
    .strip { position: absolute; left: 0; top: calc(var(--mm) * 54); bottom: 0; width: calc(var(--mm) * 24); border-right: 1px solid #d4d4d8; }
    .strip i { position: absolute; left: calc(var(--mm) * 11); top: calc(var(--mm) * 8); bottom: calc(var(--mm) * 30); width: calc(var(--mm) * 2); background: repeating-linear-gradient(0deg, #52525b 0 3px, transparent 3px 5px); opacity: .5; }
    .strip b { position: absolute; left: calc(var(--mm) * 7); bottom: calc(var(--mm) * 9); width: calc(var(--mm) * 12); height: calc(var(--mm) * 12); background: #27272a; }
    .heading { position: absolute; left: calc(var(--mm) * 74); right: calc(var(--mm) * 14); top: calc(var(--mm) * 14); }
    .title { font-size: calc(var(--mm) * 7); font-weight: var(--weight-title); line-height: 1.1; color: #d21317; overflow-wrap: anywhere; }
    .subtitle { margin-top: calc(var(--mm) * 1.5); font-size: calc(var(--mm) * 3.5); color: #575756; }
    .note { margin-top: calc(var(--mm) * 1.5); font-size: calc(var(--mm) * 3); color: #575756; }
    .signer {
      position: absolute; left: calc(var(--mm) * var(--left)); top: calc(var(--mm) * var(--top)); width: calc(var(--mm) * var(--width)); height: calc(var(--mm) * 23);
      display: grid; grid-template-columns: calc(var(--mm) * 8) minmax(0, 1fr) calc(var(--mm) * 62); gap: calc(var(--mm) * 2); align-items: center; border-top: 1px solid #d4d4d8;
    }
    .number { font-size: calc(var(--mm) * 6.3); font-weight: var(--weight-title); color: #d21317; line-height: 1; }
    .who { display: grid; gap: calc(var(--mm) * .6); min-width: 0; overflow-wrap: anywhere; }
    .who strong { font-size: calc(var(--mm) * 3.5); font-weight: var(--weight-strong); line-height: 1.15; }
    .who span { font-size: calc(var(--mm) * 3.1); line-height: 1.15; color: #575756; }
    .missing { color: #991b1b; }
    .slot { display: flex; align-items: center; height: calc(var(--mm) * 22); }
    .stamp { display: grid; font-size: calc(var(--mm) * 2.2); line-height: 1.25; color: #333; padding: calc(var(--mm) * 1.5); border-left: calc(var(--mm) * 1) solid #d21317; overflow: hidden; max-height: 100%; }
    .signer--cell { height: calc(var(--mm) * 31); grid-template-columns: calc(var(--mm) * 8) minmax(0, 1fr); grid-template-rows: calc(var(--mm) * 10) calc(var(--mm) * 21); column-gap: calc(var(--mm) * 1); row-gap: 0; align-items: start; }
    .signer--cell .number { font-size: calc(var(--mm) * 4.9); padding-top: calc(var(--mm) * 1); }
    .signer--cell .who { gap: 0; padding-top: calc(var(--mm) * 1); max-height: 100%; overflow: hidden; }
    .signer--cell .who strong { font-size: calc(var(--mm) * 2.6); line-height: 1.1; }
    .signer--cell .who span { font-size: calc(var(--mm) * 2.3); line-height: 1.05; }
    .signer--cell .slot { grid-column: 2; height: calc(var(--mm) * 21); }
    .banner { position: absolute; left: calc(var(--mm) * 30); right: calc(var(--mm) * 14); bottom: calc(var(--mm) * 12); padding: calc(var(--mm) * 2); font-size: calc(var(--mm) * 3.2); background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; }
  `,
})
export class SealSheetPreviewComponent {
  readonly values = input.required<SealValues>();
  readonly signers = input.required<PreviewSigner[]>();
  /** Con los sellos de las tres primeras firmas ya puestos, o todas pendientes. */
  readonly stamped = input(true);

  readonly strip = computed(() => this.values().layout === 'strip');
  readonly twoColumns = computed(() => this.signers().length > ONE_COLUMN);
  readonly over = computed(() => Math.max(0, this.signers().length - SHEET_CAPACITY));
  readonly placed = computed<PlacedSigner[]>(() => {
    const signers = this.signers().slice(0, SHEET_CAPACITY);
    const left = this.strip() ? 30 : 15;
    const width = this.twoColumns() ? (RIGHT - left - GAP) / 2 : RIGHT - left;

    return signers.map((signer, index) => {
      // The bottom one signs first.
      const signing = signers.length - index;

      return {
        ...signer,
        number: this.values().sheet_numbering === 'signing' ? signing : index + 1,
        top: FIRST_ROW + (this.twoColumns() ? Math.floor(index / 2) * CELL : index * ROW),
        left: this.twoColumns() ? left + (index % 2) * (width + GAP) : left,
        width,
        signed: this.stamped() && !signer.missing && signing <= 3,
      };
    });
  });
}
