import {signal} from '@angular/core';
import {ComponentFixture, TestBed, fakeAsync, tick} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {HttpErrorResponse} from '@angular/common/http';
import {of, throwError} from 'rxjs';
import {DegreeCall, DegreeCallListResponse, DegreeEditLockInfo, DegreesTitlesService} from '../../../services/degrees-titles.service';
import {RealtimeService} from '../../../core/realtime/realtime.service';
import {LoginService} from '../../../services/login.service';
import {NotificationService} from '../../../services/notification.service';
import {DegreeCallsComponent} from './degree-calls.component';

describe('DegreeCallsComponent', () => {
  let fixture: ComponentFixture<DegreeCallsComponent>;
  let service: jasmine.SpyObj<DegreesTitlesService>;
  let notifications: jasmine.SpyObj<NotificationService>;
  let user: {id: string; role: string; permissions: string[]};
  const lock = (overrides: Partial<DegreeEditLockInfo> = {}): DegreeEditLockInfo => ({
    user_id: 9, name: 'Luisa Ramos', since: '2026-12-16T15:40:00Z', expires_at: new Date(Date.now() + 60_000).toISOString(), tab: 'other-tab',
    ...overrides,
  });

  const call = (overrides: Partial<DegreeCall> = {}): DegreeCall => ({
    id: 1, name: 'BACH JULIO ARTE 2026', resolution_number: 'R-112-2026', resolution_date: '2026-08-15',
    status: {id: 2, value: 'closed', label: 'Cerrada'}, records_count: 40, exports_count: 2,
    created_by: '46578878', updated_by: null, created_at: null, updated_at: null,
    ...overrides,
  } as DegreeCall);
  const html = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    service = jasmine.createSpyObj<DegreesTitlesService>('DegreesTitlesService', ['listCalls', 'getSuneduExportCheck', 'acquireEditLock', 'releaseEditLock', 'updateCall', 'createCall']);
    (service as {editTab: string}).editTab = 'this-tab';
    service.acquireEditLock.and.returnValue(of({status: 'success', payload: {message: 'ok', expires_in: 120}}) as never);
    service.releaseEditLock.and.returnValue(of({status: 'success', payload: {message: 'ok'}}) as never);
    notifications = jasmine.createSpyObj('NotificationService', ['notifyApiData', 'warning']);
    user = {id: '5', role: 'admin', permissions: []};
    service.listCalls.and.returnValue(of({data: [call(), call({id: 2, name: 'LIC OCT 2026', status: {id: 1, value: 'open', label: 'Abierta'} as never, exports_count: 0})], meta: {current_page: 1, last_page: 1, per_page: 15, total: 2}} as unknown as DegreeCallListResponse));
    await TestBed.configureTestingModule({
      imports: [DegreeCallsComponent],
      providers: [
        provideRouter([]),
        {provide: DegreesTitlesService, useValue: service},
        {provide: LoginService, useValue: {getUser: () => user}},
        {provide: NotificationService, useValue: notifications},
        {provide: RealtimeService, useValue: {enabled: false, status: signal('off'), listen: () => () => undefined}},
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

  it('enables the export for a closed call with eligible students (no resolution needed), and says why otherwise', () => {
    const component = fixture.componentInstance;

    expect(component.exportBlockedReason(call())).toBeNull();
    expect(component.exportBlockedReason(call({resolution_number: null, resolution_date: null}))).toBeNull();
    expect(component.exportBlockedReason(call({status: {id: 1, value: 'open', label: 'Abierta'} as never}))).toBe('Disponible cuando la convocatoria esté cerrada');
    expect(component.exportBlockedReason(call({records_count: 0}))).toBe('La convocatoria no tiene aptos');
    expect(component.exportBlockedReason(call({record_lock: {...lock(), count: 1}}))).toBe('Luisa Ramos está editando a un estudiante de esta convocatoria');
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

  it('shows who edits a call, locks its pencil and «Más acciones», and lets the same tab go on', () => {
    service.listCalls.and.returnValue(of({data: [
      call({id: 1, status: {id: 1, value: 'open', label: 'Abierta'} as never, lock: lock()}),
      call({id: 2, status: {id: 1, value: 'open', label: 'Abierta'} as never, lock: lock({user_id: 5, tab: 'another-tab-of-mine'})}),
      call({id: 3, status: {id: 1, value: 'open', label: 'Abierta'} as never, lock: lock({user_id: 5, tab: 'this-tab'})}),
    ], meta: {current_page: 1, last_page: 1, per_page: 15, total: 3}} as unknown as DegreeCallListResponse));
    fixture.componentInstance.loadCalls();
    fixture.detectChanges();

    const tags = [...html().querySelectorAll('[data-testid="editing-tag"] .editing-badge__text')].map(tag => tag.textContent?.trim());
    expect(tags).toEqual(['Luisa Ramos está editando', 'Lo tienes abierto en otra pestaña']);
    expect(html().querySelectorAll('[data-testid="locked-edit"]').length).toBe(2);
    expect(fixture.componentInstance.moreActionsTooltip(fixture.componentInstance.calls[0])).toBe('Cerrar, Reabrir y Anular vuelven cuando Luisa Ramos termine de editar.');

    fixture.componentInstance.openEdit(fixture.componentInstance.calls[0]);
    expect(service.acquireEditLock).not.toHaveBeenCalled();
  });

  it('takes the lock before opening the form and lets it go when the dialog closes', () => {
    const open = call({status: {id: 1, value: 'open', label: 'Abierta'} as never, updated_at: '2026-12-16T15:00:00.000000Z'});
    const component = fixture.componentInstance;

    component.openEdit(open);

    expect(service.acquireEditLock).toHaveBeenCalledWith('call', 1);
    expect(component.formVisible).toBeTrue();
    expect(component.form).toEqual({name: 'BACH JULIO ARTE 2026', status: 'open'});

    component.onFormHide();
    expect(service.releaseEditLock).toHaveBeenCalledWith('call', 1);
  });

  it('does not open the form when somebody took the lock first, and says who', () => {
    service.acquireEditLock.and.returnValue(throwError(() => new HttpErrorResponse({status: 409, error: {status: 'warning', payload: {code: 'locked', message: 'Luisa Ramos está editando esta convocatoria desde las 10:40.', lock: lock()}}})));

    fixture.componentInstance.openEdit(call({status: {id: 1, value: 'open', label: 'Abierta'} as never}));

    expect(fixture.componentInstance.formVisible).toBeFalse();
    expect(notifications.warning).toHaveBeenCalledWith('En edición', 'Luisa Ramos está editando esta convocatoria desde las 10:40.', 6000);
  });

  it('offers Abierta and Cerrada with the reasons, and warns before closing', () => {
    const component = fixture.componentInstance;
    component.openEdit(call({status: {id: 1, value: 'open', label: 'Abierta'} as never, records_count: 0}));
    expect(component.statusChoices.find(choice => choice.value === 'closed')).toEqual(jasmine.objectContaining({disabled: true, reason: 'Se podrá cerrar cuando tenga al menos un apto.'}));

    component.openEdit(call({status: {id: 1, value: 'open', label: 'Abierta'} as never, record_lock: {...lock(), count: 1}}));
    expect(component.statusChoices.find(choice => choice.value === 'closed')?.reason).toBe('Luisa Ramos está editando a un estudiante. Podrá cerrarla cuando termine.');

    component.openEdit(call({status: {id: 1, value: 'open', label: 'Abierta'} as never}));
    component.form.status = 'closed';
    expect(component.closingNow).toBeTrue();
    expect(component.nameLocked).toBeFalse();
  });

  it('only shows a closed call to whoever cannot reopen it, and keeps its name while it stays closed', () => {
    const component = fixture.componentInstance;
    component.openEdit(call());

    expect(service.acquireEditLock).not.toHaveBeenCalled();
    expect(component.readOnlyForm).toBeTrue();
    expect(component.form.status).toBe('closed');
    expect(component.nameLocked).toBeTrue();
    expect(component.statusChoices[0]).toEqual(jasmine.objectContaining({disabled: true, reason: 'Solo un administrador puede volver a abrirla.'}));
  });

  it('lets whoever can reopen take the lock of a closed call and rename it only when opening it', () => {
    user.permissions = ['degrees_titles.reopen'];
    const component = fixture.componentInstance;
    component.openEdit(call());

    expect(service.acquireEditLock).toHaveBeenCalledWith('call', 1);
    expect(component.readOnlyForm).toBeFalse();
    expect(component.statusChoices[0].disabled).toBeFalse();
    component.form.status = 'open';
    expect(component.nameLocked).toBeFalse();
  });

  it('sends the name, the state and the version, and shows what changed when somebody saved meanwhile', () => {
    const component = fixture.componentInstance;
    const open = call({status: {id: 1, value: 'open', label: 'Abierta'} as never, updated_at: 'v1', name: 'LIC OCT 2026'});
    const fresh = call({status: {id: 2, value: 'closed', label: 'Cerrada'} as never, updated_at: 'v2', name: 'LIC OCT 2026'});
    service.updateCall.and.returnValue(throwError(() => new HttpErrorResponse({status: 409, error: {status: 'warning', payload: {code: 'stale', updated_by_name: 'Luisa Ramos', data: fresh}}})));
    component.openEdit(open);
    component.form.name = 'LIC OCTUBRE 2026';

    component.save();

    expect(service.updateCall).toHaveBeenCalledWith(1, {name: 'LIC OCTUBRE 2026', status: 'open', version: 'v1'});
    expect(component.conflict?.updatedBy).toBe('Luisa Ramos');
    expect(component.conflict?.changes).toEqual([{label: 'Estado', from: 'Abierta', to: 'Cerrada'}]);

    service.updateCall.and.returnValue(of({status: 'success', payload: {}}) as never);
    component.saveOver();
    expect(service.updateCall.calls.mostRecent().args).toEqual([1, {name: 'LIC OCTUBRE 2026', status: 'open', version: 'v2', force: true}]);
  });

  it('«Descartar lo mío» puts what was saved in the form', () => {
    const component = fixture.componentInstance;
    const fresh = call({updated_at: 'v2', name: 'NUEVO'});
    component.openEdit(call({status: {id: 1, value: 'open', label: 'Abierta'} as never, updated_at: 'v1'}));
    component.conflict = {updatedBy: null, changes: [], fresh};

    component.takeFresh();

    expect(component.form).toEqual({name: 'NUEVO', status: 'closed'});
    expect(component.conflict).toBeNull();
  });
});
