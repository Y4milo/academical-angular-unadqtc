import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { FirmaPeruSignerService, SignerHandlers } from '../../../services/firma-peru-signer.service';
import { ResearchInscription, ResearchProjectsService, ResearchStudent } from '../../../services/research-projects.service';
import { ResearchProjectFormComponent } from './research-project-form.component';
import { ResearchProjectSigningComponent } from './research-project-signing.component';
import { ResearchProjectsBookComponent } from './research-projects-book.component';

const answer = <T>(data: T) => of({ status: 'success', payload: { data } } as never);
const refusal = (message: string, status: number) => throwError(() => ({ status, error: { status: 'warning', payload: { message } } }));

const student: ResearchStudent = {
  code: '2019001', document_number: '70000001', name: 'Brizayda Huaman Rodriguez', gender: 'F', faculty: 'Facultad de Arte', career: 'Conservación', career_code: 'CP-CROA',
  specialization: null, campus: 'Cusco', active: true, headship: 'arte', professional_title: 'Licenciada en Conservación y Restauración de Obras de Arte',
};
const teacher = (document: string, name: string) => ({ document_number: document, name, prefix: 'Mgt.' });

function inscription(more: Partial<ResearchInscription> = {}): ResearchInscription {
  return {
    id: 7, status: 'in_signature', expediente: { year: 2026, number: 6350, date: '2026-11-04' }, headship: 'arte', headship_label: 'Jefatura de Arte', student,
    professional_title: student.professional_title, project_title: 'Proyecto de prueba', project_file: 'PROYECTO.pdf', project_pages: 60,
    report: { ...teacher('23840001', 'Marco Luque'), number: '31', acronym: null }, advisers: [teacher('23840002', 'Rosa León'), teacher('23840003', 'Ana Maristany')],
    missing: [], return_reason: null, document: null, numeral: null, folio: null, signed_by: null, signing_prepared: false, sent_at: null, signed_at: null, updated_at: null, ...more,
  };
}

const heads = [{ headship: 'arte', label: 'Jefatura de Arte', head: { person_id: 77, name: 'Maria Bravo', title: 'Jefa de la Facultad de Arte', condition: 'titular' }, core_unavailable: false }];
const lookup = { expediente: { year: 2026, number: 6350, date: '2026-11-04', subject: 'Solicita inscripción', document_type: 'Solicitud', applicant: { name: 'HUAMAN', document_number: '70000001' }, files: [], project_file: { name: 'PROYECTO.pdf', pages: 60 } }, students: [student], students_searched_by: 'document', core_unavailable: false, inscription: null };

describe('Research project inscriptions', () => {
  const text = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.textContent ?? '';

  describe('book', () => {
    function create(list = answer([inscription({ id: 1, status: 'signed', numeral: 395, folio: 402, document: { number: 391, year: 2026, code: 'UNADQTC/VPA-JFA' } }), inscription({ id: 2, status: 'returned' }), inscription({ id: 3, status: 'pending_attachment' })])) {
      TestBed.configureTestingModule({ imports: [ResearchProjectsBookComponent], providers: [provideRouter([]), { provide: ResearchProjectsService, useValue: { list: () => list } }] });
      const fixture = TestBed.createComponent(ResearchProjectsBookComponent);
      fixture.autoDetectChanges();

      return fixture;
    }

    it('lists every inscription with its state and says what needs the office', async () => {
      const fixture = create();
      await fixture.whenStable();

      expect(text(fixture)).toContain('391-2026');
      expect(text(fixture)).toContain('Firmada');
      expect(text(fixture)).toContain('La jefatura devolvió 1 inscripción');
      expect(text(fixture)).toContain('1 inscripción firmada todavía no está');
      fixture.componentInstance.status.set('returned');
      expect(fixture.componentInstance.filtered().map(row => row.id)).toEqual([2]);
    });

    it('invites to start when the book is empty and says so when it cannot load', async () => {
      const empty = create(answer([]));
      await empty.whenStable();
      expect(text(empty)).toContain('Todavía no hay inscripciones');

      TestBed.resetTestingModule();
      const failed = create(throwError(() => new Error('down')) as never);
      await failed.whenStable();
      expect(text(failed)).toContain('No se pudieron cargar las inscripciones');
    });
  });

  describe('form', () => {
    function create(service: Partial<Record<keyof ResearchProjectsService, unknown>>, id: string | null = null) {
      TestBed.configureTestingModule({
        imports: [ResearchProjectFormComponent],
        providers: [
          provideRouter([]),
          { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } },
          { provide: ResearchProjectsService, useValue: { heads: () => answer(heads), preview: () => of(new Blob()), pdf: () => of(new Blob()), ...service } },
        ],
      });
      const fixture = TestBed.createComponent(ResearchProjectFormComponent);
      fixture.autoDetectChanges();

      return fixture;
    }

    it('fills the student and the title from the expediente and says what is missing', async () => {
      const fixture = create({ expediente: () => answer(lookup) });
      const screen = fixture.componentInstance;
      screen.expNumber.set(6350);
      screen.searchExpediente();
      await fixture.whenStable();

      expect(screen.student()?.code).toBe('2019001');
      expect(screen.professionalTitle()).toBe('Licenciada en Conservación y Restauración de Obras de Arte');
      expect(screen.pages()).toBe(60);
      expect(screen.missing()).toEqual(['el título del proyecto', 'el docente del informe', 'el número del informe', 'los dos asesores']);
      expect(text(fixture)).toContain('Maria Bravo');
    });

    it('sends to the OTI when Core has no academic data of the student or the career has no headship', async () => {
      const without = { ...student, faculty: null, career: null, career_code: null, headship: null, professional_title: null };
      const fixture = create({ expediente: () => answer(lookup) });
      fixture.componentInstance.expNumber.set(6350);
      fixture.componentInstance.searchExpediente();
      await fixture.whenStable();
      fixture.componentInstance.student.set(without);
      await fixture.whenStable();
      expect(text(fixture)).toContain('El Core no tiene la facultad ni la carrera de este estudiante');
      expect(text(fixture)).toContain('Oficina de Tecnologías de la Información (OTI) para que actualice los datos del estudiante');

      fixture.componentInstance.student.set({ ...student, headship: null });
      await fixture.whenStable();
      expect(text(fixture)).toContain('Su carrera no corresponde a la Jefatura de Arte ni a la de Educación');
      expect(text(fixture)).toContain('OTI) para que revise los datos del estudiante');
    });

    it('lets the administrator choose the headship of a student whose career gives none, and sends it', async () => {
      const sent: unknown[] = [];
      const fixture = create({
        heads: () => of({ payload: { data: heads, can_choose_headship: true } }),
        expediente: () => answer(lookup),
        create: (body: unknown) => { sent.push(body); return answer(inscription({ status: 'draft' })); },
      });
      const screen = fixture.componentInstance;
      screen.expNumber.set(6350);
      screen.searchExpediente();
      await fixture.whenStable();
      screen.student.set({ ...student, faculty: null, career: null, career_code: null, headship: null });
      await fixture.whenStable();

      expect(text(fixture)).toContain('Como administrador puedes elegirla');
      expect(text(fixture)).not.toContain('Comunícate con la Oficina');
      expect(screen.missing()).toContain('la jefatura del estudiante');

      screen.chosenHeadship.set('arte');
      await fixture.whenStable();
      expect(screen.missing()).not.toContain('la jefatura del estudiante');
      expect(screen.head()?.label).toBe('Jefatura de Arte');

      screen.save();
      expect((sent[0] as { headship?: string }).headship).toBe('arte');
    });

    it('shows the real PDF of the server as preview, asked for once the office stops typing', fakeAsync(() => {
      const preview = jasmine.createSpy('preview').and.returnValue(of(new Blob(['%PDF-1.4'], { type: 'application/pdf' })));
      const fixture = create({ expediente: () => answer(lookup), preview });
      const screen = fixture.componentInstance;
      screen.expNumber.set(6350);
      screen.searchExpediente();
      tick();
      fixture.detectChanges();
      expect(preview).not.toHaveBeenCalled();
      expect(screen.previewLoading()).toBeTrue();

      screen.projectTitle.set('Un mueble');
      fixture.detectChanges();
      tick(500);
      screen.projectTitle.set('Un mueble policromado');
      fixture.detectChanges();
      tick(900);
      fixture.detectChanges();

      expect(preview).toHaveBeenCalledTimes(1);
      expect(preview.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ expediente_year: 2026, expediente_number: 6350, student_code: '2019001', project_title: 'Un mueble policromado' }));
      expect(screen.previewLoading()).toBeFalse();
      expect(fixture.nativeElement.querySelector('iframe.rp__pdf--preview')).not.toBeNull();
      fixture.destroy();
    }));

    it('does not start a second inscription for an expediente that already has one', async () => {
      const fixture = create({ expediente: () => answer({ ...lookup, inscription: inscription() }) });
      fixture.componentInstance.expNumber.set(6350);
      fixture.componentInstance.searchExpediente();
      await fixture.whenStable();

      expect(fixture.componentInstance.started()).toBeFalse();
      expect(text(fixture)).toContain('Este expediente ya tiene una inscripción');
    });

    it('refuses the same person as both advisers and sends people as their document', async () => {
      const create$ = jasmine.createSpy('create').and.returnValue(answer(inscription({ status: 'draft' })));
      const fixture = create({ expediente: () => answer(lookup), create: create$ });
      const screen = fixture.componentInstance;
      screen.expNumber.set(6350);
      screen.searchExpediente();
      await fixture.whenStable();
      screen.setStaff('adviser1', teacher('23840002', 'Rosa León'));
      screen.setStaff('adviser2', teacher('23840002', 'Rosa León'));
      expect(screen.sameAdviser()).toBeTrue();
      expect(screen.missing()).toContain('los dos asesores');

      screen.setStaff('adviser2', 'texto sin elegir');
      expect(screen.adviser2()).toBeNull();
      screen.setStaff('adviser2', teacher('23840003', 'Ana Maristany'));
      screen.save();

      expect(create$.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ expediente_year: 2026, expediente_number: 6350, student_code: '2019001', advisers: [{ document_number: '23840002' }, { document_number: '23840003' }] }));
    });

    it('only follows an inscription that was already sent, and shows the observation of a returned one', async () => {
      const sent = create({ get: () => answer(inscription()) }, '7');
      await sent.whenStable();
      expect(sent.componentInstance.editable()).toBeFalse();
      expect(text(sent)).toContain('En la bandeja de Maria Bravo');
      expect(text(sent)).not.toContain('Guardar borrador');

      TestBed.resetTestingModule();
      const returned = create({ get: () => answer(inscription({ status: 'returned', return_reason: 'Corregir el título' })), expediente: () => answer(lookup) }, '7');
      await returned.whenStable();
      expect(text(returned)).toContain('Corregir el título');
      expect(text(returned)).toContain('Enviar a firma');
    });
  });

  describe('signing tray', () => {
    let handlers: SignerHandlers;

    function create(service: Partial<Record<keyof ResearchProjectsService, unknown>>, canSign = true) {
      TestBed.configureTestingModule({
        imports: [ResearchProjectSigningComponent],
        providers: [
          { provide: FirmaPeruSignerService, useValue: { load: () => Promise.resolve(), start: (_port: number, _param: string, given: SignerHandlers) => (handlers = given) } },
          { provide: ResearchProjectsService, useValue: {
            signingAccess: () => answer({ can_sign: canSign, headships: canSign ? ['arte'] : [], core_unavailable: false }),
            pendingSignature: () => answer([inscription()]),
            signingPdf: () => of(new Blob(['%PDF-'])),
            ...service,
          } },
        ],
      });
      const fixture = TestBed.createComponent(ResearchProjectSigningComponent);
      fixture.autoDetectChanges();

      return fixture;
    }

    const session = { session_id: 's', expires_at: null, signing_mode: 'real', document: { number: 392, year: 2026, code: 'UNADQTC/VPA-JFA' }, numeral: 396, folio: 403, firmaperu: { script_url: 'x', port: 1, param: 'p' } };

    it('tells anyone who is not the head that the tray is not theirs', async () => {
      const fixture = create({}, false);
      await fixture.whenStable();

      expect(text(fixture)).toContain('Esta bandeja es de la jefatura');
      expect(text(fixture)).not.toContain('Firmar con Firma Perú');
    });

    it('signs: shows the numbers, confirms with the server and ends with the signed document', async () => {
      const fixture = create({ openSigning: () => answer(session), completeSigning: () => answer(inscription({ status: 'signed', document: session.document, numeral: 396, folio: 403 })) });
      await fixture.whenStable();
      fixture.componentInstance.sign();
      await fixture.whenStable();
      expect(fixture.componentInstance.selected()?.numeral).toBe(396);

      handlers.ok();
      await fixture.whenStable();

      expect(fixture.componentInstance.phase()).toBe('done');
      expect(text(fixture)).toContain('Firmaste la inscripción N.° 392-2026-UNADQTC/VPA-JFA');
      expect(fixture.componentInstance.pending().length).toBe(0);
    });

    it('gives the numbers back when the head cancels, and keeps the document waiting', async () => {
      const cancel = jasmine.createSpy('cancelSigning').and.returnValue(answer(inscription()));
      const fixture = create({ openSigning: () => answer(session), cancelSigning: cancel });
      await fixture.whenStable();
      fixture.componentInstance.sign();
      await fixture.whenStable();

      handlers.cancel();
      await fixture.whenStable();

      expect(cancel).toHaveBeenCalledWith(7);
      expect(fixture.componentInstance.selected()?.numeral).toBeNull();
      expect(text(fixture)).toContain('volvieron al libro');
    });

    it('asks for a real observation before returning and then moves on', async () => {
      const back = jasmine.createSpy('returnToOffice').and.returnValue(answer(inscription({ status: 'returned' })));
      const fixture = create({ returnToOffice: back });
      await fixture.whenStable();
      const screen = fixture.componentInstance;
      screen.openReturn();
      screen.returnReason.set('corto');
      screen.sendReturn();
      expect(back).not.toHaveBeenCalled();
      expect(screen.reasonError()).toContain('al menos 10');

      screen.returnReason.set('El título no coincide con el ejemplar');
      screen.sendReturn();
      await fixture.whenStable();

      expect(back).toHaveBeenCalledWith(7, 'El título no coincide con el ejemplar');
      expect(text(fixture)).toContain('No tienes inscripciones por firmar');
    });

    it('says the signature is done when only the attachment to the SGD is missing', async () => {
      const fixture = create({
        openSigning: () => answer(session),
        completeSigning: () => refusal('El SGD no responde.', 503),
        pendingSignature: jasmine.createSpy('pending').and.returnValues(answer([inscription()]), answer([inscription({ status: 'pending_attachment', document: session.document, numeral: 396, folio: 403 })])),
      });
      await fixture.whenStable();
      fixture.componentInstance.sign();
      await fixture.whenStable();
      handlers.ok();
      await fixture.whenStable();

      expect(fixture.componentInstance.result()?.status).toBe('pending_attachment');
      expect(text(fixture)).toContain('No hace falta firmar de nuevo');
    });
  });
});
