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
import {DialogModule} from 'primeng/dialog';
import {InputTextModule} from 'primeng/inputtext';
import {MessageModule} from 'primeng/message';
import {Select} from 'primeng/select';
import {SelectButtonModule} from 'primeng/selectbutton';
import {TableModule} from 'primeng/table';
import {TagModule} from 'primeng/tag';
import {STATUS} from '../../../core/constants/api-status.constants';
import {canReopenCalls} from './degree-call-permissions';
import {
  DegreeCall,
  DegreeCallPayload,
  DegreeCallStatusValue,
  DegreeEditLockInfo,
  DegreesTitlesService,
} from '../../../services/degrees-titles.service';
import {LoginService} from '../../../services/login.service';
import {NotificationService} from '../../../services/notification.service';
import {PATHS} from '../../../core/constants/app-paths.constants';
import {AppLucideIconComponent} from '../../../core/components/lucide-icon/lucide-icon.component';
import {lucideClass} from '../../../core/utils/lucide-icon.util';
import {LiveStatusComponent} from '../../../core/realtime/live-status.component';
import {liveRefresh} from '../../../core/realtime/live-refresh';
import {RealtimeService} from '../../../core/realtime/realtime.service';
import {DegreeSuneduExportDialogComponent, SuneduExportReviewRequest} from './degree-sunedu-export-dialog.component';
import {DegreeEditingBadgeComponent} from './degree-editing-badge.component';
import {DegreeEditLockKeeper, blockingLock, lockLabel, lockedError, lockTooltip, nextLockExpiry, staleError} from './degree-edit-lock';

interface SelectOption {
  label: string;
  value: string;
}

type CallFormStatus = 'open' | 'closed';

interface StatusChoice {
  label: string;
  value: CallFormStatus;
  disabled: boolean;
  reason: string;
}

/** A row somebody just changed: painted for a moment and saying who did it. */
interface RecentChange {
  by: string | null;
  flash: boolean;
}

/** What somebody saved while this person was editing (the API refused the save): shown in the dialog to choose. */
interface CallConflict {
  updatedBy: string | null;
  changes: {label: string; from: string; to: string}[];
  fresh: DegreeCall;
}

/** Notice of the API: which call changed and who did it (see DegreeCallChanged). */
export interface CallChangedNotice {
  call_id: number;
  record_id: number | null;
  by: string | null;
}

@Component({
  selector: 'app-degree-calls',
  imports: [AppLucideIconComponent,
    ButtonModule,
    CardModule,
    DatePipe,
    DialogModule,
    FormsModule,
    InputTextModule,
    LiveStatusComponent,
    MenuModule,
    MessageModule,
    NgIf,
    OverlayBadgeModule,
    Select,
    SelectButtonModule,
    TableModule,
    TagModule,
    TooltipModule,
    DegreeSuneduExportDialogComponent,
    DegreeEditingBadgeComponent,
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
  form = this.emptyForm();
  conflict: CallConflict | null = null;
  exportVisible = false;
  exportCallId: number | null = null;
  moreMenuItems: MenuItem[] = [];
  /** Rows somebody just changed, by call id. */
  readonly recent = new Map<number, RecentChange>();
  @ViewChild('moreMenu') moreMenu?: Menu;

  /** The list filters while the person types (300 ms after the last key); an older answer never replaces a newer one. */
  private readonly searchChanges = new Subject<void>();
  private requestSeq = 0;
  private readonly destroyRef = inject(DestroyRef);
  private readonly realtime = inject(RealtimeService);
  private readonly lockKeeper: DegreeEditLockKeeper;
  private lockExpiryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private degreesTitlesService: DegreesTitlesService,
    private loginService: LoginService,
    private notificationService: NotificationService,
    private router: Router,
  ) {
    this.lockKeeper = new DegreeEditLockKeeper(degreesTitlesService, this.destroyRef, message => this.notifyBusy(message));
    this.destroyRef.onDestroy(() => this.clearExpiryTimer());
  }

  ngOnInit(): void {
    this.searchChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadCalls(1));
    this.loadCalls();

    // Live: any call that changes (data, state, students, exports, who edits) refreshes the page without moving it.
    liveRefresh(this.realtime, this.destroyRef, {channels: [{name: 'degree-calls', event: '.changed'}], refresh: () => this.loadCalls(this.page, true)});
    const stop = this.realtime.listen<CallChangedNotice>('degree-calls', '.changed', notice => this.markChanged(notice));
    this.destroyRef.onDestroy(stop);
  }

  onSearchChange(): void {
    this.searchChanges.next();
  }

  /** Enter (or a barcode reader) searches at once instead of waiting for the pause. */
  searchNow(): void {
    this.loadCalls(1);
  }

  /** Reabrir o anular una convocatoria cerrada: lo decide el permiso, no el rol. */
  get canReopen(): boolean {
    return canReopenCalls(this.loginService.getUser());
  }

  /** `quiet`: a live refresh, without the loading veil and without touching what the person is doing. */
  loadCalls(page = 1, quiet = false): void {
    this.page = page;
    if (!quiet) this.loading = true;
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
        this.scheduleLockExpiry();
      },
      error: error => {
        if (seq !== this.requestSeq) return;
        this.loading = false;
        if (!quiet) this.notificationService.notifyApiData(error);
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
    this.conflict = null;
    this.formAttempted = false;
    this.form = this.emptyForm();
    this.formVisible = true;
  }

  /** Takes the edit lock first: if somebody else has the call open, the dialog does not open and says who. */
  openEdit(call: DegreeCall): void {
    if (!this.canEdit(call) || this.callLock(call)) {
      return;
    }

    // Without the permission to reopen, a closed call only shows its state: nothing to lock.
    if (['closed', 'exported'].includes(call.status.value) && !this.canReopen) {
      this.editingCall = call;
      this.conflict = null;
      this.formAttempted = false;
      this.form = this.formFrom(call);
      this.formVisible = true;
      return;
    }

    this.actionId = call.id;
    this.lockKeeper.acquire('call', call.id).subscribe(result => {
      this.actionId = null;
      if (!result.held) {
        this.notifyBusy(result.message);
        this.loadCalls(this.page, true);
        return;
      }
      this.editingCall = call;
      this.conflict = null;
      this.formAttempted = false;
      this.form = this.formFrom(call);
      this.formVisible = true;
    });
  }

  /** The dialog closed (saved, cancelled or the X): the lock goes so the others can edit. */
  onFormHide(): void {
    this.lockKeeper.release();
    this.conflict = null;
  }

  save(force = false): void {
    this.formAttempted = true;
    const name = this.form.name.trim();
    if (!name) {
      return;
    }

    const payload: DegreeCallPayload = {name, status: this.form.status};
    const editing = this.editingCall;
    if (editing) {
      payload.version = editing.updated_at;
      if (force) payload.force = true;
    }
    const request = editing
      ? this.degreesTitlesService.updateCall(editing.id, payload)
      : this.degreesTitlesService.createCall(payload);

    this.saving = true;
    request.subscribe({
      next: response => {
        this.saving = false;
        if (response.status === STATUS.success) {
          this.formVisible = false;
          this.formAttempted = false;
          this.conflict = null;
          this.loadCalls(editing ? this.page : 1);
          return;
        }
        this.notificationService.notifyApiData(response);
      },
      error: error => {
        this.saving = false;
        const stale = staleError<DegreeCall>(error);
        if (stale && editing) {
          this.conflict = {updatedBy: stale.updatedBy, changes: this.callChanges(editing, stale.data), fresh: stale.data};
          return;
        }
        const locked = lockedError(error);
        if (locked) {
          this.notifyBusy(locked.message);
          return;
        }
        this.notificationService.notifyApiData(error);
      },
    });
  }

  /** «Descartar lo mío y ver lo nuevo»: the form takes what was saved meanwhile. */
  takeFresh(): void {
    if (!this.conflict) return;
    this.editingCall = this.conflict.fresh;
    this.form = this.formFrom(this.conflict.fresh);
    this.conflict = null;
  }

  /** «Guardar encima»: keeps what this person wrote over what was saved meanwhile. */
  saveOver(): void {
    if (!this.conflict) return;
    this.editingCall = this.conflict.fresh;
    this.conflict = null;
    this.save(true);
  }

  openCall(call: DegreeCall): void {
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
    return ['draft', 'open', 'closed', 'exported'].includes(call.status.value);
  }

  /** A closed or exported call keeps its name; only an administrator can open it again (and then rename it). */
  get nameLocked(): boolean {
    return !!this.editingCall && ['closed', 'exported'].includes(this.editingCall.status.value) && this.form.status === 'closed';
  }

  /** Nothing to change for whoever cannot reopen a closed call: the dialog only shows it. */
  get readOnlyForm(): boolean {
    return !!this.editingCall && ['closed', 'exported'].includes(this.editingCall.status.value) && !this.canReopen;
  }

  /** The two states of the form, with the reason when one cannot be chosen. */
  get statusChoices(): StatusChoice[] {
    const call = this.editingCall;
    const wasClosed = !!call && ['closed', 'exported'].includes(call.status.value);
    const openBlocked = wasClosed && !this.canReopen;
    const closeReason = wasClosed ? null : this.closeBlockedReason(call);

    return [
      {label: 'Abierta', value: 'open', disabled: openBlocked, reason: openBlocked ? 'Solo un administrador puede volver a abrirla.' : ''},
      {label: 'Cerrada', value: 'closed', disabled: !!closeReason, reason: closeReason ?? ''},
    ];
  }

  /** The reason of the state that cannot be chosen, shown over the whole selector (a disabled option does not get the pointer). */
  get statusTooltip(): string {
    return this.statusChoices.find(choice => choice.disabled)?.reason ?? '';
  }

  /** Why the call cannot be closed now, or null. */
  closeBlockedReason(call: DegreeCall | null): string | null {
    if (!call || !call.records_count) return 'Se podrá cerrar cuando tenga al menos un apto.';
    const editing = this.recordLock(call);
    if (editing) return `${editing.name} está editando a un estudiante. Podrá cerrarla cuando termine.`;
    return null;
  }

  /** Closing from the form: the padrón becomes read only. */
  get closingNow(): boolean {
    return !!this.editingCall && ['open', 'draft'].includes(this.editingCall.status.value) && this.form.status === 'closed';
  }

  get statusHint(): string {
    if (this.editingCall?.status.value === 'exported' && this.form.status === 'closed') return '';
    return this.form.status === 'open' ? 'Abierta: se pueden agregar y editar aptos.' : 'Cerrada: el padrón queda en solo consulta.';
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

  /** The lock that keeps this tab from editing the call (somebody else, or the same person in another tab). */
  callLock(call: DegreeCall): DegreeEditLockInfo | null {
    return blockingLock(call.lock, this.degreesTitlesService.editTab, this.loginService.getUser()?.id);
  }

  /** Somebody (else) editing one of its students. */
  recordLock(call: DegreeCall): DegreeEditLockInfo | null {
    return blockingLock(call.record_lock, this.degreesTitlesService.editTab, this.loginService.getUser()?.id);
  }

  lockLabel(lock: DegreeEditLockInfo): string {
    return lockLabel(lock, this.degreesTitlesService.editTab, this.loginService.getUser()?.id);
  }

  lockTooltip(lock: DegreeEditLockInfo): string {
    return lockTooltip(lock, 'esta convocatoria', this.degreesTitlesService.editTab, this.loginService.getUser()?.id);
  }

  moreActionsTooltip(call: DegreeCall): string {
    const lock = this.callLock(call);
    return lock ? `Cerrar, Reabrir y Anular vuelven cuando ${lock.name} termine de editar.` : 'Más acciones';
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
      const reason = this.closeBlockedReason(call);
      items.push({label: 'Cerrar', icon: lucideClass('lock'), disabled: !!reason, title: reason ?? undefined, command: () => this.closeCall(call)});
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
    if (!call.records_count) return 'La convocatoria no tiene aptos';
    const editing = this.recordLock(call);
    if (editing) return `${editing.name} está editando a un estudiante de esta convocatoria`;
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

  /** A notice: paint the row a moment and say who changed it (the refresh itself comes from liveRefresh). */
  private markChanged(notice: CallChangedNotice): void {
    if (!notice?.call_id) return;
    const by = notice.by ? (notice.record_id ? `Cambio en el padrón · ${notice.by}` : `Actualizada por ${notice.by}`) : null;
    this.recent.set(notice.call_id, {by, flash: true});
    setTimeout(() => {
      const current = this.recent.get(notice.call_id);
      if (current) current.flash = false;
    }, 2500);
    setTimeout(() => this.recent.delete(notice.call_id), 9000);
  }

  /** A lock nobody renews frees itself: look again right after the first one expires (the socket does not hear an expiry). */
  private scheduleLockExpiry(): void {
    this.clearExpiryTimer();
    const wait = nextLockExpiry(this.calls.flatMap(call => [call.lock, call.record_lock]));
    if (wait !== null) {
      this.lockExpiryTimer = setTimeout(() => this.loadCalls(this.page, true), wait + 1000);
    }
  }

  private clearExpiryTimer(): void {
    if (this.lockExpiryTimer !== null) {
      clearTimeout(this.lockExpiryTimer);
      this.lockExpiryTimer = null;
    }
  }

  private callChanges(mine: DegreeCall, fresh: DegreeCall): {label: string; from: string; to: string}[] {
    const changes: {label: string; from: string; to: string}[] = [];
    if (mine.name !== fresh.name) changes.push({label: 'Nombre', from: mine.name, to: fresh.name});
    if (mine.status.value !== fresh.status.value) changes.push({label: 'Estado', from: mine.status.label, to: fresh.status.label});
    return changes;
  }

  private formFrom(call: DegreeCall): {name: string; status: CallFormStatus} {
    return {name: call.name, status: ['closed', 'exported'].includes(call.status.value) ? 'closed' : 'open'};
  }

  private notifyBusy(message: string): void {
    this.notificationService.warning('En edición', message, 6000);
  }

  private emptyForm(): {name: string; status: CallFormStatus} {
    return {name: '', status: 'open'};
  }
}
