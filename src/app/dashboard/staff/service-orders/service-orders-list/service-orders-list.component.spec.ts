import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { NotificationService } from '../../../../services/notification.service';
import { ServiceOrdersService } from '../../../../services/service-orders.service';
import { ok, summary } from '../testing/service-order-fixtures';
import { ServiceOrdersListComponent } from './service-orders-list.component';

describe('ServiceOrdersListComponent', () => {
  let fixture: ComponentFixture<ServiceOrdersListComponent>;
  let service: jasmine.SpyObj<ServiceOrdersService>;

  const html = () => fixture.nativeElement as HTMLElement;
  const rows = () => [...html().querySelectorAll('.order')] as HTMLElement[];

  const orders = [
    summary({ id: 2, order_number: 344, account_tag: 'renewal', finished_count: 0 }),
    summary(),
    summary({ id: 3, order_number: 15, office_code: 'ua', office_acronym: 'UA', contractor_name: 'Julio Huamán Condori', ruc: '10433221104', account_tag: 'none', account_label: null, finished_count: 0, deliverables_count: 2 }),
    summary({ id: 4, order_number: 9, office_code: 'oti', office_acronym: 'OTI', contractor_name: 'Servicios Técnicos Andinos S.A.C.', ruc: '20601234565', account_tag: 'not_admitted', account_label: null, finished_count: 1, deliverables_count: 1 }),
    summary({ id: 5, order_number: 7, account_tag: 'cancelled', cancelled: true, finished_count: 1 }),
  ];

  async function create(response = ok(orders, { core_available: true })) {
    service = jasmine.createSpyObj<ServiceOrdersService>('ServiceOrdersService', ['list']);
    service.list.and.returnValue(of(response));
    await TestBed.configureTestingModule({
      imports: [ServiceOrdersListComponent],
      providers: [provideRouter([]), { provide: ServiceOrdersService, useValue: service }, { provide: NotificationService, useValue: jasmine.createSpyObj('NotificationService', ['notifyApiData']) }],
    }).compileComponents();
    fixture = TestBed.createComponent(ServiceOrdersListComponent);
    fixture.detectChanges();
  }

  it('shows the office, the RUC and the account tag of each order', async () => {
    await create();

    expect(rows().length).toBe(5);
    expect(rows()[0].textContent).toContain('OS N°344-2027');
    expect(rows()[0].textContent).toContain('OGC');
    expect(rows()[0].textContent).toContain('Cuenta por renovar');
    expect(rows()[1].textContent).toContain('Cuenta vigente');
    expect(rows()[1].textContent).toContain('Lucía Beatriz Huamán Ccori · RUC 10456789124');
    expect(rows()[2].textContent).toContain('Sin cuenta');
    expect(rows()[3].textContent).toContain('No admite cuenta');
  });

  it('keeps a cancelled order in the list, dimmed and tagged', async () => {
    await create();

    expect(rows()[4].classList).toContain('order--cancelled');
    expect(rows()[4].textContent).toContain('Anulada');
    expect(rows()[4].getAttribute('aria-label')).toContain('anulada');
  });

  it('filters by office and by account, and offers to clear the filters when nothing matches', async () => {
    await create();
    const component = fixture.componentInstance;

    expect(component.officeOptions().map(option => option.label)).toEqual(['OGC', 'OTI', 'UA']);
    expect(component.accountOptions().map(option => option.label)).toEqual(['Sin cuenta', 'Cuenta vigente', 'Cuenta por renovar', 'No admite cuenta', 'Anulada']);

    component.office.set('ogc');
    fixture.detectChanges();
    expect(rows().length).toBe(3);

    component.account.set('none');
    fixture.detectChanges();
    expect(rows().length).toBe(0);
    expect(html().textContent).toContain('Ninguna orden coincide con los filtros');

    component.clearFilters();
    fixture.detectChanges();
    expect(rows().length).toBe(5);
  });

  it('shows the orders without the account tag when Core does not answer', async () => {
    await create(ok([summary({ account_tag: 'unknown', account_label: null })], { core_available: false }));

    expect(html().textContent).toContain('Core no responde');
    expect(rows()[0].textContent).not.toContain('Cuenta');
    expect(rows()[0].textContent).toContain('2 de 3 con conformidad');
  });

  it('opens the order and says when the list could not be loaded', async () => {
    await create();
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    rows()[1].click();
    expect(navigate.calls.mostRecent().args[0]).toMatch(/\/1$/);

    service.list.and.returnValue(throwError(() => new Error('down')));
    fixture.componentInstance.load();
    fixture.detectChanges();
    expect(html().textContent).toContain('No se pudieron cargar las órdenes de servicio.');
  });
});
