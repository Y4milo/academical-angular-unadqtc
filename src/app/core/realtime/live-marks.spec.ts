import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { bumpOnChange } from './live-marks';

describe('bumpOnChange', () => {
  beforeEach(() => jasmine.clock().install());
  afterEach(() => jasmine.clock().uninstall());

  function counter(initial: number) {
    const value = signal(initial);
    const bumped = TestBed.runInInjectionContext(() => bumpOnChange(() => value()));
    TestBed.tick();

    return { value, bumped };
  }

  it('does not bounce the first time it shows a number, only when a live notice changes it', () => {
    const { value, bumped } = counter(3);
    jasmine.clock().tick(1000);
    expect(bumped()).toBeFalse();

    value.set(4);
    TestBed.tick();
    jasmine.clock().tick(1);
    expect(bumped()).toBeTrue();
  });

  it('stops bouncing after a moment', () => {
    const { value, bumped } = counter(1);
    value.set(2);
    TestBed.tick();
    jasmine.clock().tick(1);
    expect(bumped()).toBeTrue();

    jasmine.clock().tick(400);
    expect(bumped()).toBeFalse();
  });

  it('starts the bounce again on a second change that arrives while the first one still shows', () => {
    const { value, bumped } = counter(1);
    value.set(2);
    TestBed.tick();
    jasmine.clock().tick(1);
    expect(bumped()).toBeTrue();

    value.set(3);
    TestBed.tick();
    expect(bumped()).toBeFalse(); // one frame without the class so the animation can restart
    jasmine.clock().tick(1);
    expect(bumped()).toBeTrue();
  });

  it('does not bounce when the value is set to the same number', () => {
    const { value, bumped } = counter(5);
    value.set(5);
    TestBed.tick();
    jasmine.clock().tick(500);

    expect(bumped()).toBeFalse();
  });
});
