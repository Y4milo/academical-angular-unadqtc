import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ServiceOrdersService, addDays, contractorInitials, daysBetween, deliverableOrdinal, fromIsoDate, isValidRuc, toIsoDate } from './service-orders.service';

describe('ServiceOrdersService', () => {
  let service: ServiceOrdersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ServiceOrdersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('checks the last digit of a RUC', () => {
    expect(isValidRuc('10456789124')).toBeTrue();
    expect(isValidRuc('20601234565')).toBeTrue();
    expect(isValidRuc('10412345671')).toBeFalse();
    expect(isValidRuc('1045678912')).toBeFalse();
  });

  it('cancels an order, reads its Core account and sends it to Core', () => {
    service.cancel(7, 'Se emitió con el RUC equivocado').subscribe();
    const cancel = http.expectOne(request => request.url.endsWith('/service-orders/7/cancel'));
    expect([cancel.request.method, cancel.request.body]).toEqual(['POST', { reason: 'Se emitió con el RUC equivocado' }]);
    cancel.flush({});

    service.coreAccount(7).subscribe();
    http.expectOne(request => request.url.endsWith('/service-orders/7/core-account') && request.method === 'GET').flush({});
    service.coreAccount(7, true).subscribe();
    http.expectOne(request => request.urlWithParams.endsWith('/service-orders/7/core-account?fresh=1')).flush({});

    service.sendToCore(7).subscribe();
    http.expectOne(request => request.url.endsWith('/service-orders/7/core-account/send') && request.method === 'POST').flush({});
  });

  it('turns a local date into AAAA-MM-DD without shifting the day', () => {
    expect(toIsoDate(new Date(2026, 7, 31, 23, 30))).toBe('2026-08-31');
    expect(toIsoDate(null)).toBeNull();
  });

  it('reads AAAA-MM-DD as a local date', () => {
    const date = fromIsoDate('2026-08-31')!;
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 7, 31]);
    expect(fromIsoDate(null)).toBeNull();
  });

  it('adds calendar days to the notification date like the deliverable deadlines', () => {
    const notified = new Date(2026, 6, 30);
    expect(toIsoDate(addDays(notified, 30))).toBe('2026-08-29');
    expect(toIsoDate(addDays(notified, 60))).toBe('2026-09-28');
    expect(toIsoDate(addDays(notified, 90))).toBe('2026-10-28');
    expect(daysBetween(notified, new Date(2026, 8, 28))).toBe(60);
  });

  it('asks the backend for a deliverable document as a blob', () => {
    service.download(7, 'conformity', 'pdf').subscribe();

    const request = http.expectOne(req => req.url.endsWith('/service-orders/deliverables/7/conformity/pdf'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['pdf'], { type: 'application/pdf' }));
  });

  it('uploads a signature image as multipart form data', () => {
    const file = new File(['png'], 'firma.png', { type: 'image/png' });
    service.uploadSignatureImage('signature', file).subscribe();

    const request = http.expectOne(req => req.url.endsWith('/service-orders/config/signature-images/signature'));
    expect(request.request.method).toBe('POST');
    expect((request.request.body as FormData).get('image')).toBeTruthy();
    request.flush({ status: 'success', payload: { data: {} } });
  });

  it('asks for the stored fingerprint as a blob', () => {
    service.signatureImage('fingerprint').subscribe();

    const request = http.expectOne(req => req.url.endsWith('/service-orders/config/signature-images/fingerprint'));
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['png'], { type: 'image/png' }));
  });

  it('proposes the letter acronym from the initials of the contractor', () => {
    expect(contractorInitials('Yamil Alberto Peña Loayza')).toBe('YAPL');
    expect(contractorInitials('  servicios   generales  s.a.c. ')).toBe('SGS');
    expect(contractorInitials('')).toBe('');
  });

  it('asks for the authorities of an office and refreshes the ones of a document', () => {
    service.authorities('oti').subscribe();
    http.expectOne(req => req.method === 'GET' && req.url.endsWith('/service-orders/authorities/oti')).flush({ status: 'success', payload: { data: {} } });

    service.refreshAuthorities(7, 'conformity').subscribe();
    http.expectOne(req => req.method === 'POST' && req.url.endsWith('/service-orders/deliverables/7/conformity/authorities')).flush({ status: 'success', payload: { data: {} } });
  });

  it('names the only deliverable of an order "Único" and the rest by their ordinal', () => {
    expect(deliverableOrdinal(1, 1)).toBe('Único');
    expect(deliverableOrdinal(1, 3)).toBe('Primer');
    expect(deliverableOrdinal(3, 3)).toBe('Tercer');
    expect(deliverableOrdinal(13, 13)).toBe('13.º');
  });
});
