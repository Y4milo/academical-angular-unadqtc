import { DestroyRef, Signal, effect, inject, signal } from '@angular/core';

/**
 * True for a moment each time a number changes after the screen first showed it (a counter that a live notice moved), so the template can make
 * it bounce with `.live-bump`. Must be called in an injection context (a field or the constructor of a component).
 */
export function bumpOnChange(source: () => number, ms = 400): Signal<boolean> {
  const bumped = signal(false);
  let previous: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  effect(() => {
    const value = source();
    if (previous !== null && value !== previous) {
      bumped.set(false);
      if (timer) clearTimeout(timer);
      // One frame without the class, so the animation starts again on a second change.
      timer = setTimeout(() => {
        bumped.set(true);
        timer = setTimeout(() => bumped.set(false), ms);
      });
    }
    previous = value;
  });
  inject(DestroyRef).onDestroy(() => timer && clearTimeout(timer));

  return bumped.asReadonly();
}
