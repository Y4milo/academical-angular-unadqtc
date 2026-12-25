import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { TooltipModule } from 'primeng/tooltip';
import { AppLucideIconComponent } from '../lucide-icon/lucide-icon.component';
import { DragScrollDirective } from './drag-scroll.directive';
import { FileProblem, problemOfBytes, problemOfError } from './file-problem';
import { OpenPdf, PdfLoaderService } from './pdf-loader.service';

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
const ZOOM_STEP = 0.25;
const MARGIN = 24;

interface PageBox { n: number; width: number; height: number }

/**
 * PDF viewer, the same one the SGD has (its `app-visor-pdf`): PDF.js draws every page on a canvas in one continuous
 * scroll, so it looks the same in every browser and in light and dark. A page whose text reads sideways (a scan saved
 * the wrong way) is turned upright by itself.
 *
 * With the mouse the pages are also moved by dragging them (the hand).
 *
 * `tools`: `all` for a file somebody uploaded; `basic` for a document this system draws, which comes upright and is not
 * final: only zoom and, when it has more than one page, the page arrows. With `basic` a new `data` is a newer version of
 * the same document: what is on screen stays until the new one is ready, at the same zoom and place.
 *
 * A file that cannot be drawn is told through `failed`; only when PDF.js cannot start is the browser's viewer shown.
 */
@Component({
  selector: 'app-pdf-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, SkeletonModule, TooltipModule, AppLucideIconComponent, DragScrollDirective],
  templateUrl: './pdf-viewer.component.html',
  styleUrl: './pdf-viewer.component.css',
})
export class PdfViewerComponent {
  readonly data = input.required<Blob>();
  readonly name = input('');
  readonly tools = input<'all' | 'basic'>('all');
  readonly failed = output<FileProblem>();

  private readonly page = inject(DOCUMENT);
  private readonly loader = inject(PdfLoaderService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly area = viewChild<ElementRef<HTMLElement>>('area');

  readonly zoomMin = ZOOM_MIN;
  readonly zoomMax = ZOOM_MAX;
  readonly state = signal<'loading' | 'ready' | 'native'>('loading');
  readonly pages = signal(0);
  readonly current = signal(1);
  readonly zoom = signal(1);
  readonly boxes = signal<PageBox[]>([]);
  readonly straightened = signal(0);
  readonly percent = computed(() => Math.round(this.zoom() * 100));
  readonly showPaging = computed(() => this.tools() === 'all' || this.pages() > 1);
  readonly nativeUrl = signal<SafeResourceUrl | null>(null);

  private open: OpenPdf | null = null;
  /** Grows with every file; an answer of an older one is dropped. */
  private file = 0;
  /** Grows with every layout; a page drawn for an older one is dropped. */
  private drawing = 0;
  private turn = 0;
  private readonly upright = new Map<number, number>();
  private watcher: IntersectionObserver | null = null;
  private resizer: ResizeObserver | null = null;
  private lastWidth = 0;
  private objectUrl = '';

  constructor() {
    effect(() => {
      const data = this.data();
      untracked(() => void this.load(data));
    });
    // The boxes exist in the page only after Angular draws them; their canvases are queued then.
    effect(() => {
      this.boxes();
      if (this.area()) queueMicrotask(() => this.watch());
    });
    inject(DestroyRef).onDestroy(() => {
      this.file++;
      this.release();
      this.resizer?.disconnect();
    });
  }

  goTo(n: number): void {
    const area = this.area()?.nativeElement;
    const box = area?.querySelector<HTMLElement>(`[data-page="${n}"]`);
    if (area && box) area.scrollTo({ top: box.offsetTop - MARGIN / 2 });
  }

  /** 0 goes back to the width of the panel. */
  changeZoom(step: number): void {
    this.zoom.set(step === 0 ? 1 : Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, this.zoom() + step * ZOOM_STEP)));
    void this.layout(true);
  }

  rotate(): void {
    this.turn = (this.turn + 90) % 360;
    void this.layout(true);
  }

  /** The browser's print dialog, through a hidden frame: nothing is shown or navigated. */
  print(): void {
    const url = URL.createObjectURL(new Blob([this.data()], { type: 'application/pdf' }));
    const frame = this.page.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    frame.src = url;
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60000);
    };
    this.page.body.appendChild(frame);
  }

  onScroll(): void {
    const area = this.area()?.nativeElement;
    if (!area) return;
    const line = area.scrollTop + area.clientHeight * 0.3;
    const box = Array.from(area.querySelectorAll<HTMLElement>('[data-page]')).find(item => item.offsetTop + item.offsetHeight > line);
    if (box) this.current.set(Number(box.dataset['page']));
  }

  private async load(data: Blob): Promise<void> {
    const file = ++this.file;
    const newer = this.tools() === 'basic' && this.open !== null;
    if (!newer) this.reset();

    let problem: FileProblem | null = null;
    try {
      const bytes = await data.arrayBuffer();
      if (file !== this.file) return;
      problem = problemOfBytes(bytes);
      if (problem) throw new Error(problem);
      const open = await this.loader.open(bytes);
      if (file !== this.file) {
        open.close();

        return;
      }
      this.open?.close();
      this.open = open;
      this.upright.clear();
      this.straightened.set(0);
      this.pages.set(open.document.numPages);
      this.current.update(page => Math.min(page, open.document.numPages));
      this.state.set('ready');
      await this.layout(newer);
      this.followWidth();
    } catch (error) {
      if (file !== this.file) return;
      this.release();
      problem ??= problemOfError(error);
      if (problem) {
        this.failed.emit(problem);

        return;
      }
      this.objectUrl = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
      this.nativeUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl));
      this.state.set('native');
    }
  }

  private reset(): void {
    this.release();
    this.state.set('loading');
    this.pages.set(0);
    this.current.set(1);
    this.zoom.set(1);
    this.turn = 0;
    this.boxes.set([]);
  }

  private release(): void {
    this.drawing++;
    this.watcher?.disconnect();
    this.watcher = null;
    this.open?.close();
    this.open = null;
    this.nativeUrl.set(null);
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = '';
  }

  private followWidth(): void {
    const area = this.area()?.nativeElement;
    if (!area || this.resizer) return;
    this.lastWidth = area.clientWidth;
    this.resizer = new ResizeObserver(() => {
      // Hidden panels measure 0; the next real width draws again.
      if (area.clientWidth === 0 || Math.abs(area.clientWidth - this.lastWidth) <= 8) return;
      this.lastWidth = area.clientWidth;
      void this.layout(true);
    });
    this.resizer.observe(area);
  }

  /** A box with the right size for every page (page 1 sets it); each page is drawn when it comes into view. */
  private async layout(keepPlace: boolean): Promise<void> {
    const document = this.open?.document;
    const area = this.area()?.nativeElement;
    if (!document || !area) return;
    const drawing = ++this.drawing;
    const page = this.current();
    const first = await document.getPage(1);
    await this.straighten(first, 1);
    if (drawing !== this.drawing) return;
    const view = first.getViewport({ scale: 1, rotation: this.rotation(first, 1) });
    const width = this.pageWidth(area);
    const height = Math.floor(view.height * (width / view.width));
    this.boxes.set(Array.from({ length: document.numPages }, (_, i) => ({ n: i + 1, width: Math.floor(width), height })));
    if (keepPlace && page > 1) setTimeout(() => this.goTo(page));
  }

  private pageWidth(area: HTMLElement): number {
    return Math.max(120, (area.clientWidth - MARGIN) * this.zoom());
  }

  private rotation(page: PDFPageProxy, n: number): number {
    return (page.rotate + (this.upright.get(n) ?? 0) + this.turn) % 360;
  }

  private watch(): void {
    const area = this.area()?.nativeElement;
    const document = this.open?.document;
    if (!area || !document) return;
    this.watcher?.disconnect();
    const drawing = this.drawing;
    this.watcher = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        this.watcher?.unobserve(entry.target);
        void this.draw(document, entry.target as HTMLElement, drawing);
      }
    }, { root: area, rootMargin: '400px 0px' });
    area.querySelectorAll('[data-page]').forEach(box => this.watcher!.observe(box));
  }

  private async draw(document: PDFDocumentProxy, box: HTMLElement, drawing: number): Promise<void> {
    try {
      const n = Number(box.dataset['page']);
      const page = await document.getPage(n);
      await this.straighten(page, n);
      const area = this.area()?.nativeElement;
      if (drawing !== this.drawing || !area) return;
      const rotation = this.rotation(page, n);
      const natural = page.getViewport({ scale: 1, rotation });
      const scale = this.pageWidth(area) / natural.width;
      const view = page.getViewport({ scale: scale * (this.page.defaultView?.devicePixelRatio ?? 1), rotation });
      const canvas = this.page.createElement('canvas');
      canvas.width = Math.floor(view.width);
      canvas.height = Math.floor(view.height);
      await page.render({ canvas, viewport: view }).promise;
      if (drawing !== this.drawing) return;
      // The canvas follows its box: while the next zoom is drawn, this one stretches instead of leaving a blank.
      canvas.style.cssText = 'display:block;width:100%;height:100%';
      box.style.height = `${Math.floor(natural.height * scale)}px`;
      box.replaceChildren(canvas);
    } catch { /* a page that cannot be drawn stays blank; the rest still show */ }
  }

  /** Remembers the quarter turns that make the text of a page read upright (0 with too little text to tell). */
  private async straighten(page: PDFPageProxy, n: number): Promise<void> {
    if (this.upright.has(n)) return;
    const quarters = [0, 0, 0, 0];
    if (this.tools() === 'all') {
      for (const item of (await page.getTextContent()).items) {
        if (!('str' in item)) continue;
        const angle = Math.round(Math.atan2(item.transform[1], item.transform[0]) / (Math.PI / 2));
        quarters[((angle % 4) + 4) % 4] += item.str.trim().length;
      }
    }
    if (this.upright.has(n)) return;
    const total = quarters.reduce((sum, count) => sum + count, 0);
    const best = quarters.indexOf(Math.max(...quarters));
    const turn = total < 20 || quarters[best] / total < 0.6 ? 0 : (((best * 90 - page.rotate) % 360) + 360) % 360;
    this.upright.set(n, turn);
    if (turn !== 0) this.straightened.update(count => count + 1);
  }
}
