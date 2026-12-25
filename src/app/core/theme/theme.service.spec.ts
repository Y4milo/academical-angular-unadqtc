import {TestBed} from '@angular/core/testing';
import {THEME_KEY, ThemeService} from './theme.service';

describe('ThemeService', () => {
  const root = document.documentElement;
  let device: {matches: boolean; addEventListener: (type: string, listener: () => void) => void};
  let deviceChanged: () => void;

  beforeEach(() => {
    localStorage.removeItem(THEME_KEY);
    device = {matches: false, addEventListener: (_, listener) => (deviceChanged = listener)};
    spyOn(window, 'matchMedia').and.returnValue(device as unknown as MediaQueryList);
  });

  afterEach(() => {
    localStorage.removeItem(THEME_KEY);
    root.classList.remove('app-dark');
  });

  it('applies and remembers the chosen mode', () => {
    const theme = TestBed.inject(ThemeService);

    theme.choose('dark');
    expect(root.classList).toContain('app-dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');

    theme.choose('light');
    expect(root.classList).not.toContain('app-dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('follows the device only while nothing was chosen', () => {
    const theme = TestBed.inject(ThemeService);
    expect(theme.preference()).toBe('system');

    device.matches = true;
    deviceChanged();
    expect(theme.dark()).toBeTrue();

    theme.choose('light');
    deviceChanged();
    expect(theme.dark()).toBeFalse();

    theme.choose('system');
    expect(theme.dark()).toBeTrue();
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });
});
