import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { ConfirmationService } from 'primeng/api';
import { DirectivesService, OpenSigningSession, SigningSession } from '../../../../services/directives.service';
import { FirmaPeruSignerService, SignerHandlers } from '../../../../services/firma-peru-signer.service';
import { detail, ok } from '../testing/directive-fixtures';
import { DirectiveSignComponent } from './directive-sign.component';
import { PdfLoaderService } from '../../../../core/components/pdf-viewer/pdf-loader.service';
import { realtimeOff } from '../../../../core/realtime/realtime-off';

describe('DirectiveSignComponent', () => {
  let fixture: ComponentFixture<DirectiveSignComponent>;
  let service: jasmine.SpyObj<DirectivesService>;
  let signer: jasmine.SpyObj<FirmaPeruSignerService>;
  let router: Router;
  let handlers: SignerHandlers;

  const html = () => fixture.nativeElement as HTMLElement;
  const text = (testId: string) => html().querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? '';
  const turn = () =>
    detail({
      status: 'in_signature', status_label: 'En firma', can_edit: false, can_sign: true, active_office: 'Asesoría Jurídica',
      progress: [
        { key: 'origin', label: 'Oficina de Administración', person: 'Ana Torres', title: 'Jefa', state: 'signed' },
        { key: 'quality', label: 'Gestión de la Calidad', person: null, title: null, state: 'skipped' },
        { key: 'legal', label: 'Asesoría Jurídica', person: 'Carlos Paucar', title: 'Jefe', state: 'active' },
        { key: 'presidency', label: 'Presidencia', person: 'Rosa Quispe', title: 'Presidenta', state: 'waiting' },
      ],
    });
  const session: SigningSession = {
    session_id: 'ses_1', expires_at: new Date(Date.now() + 600_000).toISOString(), stamp_reason: 'Visto bueno · Asesoría Jurídica', office: 'Asesoría Jurídica', document: 'directiva.pdf',
    firmaperu: { script_url: 'https://firmador.test/script.js', port: 48596, param: 'cGFyYW0=' },
  };

  async function create() {
    fixture = TestBed.createComponent(DirectiveSignComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
  }

  async function sign() {
    (html().querySelector('[data-testid="sign-button"] button') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    (html().querySelector('[data-testid="sign-confirm"] button') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<DirectivesService>('DirectivesService', ['detail', 'file', 'openSigningSession', 'reportSigningEvent', 'reportSigningEventOnExit', 'cancelOpenSigningSession', 'reject', 'signatureSheet']);
    signer = jasmine.createSpyObj<FirmaPeruSignerService>('FirmaPeruSignerService', ['environment', 'load', 'start']);
    service.detail.and.returnValue(of(ok(turn())));
    service.file.and.returnValue(of(new Blob(['%PDF'])));
    service.openSigningSession.and.returnValue(of(ok(session)));
    service.signatureSheet.and.returnValue(throwError(() => ({ status: 404 })));
    service.reportSigningEvent.and.returnValue(of(ok({})));
    signer.environment.and.returnValue({ browser: 'Microsoft Edge', recommended: true, windows: true });
    signer.load.and.resolveTo();
    signer.start.and.callFake((_port, _param, given) => {
      handlers = given;
    });
    spyOn(URL, 'createObjectURL').and.returnValue('blob:pdf');
    await TestBed.configureTestingModule({
      imports: [DirectiveSignComponent],
      providers: [realtimeOff, { provide: PdfLoaderService, useValue: { open: () => new Promise(() => undefined) } },
        provideRouter([]), { provide: DirectivesService, useValue: service },
        { provide: FirmaPeruSignerService, useValue: signer },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } } },
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
  });

  afterEach(() => jasmine.clock().uninstall());

  it('shows the shape of the screen while it loads', async () => {
    service.detail.and.returnValue(new Subject());
    await create();

    expect(html().querySelector('[data-testid="sign-skeleton"]')).not.toBeNull();
  });

  it('says whose turn it is, shows the directive and who signed before', async () => {
    await create();

    expect(text('turn')).toContain('paso 2 de 3');
    expect(text('turn')).toContain('Asesoría Jurídica');
    expect(service.file).toHaveBeenCalledWith(7, 'directive');
    expect(html().querySelector('[data-testid="preview"]')).not.toBeNull();
    expect(text('before-step')).toContain('Ana Torres');
  });

  describe('rejecting', () => {
    const REASON = 'El artículo 5 contradice la Directiva 003-2025.';
    const rejectable = () => detail({ ...turn(), can_reject: true });

    it('offers to reject only to who has the turn and can reject', async () => {
      await create();
      expect(html().querySelector('[data-testid="reject-button"]')).toBeNull();

      service.detail.and.returnValue(of(ok(rejectable())));
      fixture.componentInstance.load();
      fixture.detectChanges();
      expect(html().querySelector('[data-testid="reject-button"]')).not.toBeNull();
    });

    it('needs a reason of at least 10 characters and the acknowledgment before it can be confirmed', async () => {
      service.detail.and.returnValue(of(ok(rejectable())));
      await create();
      const component = fixture.componentInstance;
      component.openReject();
      fixture.detectChanges();

      expect(component.canReject()).toBeFalse();
      component.rejectReason.set('corto');
      component.rejectAck.set(true);
      expect(component.reasonTooShort()).toBeTrue();
      expect(component.canReject()).toBeFalse();
      component.rejectReason.set(REASON);
      expect(component.reasonTooShort()).toBeFalse();
      expect(component.canReject()).toBeTrue();
      component.rejectAck.set(false);
      expect(component.canReject()).toBeFalse();
    });

    it('sends the reason, closes the dialog and says the directive went back', async () => {
      service.detail.and.returnValue(of(ok(rejectable())));
      service.reject.and.returnValue(of(ok(detail({ status: 'returned', status_label: 'Devuelta' }))));
      await create();
      const component = fixture.componentInstance;
      component.openReject();
      component.rejectReason.set(`  ${REASON}  `);
      component.rejectAck.set(true);

      component.reject();
      fixture.detectChanges();

      expect(service.reject).toHaveBeenCalledOnceWith(7, REASON);
      expect(component.rejectOpen()).toBeFalse();
      expect(text('rejected-done')).toContain('Volvió a la oficina de origen');
      expect(html().querySelector('[data-testid="sign-button"]')).toBeNull();
    });

    it('keeps the dialog and shows what the server said when it cannot reject', async () => {
      service.detail.and.returnValue(of(ok(rejectable())));
      service.reject.and.returnValue(throwError(() => ({ status: 409, error: { payload: { message: 'En el firmador esta directiva ya no está esperando tu firma.' } } })));
      await create();
      const component = fixture.componentInstance;
      component.openReject();
      component.rejectReason.set(REASON);
      component.rejectAck.set(true);

      component.reject();

      expect(component.rejectOpen()).toBeTrue();
      expect(component.rejectError()).toContain('ya no está esperando tu firma');
      expect(component.rejectSending()).toBeFalse();
      expect(component.rejectedDone()).toBeFalse();
    });

    it('does not open the dialog while a signature is in progress', async () => {
      service.detail.and.returnValue(of(ok(rejectable())));
      await create();
      fixture.componentInstance.phase.set('waiting');

      fixture.componentInstance.openReject();

      expect(fixture.componentInstance.rejectOpen()).toBeFalse();
    });
  });

  it('shows the other document when asked', async () => {
    await create();
    fixture.componentInstance.preview('resolution');

    expect(service.file).toHaveBeenCalledWith(7, 'resolution');
  });

  it('does not offer to sign when it is not the turn of the person', async () => {
    service.detail.and.returnValue(of(ok(detail({ status: 'in_signature', can_sign: false, active_office: 'Presidencia' }))));
    await create();

    expect(text('not-your-turn')).toContain('ahora le toca a Presidencia');
    expect(html().querySelector('[data-testid="sign-button"]')).toBeNull();
  });

  it('warns when the browser is not the recommended one', async () => {
    signer.environment.and.returnValue({ browser: 'Firefox', recommended: false, windows: true });
    fixture = TestBed.createComponent(DirectiveSignComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();

    expect(text('environment-warning')).toContain('Firefox');
  });

  it('opens the session, starts the local signer with what the server gave and shows the reason of the signature', async () => {
    await create();
    await sign();

    expect(service.openSigningSession).toHaveBeenCalledWith(7);
    expect(signer.load).toHaveBeenCalledWith('https://firmador.test/script.js');
    expect(signer.start).toHaveBeenCalledWith(48596, 'cGFyYW0=', jasmine.any(Object));
    expect(text('stamp-reason')).toContain('Visto bueno · Asesoría Jurídica');
    expect(text('status-waiting')).toContain('Elige tu certificado');

    handlers.init?.();
    expect(service.reportSigningEvent).toHaveBeenCalledWith(7, 'ses_1', 1, 'started', undefined);
  });

  it('reports a cancellation to the signer and lets the person try again', async () => {
    await create();
    await sign();

    handlers.cancel();
    fixture.detectChanges();

    expect(service.reportSigningEvent).toHaveBeenCalledWith(7, 'ses_1', 1, 'cancelled', 'La persona cerró la firma');
    expect(text('sign-notice')).toContain('Cerraste la firma sin terminar');
    expect(html().querySelector('[data-testid="sign-button"]')).not.toBeNull();
  });

  describe('certificate of who signs', () => {
    const refusedEvent = (reason: string) => ({ type: 'signature_invalid', version: 1, at: '2026-11-11T15:22:40Z', by: null, data: { reason } });

    it('says which certificate to use, with the DNI of the person, before signing', async () => {
      service.detail.and.returnValue(of(ok(detail({ ...turn(), my_step: { label: 'Asesoría Jurídica', person: 'Carlos Paucar', title: 'Jefe', condition: 'titular', position: 3, role: 'visto_bueno', role_label: null, document_number: '45678901' } }))));
      await create();

      expect(text('holder-note')).toContain('Firma con tu certificado');
      expect(text('holder-note')).toContain('DNI 45678901');
    });

    it('does not invent a DNI when Core did not give it', async () => {
      await create();

      expect(text('holder-note')).not.toContain('DNI');
    });

    it('tells the person the signature was not registered when the signer refused another holder, instead of saying she closed it', async () => {
      await create();
      await sign();
      jasmine.clock().install();
      service.detail.and.returnValue(of(ok(detail({ ...turn(), events: [refusedEvent('holder_mismatch')] }))));

      handlers.cancel();
      jasmine.clock().tick(1600);
      fixture.detectChanges();

      expect(text('sign-refused')).toContain('Tu firma no se registró');
      expect(text('sign-refused')).toContain('no pertenece a');
      expect(html().querySelector('[data-testid="sign-notice"]')).toBeNull();
      expect(html().querySelector('[data-testid="sign-button"]')).not.toBeNull();
    });

    it('keeps the "closed without finishing" notice when no refusal shows up', async () => {
      await create();
      await sign();
      jasmine.clock().install();

      handlers.cancel();
      jasmine.clock().tick(10000);
      fixture.detectChanges();

      expect(text('sign-notice')).toContain('Cerraste la firma sin terminar');
      expect(html().querySelector('[data-testid="sign-refused"]')).toBeNull();
    });
  });

  describe('a signing session already open elsewhere', () => {
    const open = (overrides: Partial<OpenSigningSession> = {}): OpenSigningSession => ({
      session_id: 'ses_0', directive_id: 7, document: 'directiva.pdf', office: 'Asesoría Jurídica',
      expires_at: new Date(Date.now() + 552_000).toISOString(), opened_at: new Date(Date.now() - 60_000).toISOString(), ...overrides,
    });
    const busy = (session: OpenSigningSession) => throwError(() => ({ status: 409, error: { payload: { message: 'Ya tienes una firma abierta', data: { open_session: session } } } }));

    it('says it is for this same document, how long it has left, and offers to cancel it', async () => {
      service.openSigningSession.and.returnValue(busy(open()));
      await create();
      await sign();

      expect(text('open-elsewhere')).toContain('Ya tienes una firma abierta');
      expect(text('open-elsewhere')).toContain('para este mismo documento');
      expect(text('open-elsewhere-left')).toMatch(/^0[89]:\d\d$/);
      expect(html().querySelector('[data-testid="cancel-previous"]')).not.toBeNull();
      expect(html().querySelector('[data-testid="sign-button"]')).toBeNull();
      expect(html().querySelector('[data-testid="sign-error"]')).toBeNull();
      expect(signer.start).not.toHaveBeenCalled();
    });

    it('names the other document when it is another one', async () => {
      service.openSigningSession.and.returnValue(busy(open({ directive_id: 99, document: 'otra-directiva.pdf' })));
      await create();
      await sign();

      expect(text('open-elsewhere')).toContain('de «otra-directiva.pdf»');
    });

    it('cancels the previous one and goes on to sign here', async () => {
      service.openSigningSession.and.returnValue(busy(open()));
      service.cancelOpenSigningSession.and.returnValue(of(ok({})));
      await create();
      await sign();
      service.openSigningSession.and.returnValue(of(ok(session)));

      (html().querySelector('[data-testid="cancel-previous"] button') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(service.cancelOpenSigningSession).toHaveBeenCalled();
      expect(text('previous-cancelled')).toContain('Se canceló la firma anterior');
      expect(html().querySelector('[data-testid="open-elsewhere"]')).toBeNull();
      expect(fixture.componentInstance.confirmOpen()).toBeTrue();
    });

    it('explains why it could not be cancelled when the signed file already arrived', async () => {
      service.openSigningSession.and.returnValue(busy(open()));
      service.cancelOpenSigningSession.and.returnValue(throwError(() => ({ status: 409, error: { payload: { message: 'Tu firma anterior ya llegó al firmador y se está revisando.' } } })));
      await create();
      await sign();

      (html().querySelector('[data-testid="cancel-previous"] button') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(text('sign-error')).toContain('se está revisando');
      expect(html().querySelector('[data-testid="open-elsewhere"]')).not.toBeNull();
    });
  });

  describe('leaving with a signature in progress', () => {
    it('asks before leaving for another screen and only leaves when the person accepts', async () => {
      await create();
      await sign();
      const confirmation = fixture.debugElement.injector.get(ConfirmationService);
      let answer: 'accept' | 'reject' = 'reject';
      spyOn(confirmation, 'confirm').and.callFake(options => {
        if (answer === 'accept') options.accept?.();
        else options.reject?.();
        return confirmation;
      });

      expect(await fixture.componentInstance.canLeave()).toBeFalse();
      answer = 'accept';
      expect(await fixture.componentInstance.canLeave()).toBeTrue();
      expect(confirmation.confirm).toHaveBeenCalledWith(jasmine.objectContaining({ key: 'leave', header: 'Tienes una firma en curso' }));
    });

    it('leaves without asking when nothing is being signed', async () => {
      await create();

      expect(fixture.componentInstance.canLeave()).toBeTrue();
    });

    it('asks the browser to warn on closing the tab while Firma Perú is open, and not otherwise', async () => {
      await create();
      const idle = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
      fixture.componentInstance.warnBeforeUnload(idle);
      expect(idle.defaultPrevented).toBeFalse();

      await sign();
      const signing = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
      fixture.componentInstance.warnBeforeUnload(signing);
      expect(signing.defaultPrevented).toBeTrue();
    });

    it('tells the signer it was cancelled when the tab closes, so it does not end as abandoned, and only once', async () => {
      await create();
      await sign();
      handlers.init?.();

      window.dispatchEvent(new Event('pagehide'));
      fixture.destroy();

      expect(service.reportSigningEventOnExit).toHaveBeenCalledOnceWith(7, 'ses_1', 2, 'cancelled', 'La persona cerró o recargó la pestaña');
      expect(service.reportSigningEvent).not.toHaveBeenCalledWith(7, 'ses_1', jasmine.any(Number), 'cancelled', jasmine.anything());
    });
  });

  it('explains when the session cannot be opened and does not start the local signer', async () => {
    service.openSigningSession.and.returnValue(throwError(() => ({ error: { payload: { message: 'Ya tienes una sesión de firma abierta.' } } })));
    await create();
    await sign();

    expect(text('sign-error')).toContain('Ya tienes una sesión de firma abierta.');
    expect(signer.start).not.toHaveBeenCalled();
  });

  it('reports an error when the local signer cannot be loaded', async () => {
    signer.load.and.rejectWith(new Error('sin red'));
    await create();
    await sign();

    expect(service.reportSigningEvent).toHaveBeenCalledWith(7, 'ses_1', 1, 'error', 'No se pudo iniciar el firmador local');
    expect(text('sign-error')).toContain('No se pudo iniciar el firmador de Firma Perú');
  });

  it('reports the timeout to the signer when the session runs out before the person finishes', async () => {
    jasmine.clock().install();
    service.openSigningSession.and.returnValue(of(ok({ ...session, expires_at: new Date(Date.now() + 1000).toISOString() })));
    await create();
    await sign();

    jasmine.clock().tick(1500);
    fixture.detectChanges();

    expect(service.reportSigningEvent).toHaveBeenCalledWith(7, 'ses_1', 1, 'timeout', undefined);
    expect(text('sign-error')).toContain('Se acabó el tiempo');
  });

  it('after the signature it waits for the signer to confirm and then says it was registered', async () => {
    await create();
    await sign();
    jasmine.clock().install();
    service.detail.and.returnValue(of(ok(detail({ status: 'in_signature', can_sign: false, active_office: 'Presidencia' }))));

    handlers.ok();
    fixture.detectChanges();
    expect(service.reportSigningEvent).toHaveBeenCalledWith(7, 'ses_1', 1, 'ok_reported', undefined);
    expect(text('status-confirming')).toContain('Confirmando');

    jasmine.clock().tick(3000);
    fixture.detectChanges();

    expect(text('signed-ok')).toContain('Tu firma quedó registrada');
    const navigate = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    (html().querySelector('[data-testid="go-detail"] button') as HTMLButtonElement).click();
    expect(navigate).toHaveBeenCalledWith('documentos-de-gestion/7');
  });

  it('says the confirmation may take a while when the signer has not answered after several tries', async () => {
    await create();
    await sign();
    jasmine.clock().install();

    handlers.ok();
    for (let i = 0; i < 10; i++) {
      jasmine.clock().tick(3000);
    }
    fixture.detectChanges();

    expect(text('signed-pending')).toContain('puede tardar unos segundos');
  });

  it('says so when the directive is not found or not of the person', async () => {
    service.detail.and.returnValue(throwError(() => ({ status: 404 })));
    await create();

    expect(text('load-error')).toContain('No encontramos ese documento');
  });
  it('has the tracking button in its header, like the other screens of the module', async () => {
    await create();

    expect(html().querySelector('[data-testid="tracking-button"]')).not.toBeNull();
  });

  describe('redesigned screen', () => {
    it('has breadcrumbs back to the list and to the document instead of a Volver button', async () => {
      await create();

      expect(text('breadcrumb')).toContain('Documentos de gestión');
      expect(text('breadcrumb')).toContain('Firmar');
      expect(html().querySelector('p-button[label="Volver"]')).toBeNull();
    });

    it('lists what has to be ready before signing: the turn, a compatible browser and Firma Perú', async () => {
      await create();

      expect(text('check-turn')).toContain('Es tu turno');
      expect(text('check-turn')).toContain('Paso 2 de 3');
      expect(html().querySelector('[data-testid="check-browser"]')!.getAttribute('data-state')).toBe('ok');
      expect(text('check-browser')).toContain('Microsoft Edge en Windows');
      expect(html().querySelector('[data-testid="check-signer"]')!.getAttribute('data-state')).toBe('wait');
      expect(text('check-signer')).toContain('Ábrelo antes de firmar');
    });

    it('marks the browser item as a warning and the signer item as in progress while it waits', async () => {
      signer.environment.and.returnValue({ browser: 'Firefox', recommended: false, windows: true });
      await create();
      expect(html().querySelector('[data-testid="check-browser"]')!.getAttribute('data-state')).toBe('warn');

      await sign();
      expect(html().querySelector('[data-testid="check-signer"]')!.getAttribute('data-state')).toBe('now');
    });

    describe('when the Firmador signs in a test mode', () => {
      beforeEach(() => signer.environment.and.returnValue({ browser: 'Google Chrome', recommended: false, windows: true }));

      it('with the simulated signature any browser is fine, the window is the simulated one and there is no certificate note', async () => {
        service.detail.and.returnValue(of(ok({ ...turn(), signing_mode: 'simulated' as const })));
        await create();

        expect(text('test-mode-note')).toContain('Firma de prueba');
        expect(html().querySelector('[data-testid="check-browser"]')!.getAttribute('data-state')).toBe('ok');
        expect(text('check-browser')).toContain('cualquier navegador');
        expect(html().querySelector('[data-testid="environment-warning"]')).toBeNull();
        expect(text('check-signer')).toContain('Ventana de firma simulada');
        expect(text('check-signer')).toContain('No necesitas Firma Perú');
        expect(html().querySelector('[data-testid="holder-note"]')).toBeNull();
      });

      it('when the person chooses in the window, the browser is fine but Edge and the certificate are still named for Firma Perú', async () => {
        service.detail.and.returnValue(of(ok({ ...turn(), signing_mode: 'choose' as const })));
        await create();

        expect(text('test-mode-note')).toContain('Modo de prueba');
        expect(html().querySelector('[data-testid="check-browser"]')!.getAttribute('data-state')).toBe('ok');
        expect(text('check-browser')).toContain('Si eliges Firma Perú, usa Microsoft Edge en Windows');
        expect(text('check-signer')).toContain('Firma Perú abierto, si lo eliges');
        expect(text('holder-note')).toContain('Si eliges Firma Perú, firma con tu certificado');
      });

      it('without the data it is the real signature, with its warning, as before', async () => {
        await create();

        expect(html().querySelector('[data-testid="test-mode-note"]')).toBeNull();
        expect(html().querySelector('[data-testid="check-browser"]')!.getAttribute('data-state')).toBe('warn');
        expect(text('environment-warning')).toContain('Google Chrome');
        expect(text('holder-note')).toContain('Firma con tu certificado');
      });
    });

    it('says the person is the first of the route when nobody signed before', async () => {
      service.detail.and.returnValue(of(ok(detail({
        status: 'in_signature', status_label: 'En firma', can_edit: false, can_sign: true, active_office: 'Oficina de Administración',
        progress: [{ key: 'origin', label: 'Oficina de Administración', person: 'Ana Torres', title: 'Jefa', state: 'active' }],
      }))));
      await create();

      expect(text('before-empty')).toContain('primera persona de la ruta');
      expect(html().querySelector('[data-testid="before-step"]')).toBeNull();
    });

    it('offers to see the tracking or go back to the list once the signature is registered', async () => {
      await create();
      await sign();
      service.detail.and.returnValue(of(ok(detail({ ...turn(), can_sign: false }))));
      jasmine.clock().install();
      handlers.ok?.();
      jasmine.clock().tick(3100);
      fixture.detectChanges();
      jasmine.clock().uninstall();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(html().querySelector('[data-testid="go-detail"]')).not.toBeNull();
      expect(html().querySelector('[data-testid="go-list"]')).not.toBeNull();
    });
  });

  describe('role of who signs', () => {
    const asRole = (role: 'author' | 'visto_bueno' | 'aprobacion') => {
      service.detail.and.returnValue(of(ok(detail({ ...turn(), my_step: { label: 'Asesoría Jurídica', person: 'Carlos Paucar', title: 'Jefe de Asesoría Jurídica', condition: 'titular', position: 3, role, role_label: null } }))));
    };

    it('shows who signs as, with the cargo and the role, and names the button after the role', async () => {
      asRole('visto_bueno');
      await create();

      expect(text('signs-as')).toContain('Carlos Paucar');
      expect(text('signs-as')).toContain('Jefe de Asesoría Jurídica');
      expect(text('role-tag')).toBe('Visto bueno');
      expect(html().querySelector('[data-testid="sign-button"]')?.textContent).toContain('Dar visto bueno');
    });

    it('the author signs as author and the approver approves', async () => {
      asRole('author');
      await create();
      expect(html().querySelector('[data-testid="sign-button"]')?.textContent).toContain('Firmar como autor');

      asRole('aprobacion');
      await create();
      expect(html().querySelector('[data-testid="sign-button"]')?.textContent).toContain('Aprobar');
    });
  });

  describe('confirm dialog with the referential sheet', () => {
    const sheetData = {
      referential: true, test: true, page_mm: { width: 210, height: 297 }, document: { id: 'doc_a', name: 'Directiva de ejemplo' },
      verification: { site: 'https://firmador.test', url: 'https://firmador.test/K7F9M', code: 'K7F9M' },
      legal_text: 'Texto legal del firmador. Clave: K7F9M', institution: 'Institución de ejemplo', title: 'Hoja de firmas',
      template_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595.28 841.89"><g fill="#d21317"><path d="M0,0h10v10z"/></g></svg>',
      layout: { first_row_top_mm: 54, row_pitch_mm: 23, rows_per_sheet: 8, stamp_width_mm: 62, stamp_height_mm: 22 },
      sheets: [{ number: 1, rows: [
        { ordinal: 1, signer_id: 'sg_1', office: 'Administración', role: 'Autor del documento', status: 'signed', holder_name: 'Ana Torres', title: 'Jefa', reason: 'Soy el autor del documento', signed_at: '2026-11-12T10:00:00Z' },
        { ordinal: 2, signer_id: 'sg_2', office: 'Asesoría Jurídica', role: 'Visto bueno', status: 'pending', holder_name: null, title: null, reason: null, signed_at: null },
      ] }],
    };

    const openDialog = async () => {
      (html().querySelector('[data-testid="sign-button"] button') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    it('shows the drawn sheet as a referential view and opens Firma Perú only after confirming', async () => {
      service.signatureSheet.and.returnValue(of(ok({ sheet: sheetData, mine: 'sg_2' })));
      await create();

      await openDialog();

      expect(service.signatureSheet).toHaveBeenCalledWith(7);
      expect(service.openSigningSession).not.toHaveBeenCalled();
      expect(text('confirm-referential')).toContain('Vista referencial');
      expect(text('confirm-note')).toContain('vista referencial');
      expect(html().querySelector('[data-testid="sheet-row-mine"]')?.textContent).toContain('Tu firma aparecerá aquí');
      expect(html().querySelectorAll('[data-testid="sheet-row"]').length).toBe(1);
      expect(html().querySelector('app-signature-sheet-view')?.textContent).toContain('ANA TORRES');
      expect(html().querySelector('app-signature-sheet-view')?.textContent).toContain('K7F9M');

      (html().querySelector('[data-testid="sign-confirm"] button') as HTMLButtonElement).click();
      await fixture.whenStable();

      expect(service.openSigningSession).toHaveBeenCalledWith(7);
    });

    it('cancelling the dialog does not open a session', async () => {
      service.signatureSheet.and.returnValue(of(ok({ sheet: sheetData, mine: 'sg_2' })));
      await create();
      await openDialog();

      fixture.componentInstance.closeConfirm();
      await fixture.whenStable();

      expect(service.openSigningSession).not.toHaveBeenCalled();
      expect(fixture.componentInstance.confirmOpen()).toBeFalse();
    });

    it('still lets the person sign when the sheet cannot be drawn, and says so', async () => {
      await create();

      await openDialog();

      expect(text('confirm-no-sheet')).toContain('Puedes firmar igual');
      expect(html().querySelector('[data-testid="sign-confirm"]')).not.toBeNull();
    });
  });
});
