import { Location } from '@angular/common';
import { Component, DestroyRef, OnDestroy, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { AutoCompleteCompleteEvent, AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { ListboxModule } from 'primeng/listbox';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { Observable, Subscription } from 'rxjs';
import { FormFieldComponent } from '../../../core/components/form-field.component';
import { PdfViewerComponent } from '../../../core/components/pdf-viewer/pdf-viewer.component';
import { LucideClassPipe } from '../../../core/pipes/lucide-class.pipe';
import { PageHeaderComponent } from '../../../core/components/page-header.component';
import { StatusTagComponent } from '../../../core/components/status-tag.component';
import { liveRefresh } from '../../../core/realtime/live-refresh';
import { LiveStatusComponent } from '../../../core/realtime/live-status.component';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { PATHS } from '../../../core/constants/app-paths.constants';
import { ApiData } from '../../../models/api/api-data.model';
import {
  Expediente, ExpedienteLookup, ExpedienteReception, HeadshipHead, HeadshipKey, InscriptionInput, ResearchInscription, ResearchProjectsService, ResearchStaffOption, ResearchStudent, SgdOrigin,
  StudentInscription,
} from '../../../services/research-projects.service';
import { ResearchProjectCoStudentsComponent } from './research-project-co-students.component';
import { ResearchProjectDocumentsComponent } from './research-project-documents.component';
import { ResearchProjectFileComponent } from './research-project-file.component';
import { ResearchProjectReceptionComponent } from './research-project-reception.component';
import { ResearchProjectReportComponent } from './research-project-report.component';
import { INSCRIPTION_STATUS, apiMessage, destinationLabel, documentLabel, expedienteLabel, fileLine, inscriptionStatus, longDate, originPhrase, sgdOrigin, studentLine, studentNames } from './research-project-status';

type StaffField = 'report' | 'adviser1' | 'adviser2';

/**
 * The office inscribes a research project: it starts from an SGD expediente, or from an internal document of the SGD the headship received; the student and the teachers come from
 * Core, and the result goes to the head of the headship to be signed. Once sent, the screen only shows it.
 */
@Component({
  selector: 'app-research-project-form',
  imports: [
    LucideClassPipe, FormsModule, RouterLink, AutoCompleteModule, ButtonModule, CardModule, ConfirmDialogModule, DialogModule, InputNumberModule,
    InputTextModule, ListboxModule, MessageModule, SelectModule, SelectButtonModule, SkeletonModule, TextareaModule, TooltipModule, FormFieldComponent, PageHeaderComponent, StatusTagComponent,
    LiveStatusComponent, PdfViewerComponent, ResearchProjectCoStudentsComponent, ResearchProjectDocumentsComponent, ResearchProjectFileComponent, ResearchProjectReceptionComponent, ResearchProjectReportComponent,
  ],
  providers: [ConfirmationService],
  templateUrl: './research-project-form.component.html',
  styleUrl: './research-project-form.component.css',
})
export class ResearchProjectFormComponent implements OnInit, OnDestroy {
  private readonly service = inject(ResearchProjectsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly confirmation = inject(ConfirmationService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);

  readonly bookLink = ['/', PATHS.degreesTitles.path, PATHS.degreesTitles.researchProjects.path];
  readonly statusOf = inscriptionStatus;
  readonly destinationLabel = destinationLabel;
  readonly studentLine = studentLine;

  readonly id = signal<number | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly inscription = signal<ResearchInscription | null>(null);

  // 1. Expediente
  readonly expNumber = signal<number | null>(null);
  readonly expYear = signal<number | null>(new Date().getFullYear());
  /** Opened from «Pendientes» of the SGD: the expediente, or the internal document, came in the address. */
  readonly fromSgd = signal(false);
  /** What was last asked of the SGD, to say the right thing when it already has an inscription. */
  private readonly asked = signal<SgdOrigin | null>(null);
  readonly searching = signal(false);
  readonly searched = signal(false);
  readonly expError = signal('');
  readonly expediente = signal<Expediente | null>(null);
  readonly existing = signal<ResearchInscription | null>(null);
  readonly reception = signal<ExpedienteReception | null>(null);
  /** The SGD puts the signed document in the report of the headship, not in the expediente. */
  readonly makesReport = signal(false);
  readonly rechecking = signal(false);
  readonly recheckNote = signal('');

  // 2. Student
  readonly candidates = signal<ResearchStudent[]>([]);
  readonly searchedBy = signal<'document' | 'name' | null>(null);
  readonly coreUnavailable = signal(false);
  readonly student = signal<ResearchStudent | null>(null);
  readonly studentSuggestions = signal<ResearchStudent[]>([]);
  readonly studentSearchError = signal('');
  readonly changingStudent = signal(false);
  /** The other students of the same project. */
  readonly coStudents = signal<ResearchStudent[]>([]);

  // 3 to 5. What the office writes and the teachers it picks
  readonly professionalTitle = signal('');
  readonly projectTitle = signal('');
  readonly pages = signal<number | null>(null);
  readonly projectFile = signal<string | null>(null);
  readonly reportTeacher = signal<ResearchStaffOption | null>(null);
  readonly reportNumber = signal('');
  readonly reportAcronym = signal('');
  /** Whether the teacher was just picked here: only then the acronym is written for them. */
  readonly reportPicked = signal(false);
  /** The report is of the year of the expediente, or of the internal document. */
  readonly reportYear = computed(() => this.expediente()?.year ?? this.inscription()?.expediente.year ?? this.internal()?.year ?? new Date().getFullYear());
  readonly adviser1 = signal<ResearchStaffOption | null>(null);
  readonly adviser2 = signal<ResearchStaffOption | null>(null);
  readonly staffSuggestions = signal<ResearchStaffOption[]>([]);
  /** Why the last staff search failed; empty when it answered. */
  readonly staffSearchError = signal('');
  /** What the list says when it has nobody: a search that failed is not a person who does not exist. */
  readonly staffEmpty = computed(() => this.staffSearchError()
    ? {title: 'No se pudo buscar.', detail: this.staffSearchError()}
    : {title: 'No se encontró a esa persona entre el personal activo.', detail: 'Comunícate con la Oficina de Tecnologías de la Información (OTI) para que actualice sus datos.'});

  readonly heads = signal<HeadshipHead[]>([]);
  /** The administrator may choose the headship of a student whose career gives none. */
  readonly canChooseHeadship = signal(false);
  readonly chosenHeadship = signal<HeadshipKey | null>(null);
  readonly headship = computed<HeadshipKey | null>(() => this.student()?.headship ?? this.chosenHeadship());

  readonly saving = signal(false);
  readonly sending = signal(false);
  readonly retrying = signal(false);
  readonly submitted = signal(false);
  readonly actionError = signal('');
  readonly savedNotice = signal(false);
  /** Somebody else saved this inscription while the person was writing: their text stays until they choose. */
  readonly changedElsewhere = signal(false);
  readonly news = signal('');
  /** The form as it was last read or saved, to know whether something was typed since. */
  private savedInput = '';
  private stopLive: (() => void) | null = null;

  /** The last look before sending: what the document will say of the project. */
  readonly reviewOpen = signal(false);
  /** The signed document withdrawn: the draft keeps its number, numeral and folio. */
  readonly correction = computed(() => this.inscription()?.correction ?? null);
  readonly correctOpen = signal(false);
  readonly correctReason = signal('');
  readonly correctTried = signal(false);
  readonly correcting = signal(false);
  readonly correctError = signal('');
  readonly reasonError = computed(() => (this.correctTried() && this.correctReason().trim().length < 5 ? 'Escribe qué hay que corregir.' : ''));
  readonly reportText = computed(() => [this.reportNumber().trim(), this.reportAcronym().trim()].filter(Boolean).join('-'));

  readonly pdfOpen = signal(false);
  readonly pdfLoading = signal(false);
  readonly pdfError = signal('');
  readonly pdfFile = signal<Blob | null>(null);
  readonly pdfHref = signal('');

  // Beside the form: the last document of the expediente, to review it, or the inscription as it stands.
  readonly documents = computed(() => (this.editable() ? this.expediente()?.documents ?? [] : []));
  readonly lastDocument = computed(() => this.documents()[0] ?? null);
  readonly documentsOpen = signal(false);
  readonly fileLine = fileLine;
  readonly sideOptions = [{ label: 'Documento del SGD', value: 'document' }, { label: 'Inscripción', value: 'inscription' }];
  readonly sideChoice = signal<'document' | 'inscription'>('document');
  readonly side = computed(() => (!this.started() ? 'document' : this.lastDocument() === null ? 'inscription' : this.sideChoice()));

  // The preview of the inscription: the PDF the server builds, not an imitation.
  readonly previewFile = signal<Blob | null>(null);
  readonly previewLoading = signal(false);
  readonly previewError = signal('');
  private previewTimer: ReturnType<typeof setTimeout> | null = null;
  private previewRequest: Subscription | null = null;

  readonly busy = computed(() => this.saving() || this.sending());
  readonly editable = computed(() => {
    const status = this.inscription()?.status;

    return status === undefined || status === 'draft' || status === 'returned';
  });
  readonly found = computed(() => this.expediente() !== null || this.inscription() !== null);
  /** A new inscription goes on only when the headship, or the person it assigned it to, received the expediente. */
  readonly started = computed(() => this.inscription() !== null || (this.expediente() !== null && (this.reception()?.state ?? 'received') === 'received'));
  readonly status = computed(() => inscriptionStatus(this.inscription()));
  /** What it starts from: the saved inscription says it, or the lookup. */
  private readonly origin = computed(() => this.inscription()?.expediente ?? this.expediente());
  /** The internal document of the SGD it starts from; null for an expediente. */
  readonly internal = computed(() => this.origin()?.internal ?? null);
  /** «expediente» or «documento», for the sentences that name it without its number. */
  readonly originWord = computed(() => (this.internal() || (this.asked() && 'document' in this.asked()!) ? 'documento' : 'expediente'));
  readonly expedienteText = computed(() => {
    const saved = this.origin();

    return saved ? expedienteLabel(saved) : null;
  });
  /** «el expediente 6350-2026», «el documento INFORME N° 041-2026…». */
  readonly originText = computed(() => (this.origin() ? originPhrase(this.origin()!) : ''));
  readonly toOriginText = computed(() => (this.origin() ? originPhrase(this.origin()!, 'al') : ''));
  readonly ofOriginText = computed(() => (this.origin() ? originPhrase(this.origin()!, 'del') : ''));
  /** How the server is asked for its files. */
  readonly fileOrigin = computed(() => (this.expediente() ? sgdOrigin(this.expediente()!) : null));
  /**
   * The inscriptions the students already have besides this one: the same project may be entering twice, by its
   * expediente and by an internal document. It is told; sending is not stopped.
   */
  readonly otherInscriptions = computed(() => {
    const own = this.id();
    const students = [this.student(), ...this.coStudents()].filter((student): student is ResearchStudent => student !== null);
    const found = new Map<string, StudentInscription & { student: string; line: string }>();
    const add = (student: string, item: StudentInscription): void => {
      if (item.id === own) return;
      // «expediente 6350-2026 · Firmada · N.° 062-2026 · Jefatura de Arte».
      const line = [item.origin, INSCRIPTION_STATUS[item.status]?.label, item.document ? `N.° ${item.document}` : '', item.headship_label].filter(Boolean).join(' · ');
      found.set(`${item.id}|${student}`, { ...item, student, line });
    };
    // What the saved inscription says counts while its students are still the ones on screen.
    for (const item of this.inscription()?.other_inscriptions ?? []) {
      if (students.some(student => student.name === item.student)) add(item.student, item);
    }
    for (const student of students) {
      for (const item of student.inscriptions ?? []) add(student.name, item);
    }

    return [...found.values()];
  });
  readonly expedienteDate = computed(() => this.inscription()?.expediente.date ?? this.expediente()?.date ?? null);
  readonly expedienteDateText = computed(() => longDate(this.expedienteDate()));
  readonly sameAdviser = computed(() => {
    const first = this.adviser1()?.document_number;

    return first !== undefined && first === this.adviser2()?.document_number;
  });
  readonly head = computed(() => this.heads().find(item => item.headship === this.headship()) ?? null);
  /** The API only names the headships whose book this person keeps: a student of another one is not theirs to register. */
  readonly otherHeadship = computed(() => {
    const headship = this.student()?.headship ?? null;

    return this.editable() && headship !== null && this.heads().length > 0 && this.head() === null;
  });
  /** Changing the applicant may leave the others repeated or of another headship. */
  readonly studentsClash = computed(() => {
    const student = this.student();

    return student !== null && this.coStudents().some(item => item.code === student.code || (item.headship !== null && this.headship() !== null && item.headship !== this.headship()));
  });
  readonly keptLabel = computed(() => this.heads().map(item => item.label).join(' y la '));
  readonly names = computed(() => (this.inscription() ? studentNames(this.inscription()!) : ''));
  readonly documentText = computed(() => (this.inscription() ? documentLabel(this.inscription()!) : ''));

  /** What is still missing before sending, in the words of the form. */
  readonly missing = computed(() => {
    const student = this.student();
    const checks: [string, boolean][] = [
      ['el estudiante', student === null],
      ['la jefatura del estudiante', student !== null && this.headship() === null],
      ['el título profesional', this.professionalTitle().trim() === ''],
      ['el título profesional de cada estudiante', this.coStudents().some(item => !item.professional_title?.trim())],
      ['que los estudiantes sean distintos y de la misma jefatura', this.studentsClash()],
      ['el título del proyecto', this.projectTitle().trim() === ''],
      ['las páginas del proyecto', !this.pages()],
      ['el docente del informe', this.reportTeacher() === null],
      ['el número del informe', this.reportNumber().trim() === ''],
      ['los dos asesores', this.adviser1() === null || this.adviser2() === null || this.sameAdviser()],
    ];

    return checks.filter(([, lacks]) => lacks).map(([label]) => label);
  });

  /** What the preview is drawn from: it changes whenever the document would. */
  private readonly previewKey = computed(() => {
    if (!this.started()) return '';
    const inscription = this.inscription();
    if (!this.editable()) return `saved:${inscription!.id}:${inscription!.status}:${inscription!.document?.number ?? ''}`;
    const expediente = inscription?.expediente ?? this.expediente();
    const origin = expediente?.internal
      ? { sgd_document: expediente.internal.id }
      : { expediente_year: expediente?.year, expediente_number: expediente?.number, expediente_date: expediente?.date ?? null };

    return JSON.stringify({ inscription_id: this.id(), ...origin, ...this.input() });
  });

  constructor() {
    // The preview is the real PDF, so it is asked for only once the office stops typing.
    effect(() => {
      const key = this.previewKey();
      untracked(() => this.schedulePreview(key));
    });
  }

  ngOnInit(): void {
    this.service.heads().subscribe({
      next: response => {
        this.heads.set(response.payload.data ?? []);
        this.canChooseHeadship.set((response.payload as { can_choose_headship?: boolean }).can_choose_headship === true);
      },
      error: () => this.heads.set([]),
    });

    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id > 0) {
      this.id.set(id);
      this.sideChoice.set('inscription');
      this.load();
      this.listenLive(id);

      return;
    }
    this.takeFromSgd();
  }

  ngOnDestroy(): void {
    this.releasePdf();
    this.cancelPreview();
  }

  load(): void {
    const id = this.id();
    if (id === null) return;
    this.loading.set(true);
    this.loadError.set('');
    this.changedElsewhere.set(false);
    this.service.get(id).subscribe({
      next: response => {
        this.loading.set(false);
        this.apply(response.payload.data);
        if (this.editable()) this.lookUpSaved();
      },
      error: error => {
        this.loading.set(false);
        this.loadError.set(apiMessage(error, 'No se pudo cargar la inscripción. Revisa tu conexión e inténtalo de nuevo.'));
      },
    });
  }

  /** Something changed in this inscription: shows it, unless that would erase what the person is writing. */
  refresh(): void {
    const id = this.id();
    if (id === null || this.loading() || this.busy() || this.retrying()) return;
    this.service.get(id).subscribe({
      next: response => {
        const fresh = response.payload.data;
        const shown = this.inscription();
        if (this.busy() || !shown || this.version(fresh) === this.version(shown)) return;
        const editable = fresh.status === 'draft' || fresh.status === 'returned';
        if (editable && this.editable() && JSON.stringify(this.input()) !== this.savedInput) {
          this.changedElsewhere.set(true);

          return;
        }
        if (fresh.status !== shown.status) {
          this.confirmation.close();
          this.savedNotice.set(false);
          this.news.set(!editable && this.editable() ? 'Otra persona acaba de enviar esta inscripción a firma.' : '');
        }
        this.changedElsewhere.set(false);
        this.loadError.set('');
        this.apply(fresh);
        if (editable && !this.expediente()) this.lookUpSaved();
      },
      error: error => {
        // Deleted by somebody else. Any other failure is a matter of the next notice.
        if (error?.status === 404) {
          this.stopLive?.();
          this.confirmation.close();
          this.loadError.set('Otra persona eliminó este borrador. Vuelve al libro de inscripciones.');
        }
      },
    });
  }

  /**
   * The expediente of the address, or the internal document (`documento`: a row of it in the SGD), looked up at once.
   * Anything that is not a number and a year, or a row, is ignored.
   */
  private takeFromSgd(): void {
    const query = this.route.snapshot.queryParamMap;
    const document = query.get('documento') ?? '';
    if (/^[1-9]\d{0,9}$/.test(document)) {
      this.searchExpediente(true, { document: Number(document) });

      return;
    }
    const number = query.get('expediente') ?? '';
    const year = query.get('anio') ?? '';
    if (!/^[1-9]\d{0,6}$/.test(number) || !/^20\d{2}$/.test(year)) return;
    this.expNumber.set(Number(number));
    this.expYear.set(Number(year));
    this.searchExpediente(true);
  }

  toBook(): void {
    this.router.navigate(this.bookLink);
  }

  searchExpediente(fromSgd = false, document: SgdOrigin | null = null): void {
    this.fromSgd.set(fromSgd);
    // A document the SGD sent is not something typed: the number and the year have nothing to complain about.
    this.searched.set(document === null);
    const number = this.expNumber();
    const year = this.expYear();
    const origin = document ?? (number && year ? { year, number } : null);
    if (!origin || this.searching()) return;
    this.asked.set(origin);

    this.searching.set(true);
    this.expError.set('');
    this.existing.set(null);
    this.expediente.set(null);
    this.reception.set(null);
    this.recheckNote.set('');
    this.student.set(null);
    this.coStudents.set([]);
    this.service.expediente(origin).subscribe({
      next: response => {
        this.searching.set(false);
        this.showLookup(response.payload.data);
      },
      error: error => {
        this.searching.set(false);
        this.expError.set(apiMessage(error, 'No se pudo consultar el SGD. Intenta de nuevo en unos minutos.'));
      },
    });
  }

  /** Asks the SGD again whether it was received, without losing what is on screen. */
  recheck(): void {
    const shown = this.expediente();
    const origin = shown && sgdOrigin(shown);
    if (!shown || !origin || this.rechecking()) return;
    this.rechecking.set(true);
    this.recheckNote.set('');
    this.service.expediente(origin).subscribe({
      next: response => {
        this.rechecking.set(false);
        // Another expediente was searched while the answer travelled.
        if (this.expediente() !== shown) return;
        this.showLookup(response.payload.data);
        if (!this.started() && !this.existing()) this.recheckNote.set('Comprobado ahora: sigue igual.');
      },
      error: error => {
        this.rechecking.set(false);
        this.recheckNote.set(apiMessage(error, 'No se pudo consultar el SGD. Intenta de nuevo en unos minutos.'));
      },
    });
  }

  chooseStudent(student: ResearchStudent | null): void {
    if (!student) return;
    this.student.set(student);
    this.chosenHeadship.set(null);
    this.professionalTitle.set(student.professional_title ?? '');
    this.changingStudent.set(false);
    this.studentSearchError.set('');
  }

  changeStudent(): void {
    this.changingStudent.set(true);
  }

  searchStudents(event: AutoCompleteCompleteEvent): void {
    this.studentSearchError.set('');
    this.service.students(event.query.trim()).subscribe({
      next: response => this.studentSuggestions.set(response.payload.data ?? []),
      error: error => {
        this.studentSuggestions.set([]);
        this.studentSearchError.set(apiMessage(error, 'No se pudo buscar en el Core. Intenta de nuevo en unos minutos.'));
      },
    });
  }

  searchStaff(event: AutoCompleteCompleteEvent): void {
    this.service.staff(event.query.trim()).subscribe({
      next: response => {
        this.staffSearchError.set('');
        this.staffSuggestions.set(response.payload.data ?? []);
      },
      error: error => {
        this.staffSearchError.set(error?.status === 401 ? 'Tu sesión terminó. Vuelve a ingresar para continuar.' : 'Intenta de nuevo en unos minutos.');
        this.staffSuggestions.set([]);
      },
    });
  }

  /** The autocomplete gives the typed text until an option is chosen: only a chosen person counts. */
  setStaff(field: StaffField, value: ResearchStaffOption | string | null): void {
    const target = field === 'report' ? this.reportTeacher : field === 'adviser1' ? this.adviser1 : this.adviser2;
    const person = value && typeof value === 'object' ? value : null;
    // Another teacher has another acronym: the one written belonged to the previous one.
    if (field === 'report' && person?.document_number !== target()?.document_number) {
      this.reportPicked.set(person !== null);
      this.reportAcronym.set('');
    }
    target.set(person);
  }

  staffError(field: StaffField, label: string): string {
    const value = field === 'report' ? this.reportTeacher() : field === 'adviser1' ? this.adviser1() : this.adviser2();
    if (field === 'adviser2' && this.sameAdviser()) return 'Elige a otra persona: los dos asesores deben ser distintos.';

    return this.submitted() && value === null ? `Busca y elige ${label}.` : '';
  }

  required(value: string, message: string): string {
    return this.submitted() && value.trim() === '' ? message : '';
  }

  save(): void {
    if (this.busy() || !this.editable() || !this.started()) return;
    this.saving.set(true);
    this.actionError.set('');
    this.savedNotice.set(false);
    this.persist().subscribe({
      next: response => {
        this.saving.set(false);
        this.afterSave(response.payload.data);
        this.savedNotice.set(true);
      },
      error: error => {
        this.saving.set(false);
        this.actionError.set(apiMessage(error, 'No se pudo guardar el borrador. Inténtalo de nuevo.'));
      },
    });
  }

  askSend(): void {
    this.submitted.set(true);
    this.savedNotice.set(false);
    if (this.missing().length > 0 || this.busy()) return;
    this.reviewOpen.set(true);
  }

  confirmSend(): void {
    this.reviewOpen.set(false);
    this.send();
  }

  askCorrect(): void {
    this.correctReason.set('');
    this.correctTried.set(false);
    this.correctError.set('');
    this.correctOpen.set(true);
  }

  /** The signed document leaves the SGD and the form opens again with the same data and numbers. */
  correct(): void {
    const id = this.id();
    this.correctTried.set(true);
    if (id === null || this.correcting() || this.reasonError()) return;
    this.correcting.set(true);
    this.correctError.set('');
    this.service.correct(id, this.correctReason().trim()).subscribe({
      next: response => {
        this.correcting.set(false);
        this.correctOpen.set(false);
        this.submitted.set(false);
        this.apply(response.payload.data);
        this.lookUpSaved();
      },
      error: error => {
        this.correcting.set(false);
        this.correctError.set(apiMessage(error, 'No se pudo anular el documento. Inténtalo de nuevo.'));
      },
    });
  }

  askDelete(): void {
    const id = this.id();
    if (id === null || this.busy()) return;
    this.confirmation.confirm({
      header: 'Eliminar borrador',
      message: `Se elimina este borrador. El ${this.originWord()} queda libre para inscribirlo de nuevo.`,
      acceptLabel: 'Eliminar',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.service.remove(id).subscribe({
        next: () => this.router.navigate(this.bookLink),
        error: error => this.actionError.set(apiMessage(error, 'No se pudo eliminar el borrador.')),
      }),
    });
  }

  /** After the signature, when the SGD did not take the signed PDF: tries again without signing again. */
  retryAttachment(): void {
    const id = this.id();
    if (id === null || this.retrying()) return;
    this.retrying.set(true);
    this.actionError.set('');
    this.service.attach(id).subscribe({
      next: response => {
        this.retrying.set(false);
        this.apply(response.payload.data);
      },
      error: error => {
        this.retrying.set(false);
        this.actionError.set(apiMessage(error, 'El SGD todavía no recibe el documento. Inténtalo en unos minutos.'));
      },
    });
  }

  openPdf(): void {
    const id = this.id();
    if (id === null) return;
    this.pdfOpen.set(true);
    this.pdfLoading.set(true);
    this.pdfError.set('');
    this.releasePdf();
    this.service.pdf(id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        this.pdfHref.set(url);
        this.pdfFile.set(blob);
        this.pdfLoading.set(false);
      },
      error: () => {
        this.pdfLoading.set(false);
        this.pdfError.set('No se pudo generar el documento. Inténtalo de nuevo en unos minutos.');
      },
    });
  }

  staffLine(person: ResearchStaffOption): string {
    return [person.document_number, person.position, person.office].filter(Boolean).join(' · ');
  }

  private send(): void {
    this.sending.set(true);
    this.actionError.set('');
    this.persist().subscribe({
      next: saved => {
        this.afterSave(saved.payload.data);
        this.service.send(saved.payload.data.id).subscribe({
          next: response => {
            this.sending.set(false);
            this.apply(response.payload.data);
          },
          error: error => {
            this.sending.set(false);
            this.actionError.set(apiMessage(error, 'No se pudo enviar a firma. Inténtalo de nuevo.'));
          },
        });
      },
      error: error => {
        this.sending.set(false);
        this.actionError.set(apiMessage(error, 'No se pudo guardar la inscripción. Inténtalo de nuevo.'));
      },
    });
  }

  private schedulePreview(key: string): void {
    this.cancelPreview();
    if (key === '') return;
    this.previewLoading.set(true);
    this.previewTimer = setTimeout(() => {
      const source = key.startsWith('saved:') ? this.service.pdf(this.id()!) : this.service.preview(JSON.parse(key));
      this.previewRequest = source.subscribe({
        next: blob => {
          this.previewFile.set(blob);
          this.previewError.set('');
          this.previewLoading.set(false);
        },
        error: () => {
          this.previewError.set('No se pudo generar la vista previa. Los datos no se pierden; se intentará de nuevo al cambiar algo.');
          this.previewLoading.set(false);
        },
      });
    }, 900);
  }

  private cancelPreview(): void {
    if (this.previewTimer !== null) clearTimeout(this.previewTimer);
    this.previewTimer = null;
    this.previewRequest?.unsubscribe();
    this.previewRequest = null;
  }

  /** What the form holds, as the server takes it. */
  private input(): InscriptionInput {
    const report = this.reportTeacher();

    return {
      student_code: this.student()?.code ?? null,
      ...(this.student() && !this.student()!.headship && this.canChooseHeadship() ? { headship: this.chosenHeadship() } : {}),
      professional_title: this.professionalTitle().trim() || null,
      co_students: this.coStudents().map(student => ({ code: student.code, professional_title: student.professional_title?.trim() || null })),
      project_title: this.projectTitle().trim() || null,
      project_file: this.projectFile(),
      project_pages: this.pages(),
      report: report ? { document_number: report.document_number, number: this.reportNumber().trim() || null, acronym: this.reportAcronym().trim() || null } : null,
      advisers: this.sameAdviser() ? [] : [this.adviser1(), this.adviser2()].filter((person): person is ResearchStaffOption => person !== null).map(person => ({ document_number: person.document_number })),
    };
  }

  private persist(): Observable<ApiData<ResearchInscription>> {
    const body = this.input();
    const id = this.id();
    const expediente = this.expediente();

    if (id !== null) return this.service.update(id, body);

    return this.service.create(expediente!.internal ? { ...body, sgd_document: expediente!.internal.id } : { ...body, expediente_year: expediente!.year!, expediente_number: expediente!.number! });
  }

  /** A new draft gets its own address without leaving the screen. */
  private afterSave(saved: ResearchInscription): void {
    if (this.id() === null) {
      this.id.set(saved.id);
      this.listenLive(saved.id);
      this.location.replaceState(`/${PATHS.degreesTitles.path}/${PATHS.degreesTitles.researchProjects.path}/${saved.id}`);
    }
    this.inscription.set(saved);
    this.savedInput = JSON.stringify(this.input());
    this.changedElsewhere.set(false);
    this.news.set('');
  }

  private listenLive(id: number): void {
    this.stopLive = liveRefresh(this.realtime, this.destroyRef, { channels: [{ name: `research-projects.${id}`, event: '.changed' }], refresh: () => this.refresh() });
  }

  private version(inscription: ResearchInscription): string {
    return [inscription.status, inscription.updated_at, inscription.document?.number, inscription.numeral].join('|');
  }

  private apply(inscription: ResearchInscription): void {
    this.inscription.set(inscription);
    this.student.set(inscription.student);
    this.chosenHeadship.set(inscription.student?.headship ? null : inscription.headship);
    this.professionalTitle.set(inscription.professional_title ?? '');
    this.coStudents.set(inscription.co_students ?? []);
    this.projectTitle.set(inscription.project_title ?? '');
    this.pages.set(inscription.project_pages);
    this.projectFile.set(inscription.project_file);
    this.reportPicked.set(false);
    this.reportTeacher.set(inscription.report);
    this.reportNumber.set(inscription.report?.number ?? '');
    this.reportAcronym.set(inscription.report?.acronym ?? '');
    this.adviser1.set(inscription.advisers[0] ?? null);
    this.adviser2.set(inscription.advisers[1] ?? null);
    this.savedInput = JSON.stringify(this.input());
  }

  /** A saved draft shows its expediente again (applicant, files) and offers the students found for it. */
  private lookUpSaved(): void {
    const saved = this.inscription()?.expediente;
    const origin = saved && sgdOrigin(saved);
    if (!origin) return;
    this.service.expediente(origin).subscribe({
      next: response => {
        this.expediente.set(response.payload.data.expediente);
        this.reception.set(response.payload.data.reception);
        this.makesReport.set(response.payload.data.makes_report === true);
        this.offerStudents(response.payload.data.students, response.payload.data.students_searched_by, response.payload.data.core_unavailable);
      },
      error: () => undefined,
    });
  }

  private showLookup(data: ExpedienteLookup): void {
    if (data.inscription) {
      // From the SGD there is nothing to choose: the one it already has is what the office wants to see.
      if (this.fromSgd()) {
        this.router.navigate([...this.bookLink, data.inscription.id], { replaceUrl: true });

        return;
      }
      this.expediente.set(null);
      this.reception.set(null);
      this.existing.set(data.inscription);

      return;
    }
    this.expediente.set(data.expediente);
    this.reception.set(data.reception);
    this.makesReport.set(data.makes_report === true);
    this.offerStudents(data.students, data.students_searched_by, data.core_unavailable);
    this.projectFile.set(data.expediente.project_file?.name ?? null);
    this.pages.set(data.expediente.project_file?.pages ?? null);
    if (data.students.length === 1) this.chooseStudent(data.students[0]);
  }

  private offerStudents(students: ResearchStudent[], by: 'document' | 'name' | null, coreUnavailable: boolean): void {
    this.candidates.set(students);
    this.searchedBy.set(by);
    this.coreUnavailable.set(coreUnavailable);
  }

  private releasePdf(): void {
    if (this.pdfHref()) URL.revokeObjectURL(this.pdfHref());
    this.pdfHref.set('');
    this.pdfFile.set(null);
  }
}
