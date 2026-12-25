import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ConfirmationService, MenuItem, PrimeTemplate } from 'primeng/api';
import { FormsModule } from '@angular/forms';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { FileSelectEvent, FileUpload, FileUploadModule } from 'primeng/fileupload';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MenuModule } from 'primeng/menu';
import { MessageModule } from 'primeng/message';
import { PanelModule } from 'primeng/panel';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { TimelineModule } from 'primeng/timeline';
import { SignatureStepsComponent, SignatureStepView } from '../signature-steps/signature-steps.component';
import { TooltipModule } from 'primeng/tooltip';
import { PATHS } from '../../../../core/constants/app-paths.constants';
import { STATUS } from '../../../../core/constants/api-status.constants';
import { DirectiveDetail, DirectiveFileKind, DirectiveProgressStep, DirectiveRoute, DirectivesService } from '../../../../services/directives.service';
import { NotificationService } from '../../../../services/notification.service';
import { DirectiveRouteStepsComponent } from '../directive-route-steps/directive-route-steps.component';
import { DirectiveLogDrawerComponent } from '../directive-tracking/directive-log-drawer.component';
import { DirectiveTrackingComponent } from '../directive-tracking/directive-tracking.component';
import { LiveStatusComponent } from '../../../../core/realtime/live-status.component';
import { liveRefresh } from '../../../../core/realtime/live-refresh';
import { RealtimeService } from '../../../../core/realtime/realtime.service';
import { MAX_PDF_BYTES } from '../directive-form/directive-form.component';
import { PageCount, countPdfPages, pagesLabel, pagesTag } from '../pdf-pages';
import { documentTypeColor, documentTypeText } from '../document-type';
import { DIRECTIVE_EVENT_LABELS, DIRECTIVE_NOTICE_FAILURES, DIRECTIVE_NOTICE_LABELS, DIRECTIVE_PROGRESS, DIRECTIVE_PROGRESS_CANCELLED, DIRECTIVE_PROGRESS_RETURNED, DIRECTIVE_SIGNED_FAILURES, DIRECTIVE_STATUS, STEP_ROLE, formatBytes } from '../directive-status';
import {AppLucideIconComponent} from '../../../../core/components/lucide-icon/lucide-icon.component';
import { PdfViewerComponent } from '../../../../core/components/pdf-viewer/pdf-viewer.component';
import {lucideClass} from '../../../../core/utils/lucide-icon.util';
import {LucideClassPipe} from '../../../../core/pipes/lucide-class.pipe';

/** Un PDF elegido para reemplazar a otro del borrador, con sus páginas contadas en el navegador. */
interface StagedPdf {
  file: File;
  pages: PageCount;
}

/**
 * Una directiva: su estado, los dos PDF, la ruta de firmas con la persona designada en cada oficina y su línea de tiempo. El borrador se corrige
 * o se elimina; enviarlo a firma se habilita cuando el firmador esté conectado.
 */
@Component({
  selector: 'app-directive-detail',
  imports: [SignatureStepsComponent, LucideClassPipe, AppLucideIconComponent, PdfViewerComponent, DatePipe, FormsModule, PrimeTemplate, BreadcrumbModule, ButtonModule, CardModule, CheckboxModule, MenuModule, PanelModule, ConfirmDialogModule, DialogModule, FileUploadModule, MessageModule, SkeletonModule, TagModule, TextareaModule, TimelineModule, TooltipModule, DirectiveRouteStepsComponent, DirectiveTrackingComponent, DirectiveLogDrawerComponent, LiveStatusComponent],
  providers: [ConfirmationService],
  templateUrl: './directive-detail.component.html',
  styleUrl: './directive-detail.component.css',
})
export class DirectiveDetailComponent implements OnInit {
  readonly directive = signal<DirectiveDetail | null>(null);
  /** Los pasos que no firman (Calidad en una directiva que no es de calidad) no se muestran. */
  readonly visibleProgress = computed(() => (this.directive()?.progress ?? []).filter(step => step.state !== 'skipped'));
  /** Cada oficina lista para dibujarse como nodo: su rol, su estado de hoy y, si la persona que mira tiene el turno, la etiqueta «Tú». */
  readonly stepViews = computed<SignatureStepView[]>(() => {
    const canSign = this.directive()?.can_sign ?? false;
    return this.visibleProgress().map(step => ({
      key: step.key,
      person: step.person || step.label,
      office: step.label,
      state: step.state,
      role: this.roleOf(step),
      status: this.progressOf(step),
      mine: canSign && step.state === 'active',
    }));
  });
  /** El cajón de la ruta de firmas (botón «Ruta de firmas» de la cabecera). */
  readonly routeOpen = signal(false);
  /** Cuántos pasos firman: el número del botón. */
  readonly routeCount = computed(() => (this.isDraft() ? (this.route()?.steps.filter(step => !step.skipped).length ?? 0) : this.visibleProgress().length));
  /** El cajón del seguimiento (botón «Seguimiento» de la cabecera). */
  readonly trackingOpen = signal(false);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly route = signal<DirectiveRoute | null>(null);
  readonly routeLoading = signal(false);
  readonly routeError = signal('');
  readonly opening = signal<string | null>(null);
  /** El PDF que se está viendo en la ventana de vista previa (la misma forma de verlo que la pantalla de firmar: sin pestañas nuevas que el navegador bloquee). */
  readonly viewerFailed = signal(false);
  readonly viewer = signal<{ title: string; file: Blob; raw: string } | null>(null);
  readonly deleting = signal(false);
  readonly sending = signal(false);
  readonly sendError = signal('');
  /** La página que la hoja de firmas quitaría del PDF del borrador y todavía no está confirmada; null si no hay que confirmar nada. */
  readonly sheetPage = computed(() => {
    const current = this.directive();

    return current?.status === 'draft' && current.seal && !current.seal.confirmed ? current.seal.replaces_page : null;
  });
  /** La casilla «Revisé mi PDF»: vale para la página que se muestra. */
  private readonly checkedPage = signal<number | null>(null);
  readonly sheetChecked = computed(() => this.sheetPage() !== null && this.checkedPage() === this.sheetPage());
  /** El número de páginas guardado alcanza esa página: se puede decir con seguridad que se quita. */
  readonly sheetPageInPdf = computed(() => (this.directive()?.files?.directive.pages ?? 0) >= (this.sheetPage() ?? Infinity));

  /** El PDF nuevo elegido para reemplazar a uno del borrador; no se guarda hasta pulsar «Guardar cambio». */
  readonly staged = signal<{ directive: StagedPdf | null; resolution: StagedPdf | null }>({ directive: null, resolution: null });
  readonly replacing = signal<DirectiveFileKind | null>(null);
  readonly replaceError = signal('');
  readonly hasStaged = computed(() => this.staged().directive !== null || this.staged().resolution !== null);

  readonly signedLoading = signal(false);
  readonly signedError = signal('');
  readonly codeCopied = signal(false);

  readonly cancelOpen = signal(false);
  readonly cancelReason = signal('');
  readonly cancelAck = signal(false);
  readonly cancelSending = signal(false);
  readonly cancelError = signal('');
  readonly reasonMax = 500;
  readonly reasonTooShort = computed(() => this.cancelReason().length > 0 && this.cancelReason().trim().length < 10);
  readonly canConfirmCancel = computed(() => this.cancelReason().trim().length >= 10 && this.cancelAck() && !this.cancelSending());

  readonly statuses = DIRECTIVE_STATUS;
  readonly formatBytes = formatBytes;
  readonly pagesTag = pagesTag;
  readonly pagesLabel = pagesLabel;
  readonly documentTypeColor = documentTypeColor;
  readonly documentTypeText = documentTypeText;
  readonly isDraft = computed(() => this.directive()?.status === 'draft');
  /** La oficina a la que le toca firmar ahora (el paso en turno de la ruta que se envió). */
  readonly activeStep = computed(() => (this.directive()?.progress ?? []).find(step => step.state === 'active') ?? null);
  readonly signedCount = computed(() => this.visibleProgress().filter(step => step.state === 'signed').length);
  /** Las acciones que no son la principal del estado, en el menú «Más acciones» de la cabecera. */
  readonly moreItems = computed<MenuItem[]>(() => {
    const current = this.directive();
    if (!current) return [];
    const items: MenuItem[] = [];
    if (current.can_edit) {
      items.push({ label: 'Corregir datos y archivos', icon: lucideClass('pencil'), command: () => this.edit() });
      items.push({ label: 'Eliminar borrador', icon: lucideClass('trash-2'), styleClass: 'menu-danger', command: () => this.askDelete() });
    }
    if (current.can_cancel) items.push({ label: 'Anular documento', icon: lucideClass('ban'), styleClass: 'menu-danger', command: () => this.openCancel() });

    return items;
  });
  readonly canSend = computed(() => this.isDraft() && this.route()?.can_send === true && (this.sheetPage() === null || this.sheetChecked()));
  readonly sendBlockedReason = computed(() => {
    if (!this.isDraft() || this.canSend()) return '';
    if (this.routeLoading()) return 'Consultando a Core quién firma en cada oficina.';
    if (this.route() && !this.route()!.can_send) return 'Core no tiene a alguien designado en toda la ruta.';
    if (this.route()?.can_send && this.sheetPage() !== null) return 'Confirma la página que la hoja de firmas reemplaza.';

    return 'No se pudo comprobar la ruta de firmas.';
  });

  constructor(
    private service: DirectivesService,
    private notificationService: NotificationService,
    private confirmation: ConfirmationService,
    private router: Router,
    private activatedRoute: ActivatedRoute,
  ) {}

  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.load();
    // En vivo: cuando firma una oficina, le toca a otra, la devuelven o se anula, la pantalla vuelve a pedir el detalle sin recargar.
    liveRefresh(this.realtime, this.destroyRef, { channels: [{ name: `directives.${this.id}`, event: '.changed' }], refresh: () => !this.loading() && this.directive() && this.refresh() });
  }

  private get id(): number {
    return Number(this.activatedRoute.snapshot.paramMap.get('id'));
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');

    this.service.detail(this.id).subscribe({
      next: response => {
        this.loading.set(false);
        if (response.status !== STATUS.success) {
          this.loadError.set(response.payload?.message || 'No se pudo consultar el documento.');

          return;
        }

        this.directive.set(response.payload.data);
        if (response.payload.data.status === 'draft') this.loadRoute(response.payload.data);
      },
      error: error => {
        this.loading.set(false);
        this.loadError.set(error?.status === 404 ? 'No encontramos ese documento, o no es de tu oficina.' : 'No se pudo consultar el documento. Inténtalo nuevamente.');
      },
    });
  }

  private loadRoute(directive: DirectiveDetail): void {
    this.routeLoading.set(true);
    this.routeError.set('');
    this.service.route(directive.origin.code, directive.is_quality).subscribe({
      next: response => {
        this.routeLoading.set(false);
        if (response.status === STATUS.success) {
          this.route.set(response.payload.data);
        } else {
          this.routeError.set(response.payload?.message || 'No se pudo armar la ruta de firmas.');
        }
      },
      error: error => {
        this.routeLoading.set(false);
        this.routeError.set(error?.error?.payload?.message || 'No se pudo consultar a Core quién firma en cada oficina.');
      },
    });
  }

  /** Las migas de la cabecera: la lista de documentos y este documento. */
  crumbs(title: string): MenuItem[] {
    return [{ label: 'Documentos de gestión', command: () => this.back() }, { label: title }];
  }

  roleOf(step: DirectiveProgressStep) {
    return step.role ? STEP_ROLE[step.role] : null;
  }

  progressOf(step: DirectiveProgressStep) {
    const current = this.directive();
    const cancelled = current?.status === 'cancelled' ? DIRECTIVE_PROGRESS_CANCELLED[step.state] : undefined;
    if (cancelled) return cancelled;

    const returned = current?.status === 'returned' ? DIRECTIVE_PROGRESS_RETURNED[step.state] : undefined;
    if (!returned) return DIRECTIVE_PROGRESS[step.state];

    return step.state === 'signed' ? { ...returned, label: `Firmó la versión ${current!.returned?.version ?? current!.version}` } : returned;
  }

  /** Lo que explica por qué quien consulta ve esta directiva como la ve: no es de su oficina, es de su ruta. */
  readonly viewerNote = computed(() => {
    // Si le toca firmar, el aviso de turno ya lo dice: la nota de «solo consulta» se contradiría.
    if (this.directive()?.can_sign) return '';

    switch (this.directive()?.viewer) {
      case 'signed':
        return 'Tu oficina ya firmó este documento. La ves en modo consulta: solo puedes leerla.';
      case 'rejecter':
        return 'Tú devolviste este documento. La ves en modo consulta.';
      case 'pending':
        return 'Este documento pasará por tu oficina. La ves en modo consulta hasta que te toque firmar.';
      default:
        return '';
    }
  });

  /** Abre uno de los PDF en una ventana de vista previa. Antes se abría en una pestaña nueva, que muchos navegadores bloquean al llegar el archivo. */
  openFile(kind: DirectiveFileKind, version?: number): void {
    const directive = this.directive();
    if (!directive || this.opening()) return;
    this.opening.set(version ? `${kind}-${version}` : kind);

    this.service.file(directive.id, kind, version).subscribe({
      next: blob => {
        this.opening.set(null);
        this.closeViewer();
        const raw = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        const label = kind === 'resolution' ? 'Resolución que lo aprueba' : 'Documento de gestión';
        this.viewer.set({ title: version ? `${label} · versión ${version}` : label, file: blob, raw });
      },
      error: () => {
        this.opening.set(null);
        this.notificationService.error('No se pudo abrir el PDF', 'Inténtalo nuevamente.');
      },
    });
  }

  closeViewer(): void {
    const current = this.viewer();
    if (current) URL.revokeObjectURL(current.raw);
    this.viewer.set(null);
    this.viewerFailed.set(false);
  }

  edit(): void {
    this.router.navigateByUrl(`${PATHS.directives.link}/${this.directive()!.id}/editar`);
  }

  /** Descarga la directiva firmada. Si Academical aún no tiene la copia, la pide al firmador en ese momento; si no responde, se puede volver a intentar. */
  downloadSigned(): void {
    const directive = this.directive();
    if (!directive || this.signedLoading()) return;

    this.signedLoading.set(true);
    this.signedError.set('');
    this.service.file(directive.id, 'signed', directive.signed?.version).subscribe({
      next: blob => {
        this.signedLoading.set(false);
        const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = directive.signed?.name || 'documento_firmado.pdf';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        if (directive.signed && !directive.signed.available) this.refresh();
      },
      error: async error => {
        this.signedLoading.set(false);
        this.signedError.set(await this.messageOf(error));
        this.refresh();
      },
    });
  }

  /** Vuelve a pedir la directiva sin mostrar la pantalla de carga: lo que cambió (la copia guardada, el intento fallido en el seguimiento) se ve en su sitio. */
  private refresh(): void {
    this.service.detail(this.id).subscribe({
      next: response => {
        if (response.status === STATUS.success) this.directive.set(response.payload.data);
      },
      error: () => undefined,
    });
  }

  copyCode(): void {
    const code = this.directive()?.signed?.code;
    if (!code) return;

    navigator.clipboard?.writeText(code).then(() => {
      this.codeCopied.set(true);
      setTimeout(() => this.codeCopied.set(false), 2000);
    }).catch(() => undefined);
  }

  /** El cuerpo de un error de descarga llega como archivo: se lee para mostrar lo que dijo el servidor. */
  private async messageOf(error: { error?: unknown }): Promise<string> {
    const fallback = 'No se pudo traer el documento firmado. Inténtalo de nuevo en unos minutos.';
    try {
      const body = error?.error instanceof Blob ? JSON.parse(await error.error.text()) : error?.error;

      return (body as { payload?: { message?: string } })?.payload?.message || fallback;
    } catch {
      return fallback;
    }
  }

  openCancel(): void {
    this.cancelError.set('');
    this.cancelOpen.set(true);
  }

  closeCancel(): void {
    if (!this.cancelSending()) this.cancelOpen.set(false);
  }

  /** Anula la directiva con el motivo: se cancela en el firmador, se avisa a la ruta y ya no se puede reabrir. */
  cancel(): void {
    const directive = this.directive();
    if (!directive || !this.canConfirmCancel()) return;

    this.cancelSending.set(true);
    this.cancelError.set('');
    this.service.cancel(directive.id, this.cancelReason().trim()).subscribe({
      next: response => {
        this.cancelSending.set(false);
        if (response.status === STATUS.success) {
          this.cancelOpen.set(false);
          this.cancelReason.set('');
          this.cancelAck.set(false);
          this.directive.set(response.payload.data);
          this.notificationService.notifyApiData(response);
        } else {
          this.cancelError.set(response.payload?.message || 'No se pudo anular el documento.');
        }
      },
      error: error => {
        this.cancelSending.set(false);
        const firstValidation = error?.error?.errors ? (Object.values(error.error.errors) as string[][])[0]?.[0] : null;
        this.cancelError.set(error?.error?.payload?.message || firstValidation || 'No se pudo anular el documento. Inténtalo nuevamente.');
      },
    });
  }

  resubmit(): void {
    this.router.navigateByUrl(`${PATHS.directives.link}/${this.directive()!.id}/corregir`);
  }

  sign(): void {
    this.router.navigateByUrl(`${PATHS.directives.link}/${this.directive()!.id}/firmar`);
  }

  back(): void {
    this.router.navigateByUrl(PATHS.directives.link);
  }

  /** Elige el PDF nuevo para reemplazar a uno del borrador: se revisa el tipo y el peso y se cuentan sus páginas, pero no se sube hasta guardar. */
  pickReplacement(kind: 'directive' | 'resolution', event: FileSelectEvent, upload: FileUpload): void {
    const file = (event.currentFiles ?? event.files)?.[0] ?? null;
    upload.clear();
    if (!file) return;

    const label = kind === 'directive' ? 'El documento' : 'La resolución';
    this.replaceError.set('');
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      this.replaceError.set(`${label} debe ser un PDF.`);

      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      this.replaceError.set(`${label} pesa ${formatBytes(file.size)}; el máximo es ${formatBytes(MAX_PDF_BYTES)}.`);

      return;
    }

    this.setStaged(kind, { file, pages: 'reading' });
    // Si mientras se contaba se eligió otro archivo, ese resultado ya no vale.
    void countPdfPages(file).then(pages => { if (this.staged()[kind]?.file === file) this.setStaged(kind, { file, pages }); });
  }

  discardReplacement(kind: 'directive' | 'resolution'): void {
    this.replaceError.set('');
    this.setStaged(kind, null);
  }

  /** Sube solo el PDF elegido: el título, la opción de calidad y el otro PDF no cambian, y la versión sigue siendo la misma mientras sea borrador. */
  saveReplacement(kind: 'directive' | 'resolution'): void {
    const staged = this.staged()[kind];
    const directive = this.directive();
    if (!staged || !directive || this.replacing()) return;

    const body = new FormData();
    body.append(kind, staged.file);
    this.replacing.set(kind);
    this.replaceError.set('');

    this.service.update(directive.id, body).subscribe({
      next: response => {
        this.replacing.set(null);
        if (response.status === STATUS.success) {
          this.notificationService.notifyApiData(response);
          this.directive.set(response.payload.data);
          this.setStaged(kind, null);
          // El PDF nuevo hay que revisarlo otra vez.
          this.checkedPage.set(null);
        } else {
          this.replaceError.set(response.payload?.message || 'No se pudo reemplazar el PDF.');
        }
      },
      error: error => {
        this.replacing.set(null);
        const firstValidation = error?.error?.errors ? (Object.values(error.error.errors) as string[][])[0]?.[0] : null;
        this.replaceError.set(error?.error?.payload?.message || firstValidation || 'No se pudo reemplazar el PDF. Inténtalo nuevamente.');
      },
    });
  }

  private setStaged(kind: 'directive' | 'resolution', value: StagedPdf | null): void {
    this.staged.update(current => ({ ...current, [kind]: value }));
  }

  confirmSheet(checked: boolean): void {
    this.checkedPage.set(checked ? this.sheetPage() : null);
  }

  askSend(): void {
    const replaced = this.directive()?.seal?.replaces_page;
    this.confirmation.confirm({
      header: 'Enviar a firma',
      message: `${this.hasStaged() ? 'Elegiste un PDF nuevo que no guardaste: NO se enviará. ' : ''}Se enviará el documento con su resolución a ${this.route()?.steps.filter(step => !step.skipped).length ?? 0} oficinas, en orden. ${replaced ? `La hoja de firmas reemplazará la página ${replaced} del PDF. ` : ''}Después de enviarla ya no se puede corregir.`,
      acceptLabel: 'Enviar a firma',
      rejectLabel: 'Cancelar',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.send(),
    });
  }

  private send(): void {
    this.sending.set(true);
    this.sendError.set('');
    const id = this.directive()!.id;
    const page = this.sheetChecked() ? this.sheetPage() : null;
    (page === null ? this.service.send(id) : this.service.send(id, page)).subscribe({
      next: response => {
        this.sending.set(false);
        if (response.status === STATUS.success) {
          this.notificationService.notifyApiData(response);
          this.directive.set(response.payload.data);
          this.route.set(null);
        } else {
          this.sendError.set(response.payload?.message || 'No se pudo enviar el documento.');
        }
      },
      error: error => {
        this.sending.set(false);
        this.sendError.set(error?.error?.payload?.message || 'No se pudo enviar el documento. Inténtalo nuevamente.');
        // La configuración de la hoja pudo cambiar: se vuelve a leer el documento para pedir la confirmación que corresponda.
        if (error?.status === 409) this.refresh();
      },
    });
  }

  askDelete(): void {
    this.confirmation.confirm({
      header: 'Eliminar el borrador',
      message: 'Se eliminará el documento con sus dos PDF. Esta acción no se puede deshacer.',
      acceptLabel: 'Eliminar borrador',
      rejectLabel: 'Cancelar',
      acceptButtonProps: { severity: 'danger' },
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => this.delete(),
    });
  }

  private delete(): void {
    this.deleting.set(true);
    this.service.remove(this.directive()!.id).subscribe({
      next: response => {
        this.deleting.set(false);
        this.notificationService.notifyApiData(response);
        if (response.status === STATUS.success) this.back();
      },
      error: error => {
        this.deleting.set(false);
        this.notificationService.notifyApiData(error);
      },
    });
  }
}
