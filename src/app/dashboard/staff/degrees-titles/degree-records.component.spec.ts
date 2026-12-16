import {signal} from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, convertToParamMap} from '@angular/router';
import {of, throwError} from 'rxjs';
import {RealtimeService} from '../../../core/realtime/realtime.service';
import {DegreeEditLockInfo, DegreeRecord, DegreesTitlesService} from '../../../services/degrees-titles.service';
import {LoginService} from '../../../services/login.service';
import {NotificationService} from '../../../services/notification.service';
import {DegreeRecordsComponent} from './degree-records.component';

describe('DegreeRecordsComponent live and locks', () => {
  let fixture: ComponentFixture<DegreeRecordsComponent>;
  let service: jasmine.SpyObj<DegreesTitlesService>;
  let notifications: jasmine.SpyObj<NotificationService>;
  const html = () => fixture.nativeElement as HTMLElement;

  const lock = (overrides: Partial<DegreeEditLockInfo> = {}): DegreeEditLockInfo => ({
    user_id: 9, name: 'Luisa Ramos', since: null, expires_at: new Date(Date.now() + 60_000).toISOString(), tab: 'other-tab', ...overrides,
  });
  const record = (overrides: Partial<DegreeRecord> = {}): DegreeRecord => ({
    id: 7, degree_call_id: 1, academic_profile_id: 3, manual_academic_profile_id: null, student_id: null,
    full_name: 'CONDORI APAZA, ROSA MARÍA', student_code: '14R1022', document_number: '45678912', gender: 'F',
    degree_type: {id: 11, value: 'professional_title', label: 'Título profesional'}, diploma_issue_type: {id: 21, value: 'original', label: 'Original'},
    faculty_id: 31, professional_career_id: 41, degree_program_id: null, degree_denomination_id: 51,
    resolution_number: 'R-1', resolution_date: '2026-12-01', diploma_number: '', diploma_date: null,
    registry_book: '', registry_folio: '', registry_number: '', sunedu_data: {NUM_CRED: 200},
    status: {id: 1, value: 'registered', label: 'Registrado'}, call: {id: 1, name: 'LIC OCT 2026', status: {value: 'open', label: 'Abierta'}},
    institutional_identity: {personal_email: null, institutional_email: null, status: 'not_found', verified_at: null, synced_at: null, code_status: 'confirmed', legacy_reference: null},
    updated_at: 'v1', lock: null,
    ...overrides,
  } as unknown as DegreeRecord);

  const listWith = (...records: DegreeRecord[]) => of({data: records, meta: {current_page: 1, last_page: 1, per_page: 15, total: records.length}}) as never;

  beforeEach(async () => {
    service = jasmine.createSpyObj<DegreesTitlesService>('DegreesTitlesService', [
      'getRecordCatalogs', 'listRecords', 'getRecordsSummary', 'acquireEditLock', 'releaseEditLock', 'updateRecord', 'annulRecord',
    ]);
    (service as {editTab: string}).editTab = 'this-tab';
    service.getRecordCatalogs.and.returnValue(of({data: {open_calls: [{id: 1, name: 'LIC OCT 2026'}], all_calls: [{id: 1, name: 'LIC OCT 2026'}],
      degree_types: [{id: 11, value: 'professional_title', label: 'Título profesional'}], diploma_issue_types: [{id: 21, label: 'Original'}]}}) as never);
    service.listRecords.and.returnValue(listWith(record(), record({id: 8, full_name: 'QUISPE, ANA', lock: lock()})));
    service.getRecordsSummary.and.returnValue(of({status: 'success', payload: {data: null}}) as never);
    service.acquireEditLock.and.returnValue(of({status: 'success', payload: {message: 'ok', expires_in: 120}}) as never);
    service.releaseEditLock.and.returnValue(of({status: 'success', payload: {message: 'ok'}}) as never);
    notifications = jasmine.createSpyObj('NotificationService', ['notifyApiData', 'warning']);

    await TestBed.configureTestingModule({
      imports: [DegreeRecordsComponent],
      providers: [
        {provide: DegreesTitlesService, useValue: service},
        {provide: NotificationService, useValue: notifications},
        {provide: LoginService, useValue: {getUser: () => ({id: '5'})}},
        {provide: RealtimeService, useValue: {enabled: false, status: signal('off'), listen: () => () => undefined}},
        {provide: ActivatedRoute, useValue: {snapshot: {queryParamMap: convertToParamMap({})}}},
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DegreeRecordsComponent);
    fixture.detectChanges();
  });

  it('shows who edits a student and locks its pencil and «Anular»', () => {
    const component = fixture.componentInstance;

    expect([...html().querySelectorAll('[data-testid="editing-tag"] .editing-badge__text')].map(tag => tag.textContent?.trim())).toEqual(['Luisa Ramos está editando']);
    expect(html().querySelectorAll('[data-testid="locked-edit"]').length).toBe(1);
    expect(component.canModify(component.records[1])).toBeFalse();
    expect(component.recordLockTooltip(lock(), component.records[1])).toBe('Luisa Ramos está editando a esta estudiante. Podrás editarla cuando termine.');
  });

  it('takes the student lock before opening the dialog and lets it go on close', () => {
    const component = fixture.componentInstance;

    component.openEdit(component.records[0]);

    expect(service.acquireEditLock).toHaveBeenCalledWith('record', 7);
    expect(component.dialogVisible).toBeTrue();
    component.onRecordDialogHide();
    expect(service.releaseEditLock).toHaveBeenCalledWith('record', 7);
  });

  it('when only data the dialog does not show changed meanwhile (the ethnic form), saves again on the new version by itself', () => {
    const component = fixture.componentInstance;
    component.openEdit(component.records[0]);
    component.form.diploma_number = '0001245';
    const answered = record({updated_at: 'v2', sunedu_data: {NUM_CRED: 200, VAR_ETNICA: '1'}});
    service.updateRecord.and.returnValues(
      throwError(() => new HttpErrorResponse({status: 409, error: {status: 'warning', payload: {code: 'stale', data: answered}}})),
      of({status: 'success', payload: {message: 'ok', data: answered}}) as never,
    );
    spyOnProperty(component, 'formProblems', 'get').and.returnValue([]);

    component.save();

    expect(service.updateRecord).toHaveBeenCalledTimes(2);
    expect(service.updateRecord.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({version: 'v2', diploma_number: '0001245'}));
    expect(component.syncNotice).toBeNull();
  });

  it('when the account was verified meanwhile, keeps my change, shows what changed and saves on the new version next time', () => {
    const component = fixture.componentInstance;
    component.openEdit(component.records[0]);
    component.form.diploma_number = '0001245';
    const verified = record({updated_at: 'v2', institutional_identity: {...record().institutional_identity, institutional_email: '14r1022@unadqtc.edu.pe', status: 'verified'}});
    service.updateRecord.and.returnValue(throwError(() => new HttpErrorResponse({status: 409, error: {status: 'warning', payload: {code: 'stale', data: verified}}})));
    spyOnProperty(component, 'formProblems', 'get').and.returnValue([]);

    component.save();

    expect(service.updateRecord).toHaveBeenCalledTimes(1);
    expect(component.syncNotice?.title).toContain('Mientras editabas, se verificó la cuenta institucional de la estudiante');
    expect(component.syncNotice?.changes).toEqual([{key: 'institutional_email', label: 'Correo institucional', from: null, to: '14r1022@unadqtc.edu.pe'}]);
    expect(component.form.diploma_number).toBe('0001245');

    service.updateRecord.and.returnValue(of({status: 'success', payload: {message: 'ok', data: verified}}) as never);
    component.save();
    expect(service.updateRecord.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({version: 'v2', diploma_number: '0001245'}));
  });

  it('does not save over a field somebody else changed too: shows both and waits', () => {
    const component = fixture.componentInstance;
    component.openEdit(component.records[0]);
    component.form.resolution_number = 'R-MINE';
    const theirs = record({updated_at: 'v2', resolution_number: 'R-THEIRS'});
    service.updateRecord.and.returnValue(throwError(() => new HttpErrorResponse({status: 409, error: {status: 'warning', payload: {code: 'stale', data: theirs}}})));
    spyOnProperty(component, 'formProblems', 'get').and.returnValue([]);

    component.save();

    expect(service.updateRecord).toHaveBeenCalledTimes(1);
    expect(component.recordConflict?.changes).toEqual([{key: 'resolution_number', label: 'Resolución de otorgamiento', from: 'R-MINE', to: 'R-THEIRS'}]);
    expect(component.form.resolution_number).toBe('R-MINE');

    service.updateRecord.and.returnValue(of({status: 'success', payload: {message: 'ok', data: theirs}}) as never);
    component.saveMineOver();
    expect(service.updateRecord.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({version: 'v2', force: true, resolution_number: 'R-MINE'}));
  });
});
