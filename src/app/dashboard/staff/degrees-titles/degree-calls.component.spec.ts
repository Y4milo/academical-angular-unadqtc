import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {of} from 'rxjs';
import {DegreeCall, DegreeCallListResponse, DegreesTitlesService} from '../../../services/degrees-titles.service';
import {LoginService} from '../../../services/login.service';
import {NotificationService} from '../../../services/notification.service';
import {DegreeCallsComponent} from './degree-calls.component';

describe('DegreeCallsComponent', () => {
  let fixture: ComponentFixture<DegreeCallsComponent>;
  let service: jasmine.SpyObj<DegreesTitlesService>;

  const call = (overrides: Partial<DegreeCall> = {}): DegreeCall => ({
    id: 1, name: 'BACH JULIO ARTE 2026', resolution_number: 'R-112-2026', resolution_date: '2026-08-15',
    status: {id: 2, value: 'closed', label: 'Cerrada'}, records_count: 40, exports_count: 2,
    created_by: '46578878', updated_by: null, created_at: null, updated_at: null,
    ...overrides,
  } as DegreeCall);
  const html = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    service = jasmine.createSpyObj<DegreesTitlesService>('DegreesTitlesService', ['listCalls', 'getSuneduExportCheck']);
    service.listCalls.and.returnValue(of({data: [call(), call({id: 2, name: 'LIC OCT 2026', status: {id: 1, value: 'open', label: 'Abierta'} as never, exports_count: 0})], meta: {current_page: 1, last_page: 1, per_page: 15, total: 2}} as unknown as DegreeCallListResponse));
    await TestBed.configureTestingModule({
      imports: [DegreeCallsComponent],
      providers: [
        provideRouter([]),
        {provide: DegreesTitlesService, useValue: service},
        {provide: LoginService, useValue: {getUser: () => ({role: 'admin', permissions: []})}},
        {provide: NotificationService, useValue: jasmine.createSpyObj('NotificationService', ['notifyApiData'])},
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DegreeCallsComponent);
    fixture.detectChanges();
  });

  it('drops the Exportaciones column and the Buscar button: the count lives on the export icon', () => {
    const headers = [...html().querySelectorAll('th')].map(th => th.textContent?.trim());
    expect(headers).not.toContain('Exportaciones');
    expect(html().textContent).not.toContain('Buscar');
    expect(html().querySelectorAll('[data-testid="export-action"]').length).toBe(2);
    expect(html().querySelector('[data-testid="export-action"] .p-badge')?.textContent?.trim()).toBe('2');
  });

  it('enables the export only for a closed call with resolution and eligible students, and says why otherwise', () => {
    const component = fixture.componentInstance;

    expect(component.exportBlockedReason(call())).toBeNull();
    expect(component.exportBlockedReason(call({status: {id: 1, value: 'open', label: 'Abierta'} as never}))).toBe('Disponible cuando la convocatoria esté cerrada');
    expect(component.exportBlockedReason(call({resolution_number: null}))).toBe('Complete el número y la fecha de resolución para exportar');
    expect(component.exportBlockedReason(call({records_count: 0}))).toBe('La convocatoria no tiene aptos');
    expect(component.exportTooltip(call())).toBe('Exportar a SUNEDU · 2 exportaciones');
  });

  it('searches while typing, once, 300 ms after the last key', fakeAsync(() => {
    service.listCalls.calls.reset();
    const component = fixture.componentInstance;

    component.search = 'b';
    component.onSearchChange();
    tick(100);
    component.search = 'bach';
    component.onSearchChange();
    tick(299);
    expect(service.listCalls).not.toHaveBeenCalled();
    tick(1);

    expect(service.listCalls).toHaveBeenCalledTimes(1);
    expect(service.listCalls.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({search: 'bach', page: 1}));
  }));

  it('keeps open, close and annul in «Más acciones»', () => {
    const component = fixture.componentInstance;
    const open = call({status: {id: 1, value: 'open', label: 'Abierta'} as never});

    component.openMoreActions(new MouseEvent('click'), open);

    expect(component.moreMenuItems.filter(item => !item.separator).map(item => item.label)).toEqual(['Cerrar', 'Anular']);
  });
});
