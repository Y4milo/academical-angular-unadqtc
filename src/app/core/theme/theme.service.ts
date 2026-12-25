import {DOCUMENT, Injectable, inject, signal} from '@angular/core';

export type ThemePreference = 'light' | 'dark' | 'system';

/** Also read in main.ts, so the first paint already has the chosen mode. Without a value, the device decides. */
export const THEME_KEY = 'academical-theme';

/** Light or dark mode of the whole system, remembered in this browser. */
@Injectable({providedIn: 'root'})
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly device = window.matchMedia('(prefers-color-scheme: dark)');

  readonly preference = signal<ThemePreference>(this.stored());
  readonly dark = signal(false);

  constructor() {
    this.apply();
    this.device.addEventListener('change', () => this.apply());
  }

  choose(preference: ThemePreference): void {
    this.preference.set(preference);
    if (preference === 'system') {
      localStorage.removeItem(THEME_KEY);
    } else {
      localStorage.setItem(THEME_KEY, preference);
    }
    this.apply();
  }

  private stored(): ThemePreference {
    const value = localStorage.getItem(THEME_KEY);

    return value === 'light' || value === 'dark' ? value : 'system';
  }

  private apply(): void {
    this.dark.set(this.preference() === 'dark' || (this.preference() === 'system' && this.device.matches));
    this.root.classList.toggle('app-dark', this.dark());
  }
}
