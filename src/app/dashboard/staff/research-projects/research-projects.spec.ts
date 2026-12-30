import { Type } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { PdfLoaderService } from '../../../core/components/pdf-viewer/pdf-loader.service';
import { realtimeOff } from '../../../core/realtime/realtime-off';
import { FirmaPeruSignerService, SignerHandlers } from '../../../services/firma-peru-signer.service';
import { LoginService } from '../../../services/login.service';
import { ExpedienteDocument, ExpedienteReception, InternalDocument, ReportAcronym, ResearchInscription, ResearchNumbering, ResearchProjectsService, ResearchStudent } from '../../../services/research-projects.service';
import { ResearchProjectCoStudentsComponent } from './research-project-co-students.component';
import { ResearchProjectDocumentsComponent } from './research-project-documents.component';
import { ResearchProjectFileComponent } from './research-project-file.component';
import { ResearchProjectFromSgdComponent } from './research-project-from-sgd.component';
import { ResearchProjectFormComponent } from './research-project-form.component';
import { ResearchProjectNumberingComponent } from './research-project-numbering.component';
import { ResearchProjectReportComponent } from './research-project-report.component';
import { ResearchProjectSigningComponent } from './research-project-signing.component';
import { ResearchProjectsBookComponent } from './research-projects-book.component';
import { expedienteLabel, originName, originPhrase, sgdOrigin, studentNames } from './research-project-status';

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
const lookup = { expediente: { year: 2026, number: 6350, date: '2026-11-04', subject: 'Solicita inscripción', document_type: 'Solicitud', applicant: { name: 'HUAMAN', document_number: '70000001' }, files: [], project_file: { name: 'PROYECTO.pdf', pages: 60 }, documents: [] as ExpedienteDocument[] }, students: [student], students_searched_by: 'document', core_unavailable: false, inscription: null, reception: null };

const internal: InternalDocument = { id: 538292, registry: 'I-265973', title: 'INFORME N° 041-2026-UNADQTC/VPA-DFA-DAA', type: 'INFORME', number: 41, year: 2026, sender: { name: 'Departamento Académico de Arte', kind: 'office' } };

const file = (id: number, name: string, by: string, more: Partial<ExpedienteDocument> = {}): ExpedienteDocument => ({ id, name, pages: 3, extension: 'pdf', date: '2026-12-16 09:10:00', added_by: { name: by, kind: 'office' }, ...more });
const documents = [file(4, 'INFORME 78.pdf', 'Jefatura de Arte'), file(3, 'Informe.docx', 'Jefatura de Arte', { extension: 'docx', pages: null }), file(1, 'PROYECTO.pdf', 'Mesa de Partes')];
/** PDF.js stays out of these specs: the file never finishes opening. */
const noPdf = { provide: PdfLoaderService, useValue: { open: () => new Promise(() => undefined) } };

const step = (name: string, kind: 'office' | 'person' = 'office', received = true) => ({ name, kind, received, date: '2026-12-14 09:30:00' });
const office = { name: 'Jefatura de Arte', kind: 'office' as const };
const received: ExpedienteReception = {
  state: 'received', route: [step('Mesa de Partes'), step('Jefatura de Arte'), step('Ana Rojas', 'person')], destination: { name: 'Ana Rojas', kind: 'person' },
  message: 'La Jefatura de Arte le asignó el expediente y ya lo recibió.',
};
const pending: ExpedienteReception = {
  state: 'pending', route: [step('Mesa de Partes'), step('Jefatura de Arte'), step('Ana Rojas', 'person', false)], destination: office,
  message: 'No se puede registrar todavía: falta que la persona asignada, Ana Rojas, lo reciba en «Mis asignaciones» del SGD.',
};

/** What the SGD answers for an internal document Arte received: nobody presented it, so no student comes with it. */
const internalLookup = { ...lookup, expediente: { ...lookup.expediente, year: null, number: null, date: '2026-12-28', internal, applicant: { name: null, document_number: null }, documents: [file(4, 'INFORME 41.pdf', 'Departamento Académico de Arte')] }, students: [], students_searched_by: null, reception: received };

const numbering = (more: Partial<ResearchNumbering['books'][0]> = {}): ResearchNumbering => ({
  year: 2026,
  books: [
    { headship: 'arte', label: 'Arte', code: 'UNADQTC/VPA-JFA', last: { numeral: 397, folio: 404 }, used: { numeral: 397, folio: 404 }, last_document: 395, signing: false, ...more },
    { headship: 'educacion', label: 'Educación', code: 'UNADQTC/VPA-JFE', last: null, used: { numeral: 0, folio: 0 }, last_document: 62, signing: false },
  ],
  changes: [{ label: 'Arte', from: null, to: { numeral: 397, folio: 404 }, reason: null, actor: 'oti', at: '2026-12-25 09:10:00' }],
});

describe('Research project inscriptions', () => {
  const text = (fixture: { nativeElement: HTMLElement }) => fixture.nativeElement.textContent ?? '';

  describe('book', () => {
    function create(list = answer([inscription({ id: 1, status: 'signed', numeral: 395, folio: 402, document: { number: 391, year: 2026, code: 'UNADQTC/VPA-JFA' } }), inscription({ id: 2, status: 'returned' }), inscription({ id: 3, status: 'pending_attachment' })])) {
      TestBed.configureTestingModule({ imports: [ResearchProjectsBookComponent], providers: [realtimeOff, provideRouter([]), { provide: ResearchProjectsService, useValue: { list: () => list, numbering: () => answer(numbering()) } }, { provide: LoginService, useValue: { getUser: () => ({ role: { value: 'admin' } }) } }] });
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

    it('shows only its headship to whoever keeps one book, and the filter to whoever keeps both', async () => {
      const list = (headships: string[]) => of({ payload: { data: [inscription({ id: 1 })], headships } }) as never;
      const one = create(list(['arte']));
      await one.whenStable();
      expect(text(one)).toContain('Libro de inscripciones de la Jefatura de Arte.');
      expect(text(one)).not.toContain('Jefatura de Educación');
      expect((one.nativeElement as HTMLElement).querySelector('p-selectbutton')).toBeNull();

      TestBed.resetTestingModule();
      const both = create(list(['arte', 'educacion']));
      await both.whenStable();
      expect(text(both)).toContain('Libro de inscripciones. El numeral');
      expect((both.nativeElement as HTMLElement).querySelector('p-selectbutton')).not.toBeNull();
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

  describe('what an inscription starts from', () => {
    it('is named as an expediente or by the title of the internal document, and asked of the server accordingly', () => {
      const expediente = { year: 2026, number: 6350 };
      const document = { year: null, number: null, internal };

      expect([expedienteLabel(expediente), originName(expediente), originPhrase(expediente, 'al'), sgdOrigin(expediente)])
        .toEqual(['6350-2026', 'Expediente 6350-2026', 'al expediente 6350-2026', { year: 2026, number: 6350 }]);
      expect([expedienteLabel(document), originName(document), originPhrase(document, 'del'), sgdOrigin(document)])
        .toEqual(['INFORME N° 041-2026-UNADQTC/VPA-DFA-DAA', 'INFORME N° 041-2026-UNADQTC/VPA-DFA-DAA', 'del documento INFORME N° 041-2026-UNADQTC/VPA-DFA-DAA', { document: 538292 }]);
      // Without a title the registry of the SGD names it; without anything there is nothing to ask.
      expect(expedienteLabel({ ...document, internal: { ...internal, title: '' } })).toBe('I-265973');
      expect(sgdOrigin({ year: null, number: null })).toBeNull();
    });
  });

  describe('files of the expediente', () => {
    async function show(shown: ExpedienteDocument, expedienteFile: jasmine.Spy) {
      TestBed.configureTestingModule({ imports: [ResearchProjectFileComponent], providers: [noPdf, { provide: ResearchProjectsService, useValue: { expedienteFile } }] });
      const fixture = TestBed.createComponent(ResearchProjectFileComponent);
      for (const [name, value] of Object.entries({ origin: { year: 2026, number: 6350 }, file: shown })) fixture.componentRef.setInput(name, value);
      fixture.autoDetectChanges();
      await fixture.whenStable();

      return fixture;
    }

    it('does not bring a file without preview until somebody downloads it', async () => {
      const bring = jasmine.createSpy('expedienteFile').and.returnValue(of(new Blob(['x'])));
      const fixture = await show(documents[1], bring);
      expect(text(fixture)).toContain('Este archivo no tiene vista previa');
      expect(bring).not.toHaveBeenCalled();
    });

    it('brings the same file once although the expediente is read again', async () => {
      const bring = jasmine.createSpy('expedienteFile').and.returnValue(of(new Blob(['%PDF-1.4'])));
      const fixture = await show(documents[0], bring);
      fixture.componentRef.setInput('file', { ...documents[0] });
      await fixture.whenStable();
      expect(bring).toHaveBeenCalledTimes(1);
    });

    it('tells a file the SGD no longer has from an SGD that does not answer, which can be tried again', async () => {
      const gone = await show(documents[0], jasmine.createSpy().and.returnValue(refusal('', 404)));
      expect(text(gone)).toContain('El archivo no está en el SGD');
      expect(text(gone)).not.toContain('Reintentar');

      TestBed.resetTestingModule();
      const down = await show(documents[0], jasmine.createSpy().and.returnValue(refusal('', 503)));
      expect(text(down)).toContain('No se pudo abrir el archivo');
      expect(text(down)).toContain('Reintentar');
    });

    it('lists them by who added them and starts with the last one', () => {
      TestBed.configureTestingModule({ imports: [ResearchProjectDocumentsComponent], providers: [noPdf, { provide: ResearchProjectsService, useValue: {} }] });
      const fixture = TestBed.createComponent(ResearchProjectDocumentsComponent);
      for (const [name, value] of Object.entries({ origin: { year: 2026, number: 6350 }, of: 'del expediente 6350-2026', documents })) fixture.componentRef.setInput(name, value);
      const screen = fixture.componentInstance;

      expect(screen.groups().map(group => [group.label, group.items.length])).toEqual([['Jefatura de Arte', 2], ['Mesa de Partes', 1]]);
      expect(screen.chosen()?.id).toBe(4);
      screen.choose(documents[2]);
      screen.choose(null);
      expect(screen.marked()?.id).toBe(1);
      fixture.destroy();
    });
  });

  describe('number and acronym of the report', () => {
    const own = { code: 'dgaa', name: 'Dirección de Gestión', acronym: 'UNADQTC/PCO-VPA-DGAA', kind: 'own' as const };
    const headed = { code: 'ii', name: 'Instituto de Investigación', acronym: 'UNADQTC/PCO-VPI-II', kind: 'head' as const };
    const daa = { code: 'daa', name: 'Departamento Académico de Arte', acronym: 'UNADQTC/PCO-VPA-DFA-DAA', kind: 'other' as const };
    const parts = (more: Partial<ReportAcronym> = {}): ReportAcronym => ({ institution: 'UNADQTC', initials: 'MLRF', offices: [own, headed], other_offices: [daa], ...more });

    async function open(inputs: Record<string, unknown> = {}, reportAcronym: () => unknown = () => answer(parts())) {
      TestBed.configureTestingModule({ imports: [ResearchProjectReportComponent], providers: [{ provide: ResearchProjectsService, useValue: { reportAcronym } }] });
      const fixture = TestBed.createComponent(ResearchProjectReportComponent);
      for (const [name, value] of Object.entries({ documentNumber: '23840001', year: 2026, fresh: true, number: '9', acronym: '', ...inputs })) fixture.componentRef.setInput(name, value);
      fixture.autoDetectChanges();
      await fixture.whenStable();

      return { fixture, screen: fixture.componentInstance };
    }

    it('writes the acronym of the teacher just picked, without office', async () => {
      const { fixture, screen } = await open();
      expect(screen.acronym()).toBe('2026-UNADQTC-MLRF');
      expect(text(fixture)).toContain('Automática');
      expect(text(fixture)).toContain('INFORME N° 9-2026-UNADQTC-MLRF');
      expect(text(fixture)).not.toContain('Su oficina');
    });

    it('adds the own office, one they head or any other', async () => {
      const { fixture, screen } = await open();
      screen.toggleOffice(true);
      await fixture.whenStable();
      expect(screen.acronym()).toBe('2026-UNADQTC/PCO-VPA-DGAA-MLRF');
      expect(text(fixture)).toContain('Encargo vigente');

      screen.pick(headed);
      expect(screen.acronym()).toBe('2026-UNADQTC/PCO-VPI-II-MLRF');
      screen.pickOther(null);
      expect(screen.acronym()).toBe('2026-UNADQTC-MLRF');
      screen.pickOther(daa);
      expect(screen.acronym()).toBe('2026-UNADQTC/PCO-VPA-DFA-DAA-MLRF');
      screen.toggleOffice(false);
      expect(screen.acronym()).toBe('2026-UNADQTC-MLRF');
    });

    it('keeps what the person corrects and gives the automatic one back', async () => {
      const { fixture, screen } = await open();
      screen.acronym.set('2026-MLR');
      await fixture.whenStable();
      expect(text(fixture)).toContain('Corregida');
      expect(text(fixture)).toContain('Volver a la automática');
      screen.useAutomatic();
      expect(screen.acronym()).toBe('2026-UNADQTC-MLRF');
    });

    it('does not change a saved draft and opens with the office it carries', async () => {
      const saved = await open({ fresh: false, acronym: '2026-UNADQTC/PCO-VPA-DFA-DAA-MLRF' });
      expect(saved.screen.acronym()).toBe('2026-UNADQTC/PCO-VPA-DFA-DAA-MLRF');
      expect(saved.screen.withOffice()).toBeTrue();
      expect(saved.screen.other()).toBeTrue();
      expect(saved.screen.isAutomatic()).toBeTrue();

      TestBed.resetTestingModule();
      const empty = await open({ fresh: false });
      expect(empty.screen.acronym()).toBe('');
      expect(text(empty.fixture)).toContain('Usar la automática');
    });

    it('lets the person write it when Core has no initials or does not answer', async () => {
      const without = await open({}, () => answer(parts({ initials: null })));
      expect(without.screen.acronym()).toBe('');
      expect(text(without.fixture)).toContain('Core no tiene las iniciales');
      expect(text(without.fixture)).not.toContain('Agregar la oficina');

      TestBed.resetTestingModule();
      const down = await open({}, () => refusal('Core no responde', 503));
      expect(text(down.fixture)).toContain('Core no respondió');
      expect(down.fixture.nativeElement.querySelector('#rp-report-acronym').disabled).toBeFalse();
    });
  });

  describe('several students', () => {
    const second: ResearchStudent = { ...student, code: '2019002', name: 'Pedro Huamán', gender: 'M', professional_title: 'Licenciado en Artes Visuales' };

    async function open(students: ResearchStudent[] = []) {
      TestBed.configureTestingModule({ imports: [ResearchProjectCoStudentsComponent], providers: [{ provide: ResearchProjectsService, useValue: { students: () => answer([second]) } }] });
      const fixture = TestBed.createComponent(ResearchProjectCoStudentsComponent);
      for (const [name, value] of Object.entries({ students, applicant: student, headship: 'arte', submitted: true })) fixture.componentRef.setInput(name, value);
      fixture.autoDetectChanges();
      await fixture.whenStable();

      return { fixture, screen: fixture.componentInstance };
    }

    it('adds one with their own title and takes them out', async () => {
      const { fixture, screen } = await open();
      screen.adding.set(true);
      screen.add(second);
      await fixture.whenStable();
      expect(text(fixture)).toContain('Pedro Huamán');
      expect(screen.adding()).toBeFalse();
      screen.setTitle(second, '');
      await fixture.whenStable();
      expect(text(fixture)).toContain('Escribe el título profesional.');
      screen.remove(second);
      expect(screen.students()).toEqual([]);
    });

    it('refuses who is already there and who is of the other headship', async () => {
      const { screen } = await open([second]);
      screen.add(student);
      expect(screen.error()).toContain('ya está en la lista');
      screen.add(second);
      expect(screen.error()).toContain('ya está en la lista');
      screen.add({ ...second, code: '2019003', headship: 'educacion' });
      expect(screen.error()).toContain('es de otra jefatura');
      expect(screen.students().length).toBe(1);
    });

    it('takes up to five and names them all', async () => {
      const four = ['2', '3', '4', '5'].map(code => ({ ...second, code }));
      const { fixture } = await open(four);
      expect(text(fixture)).toContain('hasta cinco estudiantes');
      expect(text(fixture)).not.toContain('Agregar otro estudiante');
      expect(studentNames({ student, co_students: [second, { ...second, name: 'Eva Ríos' }] })).toBe('Brizayda Huaman Rodriguez, Pedro Huamán y Eva Ríos');
      expect(studentNames({ student })).toBe('Brizayda Huaman Rodriguez');
    });
  });

  describe('numbering of the books', () => {
    /** The dialog is drawn on the body, out of the fixture. */
    const dialog = () => document.querySelector('.p-dialog')?.textContent ?? '';

    async function open(service: Partial<Record<keyof ResearchProjectsService, unknown>> = {}) {
      TestBed.configureTestingModule({ imports: [ResearchProjectNumberingComponent], providers: [{ provide: ResearchProjectsService, useValue: { numbering: () => answer(numbering()), ...service } }] });
      const fixture = TestBed.createComponent(ResearchProjectNumberingComponent);
      fixture.autoDetectChanges();
      fixture.componentRef.setInput('visible', true);
      await fixture.whenStable();
      const screen = fixture.componentInstance;

      return { fixture, screen, write: async (headship: string, numeral: string, folio: string) => {
        // The same drawn book for both fields, as when the browser fills them at once.
        const book = screen.books().find(item => item.headship === headship)!;
        screen.write(book, 'numeral', numeral);
        screen.write(book, 'folio', folio);
        await fixture.whenStable();
      } };
    }

    it('says in the book which headship was not started, only to who may number', async () => {
      const show = async (role: string) => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
          imports: [ResearchProjectsBookComponent],
          providers: [realtimeOff, provideRouter([]), { provide: ResearchProjectsService, useValue: { list: () => answer([]), numbering: () => answer(numbering()) } }, { provide: LoginService, useValue: { getUser: () => ({ role: { value: role }, permissions: [] }) } }],
        });
        const fixture = TestBed.createComponent(ResearchProjectsBookComponent);
        fixture.autoDetectChanges();
        await fixture.whenStable();

        return text(fixture);
      };

      expect(await show('admin')).toContain('Falta iniciar el libro 2026 de Educación.');
      const other = await show('administrative');
      expect(other).not.toContain('Falta iniciar');
      expect(other).not.toContain('Numeración');
    });

    it('shows the next numbers while typing and starts a book without asking why', async () => {
      let sent: unknown = null;
      const { screen, write, fixture } = await open({ saveNumbering: (body: unknown) => { sent = body; return answer(numbering()); } });
      expect(dialog()).toContain('Numeral 398 · Folio 405');
      expect(dialog()).toContain('Completa los dos números');
      // The number of the inscription is the numeral, not the last document the office issued (395 and 62 here).
      expect(dialog()).toContain('N.° 398-2026-UNADQTC/VPA-JFA');
      expect(dialog()).not.toContain('N.° 063');

      await write('educacion', '332', '212');
      expect(dialog()).toContain('Numeral 333 · Folio 213');
      expect(dialog()).toContain('N.° 333-2026-UNADQTC/VPA-JFE');
      screen.review();
      await fixture.whenStable();
      expect(dialog()).toContain('Confirma la numeración');
      expect(dialog()).toContain('N.° 333-2026-UNADQTC/VPA-JFE');
      expect(dialog()).toContain('Sin iniciar');

      screen.save();
      expect(sent).toEqual({ year: 2026, reason: null, books: [{ headship: 'educacion', numeral: 332, folio: 212, previous: null }] });
      expect(screen.visible()).toBeFalse();
    });

    it('refuses numbers already used and asks why a started book changes', async () => {
      const { screen, write, fixture } = await open();
      await write('arte', '300', '405');
      screen.review();
      await fixture.whenStable();
      expect(screen.step()).toBe('edit');
      expect(dialog()).toContain('El 397 ya se usó');
      expect(dialog()).toContain('Escribe por qué cambias');

      await write('arte', '398', '0');
      expect(dialog()).toContain('Solo números, desde 1.');
      await write('arte', '398', '405');
      screen.reason.set('Según el libro');
      screen.review();
      expect(screen.step()).toBe('confirm');
    });

    it('reads the numbers again when the SGD says the book changed, and keeps them when it does not answer', async () => {
      let reads = 0;
      let status = 503;
      const { screen, write, fixture } = await open({ numbering: () => { reads++; return answer(numbering()); }, saveNumbering: () => refusal('El libro cambió.', status) });
      await write('educacion', '332', '212');
      screen.review();
      screen.save();
      expect(reads).toBe(1);
      expect(screen.step()).toBe('confirm');
      expect(screen.changedBooks().length).toBe(1);

      status = 409;
      screen.save();
      await fixture.whenStable();
      expect(reads).toBe(2);
      expect(screen.step()).toBe('edit');
      expect(screen.changedBooks().length).toBe(0);
      expect(dialog()).toContain('El libro cambió.');
    });

    it('locks the book of a signature in course', async () => {
      const { fixture } = await open({ numbering: () => answer(numbering({ signing: true })) });
      await fixture.whenStable();
      expect(dialog()).toContain('Hay una firma en curso en Arte');
      expect((document.getElementById('num-arte-numeral') as HTMLInputElement).disabled).toBeTrue();
      expect((document.getElementById('num-educacion-numeral') as HTMLInputElement).disabled).toBeFalse();
    });

    it('says why the numbers cannot be read and lets the person try again', async () => {
      await open({ numbering: () => refusal('El SGD no responde.', 503) });
      expect(dialog()).toContain('El SGD no responde.');
      expect(dialog()).toContain('Reintentar');
    });
  });

  describe('arriving from the SGD', () => {
    function arrive(user: unknown, query: Record<string, string> = { expediente: '6350', anio: '2026' }) {
      const go = spyOn(Router.prototype, 'navigate').and.resolveTo(true);
      TestBed.configureTestingModule({
        imports: [ResearchProjectFromSgdComponent],
        providers: [provideRouter([]), { provide: LoginService, useValue: { getUser: () => user } }, { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } }],
      });
      const fixture = TestBed.createComponent(ResearchProjectFromSgdComponent);
      fixture.autoDetectChanges();

      return { fixture, go };
    }

    it('takes who may register to the new inscription with the expediente', () => {
      const { go } = arrive({ role: { value: 'administrative' }, permissions: ['research_projects.manage'] });
      expect(go).toHaveBeenCalledOnceWith(['/', 'degrees-titles', 'research-projects', 'nueva'], { queryParams: { expediente: '6350', anio: '2026' }, replaceUrl: true });
    });

    it('takes an internal document of the SGD on by its row', () => {
      const { go } = arrive({ role: { value: 'administrative' }, permissions: ['research_projects.manage'] }, { documento: '538297' });
      expect(go).toHaveBeenCalledOnceWith(['/', 'degrees-titles', 'research-projects', 'nueva'], { queryParams: { documento: '538297' }, replaceUrl: true });
    });

    it('tells anyone else to ask for the permission', () => {
      const { fixture, go } = arrive({ role: { value: 'administrative' }, permissions: [] });
      expect(go).not.toHaveBeenCalled();
      expect(text(fixture)).toContain('Tu cuenta no puede registrar inscripciones');
      expect(text(fixture)).toContain('Expediente 6350-2026');
    });
  });

  describe('form', () => {
    function create(service: Partial<Record<keyof ResearchProjectsService, unknown>>, id: string | null = null, query: Record<string, string> = {}) {
      TestBed.configureTestingModule({
        imports: [ResearchProjectFormComponent],
        providers: [noPdf, 
          realtimeOff,
          provideRouter([]),
          { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}), queryParamMap: convertToParamMap(query) } } },
          { provide: ResearchProjectsService, useValue: { heads: () => answer(heads), preview: () => of(new Blob()), pdf: () => of(new Blob()), reportAcronym: () => answer({ institution: 'UNADQTC', initials: 'MLH', offices: [], other_offices: [] }), ...service } },
        ],
      });
      const fixture = TestBed.createComponent(ResearchProjectFormComponent);
      fixture.autoDetectChanges();

      return fixture;
    }

    const signed = inscription({ status: 'signed', document: { number: 396, year: 2026, code: 'UNADQTC/VPA-JFA' }, numeral: 396, folio: 404, project_pages: null });
    const toCorrect = { ...signed, status: 'draft' as const, correction: { reason: 'Faltan palabras en el título.', by: 'oti', at: '2026-12-28T16:00:00Z', signed_at: null } };

    it('does not send without the pages and shows the project once more before sending', async () => {
      const sent = jasmine.createSpy().and.returnValue(answer(inscription()));
      const draft = inscription({ status: 'draft', project_pages: null });
      const fixture = create({ get: () => answer(draft), expediente: () => answer(lookup), update: () => answer(draft), send: sent }, '7');
      await fixture.whenStable();
      const screen = fixture.componentInstance;

      screen.askSend();
      await fixture.whenStable();
      expect(screen.missing()).toEqual(['las páginas del proyecto']);
      expect(text(fixture)).toContain('Escribe cuántas páginas tiene el proyecto.');
      expect(screen.reviewOpen()).toBeFalse();

      screen.pages.set(48);
      screen.askSend();
      expect(screen.reviewOpen()).toBeTrue();
      expect(sent).not.toHaveBeenCalled();
      screen.confirmSend();
      expect(sent).toHaveBeenCalledOnceWith(7);
    });

    it('takes a signed document back with a reason and opens the form with the same numbers', async () => {
      const correct = jasmine.createSpy().and.returnValue(answer(toCorrect));
      const fixture = create({ get: () => answer(signed), expediente: () => answer(lookup), correct }, '7');
      await fixture.whenStable();
      const screen = fixture.componentInstance;
      expect(text(fixture)).toContain('Anular y corregir');

      screen.askCorrect();
      screen.correct();
      expect(screen.reasonError()).not.toBe('');
      expect(correct).not.toHaveBeenCalled();
      screen.correctReason.set('Faltan palabras en el título.');
      screen.correct();
      await fixture.whenStable();

      expect(correct).toHaveBeenCalledOnceWith(7, 'Faltan palabras en el título.');
      expect(screen.editable()).toBeTrue();
      expect(screen.status().label).toBe('Por corregir');
      expect(text(fixture)).toContain('Conserva el N.° 396-2026-UNADQTC/VPA-JFA, numeral 396 y folio 404');
      expect(text(fixture)).not.toContain('Eliminar borrador');
    });

    it('offers it only once signed and says why the SGD refuses', async () => {
      const waiting = create({ get: () => answer(inscription()) }, '7');
      await waiting.whenStable();
      expect(text(waiting)).not.toContain('Anular y corregir');
      TestBed.resetTestingModule();

      const fixture = create({ get: () => answer(signed), correct: () => refusal('El documento firmado ya se envió.', 409) }, '7');
      const screen = fixture.componentInstance;
      await fixture.whenStable();
      screen.correctReason.set('Faltan palabras');
      screen.correct();
      expect(screen.correctError()).toBe('El documento firmado ya se envió.');
      expect(screen.editable()).toBeFalse();
    });

    it('writes the acronym when the teacher is picked and leaves alone the one of a saved draft', async () => {
      let sent: { report?: unknown } = {};
      const saved = inscription({ status: 'draft', report: { ...teacher('23840001', 'Marco Luque'), number: '31', acronym: 'S/N' } });
      const fixture = create({ get: () => answer(saved), expediente: () => answer(lookup), update: (_id: number, body: typeof sent) => { sent = body; return answer(saved); } }, '7');
      await fixture.whenStable();
      const screen = fixture.componentInstance;
      expect(screen.reportAcronym()).toBe('S/N');

      screen.setStaff('report', teacher('23840009', 'Mario León'));
      await fixture.whenStable();
      expect(screen.reportAcronym()).toBe('2026-UNADQTC-MLH');
      screen.save();
      expect(sent.report).toEqual({ document_number: '23840009', number: '31', acronym: '2026-UNADQTC-MLH' });
    });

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

    it('says who gets the signed document once the expediente was received', async () => {
      const fixture = create({ expediente: () => answer({ ...lookup, reception: received }) });
      fixture.componentInstance.expNumber.set(6350);
      fixture.componentInstance.searchExpediente();
      await fixture.whenStable();

      expect(text(fixture)).toContain('El documento firmado se anexará a la persona asignada');
      expect(text(fixture)).toContain('Recibido el 14/12/2026, 09:30');
      expect(fixture.componentInstance.started()).toBeTrue();

      fixture.componentInstance.reception.set({ ...received, route: received.route.slice(0, 2), destination: office, message: 'No hay persona asignada y la oficina ya lo recibió.' });
      await fixture.whenStable();
      expect(text(fixture)).toContain('El documento firmado se anexará a la oficina');
    });

    it('does not open the rest nor save until it is received, and checks again', async () => {
      let now: ExpedienteReception = pending;
      const created = jasmine.createSpy('create').and.returnValue(answer(inscription({ status: 'draft' })));
      const fixture = create({ expediente: () => answer({ ...lookup, reception: now }), create: created });
      const screen = fixture.componentInstance;
      screen.expNumber.set(6350);
      screen.searchExpediente();
      await fixture.whenStable();

      expect(text(fixture)).toContain('falta que la persona asignada, Ana Rojas, lo reciba');
      expect(text(fixture)).toContain('Asignado el 14/12/2026, 09:30 · Falta recibir');
      expect(text(fixture)).toContain('Se abre cuando el expediente esté recibido');
      expect(text(fixture)).not.toContain('se anexará');
      screen.save();
      expect(created).not.toHaveBeenCalled();

      screen.recheck();
      await fixture.whenStable();
      expect(text(fixture)).toContain('Comprobado ahora: sigue igual.');

      now = received;
      screen.recheck();
      await fixture.whenStable();
      expect(screen.started()).toBeTrue();
      expect(text(fixture)).not.toContain('Falta recibir');
      screen.save();
      expect(created).toHaveBeenCalledTimes(1);
    });

    it('folds the middle steps of a long route and keeps the last two in sight', async () => {
      const long = { ...received, route: [step('Mesa de Partes'), step('Decanato'), step('Vicepresidencia'), step('Jefatura de Arte'), step('Ana Rojas', 'person')] };
      const fixture = create({ expediente: () => answer({ ...lookup, reception: long }) });
      fixture.componentInstance.expNumber.set(6350);
      fixture.componentInstance.searchExpediente();
      await fixture.whenStable();
      expect(text(fixture)).toContain('Jefatura de Arte');
      expect(text(fixture)).not.toContain('Vicepresidencia');

      const more = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(button => button.textContent?.includes('Ver 2 pasos intermedios'));
      more!.click();
      await fixture.whenStable();
      expect(text(fixture)).toContain('Vicepresidencia');
      expect(text(fixture)).toContain('Ocultar pasos intermedios');
    });

    it('says that a student is of the headship whose book the person does not keep', async () => {
      const own = [{ ...heads[0], headship: 'educacion', label: 'Jefatura de Educación' }];
      const fixture = create({ expediente: () => answer(lookup), heads: () => of({ payload: { data: own } }) });
      fixture.componentInstance.expNumber.set(6350);
      fixture.componentInstance.searchExpediente();
      await fixture.whenStable();
      fixture.componentInstance.student.set(student);
      await fixture.whenStable();
      expect(text(fixture)).toContain('Este estudiante es de otra jefatura. Tu cuenta solo lleva las inscripciones de la Jefatura de Educación.');

      fixture.componentInstance.student.set({ ...student, headship: 'educacion' });
      await fixture.whenStable();
      expect(text(fixture)).not.toContain('es de otra jefatura');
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
      expect(fixture.nativeElement.querySelector('app-pdf-viewer')).not.toBeNull();
      fixture.destroy();
    }));

    it('shows the last document of the expediente beside the form and leaves the rest for the window', async () => {
      const expedienteFile = jasmine.createSpy('expedienteFile').and.returnValue(of(new Blob(['%PDF-1.4'])));
      const fixture = create({ expediente: () => answer({ ...lookup, expediente: { ...lookup.expediente, documents } }), expedienteFile });
      const screen = fixture.componentInstance;
      screen.expNumber.set(6350);
      screen.searchExpediente();
      await fixture.whenStable();

      expect(screen.side()).toBe('document');
      expect(expedienteFile.calls.allArgs()).toEqual([[{ year: 2026, number: 6350 }, 4]]);
      expect(text(fixture)).toContain('INFORME 78.pdf');
      expect(text(fixture)).toContain('Último, agregado por Jefatura de Arte · 16/12/2026, 09:10 · 3 pág.');
      expect(text(fixture)).toContain('Ver todos (3)');
      expect(text(fixture)).not.toContain('Informe.docx');

      screen.sideChoice.set('inscription');
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('app-research-project-file')).toBeNull();
    });

    it('does not start a second inscription for an expediente that already has one', async () => {
      const fixture = create({ expediente: () => answer({ ...lookup, inscription: inscription() }) });
      fixture.componentInstance.expNumber.set(6350);
      fixture.componentInstance.searchExpediente();
      await fixture.whenStable();

      expect(fixture.componentInstance.started()).toBeFalse();
      expect(text(fixture)).toContain('Este expediente ya tiene una inscripción');
    });

    it('looks up at once the expediente the SGD sent in the address, and ignores one that is not a number and a year', async () => {
      const expediente = jasmine.createSpy('expediente').and.returnValue(answer(lookup));
      const fixture = create({ expediente }, null, { expediente: '6350', anio: '2026' });
      await fixture.whenStable();

      expect(expediente).toHaveBeenCalledOnceWith({ year: 2026, number: 6350 });
      expect(fixture.componentInstance.student()?.code).toBe('2019001');
      expect(text(fixture)).toContain('Viene del SGD: ya se buscó el expediente 6350-2026');

      // Another one searched by hand no longer comes from the SGD.
      fixture.componentInstance.searchExpediente();
      await fixture.whenStable();
      expect(text(fixture)).not.toContain('Viene del SGD');

      TestBed.resetTestingModule();
      expediente.calls.reset();
      const other = create({ expediente }, null, { expediente: 'I-264831', anio: '2026' });
      await other.whenStable();
      expect(expediente).not.toHaveBeenCalled();
      expect(text(other)).not.toContain('Viene del SGD');
    });

    it('starts from the internal document the SGD sent: no number to type, the sender shown and the student searched by hand', async () => {
      const expediente = jasmine.createSpy('expediente').and.returnValue(answer(internalLookup));
      const expedienteFile = jasmine.createSpy('expedienteFile').and.returnValue(of(new Blob(['%PDF-1.4'])));
      const create$ = jasmine.createSpy('create').and.returnValue(answer(inscription({ status: 'draft', expediente: { year: null, number: null, date: '2026-12-28', internal } })));
      const preview = jasmine.createSpy('preview').and.returnValue(of(new Blob()));
      const fixture = create({ expediente, expedienteFile, create: create$, preview }, null, { documento: '538297' });
      await fixture.whenStable();

      expect(expediente).toHaveBeenCalledOnceWith({ document: 538297 });
      const shown = text(fixture);
      expect(shown).toContain('Viene del SGD: ya se buscó el documento INFORME N° 041-2026-UNADQTC/VPA-DFA-DAA');
      expect(shown).toContain('I-265973');
      expect(shown).toContain('Remitido por');
      expect(shown).toContain('Departamento Académico de Arte');
      expect(shown).not.toContain('Presentado por');
      expect(shown).toContain('el estudiante no se busca solo');
      expect(fixture.nativeElement.querySelector('#rp-exp-number')).toBeNull();
      expect(fixture.componentInstance.student()).toBeNull();
      // Its files are asked for by the row the headship received.
      expect(expedienteFile.calls.allArgs()).toEqual([[{ document: 538292 }, 4]]);

      fixture.componentInstance.chooseStudent(student);
      fixture.componentInstance.save();
      await fixture.whenStable();
      expect(create$.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ sgd_document: 538292, student_code: '2019001' }));
      expect(create$.calls.mostRecent().args[0].expediente_year).toBeUndefined();
    });

    it('warns, without stopping, when the chosen student already has an inscription', async () => {
      const other = { id: 3, status: 'signed' as const, origin: 'expediente 6350-2026', document: '062-2026', headship_label: 'Jefatura de Arte' };
      const fixture = create({ expediente: () => answer(internalLookup), expedienteFile: () => of(new Blob(['%PDF-1.4'])) }, null, { documento: '538297' });
      await fixture.whenStable();
      expect(text(fixture)).not.toContain('ya tiene otra inscripción');

      fixture.componentInstance.chooseStudent({ ...student, inscriptions: [other] });
      await fixture.whenStable();
      expect(text(fixture)).toContain('Brizayda Huaman Rodriguez ya tiene otra inscripción: expediente 6350-2026 · Firmada · N.° 062-2026 · Jefatura de Arte');
      expect(fixture.componentInstance.missing()).not.toContain('el estudiante');

      // A saved one says it by itself, and never counts itself.
      TestBed.resetTestingModule();
      const saved = inscription({ status: 'draft', other_inscriptions: [{ ...other, student: student.name }, { ...other, id: 7, student: student.name }] });
      const opened = create({ get: () => answer(saved), expediente: () => answer(lookup) }, '7');
      await opened.whenStable();
      expect(opened.componentInstance.otherInscriptions().map(item => item.id)).toEqual([3]);
    });

    it('opens the inscription the expediente of the SGD already has', async () => {
      const go = spyOn(Router.prototype, 'navigate').and.resolveTo(true);
      const fixture = create({ expediente: () => answer({ ...lookup, inscription: inscription() }) }, null, { expediente: '6350', anio: '2026' });
      await fixture.whenStable();

      expect(go).toHaveBeenCalledOnceWith(['/', 'degrees-titles', 'research-projects', 7], { replaceUrl: true });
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
          realtimeOff, noPdf,
          { provide: FirmaPeruSignerService, useValue: { load: () => Promise.resolve(), start: (_port: number, _param: string, given: SignerHandlers) => (handlers = given) } },
          { provide: ResearchProjectsService, useValue: {
            signingAccess: () => answer({ can_sign: canSign, headships: canSign ? ['arte'] : [], core_unavailable: false }),
            pendingSignature: () => answer([inscription()]),
            signingPdf: () => of(new Blob(['%PDF-'])),
            signingDestination: () => answer({ destination: null }), signingNumbers: () => answer({ numbers: null }),
            ...service,
          } },
        ],
      });
      const fixture = TestBed.createComponent(ResearchProjectSigningComponent);
      fixture.autoDetectChanges();

      return fixture;
    }

    /** The tray opens nothing by itself: she chooses which one to read and sign. */
    async function openFirst(fixture: ReturnType<typeof create>) {
      await fixture.whenStable();
      fixture.componentInstance.select(fixture.componentInstance.pending()[0]);
      await fixture.whenStable();
    }

    const session = { session_id: 's', expires_at: null, signing_mode: 'real', document: { number: 392, year: 2026, code: 'UNADQTC/VPA-JFA' }, numeral: 396, folio: 403, firmaperu: { script_url: 'x', port: 1, param: 'p' } };

    it('tells anyone who is not the head that the tray is not theirs', async () => {
      const fixture = create({}, false);
      await fixture.whenStable();

      expect(text(fixture)).toContain('Esta bandeja es de la jefatura');
      expect(text(fixture)).not.toContain('Firmar con Firma Perú');
    });

    it('shows the PDF in the viewer of this system, and never the one of another inscription', async () => {
      const slow = new Subject<Blob>();
      const other = new Blob(['%PDF-2']);
      const fixture = create({ pendingSignature: () => answer([inscription(), inscription({ id: 99 })]), signingPdf: (id: number) => (id === 99 ? of(other) : slow) });
      await fixture.whenStable();
      const tray = fixture.componentInstance;
      tray.select(tray.pending()[1]);
      await fixture.whenStable();

      expect(fixture.nativeElement.querySelector('app-pdf-viewer')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('iframe')).toBeNull();
      expect(tray.pdfTools()).toBe('basic');

      slow.next(new Blob(['%PDF-1']));
      expect(tray.pdfFile()).toBe(other);

      tray.select(tray.pending()[0]);
      expect(tray.pdfFile()).not.toBe(other);
    });

    it('opens the document in a window that cannot be closed while she signs', async () => {
      const fixture = create({ openSigning: () => answer(session) });
      await fixture.whenStable();
      const tray = fixture.componentInstance;
      expect(tray.open()).toBeFalse();
      expect(text(fixture)).toContain('Revisar y firmar');
      expect(text(fixture)).not.toContain('Firmar con Firma Perú');

      await openFirst(fixture);
      expect(tray.open()).toBeTrue();
      expect(text(fixture)).toContain('Firmar con Firma Perú');

      tray.sign();
      await fixture.whenStable();
      tray.close();
      expect(tray.locked()).toBeTrue();
      expect(tray.open()).toBeTrue();

      tray.phase.set('idle');
      tray.close();
      expect(tray.open()).toBeFalse();
      expect(tray.pending().length).toBe(1);
    });

    it('shows the next numbers before signing, sends the ones she read and shows them again when they changed', async () => {
      const numbers = { document: session.document, numeral: 396, folio: 403, date: '2026-12-25' };
      const signingNumbers = jasmine.createSpy('numbers').and.returnValues(answer({ numbers }), answer({ numbers: { ...numbers, numeral: 397, folio: 404 } }));
      const signingPdf = jasmine.createSpy('pdf').and.returnValue(of(new Blob(['%PDF-'])));
      const openSigning = jasmine.createSpy('open').and.returnValue(throwError(() => ({ status: 409, error: { payload: { message: 'Los números cambiaron.', reason: 'numbers_changed' } } })));
      const fixture = create({ signingNumbers, signingPdf, openSigning });
      await openFirst(fixture);
      expect(text(fixture)).toContain('392-2026-UNADQTC/VPA-JFA');
      expect(text(fixture)).toContain('396 · 403');

      fixture.componentInstance.sign();
      await fixture.whenStable();

      expect(openSigning).toHaveBeenCalledWith(7, numbers);
      expect(signingPdf).toHaveBeenCalledTimes(2);
      expect(text(fixture)).toContain('Los números cambiaron.');
      expect(text(fixture)).toContain('397 · 404');
    });

    it('waits for the document and its numbers before letting her sign, and says whether it carries the QR', async () => {
      const pdf = new Subject<Blob>();
      const reading = new Subject<unknown>();
      const signingPdf = jasmine.createSpy('pdf').and.returnValue(pdf);
      const signingNumbers = jasmine.createSpy('numbers').and.returnValue(reading);
      const openSigning = jasmine.createSpy('open').and.returnValue(answer(session));
      const fixture = create({ signingPdf, signingNumbers, openSigning });
      await openFirst(fixture);
      const tray = fixture.componentInstance;
      expect(text(fixture)).toContain('Preparando el documento');
      expect(signingNumbers).not.toHaveBeenCalled();
      tray.sign();
      pdf.next(new Blob(['%PDF-']));
      tray.sign();
      expect(openSigning).not.toHaveBeenCalled();

      reading.next({ payload: { data: { numbers: { document: session.document, numeral: 396, folio: 403, date: '2026-12-25' }, sealed: true } } });
      await fixture.whenStable();
      expect(text(fixture)).toContain('El documento ya lleva su código QR');
      tray.sign();
      expect(openSigning).toHaveBeenCalledTimes(1);
      expect(signingPdf).withContext('she signs the one on screen').toHaveBeenCalledTimes(1);
    });

    it('without the signer she reads it without the QR, and gets it with the QR when she signs', async () => {
      const signingPdf = jasmine.createSpy('pdf').and.returnValue(of(new Blob(['%PDF-'])));
      const fixture = create({ signingPdf, openSigning: () => answer(session) });
      await openFirst(fixture);
      expect(text(fixture)).toContain('se agrega al firmar');
      fixture.componentInstance.sign();
      await fixture.whenStable();
      expect(signingPdf).toHaveBeenCalledTimes(2);
    });

    it('signs: shows the numbers, confirms with the server and ends with the signed document', async () => {
      const fixture = create({ openSigning: () => answer(session), completeSigning: () => answer(inscription({ status: 'signed', document: session.document, numeral: 396, folio: 403 })) });
      await openFirst(fixture);
      fixture.componentInstance.sign();
      await fixture.whenStable();
      expect(fixture.componentInstance.selected()?.numeral).toBe(396);

      handlers.ok();
      await fixture.whenStable();

      expect(fixture.componentInstance.phase()).toBe('done');
      expect(text(fixture)).toContain('Firmaste la inscripción N.° 392-2026-UNADQTC/VPA-JFA');
      expect(fixture.componentInstance.pending().length).toBe(0);
    });

    it('says before and after signing who gets the document, and signs even when the SGD does not say', async () => {
      const destination = { name: 'Ana Rojas', kind: 'person' as const };
      const fixture = create({ signingDestination: () => answer({ destination }), openSigning: () => answer(session),
        completeSigning: () => answer(inscription({ status: 'signed', document: session.document, numeral: 396, folio: 403, destination })) });
      await openFirst(fixture);
      expect(text(fixture)).toContain('Se anexará a la persona asignada');
      fixture.componentInstance.sign();
      await fixture.whenStable();
      handlers.ok();
      await fixture.whenStable();
      expect(text(fixture)).toContain('Se anexó a la persona asignada');
      expect(text(fixture)).toContain('Ana Rojas');

      TestBed.resetTestingModule();
      const without = create({ signingDestination: () => refusal('SGD', 503) });
      await openFirst(without);
      expect(text(without)).not.toContain('Se anexará a');
      expect(text(without)).toContain('Firmar con Firma Perú');
    });

    it('says it goes in the report of the headship when the SGD makes it', async () => {
      const fixture = create({ signingDestination: () => answer({ destination: { name: 'Ana Rojas', kind: 'person' }, makes_report: true }), openSigning: () => answer(session),
        completeSigning: () => answer(inscription({ status: 'signed', document: session.document, numeral: 396, folio: 403, destination: null, sgd_report: { office: 'Jefatura de Arte', state: 'por_firmar' } })) });
      await openFirst(fixture);
      expect(text(fixture)).toContain('Informe para la Vicepresidencia Académica');
      expect(text(fixture)).not.toContain('Se anexará a');
      fixture.componentInstance.sign();
      await fixture.whenStable();
      handlers.ok();
      await fixture.whenStable();
      expect(text(fixture)).toContain('Se adjuntó al informe de la Jefatura de Arte');
      expect(text(fixture)).toContain('listo para que lo firmes');
    });

    it('says who drafted the report when the expediente is assigned to a person', async () => {
      const fixture = create({ signingDestination: () => answer({ destination: { name: 'Ana Rojas', kind: 'person' }, makes_report: true }), openSigning: () => answer(session),
        completeSigning: () => answer(inscription({ status: 'signed', document: session.document, numeral: 396, folio: 403, destination: null, sgd_report: { office: 'Jefatura de Arte', state: 'por_firmar', drafted_by: 'Ana Rojas' } })) });
      await openFirst(fixture);
      fixture.componentInstance.sign();
      await fixture.whenStable();
      handlers.ok();
      await fixture.whenStable();
      expect(text(fixture)).toContain('proyectado por Ana Rojas');
      expect(text(fixture)).not.toContain('listo para que lo firmes');
    });

    it('gives the numbers back when the head cancels, and keeps the document waiting', async () => {
      const cancel = jasmine.createSpy('cancelSigning').and.returnValue(answer(inscription()));
      const fixture = create({ openSigning: () => answer(session), cancelSigning: cancel });
      await openFirst(fixture);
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
      await openFirst(fixture);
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
      await openFirst(fixture);
      fixture.componentInstance.sign();
      await fixture.whenStable();
      handlers.ok();
      await fixture.whenStable();

      expect(fixture.componentInstance.result()?.status).toBe('pending_attachment');
      expect(text(fixture)).toContain('No hace falta firmar de nuevo');
    });
  });

  describe('live', () => {
    const admin = { provide: LoginService, useValue: { getUser: () => ({ role: { value: 'admin' } }) } };

    function open<T>(component: Type<T>, service: Partial<Record<keyof ResearchProjectsService, unknown>>, id: string | null = null) {
      TestBed.configureTestingModule({ imports: [component], providers: [
        realtimeOff, provideRouter([]), admin,
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}), queryParamMap: convertToParamMap({}) } } },
        { provide: FirmaPeruSignerService, useValue: { load: () => Promise.resolve(), start: () => undefined } },
        { provide: ResearchProjectsService, useValue: {
          heads: () => answer(heads), preview: () => of(new Blob()), pdf: () => of(new Blob()), signingPdf: () => of(new Blob()), signingDestination: () => answer({ destination: null }), signingNumbers: () => answer({ numbers: null }), expediente: () => answer(lookup), numbering: () => answer(numbering()),
          signingAccess: () => answer({ can_sign: true, headships: ['arte'], core_unavailable: false }), ...service,
        } },
      ] });
      const fixture = TestBed.createComponent(component);
      fixture.autoDetectChanges();

      return fixture;
    }

    it('the book takes the new states without losing the search, and keeps the list when it cannot be read', async () => {
      const list = jasmine.createSpy('list').and.returnValues(answer([inscription()]), answer([inscription({ status: 'signed', numeral: 398 })]), throwError(() => new Error('down')));
      const fixture = open(ResearchProjectsBookComponent, { list });
      await fixture.whenStable();
      fixture.componentInstance.term.set('brizayda');

      fixture.componentInstance.refresh();
      await fixture.whenStable();
      expect(text(fixture)).toContain('398');
      expect(fixture.componentInstance.term()).toBe('brizayda');

      fixture.componentInstance.refresh();
      await fixture.whenStable();
      expect(text(fixture)).toContain('398');
      expect(text(fixture)).not.toContain('No se pudieron cargar');
    });

    it('the numbering window takes the numbers of a book that moved and keeps what was typed in the other', async () => {
      const fixture = open(ResearchProjectNumberingComponent, {});
      fixture.componentRef.setInput('visible', true);
      await fixture.whenStable();
      const screen = fixture.componentInstance;
      const type = (index: number, numeral: string, folio: string) => (['numeral', 'folio'] as const).forEach((field, i) => screen.write(screen.books()[index], field, [numeral, folio][i]));
      type(0, '400', '410');
      type(1, '332', '212');

      fixture.componentRef.setInput('latest', numbering({ last: { numeral: 398, folio: 405 }, used: { numeral: 398, folio: 405 } }));
      await fixture.whenStable();
      expect(screen.books()[0].draft).toEqual({ numeral: '398', folio: '405' });
      expect(screen.books()[1].draft).toEqual({ numeral: '332', folio: '212' });
      expect(screen.news()).toContain('El libro de Arte acaba de cambiar: ahora su último numeral es 398 y su último folio 405.');
    });

    it('the numbering window leaves the confirmation when a signature starts in that book, and keeps what was typed for later', async () => {
      const fixture = open(ResearchProjectNumberingComponent, {});
      fixture.componentRef.setInput('visible', true);
      await fixture.whenStable();
      const screen = fixture.componentInstance;
      screen.write(screen.books()[0], 'numeral', '400');
      screen.reason.set('Según el libro');
      screen.review();
      expect(screen.step()).toBe('confirm');

      fixture.componentRef.setInput('latest', numbering({ signing: true }));
      await fixture.whenStable();
      expect(screen.step()).toBe('edit');
      expect(screen.changedBooks()).toEqual([]);

      fixture.componentRef.setInput('latest', numbering());
      await fixture.whenStable();
      expect(screen.changedBooks().map(book => book.draft.numeral)).toEqual(['400']);
    });

    it('the form shows what somebody else saved, but never over what the person is writing', async () => {
      const draft = (title: string, at: string) => answer(inscription({ status: 'draft', project_title: title, updated_at: at }));
      const get = jasmine.createSpy('get').and.returnValues(draft('Uno', '1'), draft('Dos', '2'), draft('Tres', '3'), draft('Tres', '3'));
      const fixture = open(ResearchProjectFormComponent, { get, reportAcronym: () => refusal('Core no responde', 503) }, '7');
      await fixture.whenStable();
      const screen = fixture.componentInstance;

      screen.refresh();
      expect(screen.projectTitle()).toBe('Dos');

      screen.projectTitle.set('Lo que escribo');
      screen.refresh();
      await fixture.whenStable();
      expect(screen.projectTitle()).toBe('Lo que escribo');
      expect(text(fixture)).toContain('Otra persona acaba de guardar cambios');

      screen.load();
      await fixture.whenStable();
      expect(screen.projectTitle()).toBe('Tres');
      expect(text(fixture)).not.toContain('Otra persona acaba de guardar cambios');
    });

    it('the form follows the signature and says when the draft was deleted', async () => {
      const get = jasmine.createSpy('get').and.returnValues(answer(inscription()), answer(inscription({ status: 'signed', numeral: 398, folio: 405, document: { number: 396, year: 2026, code: 'UNADQTC/VPA-JFA' } })), refusal('', 404));
      const fixture = open(ResearchProjectFormComponent, { get, reportAcronym: () => refusal('Core no responde', 503) }, '7');
      await fixture.whenStable();
      fixture.componentInstance.refresh();
      await fixture.whenStable();
      expect(text(fixture)).toContain('Firmada y adjunta al expediente');

      fixture.componentInstance.refresh();
      await fixture.whenStable();
      expect(text(fixture)).toContain('Otra persona eliminó este borrador');
    });

    it('the tray shows a new inscription at once and says when the open one is gone', async () => {
      const other = inscription({ id: 8, student: { ...student, name: 'Otra Persona' } });
      const pendingSignature = jasmine.createSpy('pending').and.returnValues(answer([]), answer([inscription()]), answer([inscription(), other]), answer([other]), answer([]), answer([inscription()]));
      const fixture = open(ResearchProjectSigningComponent, { pendingSignature });
      await fixture.whenStable();
      const screen = fixture.componentInstance;
      expect(text(fixture)).toContain('No tienes inscripciones por firmar');

      screen.refresh();
      expect(screen.selectedId()).toBeNull();
      screen.select(screen.pending()[0]);
      screen.refresh();
      expect(screen.selectedId()).toBe(7);
      screen.refresh();
      await fixture.whenStable();
      expect(screen.open()).toBeFalse();
      expect(text(fixture)).toContain('La inscripción de Brizayda Huaman Rodriguez ya no está en tu bandeja.');

      // Empty and then with a document again: the old message goes.
      screen.refresh();
      expect(screen.gone()).toContain('Brizayda');
      screen.refresh();
      expect(screen.gone()).toBe('');
    });

    it('a notice never touches a signature in course: the tray is read when it ends', async () => {
      const pendingSignature = jasmine.createSpy('pending').and.returnValue(answer([inscription()]));
      const fixture = open(ResearchProjectSigningComponent, { pendingSignature });
      await fixture.whenStable();
      const screen = fixture.componentInstance;
      screen.phase.set('waiting');
      await fixture.whenStable();
      screen.refresh();
      expect(pendingSignature).toHaveBeenCalledTimes(1);

      screen.phase.set('idle');
      await fixture.whenStable();
      expect(pendingSignature).toHaveBeenCalledTimes(2);
    });
  });
});
