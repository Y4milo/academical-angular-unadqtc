import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {MenuItem} from 'primeng/api';
import {Button} from 'primeng/button';
import {Menu} from 'primeng/menu';
import {AppLucideIconComponent} from '../components/lucide-icon/lucide-icon.component';
import {ThemePreference, ThemeService} from './theme.service';

/** The sun or the moon of the header: light, dark or as the device, the same three choices as Core. */
@Component({
  selector: 'app-theme-menu',
  imports: [AppLucideIconComponent, Button, Menu],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-button severity="secondary" [text]="true" ariaLabel="Modo claro u oscuro" data-testid="theme-menu" [pt]="{root: {'aria-haspopup': 'menu', 'aria-expanded': open()}}" (onClick)="menu.toggle($event)">
      <ng-template #icon><app-lucide-icon [name]="theme.dark() ? 'moon' : 'sun'" [size]="20"></app-lucide-icon></ng-template>
    </p-button>
    <p-menu #menu [model]="items()" [popup]="true" appendTo="body" ariaLabel="Modo claro u oscuro" (onShow)="open.set(true)" (onHide)="open.set(false)">
      <ng-template #item let-item>
        <a class="p-menu-item-link" [attr.data-testid]="'theme-' + item.id" [attr.aria-current]="item.id === theme.preference() ? 'true' : null">
          <app-lucide-icon [name]="item.icon"></app-lucide-icon>
          <span>{{ item.label }}</span>
          @if (item.id === theme.preference()) {
            <app-lucide-icon class="theme-menu__check" name="check" [size]="16"></app-lucide-icon>
          }
        </a>
      </ng-template>
    </p-menu>
  `,
  styles: `.theme-menu__check { margin-left: auto; color: var(--p-primary-color); }`,
})
export class ThemeMenuComponent {
  protected readonly theme = inject(ThemeService);
  protected readonly open = signal(false);
  protected readonly items = computed<MenuItem[]>(() => [this.option('light', 'Claro', 'sun'), this.option('dark', 'Oscuro', 'moon'), this.option('system', 'Como el equipo', 'monitor')]);

  private option(id: ThemePreference, label: string, icon: string): MenuItem {
    return {id, label, icon, command: () => this.theme.choose(id)};
  }
}
