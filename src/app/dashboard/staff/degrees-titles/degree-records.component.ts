import {HttpErrorResponse} from '@angular/common/http';
import {Component, DestroyRef, OnInit, inject} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Subject, debounceTime} from 'rxjs';
import {IconFieldModule} from 'primeng/iconfield';
import {InputIconModule} from 'primeng/inputicon';
import {OverlayBadgeModule} from 'primeng/overlaybadge';
import {ActivatedRoute} from '@angular/router';
import {FormsModule} from '@angular/forms';
import {DatePipe, NgFor, NgIf} from '@angular/common';
import {ButtonModule} from 'primeng/button';
import {CheckboxModule} from 'primeng/checkbox';
import {DialogModule} from 'primeng/dialog';
import {TableModule} from 'primeng/table';
import {TagModule} from 'primeng/tag';
import {TooltipModule} from 'primeng/tooltip';
import {InputTextModule} from 'primeng/inputtext';
import {Select} from 'primeng/select';
import {DatePicker} from 'primeng/datepicker';
import {ListboxModule} from 'primeng/listbox';
import {ConfirmDialogModule} from 'primeng/confirmdialog';
import {ConfirmationService} from 'primeng/api';
import {InputNumberModule} from 'primeng/inputnumber';
import {FieldsetModule} from 'primeng/fieldset';
import {MessageModule} from 'primeng/message';
import {ProgressBarModule} from 'primeng/progressbar';
import {STATUS} from '../../../core/constants/api-status.constants';
import {
  DegreeCatalogOption,
  DegreeAcademicCareer,
  DegreeAcademicDenomination,
  DegreeAcademicFaculty,
  DegreeAcademicProgram,
  DegreeRecord,
  DegreeRecordPayload,
  DegreeEditLockInfo,
  DegreeStudentCandidate,
  DegreeStudentSearchStatus,
  CoreAcademicStudentCandidate,
  DegreeBulkProcess,
  DegreeResolvedIdentity,
  DegreeManualAcademicProfilePayload,
  ManualAcademicCodeStatus,
  InstitutionalIdentityLookup,
  DegreesTitlesService,
  StaleSnapshotWarning,
  DegreeRecordCardFilter,
  DegreeRecordsSummary,
} from '../../../services/degrees-titles.service';
import {NotificationService} from '../../../services/notification.service';
import {changeValue, fieldLabel, snapshotLabel, snapshotSeverity, properCase, staleImpact, staleReason, staleSummary} from './degree-general-data.util';
import {
  coreCandidateAcademicLine,
  coreCandidateDocumentLine,
  denominationForDegreeType,
  identityNotFoundNote,
  identitySourceLabel,
  institutionalIdentityDisplayStatus,
  isProfileGenderResolved,
  diplomaStatus,
  obtainmentModalityForType,
  obtainmentModalityOptions,
  resolveDegreeDenomination,
  summaryPercent,
  TITLE_OBTAINMENT_MODALITY,
  toggleCardFilter,
  resolvedGenderLabel,
} from './degree-diploma.utils';
import {AppLucideIconComponent} from '../../../core/components/lucide-icon/lucide-icon.component';
import {lucideClass} from '../../../core/utils/lucide-icon.util';
import {LucideClassPipe} from '../../../core/pipes/lucide-class.pipe';
import {DegreeSuneduExportDialogComponent, SuneduExportReviewRequest} from './degree-sunedu-export-dialog.component';
import {LiveStatusComponent} from '../../../core/realtime/live-status.component';
import {liveRefresh} from '../../../core/realtime/live-refresh';
import {RealtimeService} from '../../../core/realtime/realtime.service';
import {LoginService} from '../../../services/login.service';
import {DegreeEditingBadgeComponent} from './degree-editing-badge.component';
import {DegreeEditLockKeeper, blockingLock, lockLabel, lockedError, lockTooltip, nextLockExpiry, staleError} from './degree-edit-lock';
import {RecordFieldChange, mergeRecordChanges} from './degree-record-merge';

@Component({
  selector: 'app-degree-records',
  standalone: true,
  imports: [LucideClassPipe, AppLucideIconComponent, 
    FormsModule, DatePipe, NgFor, NgIf, ButtonModule, CheckboxModule, DialogModule, TableModule, TagModule, TooltipModule,
    InputTextModule, Select, DatePicker, ListboxModule, ConfirmDialogModule, InputNumberModule, FieldsetModule, MessageModule, ProgressBarModule, IconFieldModule, InputIconModule, OverlayBadgeModule, DegreeSuneduExportDialogComponent,
    LiveStatusComponent, DegreeEditingBadgeComponent,
  ],
  providers: [ConfirmationService],
  templateUrl: './degree-records.component.html',
  styleUrl: './degree-records.component.css',
})
export class DegreeRecordsComponent implements OnInit {
  readonly snapshotLabel = snapshotLabel;
  readonly staleReason = staleReason;
  readonly properCase = properCase;
  readonly staleImpact = staleImpact;
  readonly staleSummary = staleSummary;
  readonly snapshotSeverity = snapshotSeverity;
  readonly fieldLabel = fieldLabel;
  readonly changeValue = changeValue;
  readonly diplomaStatus = diplomaStatus;

  staleDialogVisible = false;
  staleAccepted = false;
  staleWarning: StaleSnapshotWarning | null = null;
  pendingPayload: DegreeRecordPayload | null = null;
  private readonly conditionalSuneduFields = [
    {key: 'RESO_NUM_DUP_NUE', type: 'text'}, {key: 'RESO_FEC_DUP_NUE', type: 'date'},
    {key: 'DIPL_FEC_DUP_NUE', type: 'date'}, {key: 'PROC_REV_PAIS', type: 'text'},
    {key: 'PROC_REV_UNIV', type: 'text'}, {key: 'PROC_REV_GRADO', type: 'text'},
    {key: 'CRIT_REV', type: 'text'},
  ];
  readonly genderOptions = [{label: 'Masculino', value: 'M'}, {label: 'Femenino', value: 'F'}];
  readonly suneduGroups = [
    {legend: 'Información académica', fields: [
      this.field('ESC_POS', 'Escuela de posgrado'), this.dateField('MATRI_FEC', 'Fecha de matrícula'),
      this.dateField('EGRES_FEC', 'Fecha de egreso'), this.field('PROC_BACH', 'Procedencia del bachiller'),
      this.field('PROC_INST_ORIG', 'Institución de origen'), this.field('PROC_TITULO_PED', 'Título pedagógico de procedencia'),
      this.field('PROG_ESTU', 'Programa de estudios'), this.numberField('NUM_CRED', 'Número de créditos'),
      this.selectField('MOD_EST', 'Modalidad de estudios', [
        {label: 'Presencial', value: 'P'}, {label: 'Semipresencial', value: 'S'}, {label: 'A distancia', value: 'D'},
      ]),
    ]},
    {legend: 'Investigación y sustentación', fields: [
      this.field('REG_METADATO', 'Registro de metadatos'), this.field('TRAB_INV', 'Trabajo de investigación'),
      this.selectField('REQ_IDM', 'Requisito de idioma', this.yesNoOptions()),
      this.field('PROG_ACREDIT', 'Programa acreditado'), this.dateField('FEC_INICIO_ACREDIT', 'Inicio de acreditación'),
      this.dateField('FEC_FIN_ACREDIT', 'Fin de acreditación'), this.dateField('FEC_INI_TRA_TIT', 'Inicio del trámite'),
      this.selectField('TRAB_INVEST_ORIGINAL', 'Trabajo original', this.yesNoOptions()),
      this.field('MEC_UTI', 'Mecanismo utilizado'), this.field('DEP_VER_ORIG', 'Dependencia que verificó originalidad'),
    ]},
    {legend: 'Duplicados, oficio y modificaciones', fields: [
      this.field('REG_OFICIO', 'Número de oficio'),
      this.dateField('FEC_MAT_MOD', 'Fecha de matrícula modificada'),
      this.dateField('FEC_INICIO_MOD', 'Inicio de modificación'), this.dateField('FEC_FIN_MOD', 'Fin de modificación'),
    ]},
  ];
  records: DegreeRecord[] = [];
  selectedRecords: DegreeRecord[] = [];
  bulkProcess: DegreeBulkProcess | null = null;
  bulkDialogVisible = false;
  bulkStarting = false;
  calls: DegreeCatalogOption[] = [];
  filterCalls: DegreeCatalogOption[] = [];
  degreeTypes: DegreeCatalogOption[] = [];
  issueTypes: DegreeCatalogOption[] = [];
  obtainmentModalityLabels: string[] = [];
  readonly titleObtainmentModality = TITLE_OBTAINMENT_MODALITY;
  readonly identityNotFoundNote = identityNotFoundNote;
  readonly identitySourceLabel = identitySourceLabel;
  readonly summaryPercent = summaryPercent;
  summary: DegreeRecordsSummary | null = null;
  cardFilter: DegreeRecordCardFilter = {};
  idTypes: DegreeCatalogOption[] = [];
  catalogGenders: DegreeCatalogOption[] = [];
  campuses: DegreeCatalogOption[] = [];
  academicTree: DegreeAcademicFaculty[] = [];
  suneduSchemaVersion = '';
  diplomaDefaults = {university_name: '', institution_code: '', authorities: [] as {name: string; role: string; short_role?: string}[]};
  students: DegreeStudentCandidate[] = [];
  coreCandidates: CoreAcademicStudentCandidate[] = [];
  syncingCoreCandidateCode: string | null = null;
  selectedStudent: DegreeStudentCandidate | null = null;
  selectedCallId: number | null = null;
  search = '';
  /** The padrón filters while the person types; `searchPending` shows the small spinner only for a typed search. */
  searchPending = false;
  exportVisible = false;
  private readonly searchChanges = new Subject<void>();
  private requestSeq = 0;
  private readonly destroyRef = inject(DestroyRef);
  private readonly realtime = inject(RealtimeService);
  private readonly loginService = inject(LoginService);
  private readonly lockKeeper = new DegreeEditLockKeeper(inject(DegreesTitlesService), this.destroyRef, message => this.notifyBusy(message));
  /** The channel the padrón listens to now: the selected call, or every call. */
  private liveChannel: string | null = null;
  private stopLive: (() => void) | null = null;
  private lockExpiryTimer: ReturnType<typeof setTimeout> | null = null;
  /** The dialog fields as they were when the record was read (or last merged), to tell what this person changed from what changed meanwhile. */
  private editBase: DegreeRecordPayload | null = null;
  /** The updated_at of the record the dialog is based on; the API refuses the save if the record changed after it. */
  private editVersion: string | null = null;
  /** Rows somebody just changed, by record id. */
  readonly recentRecords = new Map<number, {by: string | null; flash: boolean}>();
  /** «Mientras editabas, …»: what changed meanwhile and was taken into the form. */
  syncNotice: {title: string; changes: RecordFieldChange[]} | null = null;
  /** Somebody saved the same fields this person changed (only if a lock expired): nothing was saved; choose. */
  recordConflict: {changes: RecordFieldChange[]; fresh: DegreeRecord} | null = null;
  studentSearch = '';
  page = 1;
  perPage = 15;
  total = 0;
  loading = false;
  searchingStudents = false;
  studentSearchCompleted = false;
  studentSearchStatus: DegreeStudentSearchStatus | null = null;
  identityDni = '';
  identityDniTouched = false;
  resolvingStudentIdentity = false;
  resolvedStudentIdentity: DegreeResolvedIdentity | null = null;
  identityResolutionStatus: 'identity_found' | 'identity_not_found' | 'technical_error' | null = null;
  manualAcademicVisible = false;
  manualAcademicSaving = false;
  manualCodeChecking = false;
  manualCodeStatus: ManualAcademicCodeStatus | null = null;
  manualAcademicCreated = false;
  createdManualCandidate: DegreeStudentCandidate | null = null;
  manualAcademic: DegreeManualAcademicProfilePayload = this.emptyManualAcademicProfile();
  manualStudentDialogVisible = false;
  savingManualStudent = false;
  officialStudentCode = '';
  officialCodeReason = '';
  officialCodeAttempted = false;
  manualStudentAttempted = false;
  saveAttempted = false;
  studentSearchError = '';
  confirmingStudentCode = false;
  saving = false;
  revalidationEnabled = false;
  dialogVisible = false;
  editing: DegreeRecord | null = null;
  linkDialogVisible = false;
  generatedLink = '';
  generatedLinkExpiresAt: string | null = null;
  generatingLinkId: number | null = null;
  identityDialogVisible = false;
  identityLookup: InstitutionalIdentityLookup | null = null;
  identityRecord: DegreeRecord | null = null;
  checkingIdentityId: number | null = null;
  confirmingIdentity = false;
  sendingEmailId: number | null = null;
  downloadingPdfId: number | null = null;
  form = this.emptyForm();
  manualStudent: any = this.emptyManualStudent();

  constructor(
    private service: DegreesTitlesService,
    private notifications: NotificationService,
    private confirmationService: ConfirmationService,
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.search = this.route.snapshot.queryParamMap.get('search') ?? '';
    this.searchChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadRecords(1));
    this.loadCatalogs();
    this.destroyRef.onDestroy(() => {
      this.stopLive?.();
      if (this.lockExpiryTimer !== null) clearTimeout(this.lockExpiryTimer);
    });
  }

  /**
   * Live: the padrón listens to the selected call (or to every call when none is selected). A notice refreshes the rows, the summary and
   * the calls quietly; while a record's dialog is open, what changed in it meanwhile is brought into the form.
   */
  private listenLive(): void {
    const channel = this.selectedCallId ? `degree-calls.${this.selectedCallId}` : 'degree-calls';
    if (channel === this.liveChannel) return;
    this.stopLive?.();
    this.liveChannel = channel;
    const stopRefresh = liveRefresh(this.realtime, this.destroyRef, {
      channels: [{name: channel, event: '.changed'}],
      refresh: () => this.refreshQuietly(),
    });
    const stopNotices = this.realtime.listen<{call_id: number; record_id: number | null; by: string | null}>(channel, '.changed', notice => {
      if (notice?.record_id) this.markRecordChanged(notice.record_id, notice.by);
    });
    this.stopLive = () => {
      stopRefresh();
      stopNotices();
    };
  }

  /** A live refresh: the same page and filters, no loading veil. */
  private refreshQuietly(): void {
    this.loadRecords(this.page, true);
    this.refreshCalls();
  }

  private markRecordChanged(recordId: number, by: string | null): void {
    if (this.dialogVisible && this.editing?.id === recordId) return;
    this.recentRecords.set(recordId, {by: by ? `Actualizado por ${by} · ahora` : null, flash: true});
    setTimeout(() => {
      const current = this.recentRecords.get(recordId);
      if (current) current.flash = false;
    }, 2500);
    setTimeout(() => this.recentRecords.delete(recordId), 9000);
  }

  onSearchChange(): void {
    this.searchPending = true;
    this.searchChanges.next();
  }

  /** Enter (a barcode reader ends with it) searches at once instead of waiting for the pause. */
  searchNow(): void {
    this.searchPending = true;
    this.loadRecords(1);
  }

  get selectedCallExports(): number {
    return this.filterCalls.find(call => call.id === this.selectedCallId)?.exports_count ?? 0;
  }

  exportTooltip(): string {
    if (!this.selectedCallId) return 'Elija una convocatoria para exportar';
    const name = this.filterCalls.find(call => call.id === this.selectedCallId)?.name;
    return name ? `Exportar a SUNEDU · ${name}` : 'Exportar a SUNEDU';
  }

  openExport(): void {
    if (this.selectedCallId) this.exportVisible = true;
  }

  /** «Completar» in the export dialog: this padrón, filtered by that person. */
  reviewRecord(request: SuneduExportReviewRequest): void {
    this.selectedCallId = request.callId;
    this.search = request.search;
    this.searchNow();
  }

  /** After an export the call's status and counter changed: refresh the lists without moving the selected call. */
  refreshCalls(): void {
    this.service.getRecordCatalogs().subscribe(response => {
      this.calls = response.data.open_calls ?? [];
      this.filterCalls = response.data.all_calls ?? this.calls;
    });
  }

  loadCatalogs(): void {
    this.service.getRecordCatalogs().subscribe({
      next: response => {
        this.calls = response.data.open_calls ?? [];
        this.filterCalls = response.data.all_calls ?? this.calls;
        const requestedCallId = Number(this.route.snapshot.queryParamMap.get('call_id'));
        this.selectedCallId = requestedCallId > 0 && this.filterCalls.some(call => call.id === requestedCallId)
          ? requestedCallId
          : this.calls[0]?.id ?? null;
        this.degreeTypes = (response.data.degree_types ?? [])
          .filter(type => ['bachelor', 'professional_title'].includes(type.value ?? ''));
        this.issueTypes = response.data.diploma_issue_types ?? [];
        this.obtainmentModalityLabels = (response.data.degree_obtainment_modalities ?? []).map(option => option.label ?? '');
        this.idTypes = response.data.id_types ?? [];
        this.catalogGenders = response.data.genders ?? [];
        this.campuses = response.data.campuses ?? [];
        this.academicTree = response.data.academic_tree ?? [];
        this.suneduSchemaVersion = response.data.sunedu_schema?.version ?? '';
        this.diplomaDefaults = response.data.diploma_defaults ?? this.diplomaDefaults;
        this.loadRecords(1);
      },
      error: error => {
        this.notifications.notifyApiData(error);
        this.loadRecords(1);
      },
    });
  }

  /** `quiet`: a live refresh, without the loading veil and without moving the page. */
  loadRecords(page = 1, quiet = false): void {
    this.listenLive();
    if (!quiet) this.loading = true;
    const seq = ++this.requestSeq;
    if (page === 1 || quiet) this.loadSummary();
    this.service.listRecords({call_id: this.selectedCallId, search: this.search.trim(), ...this.cardFilter, page, per_page: this.perPage})
      .subscribe({
        next: response => {
          if (seq !== this.requestSeq) return;
          this.loading = false;
          this.searchPending = false;
          this.records = response.data ?? [];
          this.total = response.meta?.total ?? 0;
          this.page = response.meta?.current_page ?? page;
          this.scheduleLockExpiry();
          this.syncOpenRecord();
        },
        error: error => {
          if (seq !== this.requestSeq) return;
          this.loading = false;
          this.searchPending = false;
          if (!quiet) this.notifications.notifyApiData(error);
        },
      });
  }

  /** Numbers of the selected call; hidden while no call is selected or the request has not answered. */
  loadSummary(): void {
    const callId = this.selectedCallId;
    if (!callId) {
      this.summary = null;
      return;
    }
    this.service.getRecordsSummary(callId).subscribe({
      next: response => {
        if (callId === this.selectedCallId) this.summary = response.payload?.data ?? null;
      },
      error: () => {
        if (callId === this.selectedCallId) this.summary = null;
      },
    });
  }

  applyCardFilter<K extends keyof DegreeRecordCardFilter>(key: K, value: NonNullable<DegreeRecordCardFilter[K]>): void {
    this.cardFilter = toggleCardFilter(this.cardFilter, key, value);
    this.loadRecords(1);
  }

  isCardFilterActive<K extends keyof DegreeRecordCardFilter>(key: K, value: NonNullable<DegreeRecordCardFilter[K]>): boolean {
    return this.cardFilter[key] === value;
  }

  clearCardFilter(): void {
    this.cardFilter = {};
    this.loadRecords(1);
  }

  get hasCardFilter(): boolean {
    return Object.keys(this.cardFilter).length > 0;
  }

  onPageChange(event: {first?: number; rows?: number}): void {
    this.perPage = event.rows ?? this.perPage;
    this.loadRecords(Math.floor((event.first ?? 0) / this.perPage) + 1);
  }

  clearFilters(): void {
    this.search = '';
    this.selectedCallId = null;
    this.cardFilter = {};
    this.loadRecords(1);
  }

  openCreate(): void {
    if (!this.calls.length) {
      return;
    }
    this.saveAttempted = false;
    this.editing = null;
    this.selectedStudent = null;
    this.students = [];
    this.studentSearch = '';
    this.studentSearchCompleted = false;
    this.studentSearchStatus = null;
    this.resetIdentityResolution();
    this.revalidationEnabled = false;
    this.officialStudentCode = '';
    this.officialCodeReason = '';
    this.officialCodeAttempted = false;
    this.form = this.emptyForm();
    this.form.degree_call_id = this.selectedCallId ?? this.calls[0].id;
    this.form.diploma_issue_type_id = this.issueTypes[0]?.id ?? null;
    this.dialogVisible = true;
  }

  /** Takes the student's edit lock first: if somebody else has it open, the dialog does not open and says who. */
  openEdit(record: DegreeRecord): void {
    if (!this.canModify(record)) return;
    this.lockKeeper.acquire('record', record.id).subscribe(result => {
      if (!result.held) {
        this.notifyBusy(result.message);
        this.loadRecords(this.page, true);
        return;
      }
      this.fillEditForm(record);
      this.dialogVisible = true;
    });
  }

  /** The dialog closed (saved, cancelled or the X): the lock goes so the others can edit. */
  onRecordDialogHide(): void {
    if (this.lockKeeper.current?.type === 'record') this.lockKeeper.release();
    this.syncNotice = null;
    this.recordConflict = null;
    this.editBase = null;
    this.editVersion = null;
  }

  private fillEditForm(record: DegreeRecord): void {
    this.editing = record;
    this.selectedStudent = null;
    this.officialStudentCode = '';
    this.officialCodeReason = '';
    this.officialCodeAttempted = false;
    this.form = {
      degree_call_id: record.degree_call_id,
      academic_profile_id: record.academic_profile_id,
      manual_academic_profile_id: record.manual_academic_profile_id,
      student_id: record.student_id,
      degree_type_id: record.degree_type.id,
      gender: record.gender === 'F' ? 'F' : record.gender === 'M' ? 'M' : null,
      diploma_issue_type_id: record.diploma_issue_type?.id ?? null,
      faculty_id: record.faculty_id ?? this.findFacultyId(record.faculty),
      professional_career_id: record.professional_career_id ?? this.findCareerId(record.major),
      degree_program_id: record.degree_program_id ?? this.findProgramId(record.specialty),
      degree_denomination_id: record.degree_denomination_id ?? this.findDenominationId(record.degree_denomination),
      resolution_number: record.resolution_number ?? '', resolution_date: this.parseDate(record.resolution_date),
      diploma_number: record.diploma_number ?? '', diploma_date: this.parseDate(record.diploma_date),
      registry_book: record.registry_book ?? '', registry_folio: record.registry_folio ?? '',
      registry_number: record.registry_number ?? '',
      sunedu_data: this.manualSuneduData(record.sunedu_data ?? {}),
    };
    this.revalidationEnabled = ['PROC_REV_PAIS', 'PROC_REV_UNIV', 'PROC_REV_GRADO', 'CRIT_REV']
      .some(field => !!this.form.sunedu_data[field]);
    this.saveAttempted = false;
    this.syncNotice = null;
    this.recordConflict = null;
    this.editBase = this.formPayload();
    this.editVersion = record.updated_at ?? null;
  }

  toggleRevalidation(): void {
    this.revalidationEnabled = !this.revalidationEnabled;
    if (!this.revalidationEnabled) {
      ['PROC_REV_PAIS', 'PROC_REV_UNIV', 'PROC_REV_GRADO', 'CRIT_REV']
        .forEach(field => this.form.sunedu_data[field] = null);
    }
  }

  findStudents(): void {
    const term = this.studentSearch.trim();
    if (term.length < 2) {
      this.studentSearchError = 'Ingrese al menos dos caracteres.';
      return;
    }
    this.studentSearchError = '';
    this.searchingStudents = true;
    this.resetIdentityResolution();
    this.service.searchStudents(term).subscribe({
      next: response => {
        this.searchingStudents = false;
        this.studentSearchCompleted = true;
        this.students = response.data ?? [];
        this.studentSearchStatus = response.meta?.search?.status ?? (this.students.length ? 'found' : 'core_not_found');
        this.coreCandidates = response.meta?.search?.candidates ?? [];
        if (this.studentSearchStatus && ['core_not_found', 'core_search_unsupported'].includes(this.studentSearchStatus) && /^\d{8}$/.test(term)) {
          this.identityDni = term;
        }
      },
      error: error => {
        this.searchingStudents = false;
        this.studentSearchCompleted = true;
        this.students = [];
        this.coreCandidates = [];
        this.studentSearchStatus = error?.error?.meta?.search?.status === 'technical_error' ? 'technical_error' : null;
        if (this.studentSearchStatus !== 'technical_error') this.notifications.notifyApiData(error);
      },
    });
  }

  documentLine(candidate: CoreAcademicStudentCandidate): string {
    return coreCandidateDocumentLine(candidate);
  }

  academicLine(candidate: CoreAcademicStudentCandidate): string {
    return coreCandidateAcademicLine(candidate);
  }

  selectCoreCandidate(candidate: CoreAcademicStudentCandidate): void {
    this.syncingCoreCandidateCode = candidate.code;
    this.service.syncCoreCandidate(candidate.code).subscribe({
      next: response => {
        this.syncingCoreCandidateCode = null;
        if (response.data.status === 'found' && response.data.candidate) {
          this.chooseStudent(response.data.candidate);
          this.coreCandidates = [];
          this.studentSearchStatus = 'found';
          return;
        }
        this.studentSearchStatus = response.data.status;
      },
      error: error => {
        this.syncingCoreCandidateCode = null;
        this.coreCandidates = [];
        this.studentSearchStatus = error?.error?.data?.status ?? 'technical_error';
      },
    });
  }

  resolveIdentityByDni(): void {
    this.identityDniTouched = true;
    if (!/^\d{8}$/.test(this.identityDni)) return;

    this.resolvingStudentIdentity = true;
    this.resolvedStudentIdentity = null;
    this.identityResolutionStatus = null;
    this.service.resolveStudentIdentity(this.identityDni).subscribe({
      next: response => {
        this.resolvingStudentIdentity = false;
        if (response.data.status === 'academic_profile_found' && response.data.candidate) {
          this.chooseStudent(response.data.candidate);
          this.studentSearchStatus = 'found';
          return;
        }
        this.identityResolutionStatus = response.data.status === 'identity_found' || response.data.status === 'identity_not_found'
          ? response.data.status : 'technical_error';
        this.resolvedStudentIdentity = response.data.identity;
      },
      error: error => {
        this.resolvingStudentIdentity = false;
        this.identityResolutionStatus = 'technical_error';
      },
    });
  }

  get identityDniInvalid(): boolean {
    return !/^\d{8}$/.test(this.identityDni);
  }

  startManualAcademicProfile(): void {
    if (!this.resolvedStudentIdentity) return;
    this.manualAcademicVisible = true;
    this.manualAcademicCreated = false;
    this.manualCodeStatus = null;
    this.manualAcademic = this.emptyManualAcademicProfile();
    this.manualAcademic.document_number = this.resolvedStudentIdentity.document_number;
    this.manualAcademic.core_person_id = this.resolvedStudentIdentity.core_person_id;
  }

  get exceptionalCareers(): DegreeAcademicCareer[] {
    return this.academicTree.find(faculty => faculty.id === this.manualAcademic.faculty_id)?.careers ?? [];
  }

  get exceptionalPrograms(): DegreeAcademicProgram[] {
    return this.exceptionalCareers.find(career => career.id === this.manualAcademic.professional_career_id)?.programs ?? [];
  }

  onExceptionalFacultyChange(): void {
    this.manualAcademic.professional_career_id = 0;
    this.manualAcademic.degree_program_id = 0;
  }

  onExceptionalCareerChange(): void {
    this.manualAcademic.degree_program_id = 0;
  }

  checkManualAcademicCode(): void {
    this.manualAcademic.student_code = this.manualAcademic.student_code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,20}$/.test(this.manualAcademic.student_code)) return;
    this.manualCodeChecking = true;
    this.service.checkManualAcademicCode(this.manualAcademic).subscribe({
      next: response => {
        this.manualCodeChecking = false;
        this.manualCodeStatus = response.data.status;
        if (response.data.status === 'core_profile_found' && response.data.candidate) {
          this.chooseStudent(response.data.candidate);
          this.manualAcademicVisible = false;
        }
      },
      error: error => {
        this.manualCodeChecking = false;
        this.manualCodeStatus = error?.error?.data?.status ?? 'technical_error';
      },
    });
  }

  saveManualAcademicProfile(): void {
    if (this.manualCodeStatus !== 'code_available') {
      return;
    }
    this.manualAcademicSaving = true;
    this.service.createManualAcademicProfile(this.manualAcademic).subscribe({
      next: response => {
        this.manualAcademicSaving = false;
        if (response.data.status === 'core_profile_found' && response.data.candidate) {
          this.chooseStudent(response.data.candidate);
          this.manualAcademicVisible = false;
          return;
        }
        this.manualAcademicCreated = response.data.status === 'manual_profile_created';
        this.createdManualCandidate = response.data.profile?.candidate ?? null;
        if (this.manualAcademicCreated && this.createdManualCandidate) {
          this.chooseStudent(this.createdManualCandidate);
          this.manualAcademicVisible = false;
        }
      },
      error: error => {
        this.manualAcademicSaving = false;
        if (error?.error?.data?.status === 'identity_conflict') this.manualCodeStatus = 'identity_conflict';
        else this.notifications.notifyApiData(error);
      },
    });
  }

  private resetIdentityResolution(): void {
    this.identityDni = '';
    this.identityDniTouched = false;
    this.resolvingStudentIdentity = false;
    this.resolvedStudentIdentity = null;
    this.identityResolutionStatus = null;
    this.manualAcademicVisible = false;
    this.manualAcademicCreated = false;
    this.createdManualCandidate = null;
    this.manualCodeStatus = null;
    this.manualAcademic = this.emptyManualAcademicProfile();
  }

  private emptyManualAcademicProfile(): DegreeManualAcademicProfilePayload {
    return {document_type: 'dni', document_number: '', core_person_id: null, student_code: '',
      faculty_id: 0, professional_career_id: 0, degree_program_id: 0, campus_id: 0,
      study_plan: null, reason: ''};
  }

  chooseStudent(candidate: DegreeStudentCandidate): void {
    this.selectedStudent = candidate;
    this.form.academic_profile_id = candidate.academic_profile_id;
    this.form.manual_academic_profile_id = candidate.manual_academic_profile_id;
    this.form.student_id = candidate.student_id;
    this.form.faculty_id = candidate.faculty.local_id;
    this.form.professional_career_id = candidate.major.local_id;
    this.form.degree_program_id = candidate.specialization.local_id;
    this.form.degree_denomination_id = null;
    // Gender comes from the academic profile (Core replica); resolved to the local M/F catalog
    // value already loaded for GyT's own denomination rules — Student is never consulted.
    const localGender = this.catalogGenders.find(option => option.id === candidate.gender.local_id);
    this.form.gender = localGender?.value === 'F' || localGender?.value === 'M' ? localGender.value : null;
    this.students = [];
    this.coreCandidates = [];
    this.applyDefaultProgram();
    this.syncDenomination();
    // No live Microsoft/Core call here: institutional email state is read directly from the
    // already-synced academic profile. GyT search/selection is strictly read-only.
  }

  bulkLimit(action: 'pdf' | 'ethnicity-email'): number {
    return action === 'pdf' ? 100 : 50;
  }

  startBulkProcess(action: 'pdf' | 'ethnicity-email'): void {
    if (!this.selectedRecords.length || this.selectedRecords.length > this.bulkLimit(action)) {
      return;
    }
    this.bulkStarting = true;
    this.service.startBulkProcess(action, this.selectedRecords.map(record => record.id)).subscribe({
      next: response => {
        this.bulkStarting = false;
        this.bulkProcess = response.payload.data;
        this.bulkDialogVisible = true;
        this.pollBulkProcess();
      },
      error: error => { this.bulkStarting = false; this.notifications.notifyApiData(error); },
    });
  }

  private pollBulkProcess(): void {
    if (!this.bulkProcess || this.bulkProcess.status === 'completed') return;
    window.setTimeout(() => this.service.getBulkProcess(this.bulkProcess!.key).subscribe({
      next: response => {
        this.bulkProcess = response.payload.data;
        if (this.bulkProcess.status === 'completed') {
          this.loadRecords(this.page);
          return;
        }
        this.pollBulkProcess();
      },
      error: error => this.notifications.notifyApiData(error),
    }), 1500);
  }

  downloadBulkPdf(): void {
    if (!this.bulkProcess?.download_available) return;
    this.service.downloadBulkPdf(this.bulkProcess.key).subscribe(blob => {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `diplomas-${this.bulkProcess!.key}.zip`;
      anchor.click();
      URL.revokeObjectURL(url);
    });
  }

  get completedBulkResults() {
    return this.bulkProcess?.results.filter(result => result.status === 'completed') ?? [];
  }

  get failedBulkResults() {
    return this.bulkProcess?.results.filter(result => result.status === 'failed') ?? [];
  }

  bulkStudentName(result: {record_id: number; student_name?: string}): string {
    return result.student_name
      || this.selectedRecords.find(record => record.id === result.record_id)?.full_name
      || this.records.find(record => record.id === result.record_id)?.full_name
      || 'Estudiante no disponible';
  }

  get careers(): DegreeAcademicCareer[] {
    return this.academicTree.find(faculty => faculty.id === this.form.faculty_id)?.careers ?? [];
  }

  get selectedCareer(): DegreeAcademicCareer | null {
    return this.careers.find(career => career.id === this.form.professional_career_id) ?? null;
  }

  get specialtyPrograms(): DegreeAcademicProgram[] {
    return (this.selectedCareer?.programs ?? []).filter(program => !!program.specialty);
  }

  get requiresSpecialty(): boolean {
    return this.selectedCareer?.requires_specialty ?? false;
  }

  get selectedDenomination(): DegreeAcademicDenomination | null {
    return this.selectedCareer?.denominations.find(option => option.id === this.form.degree_denomination_id) ?? null;
  }

  get selectedInstitutionalEmail(): string {
    return this.selectedStudent?.institutional_email?.verified
      ?? this.selectedStudent?.institutional_email?.candidate
      ?? this.editing?.institutional_identity?.institutional_email
      ?? 'Correo institucional no registrado';
  }

  get currentStudentIdentityStatus(): string {
    if (this.selectedStudent) {
      return institutionalIdentityDisplayStatus(this.selectedStudent.institutional_email);
    }
    if (this.editing && this.editing.academic_source === 'legacy_student'
      && this.editing.institutional_identity?.code_status !== 'confirmed') {
      return 'academic_code_required';
    }
    return this.editing?.institutional_identity?.status ?? 'pending';
  }

  get canVerifyCurrentInstitutionalEmail(): boolean {
    // New-source candidates (AcademicStudentProfile) never trigger a live Microsoft check from
    // GyT search/selection; that state is already synced from Core. Only pre-existing DegreeRecord
    // edits keep using the untouched InstitutionalIdentityController re-verification flow.
    if (this.selectedStudent) return false;
    return this.editing ? this.canVerifyInstitutionalEmail(this.editing) : false;
  }

  // Once a candidate is selected, gender is authoritative from the academic profile whenever
  // it resolves to M/F (see chooseStudent()); only then is the manual selector hidden and the
  // operator's choice becomes irrelevant — matches the backend, which ignores it in that case too.
  get profileGenderResolved(): boolean {
    return isProfileGenderResolved(!!this.selectedStudent, this.form.gender);
  }

  get resolvedGenderLabel(): string {
    return resolvedGenderLabel(this.form.gender);
  }

  get resolvedDegreeDenomination(): string {
    const historicalSnapshot = this.editing
      && this.form.degree_denomination_id === this.editing.degree_denomination_id
      && this.form.gender === this.editing.gender
      ? this.editing.degree_denomination
      : null;
    return resolveDegreeDenomination(this.selectedDenomination, this.form.gender, historicalSnapshot);
  }

  get diplomaStudentName(): string {
    return this.selectedStudent?.full_name ?? this.editing?.full_name ?? '';
  }

  get diplomaDocument(): string {
    const type = this.selectedStudent?.document.type ?? this.editing?.document_type_label ?? this.editing?.document_type ?? '';
    const number = this.selectedStudent?.document.number ?? this.editing?.document_number ?? '';
    return [type, number].filter(Boolean).join(' ');
  }

  get isDuplicateDiploma(): boolean {
    return this.issueTypes.find(option => option.id === this.form.diploma_issue_type_id)?.value === 'duplicate';
  }

  get currentInstitutionalEmailActionLabel(): string {
    return this.institutionalEmailActionForStatus(this.currentStudentIdentityStatus);
  }

  openManualStudent(): void {
    this.manualStudent = this.emptyManualStudent();
    this.manualStudent.number = this.studentSearch.trim();
    this.manualStudentAttempted = false;
    this.manualStudentDialogVisible = true;
  }

  get manualCareers(): DegreeAcademicCareer[] {
    return this.academicTree.find(faculty => faculty.id === this.manualStudent.faculty)?.careers ?? [];
  }

  get manualPrograms(): DegreeAcademicProgram[] {
    return this.manualCareers.find(career => career.id === this.manualStudent.major)?.programs ?? [];
  }

  onManualFacultyChange(): void {
    this.manualStudent.major = null;
    this.manualStudent.degree_program_id = null;
  }

  onManualCareerChange(): void {
    this.manualStudent.degree_program_id = null;
    const career = this.manualCareers.find(option => option.id === this.manualStudent.major);
    if (career && !career.requires_specialty) this.manualStudent.degree_program_id = career.programs[0]?.id ?? null;
  }

  saveManualStudent(): void {
    this.manualStudentAttempted = true;
    if (!this.isValidAcademicCode(this.manualStudent.code)) {
      return;
    }
    this.savingManualStudent = true;
    this.service.createManualStudent(this.manualStudent).subscribe({
      next: response => {
        this.savingManualStudent = false;
        if (response.status !== STATUS.success) return this.notifications.notifyApiData(response);
        this.manualStudentDialogVisible = false;
        this.studentSearch = response.payload.data.code;
        this.findStudents();
      },
      error: error => {
        this.savingManualStudent = false;
        this.notifications.notifyApiData(error);
      },
    });
  }

  // Official-code confirmation only applies to legacy DegreeRecord/Student edits.
  // AcademicStudentProfile candidates already carry Core's authoritative code and never need it.
  confirmOfficialStudentCode(): void {
    const studentId = this.editing?.student_id;
    const code = this.officialStudentCode.trim();
    const reason = this.officialCodeReason.trim();
    this.officialCodeAttempted = true;
    if (!studentId || !this.isValidAcademicCode(code) || reason.length < 10) {
      return;
    }
    this.confirmingStudentCode = true;
    this.service.confirmStudentOfficialCode(studentId, code, reason).subscribe({
      next: response => {
        this.confirmingStudentCode = false;
        if (response.status !== STATUS.success) return this.notifications.notifyApiData(response);
        if (this.editing) {
          this.editing.student_code = code;
          this.editing.institutional_identity.code_status = 'confirmed';
        }
        this.loadRecords(this.page);
      },
      error: error => {
        this.confirmingStudentCode = false;
        this.notifications.notifyApiData(error);
      },
    });
  }

  normalizeAcademicCode(value: string): string {
    return (value ?? '').toUpperCase();
  }

  isValidAcademicCode(value: string): boolean {
    return /^[A-Z0-9]{4,20}$/.test((value ?? '').trim());
  }

  get officialCodeHasInvalidCharacters(): boolean {
    return this.officialStudentCode.length > 0 && !/^[A-Z0-9]*$/.test(this.officialStudentCode);
  }

  get manualCodeHasInvalidCharacters(): boolean {
    return this.manualStudent.code?.length > 0 && !/^[A-Z0-9]*$/.test(this.manualStudent.code);
  }

  verifyCurrentInstitutionalEmail(): void {
    if (this.editing) this.checkInstitutionalIdentity(this.editing);
  }

  onFacultyChange(): void {
    this.form.professional_career_id = null;
    this.form.degree_program_id = null;
    this.form.degree_denomination_id = null;
  }

  onCareerChange(): void {
    this.form.degree_program_id = null;
    this.form.degree_denomination_id = null;
    this.applyDefaultProgram();
    this.syncDenomination();
  }

  onDegreeTypeChange(): void {
    this.syncDenomination();
    this.form.sunedu_data['MOD_OBT'] = obtainmentModalityForType(this.selectedDegreeTypeValue, this.form.sunedu_data['MOD_OBT'] ?? null);
  }

  get selectedDegreeTypeValue(): string | null {
    return this.degreeTypes.find(option => option.id === this.form.degree_type_id)?.value ?? null;
  }

  get isProfessionalTitle(): boolean {
    return this.selectedDegreeTypeValue === 'professional_title';
  }

  get modalityOptions(): string[] {
    return obtainmentModalityOptions(this.obtainmentModalityLabels, this.form.sunedu_data['MOD_OBT'] ?? null);
  }

  private applyDefaultProgram(): void {
    if (!this.requiresSpecialty) {
      this.form.degree_program_id = this.selectedCareer?.programs[0]?.id ?? null;
    }
  }

  private syncDenomination(): void {
    this.form.degree_denomination_id = denominationForDegreeType(this.selectedCareer, this.form.degree_type_id)?.id ?? null;
  }

  /** Required data still missing in the record form; each entry is shown inside the dialog after a failed save. */
  get formProblems(): string[] {
    const problems: string[] = [];
    const missing = (fields: string[]): boolean => fields.some(field => !this.form.sunedu_data[field]);

    if (!this.editing && !this.form.degree_call_id) problems.push('Seleccione la convocatoria.');
    if (!this.editing && !this.form.academic_profile_id && !this.form.manual_academic_profile_id) {
      problems.push('Busque y seleccione un estudiante con perfil académico vigente.');
    }
    if (!this.form.degree_type_id || !this.form.diploma_issue_type_id || !this.form.faculty_id || !this.form.professional_career_id
      || !this.form.degree_denomination_id || (this.requiresSpecialty && !this.form.degree_program_id)) {
      problems.push('Seleccione una combinación válida de facultad, carrera, grado, tipo de emisión y especialidad.');
    }
    if (this.form.degree_type_id && !this.isProfessionalTitle && !this.form.sunedu_data['MOD_OBT']) {
      problems.push('Seleccione la modalidad de obtención.');
    }
    if (this.isDuplicateDiploma && missing(['RESO_NUM_DUP_NUE', 'RESO_FEC_DUP_NUE', 'DIPL_FEC_DUP_NUE'])) {
      problems.push('Complete la resolución y las fechas del diploma duplicado.');
    }
    if (this.revalidationEnabled && missing(['PROC_REV_PAIS', 'PROC_REV_UNIV', 'PROC_REV_GRADO', 'CRIT_REV'])) {
      problems.push('Complete todos los campos de revalidación.');
    }

    return problems;
  }

  save(): void {
    this.saveAttempted = true;
    if (this.formProblems.length) {
      return;
    }
    const payload = this.formPayload();
    if (this.editing) payload.version = this.editVersion;
    this.submitRecord(payload);
  }

  /** The dialog fields as the API receives them. */
  private formPayload(): DegreeRecordPayload {
    return {
      ...this.form,
      resolution_date: this.formatDate(this.form.resolution_date),
      diploma_date: this.formatDate(this.form.diploma_date),
      sunedu_data: this.serialiseSuneduData(this.form.sunedu_data),
    };
  }

  /**
   * The record changed after the dialog read it (the student sent the ethnic form, the institutional account was verified, or a lock
   * expired). What changed is taken into the form unless this person changed the same field; then nothing is saved and they choose.
   * Says whether it collided, brought something the dialog shows (then the person sees it before saving), or nothing visible.
   */
  private takeChangesFrom(fresh: DegreeRecord): 'conflict' | 'visible' | 'silent' {
    if (!this.editing || !this.editBase) return 'silent';
    const before = this.editing;
    const base = this.editBase;
    const mine = this.formPayload();
    const currentForm = this.form;
    const currentRevalidation = this.revalidationEnabled;
    const typed = {code: this.officialStudentCode, reason: this.officialCodeReason, attempted: this.officialCodeAttempted, saveAttempted: this.saveAttempted};
    this.fillEditForm(fresh);
    this.officialStudentCode = typed.code;
    this.officialCodeReason = typed.reason;
    this.officialCodeAttempted = typed.attempted;
    this.saveAttempted = typed.saveAttempted;
    const theirs = this.formPayload();
    const freshForm = this.form;
    const merge = mergeRecordChanges(base, mine, theirs, key => this.fieldLabelFor(key));
    if (merge.conflicts.length) {
      // Keep what this person wrote on screen; the conflict message offers both ways out.
      this.form = currentForm;
      this.revalidationEnabled = currentRevalidation;
      this.editing = before;
      this.editBase = base;
      this.editVersion = before.updated_at ?? null;
      this.recordConflict = {changes: merge.conflicts, fresh};
      return 'conflict';
    }
    // The fresh record, with what this person changed put back on top.
    this.form = freshForm;
    this.applyOwnChanges(merge.mine);
    this.revalidationEnabled = currentRevalidation || this.revalidationEnabled;
    const email = this.emailChange(before, fresh);
    const changes = [...merge.theirs, ...(email ? [email] : [])];
    if (!changes.length) return 'silent';
    this.syncNotice = {title: this.syncTitle(before, fresh), changes};
    return 'visible';
  }

  /** While the dialog is open, a live refresh that brings this record changed takes its changes into the form. */
  private syncOpenRecord(): void {
    if (!this.dialogVisible || !this.editing || this.saving) return;
    const fresh = this.records.find(record => record.id === this.editing!.id);
    if (!fresh || !fresh.updated_at || fresh.updated_at === this.editVersion) return;
    this.takeChangesFrom(fresh);
  }

  /** «Descartar lo mío y ver lo nuevo». */
  discardMine(): void {
    if (!this.recordConflict) return;
    this.fillEditForm(this.recordConflict.fresh);
  }

  /** «Guardar encima»: what this person wrote wins over what was saved meanwhile. */
  saveMineOver(): void {
    if (!this.recordConflict) return;
    const fresh = this.recordConflict.fresh;
    this.recordConflict = null;
    this.editVersion = fresh.updated_at ?? null;
    const payload = this.formPayload();
    payload.version = this.editVersion;
    payload.force = true;
    this.submitRecord(payload);
  }

  private applyOwnChanges(changes: Record<string, unknown> & {sunedu_data?: Record<string, unknown>}): void {
    const {sunedu_data: sunedu, ...rest} = changes;
    Object.entries(rest).forEach(([key, value]) => {
      this.form[key] = ['resolution_date', 'diploma_date'].includes(key) ? this.parseDate(value as string | null) : value;
    });
    if (sunedu) {
      const dateKeys = new Set([...this.suneduGroups.flatMap(group => group.fields), ...this.conditionalSuneduFields]
        .filter(field => field.type === 'date').map(field => field.key));
      Object.entries(sunedu).forEach(([key, value]) => {
        this.form.sunedu_data[key] = dateKeys.has(key) && typeof value === 'string' ? this.parseDate(value) : value;
      });
    }
  }

  /** The institutional email field just changed by a verification meanwhile: it is outlined while the notice is up. */
  get emailJustUpdated(): boolean {
    return !!this.syncNotice?.changes.some(change => change.key === 'institutional_email');
  }

  /** How a changed value reads in the notice: catalogs by their name, nothing as «—». */
  changeValueText(change: RecordFieldChange, side: 'from' | 'to'): string {
    const value = change[side];
    if (value === null || value === undefined || value === '') return '—';
    const catalogs: Record<string, {id: number; label?: string | null}[]> = {
      degree_type_id: this.degreeTypes, diploma_issue_type_id: this.issueTypes,
    };
    const catalog = catalogs[change.key];
    if (catalog) return catalog.find(option => option.id === Number(value))?.label ?? String(value);
    if (change.key === 'gender') return value === 'F' ? 'Femenino' : value === 'M' ? 'Masculino' : String(value);
    if (value instanceof Date) return value.toLocaleDateString('es-PE');
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split('-').reverse().join('/');
    return String(value);
  }

  private emailChange(before: DegreeRecord, fresh: DegreeRecord): RecordFieldChange | null {
    const from = before.institutional_identity?.institutional_email ?? null;
    const to = fresh.institutional_identity?.institutional_email ?? null;
    return from === to ? null : {key: 'institutional_email', label: 'Correo institucional', from, to};
  }

  private syncTitle(before: DegreeRecord, fresh: DegreeRecord): string {
    const time = fresh.updated_at ? ` (${new Date(fresh.updated_at).toLocaleTimeString('es-PE', {hour: '2-digit', minute: '2-digit', hour12: false})})` : '';
    const who = fresh.gender === 'F' ? 'de la estudiante' : 'del estudiante';
    if (this.emailChange(before, fresh)) return `Mientras editabas, se verificó la cuenta institucional ${who}${time}.`;
    return `Mientras editabas, cambiaron datos ${who}${time}.`;
  }

  private fieldLabelFor(key: string): string {
    const labels: Record<string, string> = {
      degree_type_id: 'Grado o título', gender: 'Sexo', diploma_issue_type_id: 'Tipo de emisión', faculty_id: 'Facultad',
      professional_career_id: 'Carrera profesional', degree_program_id: 'Programa o especialidad', degree_denomination_id: 'Denominación',
      resolution_number: 'Resolución de otorgamiento', resolution_date: 'Fecha de la resolución de otorgamiento', diploma_number: 'Número de diploma',
      diploma_date: 'Fecha del diploma', registry_book: 'Libro', registry_folio: 'Folio', registry_number: 'Número de registro',
      academic_profile_id: 'Perfil académico', manual_academic_profile_id: 'Perfil académico', student_id: 'Estudiante',
    };
    if (key.startsWith('sunedu_data.')) {
      const suneduKey = key.slice('sunedu_data.'.length);
      return this.suneduGroups.flatMap(group => group.fields).find(field => field.key === suneduKey)?.label ?? suneduKey;
    }
    return labels[key] ?? key;
  }

  /** Continúa el guardado bajo responsabilidad del usuario (el servidor lo audita). */
  confirmStaleAcknowledgement(): void {
    if (!this.staleAccepted || !this.pendingPayload) {
      return;
    }
    const payload = {...this.pendingPayload, acknowledge_stale_authorities: true};
    this.staleDialogVisible = false;
    this.submitRecord(payload);
  }

  cancelStaleAcknowledgement(): void {
    this.staleDialogVisible = false;
    this.staleWarning = null;
    this.pendingPayload = null;
    this.staleAccepted = false;
  }

  changeEntries(changes: Record<string, {from: unknown; to: unknown}> | unknown[]): {field: string; from: unknown; to: unknown}[] {
    return Array.isArray(changes) ? [] : Object.entries(changes).map(([field, change]) => ({field, ...change}));
  }

  private submitRecord(payload: DegreeRecordPayload): void {
    const request = this.editing
      ? this.service.updateRecord(this.editing.id, payload)
      : this.service.createRecord(payload);
    this.saving = true;
    request.subscribe({
      next: response => {
        this.saving = false;
        if (response.status === STATUS.success) {
          this.dialogVisible = false;
          this.staleWarning = null;
          this.pendingPayload = null;
          this.staleAccepted = false;
          this.loadRecords(this.editing ? this.page : 1);
          return;
        }
        this.notifications.notifyApiData(response);
      },
      error: error => {
        this.saving = false;
        const stale = staleError<DegreeRecord>(error);
        if (stale && this.editing) {
          // Something saved the record after the dialog read it (the ethnic form, the account check): take it in. If it is nothing the
          // dialog shows, save again on top of it; if it shows, the notice tells what changed and the person saves again having seen it.
          if (this.takeChangesFrom(stale.data) === 'silent') {
            const again = this.formPayload();
            again.version = this.editVersion;
            if (payload.acknowledge_stale_authorities) again.acknowledge_stale_authorities = true;
            this.submitRecord(again);
          }
          return;
        }
        const locked = lockedError(error);
        if (locked) {
          this.notifyBusy(locked.message);
          return;
        }
        const warning = this.staleWarningFrom(error);
        if (warning) {
          this.staleWarning = warning;
          this.pendingPayload = payload;
          this.staleAccepted = false;
          this.staleDialogVisible = true;
          return;
        }
        this.notifications.notifyApiData(error);
      },
    });
  }

  /** El servidor responde 409 con `requires_acknowledgement` cuando una copia de Core está vencida o cambió. */
  private staleWarningFrom(error: unknown): StaleSnapshotWarning | null {
    if (!(error instanceof HttpErrorResponse) || error.status !== 409) {
      return null;
    }
    const payload = error.error?.payload;

    return payload?.requires_acknowledgement === true ? payload as StaleSnapshotWarning : null;
  }

  annul(record: DegreeRecord): void {
    if (this.recordLock(record)) return;
    this.confirmationService.confirm({
      header: 'Anular registro',
      message: `¿Desea anular el registro de ${record.full_name}? Se conservará para auditoría.`,
      icon: lucideClass('triangle-alert'),
      acceptLabel: 'Sí, anular',
      rejectLabel: 'Cancelar',
      acceptButtonProps: {severity: 'danger'},
      accept: () => this.service.annulRecord(record.id).subscribe({
        next: response => {
          if (response.status === STATUS.success) {
            this.loadRecords(this.page);
            return;
          }
          this.notifications.notifyApiData(response);
        },
        error: error => {
          const locked = lockedError(error);
          if (locked) {
            this.notifyBusy(locked.message);
            this.loadRecords(this.page, true);
            return;
          }
          this.notifications.notifyApiData(error);
        },
      }),
    });
  }

  canModify(record: DegreeRecord): boolean {
    return record.call?.status?.value === 'open' && record.status?.value !== 'annulled' && !this.recordLock(record);
  }

  /** The lock that keeps this tab from editing or annulling the student (somebody else, or the same person in another tab). */
  recordLock(record: DegreeRecord): DegreeEditLockInfo | null {
    return blockingLock(record.lock, this.service.editTab, this.loginService.getUser()?.id);
  }

  recordLockLabel(lock: DegreeEditLockInfo): string {
    return lockLabel(lock, this.service.editTab, this.loginService.getUser()?.id);
  }

  recordLockTooltip(lock: DegreeEditLockInfo, record: DegreeRecord): string {
    return lockTooltip(lock, record.gender === 'F' ? 'a esta estudiante' : 'a este estudiante', this.service.editTab, this.loginService.getUser()?.id);
  }

  /** «está editando a este estudiante» reads «a este estudiante»: the person sees the subject, not a record id. */
  editingNote(record: DegreeRecord): string {
    return record.gender === 'F' ? 'Los demás ven que estás editando a esta estudiante' : 'Los demás ven que estás editando a este estudiante';
  }

  /** A lock nobody renews frees itself: look again right after the first one expires (the socket does not hear an expiry). */
  private scheduleLockExpiry(): void {
    if (this.lockExpiryTimer !== null) clearTimeout(this.lockExpiryTimer);
    this.lockExpiryTimer = null;
    const wait = nextLockExpiry(this.records.map(record => record.lock));
    if (wait !== null) this.lockExpiryTimer = setTimeout(() => this.loadRecords(this.page, true), wait + 1000);
  }

  private notifyBusy(message: string): void {
    this.notifications.warning('En edición', message, 6000);
  }

  /** A blocked diploma does not download: it opens the record so the missing data can be completed. */
  onPdfClick(record: DegreeRecord): void {
    if (!diplomaStatus(record.diploma).ready) {
      if (this.canModify(record)) this.openEdit(record);
      return;
    }
    this.downloadPdf(record);
  }

  pdfTooltip(record: DegreeRecord): string {
    const status = diplomaStatus(record.diploma);
    return status.ready ? 'Descargar diploma PDF' : `Diploma bloqueado. ${status.all}. Haga clic para completarlos.`;
  }

  downloadPdf(record: DegreeRecord): void {
    if (record.status?.value === 'annulled' || this.downloadingPdfId !== null) return;

    this.downloadingPdfId = record.id;
    this.service.downloadDegreeRecordPdf(record.id).subscribe({
      next: response => {
        this.downloadingPdfId = null;
        const blob = response.body;
        if (!blob) {
          this.notifications.error('PDF no disponible', 'El servidor no devolvió el diploma solicitado.');
          return;
        }

        const url = window.URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = this.pdfFilename(response.headers.get('Content-Disposition'), record);
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.URL.revokeObjectURL(url);
      },
      error: async error => {
        this.downloadingPdfId = null;
        const message = await this.pdfErrorMessage(error?.error);
        this.notifications.error('No se pudo generar el diploma', message);
      },
    });
  }

  canVerifyInstitutionalEmail(record: DegreeRecord): boolean {
    return record.status?.value !== 'annulled'
      && this.canVerifyInstitutionalStatus(record.institutional_identity?.status);
  }

  isInstitutionalEmailVerified(record: DegreeRecord): boolean {
    return ['verified', 'confirmed'].includes(record.institutional_identity?.status ?? '');
  }

  institutionalEmailActionLabel(record: DegreeRecord): string {
    return this.institutionalEmailActionForStatus(record.institutional_identity?.status);
  }

  generateEthnicityLink(record: DegreeRecord): void {
    this.generatingLinkId = record.id;
    this.service.createEthnicityLink(record.id).subscribe({
      next: response => {
        this.generatingLinkId = null;
        if (response.status !== STATUS.success) return this.notifications.notifyApiData(response);
        this.generatedLink = response.payload.data.url;
        this.generatedLinkExpiresAt = response.payload.data.expires_at;
        this.linkDialogVisible = true;
        this.loadRecords(this.page);
      },
      error: error => { this.generatingLinkId = null; this.notifications.notifyApiData(error); },
    });
  }

  copyGeneratedLink(): void {
    navigator.clipboard.writeText(this.generatedLink).then(
      () => this.notifications.success('Enlace copiado', 'Ya puede enviarlo al estudiante.'),
      () => this.notifications.error('No se pudo copiar', 'Seleccione el enlace y cópielo manualmente.'),
    );
  }

  checkInstitutionalIdentity(record: DegreeRecord): void {
    this.checkingIdentityId = record.id;
    this.identityLookup = null;
    this.service.checkInstitutionalIdentity(record.id).subscribe({
      next: response => {
        this.checkingIdentityId = null;
        if (response.status !== STATUS.success) return this.notifications.notifyApiData(response);
        this.identityRecord = record;
        this.identityLookup = response.payload.data;
        this.identityDialogVisible = true;
        this.loadRecords(this.page);
      },
      error: error => { this.checkingIdentityId = null; this.notifications.notifyApiData(error); },
    });
  }

  /** Asks Core again for the student's email and repeats the Microsoft 365 lookup. */
  recheckInstitutionalIdentity(): void {
    if (this.identityRecord) this.checkInstitutionalIdentity(this.identityRecord);
  }

  confirmInstitutionalIdentity(): void {
    if (!this.identityRecord) return;
    this.confirmingIdentity = true;
    this.service.confirmInstitutionalIdentity(this.identityRecord.id).subscribe({
      next: response => {
        this.confirmingIdentity = false;
        if (response.status !== STATUS.success) return this.notifications.notifyApiData(response);
        this.identityLookup = response.payload.data;
        this.notifications.success('Correo institucional', response.payload.message);
        this.loadRecords(this.page);
      },
      error: error => { this.confirmingIdentity = false; this.notifications.notifyApiData(error); },
    });
  }

  identitySeverity(status?: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    return ['verified', 'confirmed'].includes(status ?? '') ? 'success' : status === 'probable' ? 'info' :
      ['review_required', 'pending', 'academic_code_required'].includes(status ?? '') ? 'warn' :
        ['not_match', 'not_found', 'invalid_domain', 'technical_error'].includes(status ?? '') ? 'danger' : 'secondary';
  }

  identityLabel(status?: string): string {
    return ({verified: 'Verificado 100% con Microsoft 365', confirmed: 'Coincidencia confirmada', probable: 'Coincidencia probable',
      review_required: 'Requiere revisión', not_match: 'No corresponde', not_found: 'Cuenta institucional no encontrada',
      pending: 'Pendiente de verificación', test: 'Correo de prueba', invalid_domain: 'Dominio no institucional',
      academic_code_required: 'Código académico requerido',
      technical_error: 'No fue posible verificar con Microsoft 365. Intente nuevamente.'} as Record<string, string>)[status ?? ''] ?? 'Sin verificar';
  }

  private canVerifyInstitutionalStatus(status?: string | null): boolean {
    return ['pending', 'not_found', 'probable', 'review_required', 'not_match', 'invalid_domain', 'technical_error']
      .includes(status ?? 'pending');
  }

  private institutionalEmailActionForStatus(status?: string | null): string {
    return ({
      pending: 'Verificar correo institucional',
      not_found: 'Volver a buscar en Microsoft 365',
      probable: 'Revisar identidad institucional',
      review_required: 'Revisar identidad institucional',
      not_match: 'Revisar correo institucional',
      invalid_domain: 'Corregir correo institucional',
      technical_error: 'Reintentar verificación',
    } as Record<string, string>)[status ?? 'pending'] ?? 'Verificar correo institucional';
  }

  sendEthnicityEmail(record: DegreeRecord): void {
    this.sendingEmailId = record.id;
    this.service.sendEthnicityFormEmail(record.id).subscribe({
      next: response => {
        this.sendingEmailId = null;
        if (response.status !== STATUS.success) return this.notifications.notifyApiData(response);
        const detail = response.payload.data.test_mode
          ? `${response.payload.message} Modo de prueba: enviado a ${response.payload.data.recipient}.`
          : `${response.payload.message} Destinatario: ${response.payload.data.recipient}.`;
        this.notifications.success('Correo enviado', detail);
        this.loadRecords(this.page);
      },
      error: error => { this.sendingEmailId = null; this.notifications.notifyApiData(error); },
    });
  }

  private emptyForm(): any {
    return {
      degree_call_id: null, academic_profile_id: null, manual_academic_profile_id: null, student_id: null,
      degree_type_id: null, diploma_issue_type_id: null,
      gender: null,
      faculty_id: null, professional_career_id: null, degree_program_id: null, degree_denomination_id: null,
      resolution_number: '',
      resolution_date: null, diploma_number: '', diploma_date: null, registry_book: '',
      registry_folio: '', registry_number: '',
      sunedu_data: {},
    };
  }

  private parseDate(value: string | null): Date | null {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  private formatDate(value: Date | string | null): string | null {
    if (!value) return null;
    if (typeof value === 'string') return value;
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private manualSuneduData(data: Record<string, string | number | null>): Record<string, any> {
    const result: Record<string, any> = {};
    this.suneduGroups.flatMap(group => group.fields).forEach(field => {
      const value = data[field.key] ?? null;
      result[field.key] = field.type === 'date' && typeof value === 'string' ? this.parseDate(value) : value;
    });
    this.conditionalSuneduFields.forEach(field => {
      const value = data[field.key] ?? null;
      result[field.key] = field.type === 'date' && typeof value === 'string' ? this.parseDate(value) : value;
    });
    result['MOD_OBT'] = data['MOD_OBT'] ?? null;
    return result;
  }

  private serialiseSuneduData(data: Record<string, any>): Record<string, string | number | null> {
    const result: Record<string, string | number | null> = {};
    this.suneduGroups.flatMap(group => group.fields).forEach(field => {
      const value = data?.[field.key] ?? null;
      result[field.key] = field.type === 'date' ? this.formatDate(value) : value;
    });
    this.conditionalSuneduFields.forEach(field => {
      const value = data?.[field.key] ?? null;
      result[field.key] = field.type === 'date' ? this.formatDate(value) : value;
    });
    result['MOD_OBT'] = data?.['MOD_OBT'] ?? null;
    return result;
  }

  private field(key: string, label: string): any { return {key, label, type: 'text'}; }
  private dateField(key: string, label: string): any { return {key, label, type: 'date'}; }
  private numberField(key: string, label: string): any { return {key, label, type: 'number'}; }
  private selectField(key: string, label: string, options: any[]): any { return {key, label, type: 'select', options}; }
  private yesNoOptions(): any[] { return [{label: 'Sí', value: 'SI'}, {label: 'No', value: 'NO'}]; }

  private findFacultyId(label: string | null): number | null {
    return this.academicTree.find(option => option.label === label)?.id ?? null;
  }

  private emptyManualStudent(): any {
    return {
      code: '', number: '', id_type_id: null, names: '', father_last_name: '', mother_last_name: '',
      gender_id: null, faculty: null, major: null, degree_program_id: null, campus_id: null, email: '',
    };
  }

  private pdfFilename(contentDisposition: string | null, record: DegreeRecord): string {
    const encoded = contentDisposition?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    const plain = contentDisposition?.match(/filename="?([^";]+)"?/i)?.[1];
    if (encoded) return decodeURIComponent(encoded);
    if (plain) return plain;

    const type = record.degree_type?.value === 'bachelor' ? 'B' : 'T';
    return `D804_${record.document_number}_${type}.pdf`;
  }

  private async pdfErrorMessage(body: unknown): Promise<string> {
    try {
      const payload = body instanceof Blob ? JSON.parse(await body.text()) : body as any;
      return payload?.errors?.degree_record?.[0]
        ?? payload?.message
        ?? payload?.payload?.message
        ?? 'Revise que el registro tenga completos los datos obligatorios del diploma.';
    } catch {
      return 'Revise que el registro tenga completos los datos obligatorios del diploma.';
    }
  }

  private findCareerId(label: string | null): number | null {
    return this.academicTree.flatMap(option => option.careers).find(option => option.label === label)?.id ?? null;
  }

  private findProgramId(specialty: string | null): number | null {
    return this.academicTree.flatMap(option => option.careers).flatMap(option => option.programs)
      .find(option => option.specialty === specialty)?.id ?? null;
  }

  private findDenominationId(label: string | null): number | null {
    return this.academicTree.flatMap(option => option.careers).flatMap(option => option.denominations)
      .find(option => option.label === label)?.id ?? null;
  }
}
