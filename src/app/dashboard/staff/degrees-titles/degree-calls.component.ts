import {Component, DestroyRef, OnInit, ViewChild, inject} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {Subject, debounceTime} from 'rxjs';
import {MenuItem} from 'primeng/api';
import {Menu, MenuModule} from 'primeng/menu';
import {OverlayBadgeModule} from 'primeng/overlaybadge';
import {TooltipModule} from 'primeng/tooltip';
import {DatePipe, NgIf} from '@angular/common';
import {Router} from '@angular/router';
import {FormsModule} from '@angular/forms';
import {ButtonModule} from 'primeng/button';
import {CardModule} from 'primeng/card';
import {DatePicker} from 'primeng/datepicker';
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {MessageModule} from 'primeng/message';
import {Select} from 'primeng/select';
import {TableModule} from 'primeng/table';
import {TagModule} from 'primeng/tag';
import {STATUS} from '../../../core/constants/api-status.constants';
import {canReopenCalls} from './degree-call-permissions';
import {
  DegreeCall,
  DegreeCallPayload,
  DegreeCallStatusValue,
  DegreesTitlesService,
} from '../../../services/degrees-titles.service';
import {LoginService} from '../../../services/login.service';
import {NotificationService} from '../../../services/notification.service';
import {PATHS} from '../../../core/constants/app-paths.constants';
import {AppLucideIconComponent} from '../../../core/components/lucide-icon/lucide-icon.component';
import {lucideClass} from '../../../core/utils/lucide-icon.util';
import {DegreeSuneduExportDialogComponent, SuneduExportReviewRequest} from './degree-sunedu-export-dialog.component';

interface SelectOption {
  label: string;
  value: string;
}

@Component({
  selector: 'app-degree-calls',
  imports: [AppLucideIconComponent, 
    ButtonModule,
    CardModule,
    DatePipe,
    DatePicker,
    DialogModule,
    FormsModule,
    InputTextModule,
    MenuModule,
    MessageModule,
    NgIf,
    OverlayBadgeModule,
    Select,
    TableModule,
    TagModule,
    TooltipModule,
    DegreeSuneduExportDialogComponent,
  ],
  templateUrl: './degree-calls.component.html',
  styleUrl: './degree-calls.component.css',
})
export class DegreeCallsComponent implements OnInit {
  readonly statusOptions: SelectOption[] = [
    {label: 'Todos', value: ''},
    {label: 'Borrador', value: 'draft'},
    {label: 'Abierta', value: 'open'},
    {label: 'Cerrada', value: 'closed'},
    {label: 'Exportada', value: 'exported'},
    {label: 'Anulada', value: 'annulled'},
  ];

  calls: DegreeCall[] = [];
  search = '';
  status = '';
  page = 1;
  perPage = 15;
  total = 0;
  loading = false;
  saving = false;
  actionId: number | null = null;
  formVisible = false;
  formAttempted = false;
  editingCall: DegreeCall | null = null;
  reopenAfterSave = false;
  form = this.emptyForm();
  exportVisible = false;
  exportCallId: number | null = null;
  moreMenuItems: MenuItem[] = [];
  @ViewChild('moreMenu') moreMenu?: Menu;

  /** The list filters while the person types (300 ms after the last key); an older answer never replaces a newer one. */
  private readonly searchChanges = new Subject<void>();
  private requestSeq = 0;
  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private degreesTitlesService: DegreesTitlesService,
    private loginService: LoginService,
    private notificationService: NotificationService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.searchChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadCalls(1));
    this.loadCalls();
  }

  onSearchChange(): void {
    this.searchChanges.next();
  }

  /** Enter (or a barcode reader) searches at once instead of waiting for the pause. */
  searchNow(): void {
    this.loadCalls(1);
  }

  /** Reabrir, anular o completar la resolución de una convocatoria cerrada: lo decide el permiso, no el rol. */
  get canReopen(): boolean {
    return canReopenCalls(this.loginService.getUser());
  }

  loadCalls(page = 1): void {
    this.page = page;
    this.loading = true;
    const seq = ++this.requestSeq;
    this.degreesTitlesService.listCalls({
      search: this.search.trim(),
      status: this.status,
      page,
      per_page: this.perPage,
    }).subscribe({
      next: response => {
        if (seq !== this.requestSeq) return;
        this.loading = false;
        this.calls = response.data ?? [];
        this.total = response.meta?.total ?? 0;
        this.page = response.meta?.current_page ?? page;
      },
      error: error => {
        if (seq !== this.requestSeq) return;
        this.loading = false;
        this.notificationService.notifyApiData(error);
      },
    });
  }

  clearFilters(): void {
    this.search = '';
    this.status = '';
    this.loadCalls(1);
  }

  onPageChange(event: {first?: number; rows?: number}): void {
    this.perPage = event.rows ?? this.perPage;
    const first = event.first ?? 0;
    this.loadCalls(Math.floor(first / this.perPage) + 1);
  }

  openCreate(): void {
    this.editingCall = null;
    this.reopenAfterSave = false;
    this.formAttempted = false;
    this.form = this.emptyForm();
    this.formVisible = true;
  }

  openEdit(call: DegreeCall, reopenAfterSave = false): void {
    if (!this.canEdit(call)) {
      return;
    }

    this.editingCall = call;
    this.reopenAfterSave = reopenAfterSave;
    this.formAttempted = false;
    this.form = {
      name: call.name,
      resolution_number: call.resolution_number ?? '',
      resolution_date: this.parseDate(call.resolution_date),
    };
    this.formVisible = true;
  }

  save(): void {
    this.formAttempted = true;
    const name = this.form.name.trim();
    if (!name || (this.isResolutionOnlyEdit() && (!this.form.resolution_number.trim() || !this.form.resolution_date))) {
      return;
    }

    const payload: DegreeCallPayload = {
      name,
      resolution_number: this.form.resolution_number.trim() || null,
      resolution_date: this.formatDate(this.form.resolution_date),
    };
    const request = this.editingCall
      ? this.degreesTitlesService.updateCall(this.editingCall.id, payload)
      : this.degreesTitlesService.createCall(payload);

    this.saving = true;
    request.subscribe({
      next: response => {
        this.saving = false;
        if (response.status === STATUS.success) {
          const callToReopen = this.reopenAfterSave ? response.payload.data : null;
          this.formVisible = false;
          this.formAttempted = false;
          this.reopenAfterSave = false;

          if (callToReopen) {
            this.runAction(callToReopen, () => this.degreesTitlesService.openCall(callToReopen.id));
            return;
          }

          this.loadCalls(this.editingCall ? this.page : 1);
          return;
        }
        this.notificationService.notifyApiData(response);
      },
      error: error => {
        this.saving = false;
        this.notificationService.notifyApiData(error);
      },
    });
  }

  openCall(call: DegreeCall): void {
    if (!call.name?.trim() || !call.resolution_number?.trim() || !call.resolution_date) {
      this.openEdit(call, true);
      this.formAttempted = true;
      return;
    }

    const verb = call.status.value === 'draft' ? 'abrir' : 'reabrir';
    if (!confirm(`¿Desea ${verb} la convocatoria “${call.name}”?`)) {
      return;
    }
    this.runAction(call, () => this.degreesTitlesService.openCall(call.id));
  }

  closeCall(call: DegreeCall): void {
    if (!confirm(`¿Desea cerrar la convocatoria “${call.name}”? Después no podrá editarse.`)) {
      return;
    }
    this.runAction(call, () => this.degreesTitlesService.closeCall(call.id));
  }

  annulCall(call: DegreeCall): void {
    if (!confirm(`¿Desea anular la convocatoria “${call.name}”? Los datos no serán eliminados.`)) {
      return;
    }
    this.runAction(call, () => this.degreesTitlesService.annulCall(call.id));
  }

  canEdit(call: DegreeCall): boolean {
    return ['draft', 'open'].includes(call.status.value)
      || (this.canReopen && ['closed', 'exported'].includes(call.status.value));
  }

  isResolutionOnlyEdit(): boolean {
    return !!this.editingCall && ['closed', 'exported'].includes(this.editingCall.status.value);
  }

  canOpen(call: DegreeCall): boolean {
    return call.status.value === 'draft' || (this.canReopen && ['closed', 'exported'].includes(call.status.value));
  }

  canClose(call: DegreeCall): boolean {
    return call.status.value === 'open';
  }

  canAnnul(call: DegreeCall): boolean {
    return ['draft', 'open'].includes(call.status.value)
      || (this.canReopen && ['closed', 'exported'].includes(call.status.value));
  }

  canViewRecords(call: DegreeCall): boolean {
    return call.status.value !== 'draft'
      && (call.status.value !== 'annulled' || call.records_count > 0);
  }

  recordsActionLabel(call: DegreeCall): string {
    return call.status.value === 'open' ? 'Gestionar padrón' : 'Ver padrón';
  }

  editLabel(call: DegreeCall): string {
    return ['closed', 'exported'].includes(call.status.value) ? 'Completar resolución' : 'Editar';
  }

  /** Open, reopen, close and annul live in «Más acciones»; the row keeps the padrón, edit and export at hand. */
  hasMoreActions(call: DegreeCall): boolean {
    return this.canOpen(call) || this.canClose(call) || this.canAnnul(call);
  }

  openMoreActions(event: Event, call: DegreeCall): void {
    const items: MenuItem[] = [];
    if (this.canOpen(call)) {
      items.push({label: call.status.value === 'draft' ? 'Abrir' : 'Reabrir', icon: lucideClass('folder-open'), command: () => this.openCall(call)});
    }
    if (this.canClose(call)) {
      items.push({label: 'Cerrar', icon: lucideClass('lock'), command: () => this.closeCall(call)});
    }
    if (this.canAnnul(call)) {
      items.push({separator: true}, {label: 'Anular', icon: lucideClass('ban'), styleClass: 'menu-danger', command: () => this.annulCall(call)});
    }
    this.moreMenuItems = items;
    this.moreMenu?.toggle(event);
  }

  /** Why the SUNEDU export of this call is not available yet, or null when it can be opened. The API checks it again. */
  exportBlockedReason(call: DegreeCall): string | null {
    if (!['closed', 'exported'].includes(call.status.value)) return 'Disponible cuando la convocatoria esté cerrada';
    if (!call.resolution_number?.trim() || !call.resolution_date) return 'Complete el número y la fecha de resolución para exportar';
    if (!call.records_count) return 'La convocatoria no tiene aptos';
    return null;
  }

  exportTooltip(call: DegreeCall): string {
    const blocked = this.exportBlockedReason(call);
    if (blocked) return `Exportar a SUNEDU · ${blocked}`;
    const count = call.exports_count ?? 0;
    return count ? `Exportar a SUNEDU · ${count} ${count === 1 ? 'exportación' : 'exportaciones'}` : 'Exportar a SUNEDU';
  }

  openExport(call: DegreeCall): void {
    if (this.exportBlockedReason(call)) return;
    this.exportCallId = call.id;
    this.exportVisible = true;
  }

  /** «Completar» in the export dialog: the padrón of that call, filtered by the person. */
  reviewRecord(request: SuneduExportReviewRequest): void {
    this.router.navigate([PATHS.degreesTitles.records.link], {queryParams: {call_id: request.callId, search: request.search}});
  }

  goToRecords(call: DegreeCall): void {
    if (!this.canViewRecords(call)) return;

    this.router.navigate([PATHS.degreesTitles.records.link], {queryParams: {call_id: call.id}});
  }

  statusSeverity(status: DegreeCallStatusValue): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    const map: Record<DegreeCallStatusValue, 'success' | 'info' | 'warn' | 'danger' | 'secondary'> = {
      draft: 'secondary',
      open: 'success',
      closed: 'warn',
      exported: 'info',
      annulled: 'danger',
    };
    return map[status];
  }

  formStatusMessageSeverity(): 'success' | 'info' | 'warn' | 'error' | 'secondary' {
    if (!this.editingCall) return 'secondary';

    const map: Record<DegreeCallStatusValue, 'success' | 'info' | 'warn' | 'error' | 'secondary'> = {
      draft: 'secondary',
      open: 'success',
      closed: 'warn',
      exported: 'info',
      annulled: 'error',
    };
    return map[this.editingCall.status.value];
  }

  formStatusDescription(): string {
    if (!this.editingCall) {
      return 'La convocatoria se guardará inicialmente como borrador.';
    }
    if (this.reopenAfterSave) {
      return 'Al guardar los datos obligatorios, la convocatoria se reabrirá automáticamente.';
    }

    const descriptions: Record<DegreeCallStatusValue, string> = {
      draft: 'Complete los datos y utilice la acción Abrir cuando corresponda.',
      open: 'La convocatoria está habilitada para gestionar su padrón de aptos.',
      closed: 'La convocatoria está cerrada y su padrón permanece en modo consulta.',
      exported: 'La convocatoria ya fue exportada y su padrón permanece en modo consulta.',
      annulled: 'La convocatoria está anulada y se conserva únicamente para auditoría.',
    };
    return descriptions[this.editingCall.status.value];
  }

  private runAction(call: DegreeCall, action: () => ReturnType<DegreesTitlesService['openCall']>): void {
    this.actionId = call.id;
    action().subscribe({
      next: response => {
        this.actionId = null;
        if (response.status === STATUS.success) {
          this.loadCalls(this.page);
          return;
        }
        this.notificationService.notifyApiData(response);
      },
      error: error => {
        this.actionId = null;
        this.notificationService.notifyApiData(error);
      },
    });
  }

  private emptyForm(): {name: string; resolution_number: string; resolution_date: Date | null} {
    return {name: '', resolution_number: '', resolution_date: null};
  }

  private parseDate(value: string | null): Date | null {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  private formatDate(value: Date | null): string | null {
    if (!value) return null;
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
