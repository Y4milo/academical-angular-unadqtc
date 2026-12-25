import { DestroyRef, Directive, ElementRef, NgZone, inject, output } from '@angular/core';

/** One step of size asked for with the wheel, and where the mouse was (window coordinates). */
export interface WheelZoom { step: 1 | -1; x: number; y: number }

/** Movement that makes one step: less than a notch of a wheel, several small movements of a touchpad pinch. */
const NOTCH = 50;

/**
 * Ctrl + wheel over `target` asks for one step of zoom per notch, and the browser no longer changes the size of the whole
 * page there. The pinch of a touchpad arrives the same way. Without Ctrl the wheel scrolls as always.
 */
export function listenWheelZoom(target: EventTarget, zoom: (wheel: WheelZoom) => void, signal?: AbortSignal): void {
  let moved = 0;
  target.addEventListener('wheel', event => {
    const wheel = event as WheelEvent;
    if (!wheel.ctrlKey && !wheel.metaKey) return;
    wheel.preventDefault();
    // Some browsers count lines instead of pixels.
    const delta = wheel.deltaMode === 0 ? wheel.deltaY : wheel.deltaY * 33;
    moved = Math.sign(delta) === Math.sign(moved) ? moved + delta : delta;
    if (Math.abs(moved) < NOTCH) return;
    const step = moved < 0 ? 1 : -1;
    moved = 0;
    zoom({ step, x: wheel.clientX, y: wheel.clientY });
  }, { passive: false, signal });
}

/** `listenWheelZoom` on the element of a template. */
@Directive({ selector: '[appWheelZoom]' })
export class WheelZoomDirective {
  readonly appWheelZoom = output<WheelZoom>();

  constructor() {
    const listening = new AbortController();
    const zone = inject(NgZone);
    // Only a step is a change of the screen, not every movement of the wheel.
    zone.runOutsideAngular(() => listenWheelZoom(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, wheel => zone.run(() => this.appWheelZoom.emit(wheel)), listening.signal));
    inject(DestroyRef).onDestroy(() => listening.abort());
  }
}
