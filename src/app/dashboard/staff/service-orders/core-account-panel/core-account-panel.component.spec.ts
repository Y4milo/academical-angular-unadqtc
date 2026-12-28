import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { OrderCoreAccount, ServiceOrdersService } from '../../../../services/service-orders.service';
import { coreAccount, ok, warning } from '../testing/service-order-fixtures';
import { CoreAccountPanelComponent } from './core-account-panel.component';

describe('CoreAccountPanelComponent', () => {
  let fixture: ComponentFixture<CoreAccountPanelComponent>;
  let service: jasmine.SpyObj<ServiceOrdersService>;

  const text = () => ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

  async function create(account: OrderCoreAccount | null, ruc = '10456789124', today = new Date(2027, 0, 4)) {
    service = jasmine.createSpyObj<ServiceOrdersService>('ServiceOrdersService', ['coreAccount', 'sendToCore']);
    service.coreAccount.and.returnValue(account === null ? throwError(() => new Error('down')) : of(ok(account)));
    await TestBed.configureTestingModule({ imports: [CoreAccountPanelComponent], providers: [{ provide: ServiceOrdersService, useValue: service }] }).compileComponents();
    fixture = TestBed.createComponent(CoreAccountPanelComponent);
    fixture.componentInstance.today = today;
    fixture.componentRef.setInput('orderId', 1);
    fixture.componentRef.setInput('orderLabel', 'OS N°12-2027');
    fixture.componentRef.setInput('ruc', ruc);
    fixture.detectChanges();
  }

  it('shows the post, its dates and where it was delivered, never a username', async () => {
    await create(coreAccount('active'));

    expect(text()).toContain('Vigente');
    expect(text()).toContain('Administrativo OGC 01');
    expect(text()).toContain('31/03/2027 · quedan 86 días');
    expect(text()).toContain('15 días de gracia, hasta el 15/04/2027');
    expect(text()).toContain('ogc@unadqtc.edu.pe');
    expect(text()).toContain('La cuenta la crea y la renueva OTI en Core. Orden enviada a Core el 04/01/2027');
    expect(text()).not.toContain('adm.');
  });

  it('explains every other state in words', async () => {
    const cases: [OrderCoreAccount, string, string][] = [
      [coreAccount('none', null), 'Sin cuenta', 'La oficina la pide a OTI indicando OS N°12-2027'],
      [coreAccount('renewal'), 'Por renovar', 'OTI decide si la renueva con esta orden'],
      [coreAccount('ended', { suspended_at: '2027-04-16T05:00:00.000Z' }), 'Terminada', 'se suspendió el 16/04/2027'],
      [coreAccount('renewed', { order_label: 'OS N°344-2027' }), 'Renovada', 'siguió con la orden OS N°344-2027'],
      [coreAccount('cancelled', { suspended_at: '2027-02-10T15:00:00.000Z' }), 'Dada de baja', 'se dio de baja el 10/02/2027 al anularse la orden'],
      [coreAccount('cancelled', null), 'Orden anulada', 'si tenía una cuenta, se dio de baja ese día'],
    ];

    for (const [account, tag, sentence] of cases) {
      TestBed.resetTestingModule();
      await create(account);
      expect(text()).withContext(account.state).toContain(tag);
      expect(text()).withContext(account.state).toContain(sentence);
    }
  });

  it('counts the days of grace and says when the account suspends itself', async () => {
    await create(coreAccount('grace', { status: 'grace' }), '10456789124', new Date(2027, 3, 6));

    expect(text()).toContain('En gracia · 9 días');
    expect(text()).toContain('La orden terminó el 31/03/2027; la cuenta se suspende sola el 16/04/2027');
  });

  it('tells a company apart from a RUC that is not valid', async () => {
    await create(coreAccount('not_admitted', null), '20601234565');
    expect(text()).toContain('Esta orden es de una empresa (RUC 20…)');

    TestBed.resetTestingModule();
    await create(coreAccount('not_admitted', null), '10412345671');
    expect(text()).toContain('El RUC de esta orden no es válido');
  });

  it('sends the order to Core when it is pending, and says so when Core still does not take it', async () => {
    await create({ state: 'pending', sent_at: null, grace_days: null, account: null });
    expect(text()).toContain('Pendiente de enviar');
    expect(text()).toContain('Core no respondió al guardar. Se reintenta sola cada noche.');

    service.sendToCore.and.returnValue(of(warning<OrderCoreAccount>('Core no responde. Intenta de nuevo.')));
    fixture.componentInstance.send();
    fixture.detectChanges();
    expect(text()).toContain('Core no responde. Intenta de nuevo.');

    service.sendToCore.and.returnValue(of(ok(coreAccount('none', null))));
    fixture.componentInstance.send();
    fixture.detectChanges();
    expect(text()).toContain('Sin cuenta');
  });

  it('offers to retry when the state could not be read, and reads again when the order changes', async () => {
    await create(null);
    expect(text()).toContain('Core no responde');
    expect(text()).toContain('No se pudo leer el estado de la cuenta.');

    service.coreAccount.and.returnValue(of(ok(coreAccount('active'))));
    fixture.componentInstance.load(true);
    fixture.detectChanges();
    expect(service.coreAccount).toHaveBeenCalledWith(1, true);
    expect(text()).toContain('Vigente');

    fixture.componentRef.setInput('version', 1);
    fixture.detectChanges();
    expect(service.coreAccount).toHaveBeenCalledTimes(3);
  });
});
