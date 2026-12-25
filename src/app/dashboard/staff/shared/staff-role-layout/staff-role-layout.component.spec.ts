import {Component} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Router, provideRouter} from '@angular/router';
import {providePrimeNG} from 'primeng/config';
import {of} from 'rxjs';
import {InstitutionalPreset} from '../../../../app.config';
import {LoginService} from '../../../../services/login.service';
import {NotificationService} from '../../../../services/notification.service';
import {CoreSsoService} from '../../core-sso/core-sso.service';
import {UsersService} from '../../../../services/users.service';
import {StudentMenuStore} from '../../../student/student-menu/student-menu.store';
import {StaffMenuStore} from '../staff-menu/staff-menu.store';
import {StaffRoleLayoutComponent} from './staff-role-layout.component';
import { realtimeOff } from '../../../../core/realtime/realtime-off';

@Component({template: ''})
class BlankComponent {}

describe('StaffRoleLayoutComponent', () => {
  const groups = [
    {label: 'Recursos humanos', icon: 'users', items: [{label: 'Reportes', icon: 'report', routerLink: '/hr/staff/reports'}]},
    {label: 'Académico', icon: 'school', items: [{label: 'Ranking académico', routerLink: '/hr/student/ranking'}]},
  ];
  let getStaffMenu: jasmine.Spy;
  let logoutStaff: jasmine.Spy;
  let signOut: jasmine.Spy;
  let goTo: jasmine.Spy;
  let openedWithCore: boolean;

  beforeEach(async () => {
    openedWithCore = false;
    getStaffMenu = jasmine.createSpy('getStaffMenu').and.returnValue(of({payload: {data: groups}}));
    logoutStaff = jasmine.createSpy('logoutStaff').and.returnValue(of({payload: {}}));
    signOut = jasmine.createSpy('signOut');
    goTo = jasmine.createSpy('goTo');

    await TestBed.configureTestingModule({
      imports: [StaffRoleLayoutComponent],
      providers: [realtimeOff, 
        provideRouter([{path: 'hr/staff/reports', component: BlankComponent}, {path: '**', component: BlankComponent}]),
        providePrimeNG({theme: {preset: InstitutionalPreset, options: {darkModeSelector: '.app-dark'}}}),
        {provide: UsersService, useValue: {getStaffMenu, logoutStaff}},
        {provide: NotificationService, useValue: {notifyApiData: () => undefined}},
        {provide: CoreSsoService, useValue: {goTo}},
        {provide: LoginService, useValue: {getUser: () => ({id: '7', position: {label: 'Jefa de RR. HH.'}, staff: {names: 'Ana Pérez'}}), signOut, openedWithCore: () => openedWithCore}},
      ],
    }).compileComponents();

    TestBed.inject(StaffMenuStore).clear();
  });

  async function render() {
    const fixture = TestBed.createComponent(StaffRoleLayoutComponent);
    fixture.componentRef.setInput('attendanceRouterLink', '/hr/home');
    fixture.autoDetectChanges(true);
    await fixture.whenStable();

    return fixture;
  }

  async function openUserMenu(fixture: ComponentFixture<unknown>) {
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="user-menu"] button')?.click();
    await fixture.whenStable();
  }

  const menuEntries = () => Array.from(document.querySelectorAll('.p-menu-overlay .p-menu-item-link')).map((entry) => entry.textContent?.trim());

  async function signOutFrom(fixture: ComponentFixture<unknown>) {
    await openUserMenu(fixture);
    document.querySelector<HTMLElement>('.p-menu-overlay [data-testid="logout"]')?.click();
    await fixture.whenStable();
  }

  it('shows the groups of the menu with "Mis asistencias" first', async () => {
    const fixture = await render();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(getStaffMenu).toHaveBeenCalledTimes(1);
    for (const label of ['Mis asistencias', 'Recursos humanos', 'Académico']) {
      expect(text).toContain(label);
    }
    expect(text.indexOf('Mis asistencias')).toBeLessThan(text.indexOf('Recursos humanos'));
  });

  it('shows "Dispositivos" right after "Mis asistencias", like Core', async () => {
    const fixture = await render();
    const html = fixture.nativeElement as HTMLElement;
    const link = html.querySelector('[data-testid="my-devices"]');
    const text = html.textContent ?? '';

    expect(link?.getAttribute('href')).toBe('/dispositivos');
    expect(text.indexOf('Mis asistencias')).toBeLessThan(text.indexOf('Dispositivos'));
    expect(text.indexOf('Dispositivos')).toBeLessThan(text.indexOf('Recursos humanos'));
  });

  it('shows the person and their initials in the header', async () => {
    const fixture = await render();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Ana Pérez');
    expect(text).toContain('Jefa de RR. HH.');
    expect(text).toContain('AP');
  });

  it('does not ask for the menu when the role has no remote menu', async () => {
    const fixture = TestBed.createComponent(StaffRoleLayoutComponent);
    fixture.componentRef.setInput('loadRemoteMenu', false);
    fixture.componentRef.setInput('attendanceRouterLink', '/staff/home');
    fixture.autoDetectChanges(true);
    await fixture.whenStable();

    expect(getStaffMenu).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Mis asistencias');
  });

  it('signs out, forgets the menu and leaves the screen', async () => {
    const fixture = await render();
    const store = TestBed.inject(StaffMenuStore);

    await signOutFrom(fixture);

    expect(logoutStaff).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalled();
    expect(store.status()).toBe('idle');
    expect(goTo).not.toHaveBeenCalled();
  });

  async function signOutWith(destination: unknown) {
    logoutStaff.and.returnValue(of({payload: {data: destination}}));
    const fixture = await render();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    await signOutFrom(fixture);

    return navigate;
  }

  it('goes to the Core portal when the session was opened through Core, without touching the Core session', async () => {
    const navigate = await signOutWith({next: 'core_portal', portal_url: 'https://core.example.test/mis-sistemas'});

    expect(signOut).toHaveBeenCalled();
    expect(goTo).toHaveBeenCalledOnceWith('https://core.example.test/mis-sistemas');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('goes to the Academical login when the session was opened with the user and password', async () => {
    const navigate = await signOutWith({next: 'local_login', portal_url: null});

    expect(goTo).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['login-admin']);
  });

  it('goes to the Academical login when the API says Core but gives no portal address', async () => {
    const navigate = await signOutWith({next: 'core_portal', portal_url: null});

    expect(goTo).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['login-admin']);
  });

  it('offers only the password and the sign out of Academical, also to who signed in with Core', async () => {
    openedWithCore = true;
    const fixture = await render();
    await openUserMenu(fixture);

    expect(menuEntries()).toEqual(['Cambiar contraseña', 'Cerrar sesión']);
  });

  it('offers the student only to sign out', async () => {
    const fixture = TestBed.createComponent(StaffRoleLayoutComponent);
    fixture.componentRef.setInput('audience', 'student');
    fixture.componentRef.setInput('loadRemoteMenu', false);
    spyOn(TestBed.inject(StudentMenuStore), 'load');
    fixture.autoDetectChanges(true);
    await openUserMenu(fixture);

    expect(menuEntries()).toEqual(['Cerrar sesión']);
  });
});
