import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AccountRow, UserAccountsService } from '../../../../services/user-accounts.service';
import { UserAccountsComponent } from './user-accounts.component';

const rows: AccountRow[] = [
  { id: 3, nick: '123456', kind: 'service', display_name: 'Recaudación', role: 'Servicios de API', status: 'Suspendido', created_at: '2024-03-14 10:00:00', last_login_at: null },
  { id: 4, nick: 'bn-conciliacion', kind: 'service', display_name: null, role: 'Servicios de API', status: 'Activo', created_at: '2024-03-14 10:00:00', last_login_at: '2026-12-01 08:30:00' },
];

describe('UserAccountsComponent', () => {
  function create(list = of({ status: 'success', payload: { data: rows } } as never)) {
    TestBed.configureTestingModule({
      imports: [UserAccountsComponent],
      providers: [{ provide: UserAccountsService, useValue: { list: () => list } }],
    });
    const fixture = TestBed.createComponent(UserAccountsComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('lists the service accounts with their state and last sign-in, without holders or a sheet', () => {
    const fixture = create();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const text = element.textContent ?? '';
    expect(text).toContain('Cuentas de servicio');
    expect(text).toContain('Recaudación');
    expect(text).toContain('Suspendido');
    expect(text).toContain('bn-conciliacion');
    expect(text).toContain('Nunca');
    expect(text).not.toContain('Titular');
    expect(text).not.toContain('funcional');
    expect(element.querySelector('a')).toBeNull();
  });

  it('shows an error with a retry instead of a blank panel when the accounts cannot be loaded', () => {
    const fixture = create(throwError(() => new Error('offline')) as never);
    fixture.detectChanges();

    expect(fixture.componentInstance.loadError()).toBeTrue();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No se pudieron cargar las cuentas');
  });

  it('shows an inviting empty state when there are no such accounts', () => {
    const fixture = create(of({ status: 'success', payload: { data: [] } } as never));
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No hay cuentas de servicio');
  });
});
