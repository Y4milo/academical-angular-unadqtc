import { DestroyRef, Directive, ElementRef, NgZone, inject } from '@angular/core';

/**
 * The hand: an area that scrolls is moved by dragging its content with the mouse, in any direction. The cursor says so
 * only while there is something to move. A finger already scrolls by itself, and the wheel, the scroll bars and the keys
 * keep working. For content without text to select, such as the pages of a PDF drawn on canvas. A link in it is pressed,
 * not dragged.
 */
@Directive({ selector: '[appDragScroll]', host: { '[style.user-select]': '"none"' } })
export class DragScrollDirective {
  private readonly area = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private from: { x: number; y: number; left: number; top: number } | null = null;

  constructor() {
    const listening = new AbortController();
    const options = { signal: listening.signal };
    // Every movement of the mouse: outside Angular, there is nothing to check in the page.
    inject(NgZone).runOutsideAngular(() => {
      this.area.addEventListener('pointerdown', event => this.start(event), options);
      this.area.addEventListener('pointermove', event => this.move(event), options);
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) this.area.addEventListener(end, () => this.stop(), options);
    });
    inject(DestroyRef).onDestroy(() => listening.abort());
  }

  private start(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !this.movable() || this.onScrollBar(event)) return;
    if ((event.target as Element).closest('a')) return;
    this.from = { x: event.clientX, y: event.clientY, left: this.area.scrollLeft, top: this.area.scrollTop };
    // The drag goes on when the mouse leaves the area.
    this.area.setPointerCapture(event.pointerId);
    this.area.style.cursor = 'grabbing';
  }

  private move(event: PointerEvent): void {
    if (this.from === null) {
      this.area.style.cursor = this.movable() && !this.onScrollBar(event) ? 'grab' : '';

      return;
    }
    this.area.scrollLeft = this.from.left - (event.clientX - this.from.x);
    this.area.scrollTop = this.from.top - (event.clientY - this.from.y);
  }

  private stop(): void {
    if (this.from === null) return;
    this.from = null;
    this.area.style.cursor = 'grab';
  }

  private movable(): boolean {
    return this.area.scrollWidth > this.area.clientWidth || this.area.scrollHeight > this.area.clientHeight;
  }

  private onScrollBar(event: PointerEvent): boolean {
    const box = this.area.getBoundingClientRect();

    return event.clientX - box.left - this.area.clientLeft >= this.area.clientWidth || event.clientY - box.top - this.area.clientTop >= this.area.clientHeight;
  }
}
