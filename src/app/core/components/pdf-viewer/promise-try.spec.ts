import { ensurePromiseTry } from './promise-try';

type WithTry = PromiseConstructor & { try?: (action: (...args: unknown[]) => unknown, ...args: unknown[]) => Promise<unknown> };

describe('Promise.try for PDF.js', () => {
  /** A `Promise` like the one zone.js leaves in the page: without `try`. */
  function bare(): WithTry {
    class Bare<T> extends Promise<T> {}
    Object.defineProperty(Bare, 'try', { value: undefined, writable: true, configurable: true });

    return Bare as unknown as WithTry;
  }

  it('adds it when the page has none: the value, the promise and the error of the action', async () => {
    const promise = bare();
    ensurePromiseTry(promise);

    expect(await promise.try!((a, b) => (a as number) + (b as number), 2, 3)).toBe(5);
    expect(await promise.try!(async () => 'later')).toBe('later');
    await expectAsync(promise.try!(() => { throw new Error('broken'); })).toBeRejectedWithError('broken');
    expect(promise.try!(() => 1) instanceof promise).toBeTrue();
  });

  it('leaves the one the page already has', () => {
    const promise = bare();
    const own = () => Promise.resolve();
    promise.try = own;
    ensurePromiseTry(promise);

    expect(promise.try).toBe(own);
  });
});
