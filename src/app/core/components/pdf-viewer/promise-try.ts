type PromiseWithTry = PromiseConstructor & { try?: (action: (...args: unknown[]) => unknown, ...args: unknown[]) => Promise<unknown> };

/**
 * PDF.js answers its worker with `Promise.try`. Browsers have it, but zone.js puts its own `Promise` in the page and
 * that one does not: without this, every page that asks the window for something (an image decoder, a font) stays blank.
 */
export function ensurePromiseTry(target: PromiseConstructor = Promise): void {
  const promise = target as PromiseWithTry;
  if (typeof promise.try === 'function') return;
  promise.try = function (this: PromiseConstructor, action, ...args) {
    return new this(resolve => resolve(action(...args)));
  };
}
