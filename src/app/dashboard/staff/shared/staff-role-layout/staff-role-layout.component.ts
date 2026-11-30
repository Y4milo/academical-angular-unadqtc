import {Component, computed, inject, Injector, input, OnInit, signal} from '@angular/core';
import {NgTemplateOutlet} from '@angular/common';
import {toSignal} from '@angular/core/rxjs-interop';
import {NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {MenuItem} from 'primeng/api';
import {filter, map, Observable, startWith} from 'rxjs';
import {Avatar} from 'primeng/avatar';
import {ButtonModule} from 'primeng/button';
import {Drawer} from 'primeng/drawer';
import {Message} from 'primeng/message';
import {PanelMenu} from 'primeng/panelmenu';
import {Skeleton} from 'primeng/skeleton';
import {PATHS} from '../../../../core/constants/app-paths.constants';
import {AppLucideIconComponent} from '../../../../core/components/lucide-icon/lucide-icon.component';
import {LoginService} from '../../../../services/login.service';
import {NotificationService} from '../../../../services/notification.service';
import {StudentModulesService} from '../../../../services/student-modules.service';
import {CoreSsoService} from '../../core-sso/core-sso.service';
import {UsersService} from '../../../../services/users.service';
import {StaffLogoutDestination} from '../../../../models/staff-logout.model';
import {ApiData} from '../../../../models/api/api-data.model';
import {buildStudentMenu, StudentMenuStore} from '../../../student/student-menu/student-menu.store';
import {StaffChangePasswordDialogComponent} from '../staff-change-password-dialog/staff-change-password-dialog.component';
import {StaffMenuStore} from '../staff-menu/staff-menu.store';
import {buildStaffMenu, initialsOf} from '../staff-menu/staff-menu.util';
import {DirectiveInboxBadgeComponent} from '../../directives/directive-inbox-badge.component';

@Component({
  selector: 'app-staff-role-layout',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    Avatar,
    ButtonModule,
    Drawer,
    Message,
    DirectiveInboxBadgeComponent,
    PanelMenu,
    Skeleton,
    AppLucideIconComponent,
    StaffChangePasswordDialogComponent,
  ],
  templateUrl: './staff-role-layout.component.html',
  styleUrl: './staff-role-layout.component.css'
})
export class StaffRoleLayoutComponent implements OnInit {
  readonly attendanceRouterLink = input('');
  readonly loadRemoteMenu = input(true);
  /** «Dispositivos y sesiones», right after «Mis asistencias», the same place as in Core. Only for staff. */
  protected readonly devicesLink = `/${PATHS.devices.link}`;
  /** El mismo contenedor sirve al personal (menú por rol) y al estudiante (menú de sus módulos). */
  readonly audience = input<'staff' | 'student'>('staff');

  private readonly menuStore = inject(StaffMenuStore);
  private readonly injector = inject(Injector);

  /** Solo se crean cuando el contenedor sirve al estudiante: el personal no depende de ellos. */
  private get studentMenu(): StudentMenuStore {
    return this.injector.get(StudentMenuStore);
  }

  private get studentModules(): StudentModulesService {
    return this.injector.get(StudentModulesService);
  }
  private readonly usersService = inject(UsersService);
  private readonly notificationService = inject(NotificationService);
  private readonly loginService = inject(LoginService);
  private readonly router = inject(Router);
  private readonly coreSso = inject(CoreSsoService);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    {initialValue: this.router.url},
  );

  readonly status = computed(() => (this.audience() === 'student' ? this.studentMenu.status() : this.menuStore.status()));
  /** PrimeNG writes `expanded` into the model it is given, so the sidebar and the drawer each get their own copy. */
  readonly sidebarItems = computed(() => this.menuFor());
  readonly drawerItems = computed(() => this.menuFor());
  readonly drawerOpen = signal(false);
  readonly showChangePasswordDialog = signal(false);
  readonly loggingOut = signal(false);
  readonly skeletonRows = [1, 2, 3, 4, 5];

  get userName(): string {
    return this.audience() === 'student' ? this.studentMenu.name() : (this.loginService.getUser()?.staff?.names ?? '');
  }

  get userPosition(): string {
    return this.audience() === 'student' ? 'Estudiante' : (this.loginService.getUser()?.position?.label ?? '');
  }

  get userInitials(): string {
    return initialsOf(this.userName);
  }

  private menuFor(): MenuItem[] {
    if (this.audience() === 'student') {
      return buildStudentMenu(this.studentMenu.modules()).map((group) => ({...group, expanded: true}));
    }

    return buildStaffMenu(this.loadRemoteMenu() ? this.menuStore.groups() : [], this.currentUrl());
  }

  ngOnInit(): void {
    if (this.audience() === 'student') {
      this.studentMenu.load();
    } else if (this.loadRemoteMenu()) {
      this.menuStore.load();
    }
  }

  /** «Documentos de gestión» lleva al lado cuántos documentos esperan la firma de la persona. */
  isDirectives(item: MenuItem): boolean {
    return String(item.routerLink ?? '').replace(/^\//, '') === PATHS.directives.link;
  }

  retryMenu(): void {
    if (this.audience() === 'student') {
      this.studentMenu.load(true);
    } else {
      this.menuStore.load(true);
    }
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  openChangePasswordDialog(): void {
    this.drawerOpen.set(false);
    this.showChangePasswordDialog.set(true);
  }

  /** ¿Se ofrece «Cerrar también en Core»? Solo al personal que entró con su cuenta de Core. */
  readonly canCloseCore = computed(() => this.audience() === 'staff' && this.loginService.openedWithCore());

  /** Con `everywhere` cierra también la sesión de Core (y Core avisa a los demás sistemas). */
  logout(everywhere = false): void {
    if (this.loggingOut()) {
      return;
    }

    this.loggingOut.set(true);

    const request: Observable<ApiData<unknown>> = this.audience() === 'student' ? this.studentModules.logout() : this.usersService.logoutStaff(everywhere);

    request.subscribe({
      next: (response) => {
        this.finishLogout(response?.payload?.data as StaffLogoutDestination | undefined);
        this.notificationService.notifyApiData(response);
      },
      error: (e) => {
        this.finishLogout();
        this.notificationService.notifyApiData(e);
      }
    });
  }

  /**
   * Cierra la sesión del navegador y va a donde el API dijo: al portal de Core si la sesión se abrió por Core, al ingreso de Academical si no
   * (o si el API no contestó). La sesión de Core no se toca, salvo en «Cerrar también en Core»: entonces el navegador pasa por Core, que cierra
   * su sesión y lleva al ingreso de Core.
   */
  private finishLogout(destination?: StaffLogoutDestination): void {
    this.loggingOut.set(false);
    // The session is the browser's: the other tabs leave too.
    this.loginService.signOut({audience: this.audience() === 'student' ? 'student' : 'staff'});
    this.menuStore.clear();
    if (this.audience() === 'student') {
      this.studentMenu.clear();
    }
    if (destination?.next === 'core_logout' && destination.core_logout_url) {
      this.coreSso.goTo(destination.core_logout_url);

      return;
    }
    if (destination?.next === 'core_portal' && destination.portal_url) {
      this.coreSso.goTo(destination.portal_url);

      return;
    }

    this.router.navigate([this.audience() === 'student' ? PATHS.login.student : PATHS.login.staff]);
  }
}
