import { computed, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { STATUS } from '../../../../core/constants/api-status.constants';
import { ApiData } from '../../../../models/api/api-data.model';
import { SealAdjustment, SealTypeValues, SealValues } from '../../../../services/directives.service';
import { adjustmentOf } from './seal.util';

/** El PDF del documento: sus páginas y si el número es de fiar (contadas en este navegador, del archivo elegido ahora). */
export interface SealPdf {
  pages: number | null;
  reliable: boolean;
  landscape: readonly number[];
}

/**
 * La hoja de firmas y el sellado de un documento mientras se crea o se corrige: los valores de su tipo, su ajuste (si lo tiene) y la confirmación de la
 * página que la hoja reemplaza. Si el servidor no los configura todavía, no se muestra nada ni se envía nada.
 */
export class DocumentSealState {
  readonly typeValues = signal<SealValues | null>(null);
  readonly maxRules = signal(20);
  readonly loading = signal(false);
  readonly failed = signal('');
  /** El servidor configura la hoja y el sellado (false: todavía no, no hay paso). */
  readonly available = signal(true);
  readonly adjustment = signal<SealAdjustment | null>(null);
  /** La página que la persona dijo que la hoja puede reemplazar. */
  readonly confirmedPage = signal<number | null>(null);
  /** Null mientras no hay un PDF elegido o guardado. */
  readonly pdf = computed<SealPdf | null>(() => this.source());

  private type: string | null = null;
  private request: Subscription | null = null;

  /** Lo que se enviaría: lo del tipo y, encima, el ajuste. */
  readonly effective = computed<SealValues | null>(() => {
    const values = this.typeValues();

    return values ? { ...values, ...(this.adjustment() ?? {}) } : null;
  });
  /** La hoja reemplaza una página, la tenga o no el PDF. */
  readonly replacing = computed(() => {
    const values = this.effective();

    return values && values.sheet && values.sheet_pos === 'replace' ? values.sheet_page : null;
  });
  /** El PDF seguro no tiene esa página: la hoja irá al final y no se quita nada. */
  readonly beyondPdf = computed(() => {
    const page = this.replacing();
    const pdf = this.pdf();

    return page !== null && !!pdf?.reliable && pdf.pages !== null && pdf.pages < page;
  });
  /** La página que hay que confirmar antes de enviar, o null. */
  readonly pageToConfirm = computed(() => (this.pdf() === null || this.beyondPdf() ? null : this.replacing()));
  readonly confirmed = computed(() => this.pageToConfirm() === null || this.confirmedPage() === this.pageToConfirm());

  constructor(
    private readonly load: (type: string) => Observable<ApiData<SealTypeValues>>,
    private readonly source: () => SealPdf | null,
  ) {}

  /** Pide los valores del tipo elegido; cambiar de tipo quita el ajuste, que se hizo sobre otros valores. */
  setType(type: string | null): void {
    if (type === this.type) return;
    if (this.type !== null) this.adjustment.set(null);
    this.type = type;
    this.typeValues.set(null);
    this.reload();
  }

  reload(): void {
    this.request?.unsubscribe();
    this.failed.set('');
    this.loading.set(false);
    if (!this.type) return;
    this.loading.set(true);
    this.request = this.load(this.type).subscribe({
      next: response => {
        this.loading.set(false);
        if (response.status !== STATUS.success) {
          this.failed.set(response.payload?.message || 'No se pudo consultar la hoja de firmas de este tipo.');

          return;
        }
        this.available.set(response.payload.data.stored);
        this.maxRules.set(response.payload.data.max_rules);
        this.typeValues.set(response.payload.data.values);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set('No se pudo consultar la hoja de firmas de este tipo.');
      },
    });
  }

  /** «Como el tipo» o «Ajustar para este documento», que parte de lo que dice el tipo. */
  setAdjusted(adjusted: boolean): void {
    const values = this.typeValues();
    if (adjusted === (this.adjustment() !== null) || (adjusted && !values)) return;
    this.adjustment.set(adjusted ? adjustmentOf(values!) : null);
  }

  patch(change: Partial<SealAdjustment>): void {
    this.adjustment.update(current => (current ? { ...current, ...change } : current));
  }

  confirm(checked: boolean): void {
    this.confirmedPage.set(checked ? this.pageToConfirm() : null);
  }

  /**
   * Lo que se manda con el documento: el ajuste (vacío para volver a lo del tipo) y la página confirmada. Si el PDF seguro no tiene la página que la
   * hoja reemplazaría, se confirma sola: no se quita nada.
   */
  appendTo(body: FormData, editing: boolean): void {
    if (!this.available() || !this.typeValues()) return;
    const adjustment = this.adjustment();
    if (adjustment) body.append('seal', JSON.stringify(adjustment));
    else if (editing) body.append('seal', '');

    const page = this.beyondPdf() ? this.replacing() : this.pageToConfirm();
    if (page !== null && (this.beyondPdf() || this.confirmed())) body.append('confirm_sheet_page', String(page));
    else if (editing) body.append('confirm_sheet_page', '');
  }
}
