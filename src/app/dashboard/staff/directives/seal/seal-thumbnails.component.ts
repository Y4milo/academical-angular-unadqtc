import { Component, computed, input } from '@angular/core';
import { SealValues } from '../../../../services/directives.service';
import { markOf, PageMark } from './seal.util';

/** Con más páginas no se dibujan todas: la regla ya se entiende con las primeras. */
export const MAX_THUMBNAILS = 120;

interface Thumbnail {
  page: number;
  mark: PageMark;
  landscape: boolean;
  cover: boolean;
}

const MARK_TEXT: Record<PageMark, string> = {
  none: 'sin sello', strip_left: 'QR al costado izquierdo', strip_right: 'QR al costado derecho', footer: 'QR abajo', footer_plain: 'QR abajo, sin línea', sheet: 'se quita: va la hoja de firmas',
};

/** Las páginas de un PDF en miniatura, cada una con el sello que le toca según las reglas. Es un dibujo: el PDF lo sella el Firmador. */
@Component({
  selector: 'app-seal-thumbnails',
  template: `
    <div class="legend">
      <span><i class="swatch swatch--seal" aria-hidden="true"></i>QR con contenido</span>
      <span><i class="swatch swatch--none" aria-hidden="true"></i>No sellar</span>
      <span><i class="swatch swatch--sheet" aria-hidden="true"></i>Hoja de firmas</span>
      <span class="hint">La raya sobre la banda de abajo es la línea.</span>
    </div>
    <div class="thumbs" data-testid="seal-thumbnails">
      @for (thumb of thumbs(); track thumb.page) {
        <div class="thumb" [attr.data-testid]="'thumb-' + thumb.page" [attr.data-mark]="thumb.mark">
          <div class="paper" [class.paper--land]="thumb.landscape" [class.paper--cover]="thumb.cover" [class.paper--none]="thumb.mark === 'none'" [class.paper--sheet]="thumb.mark === 'sheet'" role="img" [attr.aria-label]="'Página ' + thumb.page + ': ' + text(thumb.mark)">
            <i class="line" style="top: 22%"></i><i class="line" style="top: 36%"></i><i class="line" style="top: 50%"></i>
            @if (thumb.mark === 'strip_left' || thumb.mark === 'strip_right') { <i class="side" [class.side--right]="thumb.mark === 'strip_right'"></i> }
            @if (thumb.mark === 'footer' || thumb.mark === 'footer_plain') { <i class="band" [class.band--lined]="thumb.mark === 'footer'"></i> }
          </div>
          <span>{{ thumb.page }}{{ thumb.landscape ? ' ↔' : '' }}{{ thumb.mark === 'sheet' ? ' · se quita' : '' }}</span>
        </div>
      }
    </div>
    @if (hidden() > 0) { <p class="hint">Y {{ hidden() }} páginas más con las mismas reglas.</p> }
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-3); --paper: #fff; --paper-line: #d4d4d8; --paper-ink: #27272a; }
    .legend { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-4); font-size: var(--text-small); }
    .legend span { display: inline-flex; align-items: center; gap: var(--space-2); }
    .swatch { width: .9rem; height: .9rem; border-radius: 3px; border: 1px solid var(--paper-line); background: var(--paper); }
    .swatch--seal { background: var(--p-highlight-background); border: 1px dashed var(--p-primary-color); }
    .swatch--none { background: repeating-linear-gradient(135deg, var(--paper) 0 3px, rgba(113, 113, 122, .5) 3px 4px); }
    .swatch--sheet { border: 2px solid var(--p-primary-color); }
    .hint { margin: 0; color: var(--p-text-muted-color); font-size: var(--text-small); }
    .thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(4.25rem, 1fr)); gap: var(--space-3); align-items: end; }
    .thumb { display: grid; gap: var(--space-1); justify-items: center; text-align: center; font-size: var(--text-label); color: var(--p-text-muted-color); }
    .paper { position: relative; width: 100%; aspect-ratio: 210 / 297; background: var(--paper); border: 1px solid var(--paper-line); border-radius: 3px; overflow: hidden; }
    .paper--land { aspect-ratio: 297 / 210; }
    .line { position: absolute; left: 26%; right: 12%; height: 2px; background: var(--paper-line); border-radius: 2px; }
    .paper--cover { background: #d71f26; }
    .paper--cover .line { display: none; }
    .paper--none::after { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(135deg, transparent 0 5px, rgba(113, 113, 122, .35) 5px 6px); }
    .paper--sheet { border-color: var(--p-primary-color); box-shadow: 0 0 0 2px var(--p-primary-color); }
    .paper--sheet .line { background: #d21317; }
    .side { position: absolute; left: 0; top: 0; bottom: 0; width: 20%; background: var(--p-highlight-background); border-right: 1px dashed var(--p-primary-color); }
    .side::after { content: ""; position: absolute; left: 18%; bottom: 6%; width: 64%; aspect-ratio: 1; background: var(--paper-ink); border-radius: 1px; }
    .side--right { left: auto; right: 0; border-right: 0; border-left: 1px dashed var(--p-primary-color); }
    .band { position: absolute; left: 8%; right: 8%; bottom: 4%; height: 16%; background: var(--p-highlight-background); border: 1px dashed var(--p-primary-color); border-radius: 2px; }
    .band::after { content: ""; position: absolute; left: 4%; top: 12%; height: 76%; aspect-ratio: 1; background: var(--paper-ink); border-radius: 1px; }
    .band--lined { box-shadow: 0 -3px 0 -1px #71717a; }
  `,
})
export class SealThumbnailsComponent {
  readonly values = input.required<SealValues>();
  readonly pages = input.required<number>();
  /** Los números de las páginas más anchas que altas. */
  readonly landscape = input<readonly number[]>([]);
  /** Páginas con fondo de carátula, solo en el PDF de ejemplo. */
  readonly covers = input<readonly number[]>([]);

  readonly thumbs = computed<Thumbnail[]>(() => {
    const pages = this.pages();
    const landscape = new Set(this.landscape());
    const covers = new Set(this.covers());

    return Array.from({ length: Math.min(pages, MAX_THUMBNAILS) }, (_, index) => {
      const page = index + 1;

      return { page, mark: markOf(this.values(), page, pages, landscape.has(page)), landscape: landscape.has(page), cover: covers.has(page) };
    });
  });
  readonly hidden = computed(() => Math.max(0, this.pages() - MAX_THUMBNAILS));

  text(mark: PageMark): string {
    return MARK_TEXT[mark];
  }
}
