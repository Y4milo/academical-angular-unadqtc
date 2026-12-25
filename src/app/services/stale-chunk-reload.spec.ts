import { isStaleChunkError, reloadOnceForStaleChunk } from './stale-chunk-reload';

const stale = new TypeError('Failed to fetch dynamically imported module: https://x/chunk-ABC.js');

function memoryStorage() {
  const data = new Map<string, string>();

  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe('stale chunk reload', () => {
  it('recognizes a failed dynamic import', () => {
    expect(isStaleChunkError(stale)).toBeTrue();
    expect(isStaleChunkError(new Error('Loading chunk 12 failed'))).toBeTrue();
    expect(isStaleChunkError(new Error('Http failure 500'))).toBeFalse();
  });

  it('reloads once and does not loop', () => {
    const reload = jasmine.createSpy('reload');
    const storage = memoryStorage();
    let time = 1_000_000;

    expect(reloadOnceForStaleChunk(stale, reload, storage, () => time)).toBeTrue();
    expect(reloadOnceForStaleChunk(stale, reload, storage, () => time + 5_000)).toBeFalse();
    expect(reload).toHaveBeenCalledTimes(1);

    time += 60_000;
    expect(reloadOnceForStaleChunk(stale, reload, storage, () => time)).toBeTrue();
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('ignores unrelated errors', () => {
    const reload = jasmine.createSpy('reload');

    expect(reloadOnceForStaleChunk(new Error('boom'), reload, memoryStorage())).toBeFalse();
    expect(reload).not.toHaveBeenCalled();
  });
});
