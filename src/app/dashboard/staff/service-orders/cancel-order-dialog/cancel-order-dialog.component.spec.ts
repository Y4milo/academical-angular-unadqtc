import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ServiceOrder, ServiceOrdersService } from '../../../../services/service-orders.service';
import { coreAccount, ok, order, warning } from '../testing/service-order-fixtures';
import { CancelOrderDialogComponent } from './cancel-order-dialog.component';

describe('CancelOrderDialogComponent', () => {
  let fixture: ComponentFixture<CancelOrderDialogComponent>;
  let service: jasmine.SpyObj<ServiceOrdersService>;

  const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');

  async function create(account = coreAccount('active')) {
    service = jasmine.createSpyObj<ServiceOrdersService>('ServiceOrdersService', ['cancel']);
    await TestBed.configureTestingModule({ imports: [CancelOrderDialogComponent], providers: [{ provide: ServiceOrdersService, useValue: service }] }).compileComponents();
    fixture = TestBed.createComponent(CancelOrderDialogComponent);
    fixture.componentRef.setInput('order', order());
    fixture.componentRef.setInput('account', account);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => fixture?.destroy());

  it('says what happens: the account ends today, what was issued stays and the number is not reused', async () => {
    await create();

    expect(text()).toContain('Anular OS N°12-2027');
    expect(text()).toContain('La orden queda anulada desde hoy. No se puede deshacer.');
    expect(text()).toContain('«Administrativo OGC 01» se dará de baja hoy y dejará de entrar a los sistemas. Core avisa al buzón ogc@unadqtc.edu.pe.');
    expect(text()).toContain('Se conservan 2 cartas y 2 conformidades ya emitidas.');
    expect(text()).toContain('El entregable que falta ya no se podrá emitir.');
    expect(text()).toContain('El número OS N°12-2027 no se reutiliza.');
  });

  it('does not mention an account when none is running', async () => {
    await create(coreAccount('none', null));

    expect(text()).not.toContain('Tiene una cuenta en Core');
  });

  it('asks for a reason of at least five characters before calling the server', async () => {
    await create();
    const component = fixture.componentInstance;

    component.reason = ' no ';
    component.confirm();
    fixture.detectChanges();

    expect(service.cancel).not.toHaveBeenCalled();
    expect(component.reasonError()).toBe('Escribe el motivo (mínimo 5 caracteres).');
  });

  it('cancels the order, hands it back and closes; a refusal stays in the dialog', async () => {
    await create();
    const component = fixture.componentInstance;
    const cancelled: ServiceOrder[] = [];
    const visible: boolean[] = [];
    component.cancelled.subscribe(value => cancelled.push(value));
    component.visibleChange.subscribe(value => visible.push(value));

    service.cancel.and.returnValue(of(warning<ServiceOrder>('Esta orden ya está anulada.')));
    component.reason = 'El servicio se resolvió por mutuo acuerdo';
    component.confirm();
    fixture.detectChanges();
    expect(component.failure()).toBe('Esta orden ya está anulada.');
    expect(cancelled.length).toBe(0);

    const after = order({ can_cancel: false, cancelled: { at: '2027-02-10T15:00:00.000Z', reason: 'El servicio se resolvió por mutuo acuerdo', by: 'abastecimiento' } });
    service.cancel.and.returnValue(of(ok(after)));
    component.confirm();

    expect(service.cancel).toHaveBeenCalledWith(1, 'El servicio se resolvió por mutuo acuerdo');
    expect(cancelled).toEqual([after]);
    expect(visible).toEqual([false]);
  });
});
