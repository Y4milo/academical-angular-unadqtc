import { computed, signal } from '@angular/core';
import { SealSettings, SealValues } from '../../../../../services/directives.service';
import { copyValues, sameValues } from '../../seal/seal.util';

export const GENERAL_SCOPE = 'general';
export const GENERAL_LABEL = 'Todos los tipos (valores generales)';

/** Un ámbito que cambió: sus valores nuevos, o null para que el tipo vuelva a usar los generales. */
export interface SealEdit {
  scope: string;
  label: string;
  values: SealValues | null;
}

/**
 * Lo que el administrador está editando de la hoja de firmas y el sellado, en las dos pestañas a la vez: se elige un ámbito (los valores generales o un
 * tipo de documento), un tipo usa los generales o valores propios, y los cambios de todos los ámbitos se guardan juntos con la barra de la pantalla.
 */
export class SealSettingsStore {
  readonly saved = signal<SealSettings | null>(null);
  readonly failed = signal('');
  readonly scope = signal(GENERAL_SCOPE);
  /** Solo los ámbitos que difieren de lo guardado. */
  private readonly edits = signal<Record<string, SealValues | null>>({});

  readonly ready = computed(() => this.saved()?.stored === true);
  readonly dirty = computed(() => Object.keys(this.edits()).length > 0);
  readonly general = computed(() => this.edits()[GENERAL_SCOPE] ?? this.saved()?.general ?? null);
  readonly own = computed(() => this.hasOwn(this.scope()));
  /** El tipo elegido usa los valores generales: se ven, pero no se cambian. */
  readonly inherits = computed(() => this.scope() !== GENERAL_SCOPE && !this.own());
  readonly current = computed(() => this.valuesOf(this.scope()));
  readonly scopeOptions = computed(() => [
    { label: GENERAL_LABEL, value: GENERAL_SCOPE },
    ...(this.saved()?.types ?? []).map(type => ({ label: this.hasOwn(type.code) ? `${type.label} · propio` : type.label, value: type.code })),
  ]);
  /** Lo que impide guardar, con el ámbito donde está. */
  readonly problem = computed(() => {
    const blank = Object.entries(this.edits()).find(([, values]) => values !== null && values.sheet_title.trim() === '');

    return blank ? `Escribe el título de la hoja de firmas (${this.labelOf(blank[0])}).` : '';
  });

  apply(settings: SealSettings): void {
    this.saved.set(settings);
    this.failed.set('');
    this.edits.update(edits => Object.fromEntries(Object.entries(edits).filter(([scope, values]) => !this.isSaved(scope, values))));
  }

  labelOf(scope: string): string {
    return scope === GENERAL_SCOPE ? GENERAL_LABEL : (this.saved()?.types.find(type => type.code === scope)?.label ?? scope);
  }

  private hasOwn(scope: string): boolean {
    if (scope === GENERAL_SCOPE) return true;
    const edits = this.edits();

    return scope in edits ? edits[scope] !== null : !!this.saved()?.types.find(type => type.code === scope)?.own;
  }

  valuesOf(scope: string): SealValues | null {
    if (scope === GENERAL_SCOPE || !this.hasOwn(scope)) return this.general();

    return this.edits()[scope] ?? this.saved()?.types.find(type => type.code === scope)?.values ?? null;
  }

  /** Cambia algo del ámbito elegido; un tipo que usa los generales no se cambia. */
  patch(change: Partial<SealValues>): void {
    const values = this.current();
    if (!values || this.inherits()) return;
    this.set(this.scope(), { ...copyValues(values), ...change });
  }

  /** «Como los generales» o «Propios» para el tipo elegido; al volver a «Propios» recupera lo que tenía guardado. */
  setOwn(own: boolean): void {
    const scope = this.scope();
    if (scope === GENERAL_SCOPE || own === this.own()) return;
    if (!own) {
      this.set(scope, null);

      return;
    }
    const type = this.saved()?.types.find(item => item.code === scope);
    const start = type?.own ? type.values : this.general();
    if (start) this.set(scope, copyValues(start));
  }

  /** Los valores generales vuelven a los predeterminados; un tipo vuelve a usar los generales. */
  reset(): void {
    if (this.scope() !== GENERAL_SCOPE) {
      this.setOwn(false);

      return;
    }
    const defaults = this.saved()?.defaults;
    if (defaults) this.set(GENERAL_SCOPE, copyValues(defaults));
  }

  discard(): void {
    this.edits.set({});
  }

  /** Lo que hay que guardar, los valores generales primero. */
  changes(): SealEdit[] {
    return Object.entries(this.edits())
      .sort(([a], [b]) => Number(b === GENERAL_SCOPE) - Number(a === GENERAL_SCOPE))
      .map(([scope, values]) => ({ scope, label: this.labelOf(scope), values: values ? { ...values, sheet_title: values.sheet_title.trim() } : null }));
  }

  /** Un ámbito ya se guardó: deja de estar pendiente. */
  savedScope(scope: string, settings: SealSettings): void {
    this.edits.update(edits => Object.fromEntries(Object.entries(edits).filter(([key]) => key !== scope)));
    this.apply(settings);
  }

  private set(scope: string, values: SealValues | null): void {
    this.edits.update(edits => {
      const next = { ...edits };
      if (this.isSaved(scope, values)) delete next[scope];
      else next[scope] = values;

      return next;
    });
  }

  private isSaved(scope: string, values: SealValues | null): boolean {
    const saved = this.saved();
    if (!saved) return false;
    if (scope === GENERAL_SCOPE) return values !== null && sameValues(values, saved.general);
    const type = saved.types.find(item => item.code === scope);
    if (values === null) return !type?.own;

    return !!type?.own && sameValues(values, type.values);
  }
}
