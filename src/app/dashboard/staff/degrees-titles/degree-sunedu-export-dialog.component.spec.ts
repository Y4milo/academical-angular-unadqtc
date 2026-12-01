import {ComponentFixture, TestBed} from '@angular/core/testing';
import {Observable, of, throwError} from 'rxjs';
import {ApiData} from '../../../models/api/api-data.model';
import {DegreeSuneduExportCheck, DegreesTitlesService} from '../../../services/degrees-titles.service';
import {NotificationService} from '../../../services/notification.service';
import {DegreeSuneduExportDialogComponent, SuneduExportReviewRequest} from './degree-sunedu-export-dialog.component';

describe('DegreeSuneduExportDialogComponent', () => {
  let fixture: ComponentFixture<DegreeSuneduExportDialogComponent>;
  let service: jasmine.SpyObj<DegreesTitlesService>;
  let notifications: jasmine.SpyObj<NotificationService>;

  const check = (overrides: Partial<DegreeSuneduExportCheck> = {}): DegreeSuneduExportCheck => ({
    call: {id: 9, name: 'BACH JULIO ARTE 2026', resolution_number: 'R-112-2026', resolution_date: '2026-08-15', status: {value: 'closed', label: 'Cerrada'}},
    totals: {records: 40, ready: 39, incomplete: 1},
    incomplete: [{record_id: 3, full_name: 'QUISPE HUAMAN, Rosa', document_number: '41936149', missing: ['número de diploma']}],
    exports: [{id: 1, file_name: 'a.xlsx', record_count: 38, generated_at: '2026-11-28T16:42:10Z', generated_by: '46578878', file_available: true}],
    can_export: false,
    blocked_reasons: ['Complete los datos de 1 registro.'],
    excel_available: true,
    ...overrides,
  });
  const ok = (data: DegreeSuneduExportCheck): Observable<ApiData<DegreeSuneduExportCheck>> => of({payload: {data}} as unknown as ApiData<DegreeSuneduExportCheck>);
  const page = () => document.body.textContent ?? '';

  async function open(response: Observable<ApiData<DegreeSuneduExportCheck>>) {
    service = jasmine.createSpyObj<DegreesTitlesService>('DegreesTitlesService', ['getSuneduExportCheck', 'generateSuneduExport', 'downloadSuneduExport']);
    service.getSuneduExportCheck.and.returnValue(response);
    notifications = jasmine.createSpyObj<NotificationService>('NotificationService', ['notifyApiData', 'error']);
    await TestBed.configureTestingModule({
      imports: [DegreeSuneduExportDialogComponent],
      providers: [{provide: DegreesTitlesService, useValue: service}, {provide: NotificationService, useValue: notifications}],
    }).compileComponents();
    fixture = TestBed.createComponent(DegreeSuneduExportDialogComponent);
    fixture.componentRef.setInput('callId', 9);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => fixture?.destroy());

  it('shows who misses data and the earlier exports, and keeps the download off while data is missing', async () => {
    await open(ok(check()));

    expect(service.getSuneduExportCheck).toHaveBeenCalledWith(9);
    expect(page()).toContain('BACH JULIO ARTE 2026');
    expect(page()).toContain('QUISPE HUAMAN, Rosa');
    expect(page()).toContain('Falta: número de diploma');
    expect(page()).toContain('Exportaciones anteriores');
    expect(page()).toContain('38 filas');
    expect(page()).not.toContain('siguiente entrega');
    const download = [...document.body.querySelectorAll('button')].find(button => button.textContent?.includes('Excel SUNEDU'));
    expect(download?.disabled).toBeTrue();
  });

  it('says which other step blocks the export besides missing data', async () => {
    await open(ok(check({
      incomplete: [], totals: {records: 5, ready: 5, incomplete: 0},
      blocked_reasons: ['Cierre la convocatoria para exportar.'], exports: [],
    })));

    expect(page()).toContain('Cierre la convocatoria para exportar.');
    expect(page()).not.toContain('Exportaciones anteriores');
  });

  it('asks the parent to open the record when the person chooses Completar', async () => {
    await open(ok(check()));
    const requests: SuneduExportReviewRequest[] = [];
    fixture.componentInstance.review.subscribe(request => requests.push(request));

    const complete = [...document.body.querySelectorAll('button')].find(button => button.textContent?.includes('Completar'));
    complete?.click();

    expect(requests).toEqual([{callId: 9, search: '41936149'}]);
  });

  it('generates the Excel, refreshes the history, tells the parent and downloads the new file', async () => {
    const ready = check({incomplete: [], totals: {records: 40, ready: 40, incomplete: 0}, can_export: true, blocked_reasons: []});
    await open(ok(ready));
    const after = check({
      incomplete: [], totals: {records: 40, ready: 40, incomplete: 0}, can_export: true, blocked_reasons: [], generated_export_id: 2,
      exports: [
        {id: 2, file_name: 'SUNEDU_R-112-2026_20261201_120000.xlsx', record_count: 40, generated_at: '2026-12-01T12:00:00Z', generated_by: '46578878', file_available: true},
        ...ready.exports,
      ],
    });
    service.generateSuneduExport.and.returnValue(ok(after));
    service.downloadSuneduExport.and.returnValue(of(new Blob(['x'])));
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    spyOn(URL, 'revokeObjectURL');
    let exported = 0;
    fixture.componentInstance.exported.subscribe(() => exported++);

    const generate = [...document.body.querySelectorAll('button')].find(button => button.textContent?.includes('Generar nuevo Excel SUNEDU'));
    expect(generate?.disabled).toBeFalse();
    generate?.click();
    fixture.detectChanges();

    expect(service.generateSuneduExport).toHaveBeenCalledWith(9);
    expect(exported).toBe(1);
    expect(notifications.notifyApiData).toHaveBeenCalled();
    expect(service.downloadSuneduExport).toHaveBeenCalledWith(9, 2);
    expect(fixture.componentInstance.check()?.exports.length).toBe(2);
  });

  it('downloads an earlier export from the history and asks to generate again when the file is gone', async () => {
    await open(ok(check({incomplete: [], totals: {records: 40, ready: 40, incomplete: 0}, can_export: true, blocked_reasons: []})));
    service.downloadSuneduExport.and.returnValue(throwError(() => new Error('gone')));

    fixture.componentInstance.download(1);

    expect(service.downloadSuneduExport).toHaveBeenCalledWith(9, 1);
    expect(notifications.error).toHaveBeenCalled();
    expect(service.getSuneduExportCheck).toHaveBeenCalledTimes(2);
  });

  it('offers to retry when the check fails', async () => {
    await open(throwError(() => new Error('down')));

    expect(page()).toContain('No se pudo revisar la convocatoria');
    expect(fixture.componentInstance.error()).toBeTrue();
  });
});
