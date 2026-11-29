import { Component, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MenuItem, PrimeTemplate } from 'primeng/api';
import { BreadcrumbModule } from 'primeng/breadcrumb';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { FileSelectEvent, FileUpload, FileUploadModule } from 'primeng/fileupload';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { TimelineModule } from 'primeng/timeline';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { ToolbarModule } from 'primeng/toolbar';
import { PATHS } from '../../../../core/constants/app-paths.constants';
import { STATUS } from '../../../../core/constants/api-status.constants';
import { DirectiveDetail, DirectiveRoute, DirectivesService } from '../../../../services/directives.service';
import { NotificationService } from '../../../../services/notification.service';
import { DirectiveRouteStepsComponent } from '../directive-route-steps/directive-route-steps.component';
import { MAX_PDF_BYTES } from '../directive-form/directive-form.component';
import { documentTypeColor, documentTypeText } from '../document-type';
import { formatBytes } from '../directive-status';
import { PageCount, readPdf } from '../pdf-pages';
import { DocumentSealComponent } from '../seal/document-seal.component';
import { DocumentSealState, SealPdf } from '../seal/document-seal.state';
import { adjustmentOf } from '../seal/seal.util';
import { DirectiveLogDrawerComponent } from '../directive-tracking/directive-log-drawer.component';
import { DirectiveTrackingComponent } from '../directive-tracking/directive-tracking.component';
import {AppLucideIconComponent} from '../../../../core/components/lucide-icon/lucide-icon.component';
import {LucideClassPipe} from '../../../../core/pipes/lucide-class.pipe';

/**
 * La oficina de origen corrige una directiva devuelta y la reenvía: sube la directiva corregida (obligatoria), conserva la resolución salvo que suba
 * otra (opcional) y la ruta empieza de cero con la versión siguiente. A un lado se ve el motivo de la devolución y la ruta con las personas que Core
 * tiene designadas hoy. La hoja de firmas y el sellado se pueden ajustar para la versión nueva, y la página que la hoja reemplace en el PDF nuevo se
 * confirma antes de enviar. Si el envío falla, la directiva sigue devuelta con su versión anterior.
 */
@Component({
  selector: 'app-directive-resubmit',
  imports: [LucideClassPipe, AppLucideIconComponent, FormsModule, PrimeTemplate, BreadcrumbModule, ButtonModule, CardModule, TimelineModule, ToggleSwitchModule, ToolbarModule, FileUploadModule, InputTextModule, MessageModule, SkeletonModule, TagModule, DirectiveRouteStepsComponent, DirectiveTrackingComponent, DirectiveLogDrawerComponent, DocumentSealComponent],
  templateUrl: './directive-resubmit.component.html',
  styleUrl: './directive-resubmit.component.css',
})
export class DirectiveResubmitComponent implements OnInit {
  readonly directive = signal<DirectiveDetail | null>(null);
  /** El cajón del seguimiento (botón «Seguimiento» de la cabecera). */
  readonly trackingOpen = signal(false);
  /** El cajón de la ruta (botón «Ruta de firmas» de la cabecera) y cuántos pasos firman. */
  readonly routeOpen = signal(false);
  readonly routeCount = computed(() => this.route()?.steps.filter(step => !step.skipped).length ?? 0);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly route = signal<DirectiveRoute | null>(null);
  readonly routeLoading = signal(false);
  readonly routeError = signal('');

  readonly title = signal('');
  readonly directiveFile = signal<File | null>(null);
  readonly resolutionFile = signal<File | null>(null);
  readonly fileError = signal<{ directive: string; resolution: string }>({ directive: '', resolution: '' });
  readonly submitted = signal(false);
  readonly sending = signal(false);
  readonly serverError = signal('');
  /** Las páginas del documento corregido, contadas en el navegador. */
  private readonly pdfShape = signal<{ pages: PageCount; landscape: number[] }>({ pages: undefined, landscape: [] });
  readonly seal = new DocumentSealState(type => this.service.sealForType(type), () => this.sealPdf());

  readonly nextVersion = computed(() => (this.directive()?.version ?? 1) + 1);
  readonly errors = computed<Record<string, string>>(() => {
    const errors: Record<string, string> = {};
    if (this.title().trim().length < 5) errors['title'] = 'Escribe el título del documento (mínimo 5 letras).';
    if (!this.directiveFile()) errors['directive'] = 'Sube el documento corregido en PDF.';
    if (this.fileError().directive) errors['directive'] = this.fileError().directive;
    if (this.fileError().resolution) errors['resolution'] = this.fileError().resolution;
    if (!this.seal.confirmed()) errors['seal'] = 'Confirma la página antes de enviar.';

    return errors;
  });
  readonly formatBytes = formatBytes;
  readonly documentTypeColor = documentTypeColor;
  readonly documentTypeText = documentTypeText;
  /** Si se conserva la resolución de la versión anterior: sin PDF nuevo y sin haber pedido reemplazarla. */
  readonly replacingResolution = signal(false);
  readonly keepCurrent = computed(() => !this.resolutionFile() && !this.replacingResolution());
  /** Lo que pasa al enviar: la versión nueva, la ruta desde cero y el aviso a la oficina de origen. */
  readonly whatHappens = computed(() => [
    { number: 1, state: 'now', title: `Se crea la versión ${this.nextVersion()}`, hint: `La versión ${this.directive()?.version ?? 1} queda archivada.` },
    { number: 2, state: 'wait', title: 'La ruta empieza de cero', hint: `Core designa a las personas de hoy, no las de la versión ${this.directive()?.version ?? 1}.` },
    { number: 3, state: 'wait', title: 'Se avisa a la oficina de origen', hint: 'Es la primera en firmar.' },
  ]);

  /** Las migas: la lista, el documento y esta pantalla. */
  crumbs(current: DirectiveDetail): MenuItem[] {
    return [
      { label: 'Documentos de gestión', command: () => this.router.navigateByUrl(PATHS.directives.link) },
      { label: current.title, command: () => this.cancel() },
      { label: 'Corregir y reenviar' },
    ];
  }

  setKeep(keep: boolean): void {
    if (keep) this.keepResolution();
    else this.replacingResolution.set(true);
  }

  constructor(
    private service: DirectivesService,
    private notificationService: NotificationService,
    private router: Router,
    private activatedRoute: ActivatedRoute,
  ) {}

  private get id(): number {
    return Number(this.activatedRoute.snapshot.paramMap.get('id'));
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');

    this.service.detail(this.id).subscribe({
      next: response => {
        this.loading.set(false);
        if (response.status !== STATUS.success || !response.payload.data.can_resubmit) {
          this.loadError.set('Este documento no se puede corregir: ya no está devuelto o no es de tu oficina.');

          return;
        }

        const directive = response.payload.data;
        this.directive.set(directive);
        this.title.set(directive.title);
        this.loadRoute(directive);
        this.seal.setType(directive.document_type.code);
        if (directive.seal?.adjusted) this.seal.adjustment.set(adjustmentOf(directive.seal.values));
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('No se pudo consultar el documento. Inténtalo nuevamente.');
      },
    });
  }

  private loadRoute(directive: DirectiveDetail): void {
    this.routeLoading.set(true);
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

  /** El PDF elegido con `p-fileupload`; se vacía el componente para poder elegir el mismo archivo otra vez. */
  pickFromUpload(kind: 'directive' | 'resolution', event: FileSelectEvent, upload: FileUpload): void {
    this.pick(kind, (event.currentFiles ?? event.files)[0] ?? null);
    upload.clear();
  }

  pick(kind: 'directive' | 'resolution', file: File | null): void {
    const label = kind === 'directive' ? 'El documento' : 'La resolución';
    let problem = '';

    if (file && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      problem = `${label} debe ser un PDF.`;
    } else if (file && file.size > MAX_PDF_BYTES) {
      problem = `${label} pesa ${formatBytes(file.size)}; el máximo es ${formatBytes(MAX_PDF_BYTES)}.`;
    }

    this.fileError.update(current => ({ ...current, [kind]: problem }));
    (kind === 'directive' ? this.directiveFile : this.resolutionFile).set(problem ? null : file);
    if (kind === 'directive') this.readDirective(problem ? null : file);
  }

  private readDirective(file: File | null): void {
    // Con otro documento hay que revisar otra vez la página que la hoja reemplaza.
    this.seal.confirmedPage.set(null);
    this.pdfShape.set({ pages: file ? 'reading' : undefined, landscape: [] });
    // Si mientras se contaba se eligió otro archivo, ese resultado ya no vale.
    if (file) void readPdf(file).then(shape => { if (this.directiveFile() === file) this.pdfShape.set(shape); });
  }

  private sealPdf(): SealPdf | null {
    const { pages, landscape } = this.pdfShape();

    return !this.directiveFile() || pages === 'reading' || pages === undefined ? null : { pages, reliable: pages !== null, landscape };
  }

  keepResolution(): void {
    this.replacingResolution.set(false);
    this.resolutionFile.set(null);
    this.fileError.update(current => ({ ...current, resolution: '' }));
  }

  send(): void {
    this.submitted.set(true);
    this.serverError.set('');
    if (this.sending() || Object.keys(this.errors()).length > 0) return;

    const body = new FormData();
    body.append('title', this.title().trim());
    body.append('directive', this.directiveFile()!);
    if (this.resolutionFile()) body.append('resolution', this.resolutionFile()!);
    this.seal.appendTo(body, true);

    this.sending.set(true);
    this.service.resubmit(this.id, body).subscribe({
      next: response => {
        this.sending.set(false);
        if (response.status === STATUS.success) {
          this.notificationService.notifyApiData(response);
          this.router.navigateByUrl(`${PATHS.directives.link}/${this.id}`);
        } else {
          this.serverError.set(response.payload?.message || 'No se pudo reenviar el documento.');
        }
      },
      error: error => {
        this.sending.set(false);
        const firstValidation = error?.error?.errors ? (Object.values(error.error.errors) as string[][])[0]?.[0] : null;
        // La configuración del tipo pudo cambiar mientras se corregía: se vuelve a leer para confirmar la página que corresponda.
        if (error?.status === 409) this.seal.reload();
        this.serverError.set(error?.error?.payload?.message || firstValidation || 'No se pudo reenviar el documento. Inténtalo nuevamente.');
      },
    });
  }

  cancel(): void {
    this.router.navigateByUrl(`${PATHS.directives.link}/${this.id}`);
  }
}
