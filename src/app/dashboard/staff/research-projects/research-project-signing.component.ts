import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, NgZone, OnDestroy, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { FormFieldComponent } from '../../../core/components/form-field.component';
import { AppLucideIconComponent } from '../../../core/components/lucide-icon/lucide-icon.component';
import { LucideClassPipe } from '../../../core/pipes/lucide-class.pipe';
import { PdfViewerComponent } from '../../../core/components/pdf-viewer/pdf-viewer.component';
import { PageHeaderComponent } from '../../../core/components/page-header.component';
import { StatusTagComponent } from '../../../core/components/status-tag.component';
import { liveRefresh } from '../../../core/realtime/live-refresh';
import { LiveStatusComponent } from '../../../core/realtime/live-status.component';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { FirmaPeruSignerService } from '../../../services/firma-peru-signer.service';
import { ExpedienteHolder, NextNumbers, ResearchInscription, ResearchProjectsService, ResearchSigningSession, SigningDestination } from '../../../services/research-projects.service';
import { apiMessage, apiReason, destinationLabel, documentLabel, expedienteLabel, originName, originPhrase, studentNames } from './research-project-status';

type Phase = 'idle' | 'opening' | 'waiting' | 'confirming' | 'done';

/** How long the signer is asked again after the signing window says it finished. */
const CONFIRM_TRIES = 8;
const CONFIRM_EVERY_MS = 2500;
const MIN_REASON = 10;

/**
 * The tray of the head of a headship: the inscriptions that wait for her signature. Core decides who she is on every
 * request. Starting to sign reserves the document number, the numeral and the folio; cancelling gives them back.
 */
@Component({
  selector: 'app-research-project-signing',
  imports: [
    LucideClassPipe, FormsModule, NgTemplateOutlet, ButtonModule, DialogModule, MessageModule, ProgressSpinnerModule, SkeletonModule, TextareaModule,
    FormFieldComponent, AppLucideIconComponent, PageHeaderComponent, PdfViewerComponent, StatusTagComponent, LiveStatusComponent,
  ],
  templateUrl: './research-project-signing.component.html',
  styleUrl: './research-project-signing.component.css',
})
export class ResearchProjectSigningComponent implements OnInit, OnDestroy {
  private readonly service = inject(ResearchProjectsService);
  private readonly signer = inject(FirmaPeruSignerService);
  private readonly zone = inject(NgZone);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);

  readonly minReason = MIN_REASON;

  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly canSign = signal(false);
  readonly coreUnavailable = signal(false);
  readonly pending = signal<ResearchInscription[]>([]);
  readonly selectedId = signal<number | null>(null);

  readonly phase = signal<Phase>('idle');
  readonly session = signal<ResearchSigningSession | null>(null);
  readonly signError = signal('');
  readonly notice = signal('');
  readonly unconfirmed = signal(false);
  /** Says why the document she was reading is no longer there. */
  readonly gone = signal('');
  readonly result = signal<ResearchInscription | null>(null);
  readonly attaching = signal(false);
  /** Who will get the signed document of the selected inscription; null when the SGD does not say. */
  readonly destination = signal<ExpedienteHolder | null>(null);
  readonly destinationLabel = destinationLabel;
  readonly studentNames = studentNames;
  /** The SGD puts it in the report of the headship, not in the expediente. */
  readonly makesReport = signal(false);
  /** The numbers the selected inscription would take if she signed now; null when reserved already or unknown. */
  readonly next = signal<NextNumbers | null>(null);

  /** The document on screen already carries the QR of the signer. */
  readonly sealed = signal(false);
  /** The document, or the numbers it says, are still on their way: she cannot sign what she has not read. */
  readonly reading = signal(false);

  readonly nextDocument = computed(() => documentLabel({ document: this.next()?.document ?? null }));

  readonly pdfLoading = signal(false);
  readonly pdfError = signal(false);
  readonly pdfFile = signal<Blob | null>(null);
  /** A signed document can also be printed; one to sign is not final. */
  readonly pdfTools = computed(() => (this.result() || this.selected()?.status === 'pending_attachment' ? 'all' : 'basic'));

  readonly returnOpen = signal(false);
  readonly returnReason = signal('');
  readonly returnSending = signal(false);
  readonly returnError = signal('');
  readonly returnTried = signal(false);
  readonly returned = signal<ResearchInscription | null>(null);

  readonly selected = computed(() => this.pending().find(row => row.id === this.selectedId()) ?? null);
  readonly busy = computed(() => this.phase() === 'opening' || this.phase() === 'waiting' || this.phase() === 'confirming');
  /** The window with the document and its signature: open while there is one chosen or just signed. */
  readonly open = computed(() => this.result() !== null || this.selected() !== null);
  readonly locked = computed(() => this.busy() || this.attaching());
  readonly title = computed(() => (this.result() || this.selected()?.status === 'pending_attachment' ? 'Documento firmado' : 'Firmar inscripción'));
  readonly progress = computed(() => {
    switch (this.phase()) {
      case 'opening': return 'Reservando el número, el numeral y el folio en el SGD…';
      case 'waiting': return 'En la ventana de Firma Perú, elige tu certificado y coloca el sello donde debe ir en el documento.';
      case 'confirming': return 'Comprobando la firma y enviando el PDF al SGD…';
      default: return '';
    }
  });
  readonly reasonError = computed(() => (this.returnTried() && this.returnReason().trim().length < MIN_REASON ? `Escribe qué debe corregir la oficina (al menos ${MIN_REASON} caracteres).` : ''));

  private timer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  private live = false;
  /** A notice that arrived while she was signing or sending one back: the tray is read when that ends. */
  private refreshLater = false;
  private readonly working = computed(() => this.busy() || this.returnSending() || this.attaching());

  constructor() {
    effect(() => {
      if (this.working() || !this.refreshLater) return;
      untracked(() => this.refresh());
    });
    effect(onCleanup => {
      const id = this.selectedId();
      this.destination.set(null);
      this.makesReport.set(false);
      if (id === null) return;
      // Only to inform: signing goes on without it.
      const request = this.service.signingDestination(id).subscribe({ next: response => this.showDestination(response.payload.data), error: () => undefined });
      onCleanup(() => request.unsubscribe());
    });
  }

  private showDestination(data: SigningDestination): void {
    this.destination.set(data.destination);
    this.makesReport.set(data.makes_report === true);
  }

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.clearTimer();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.signingAccess().subscribe({
      next: access => {
        this.canSign.set(access.payload.data.can_sign);
        this.coreUnavailable.set(access.payload.data.core_unavailable);
        if (!access.payload.data.can_sign) {
          this.loading.set(false);

          return;
        }
        this.listenLive(access.payload.data.headships);
        this.loadPending();
      },
      error: error => {
        this.loading.set(false);
        this.loadError.set(apiMessage(error, 'No se pudo cargar tu bandeja. Revisa tu conexión e inténtalo de nuevo.'));
      },
    });
  }

  /** Something changed in the tray: reads it again without touching a signature in course or what she is reading. */
  refresh(): void {
    if (this.working()) {
      this.refreshLater = true;

      return;
    }
    this.refreshLater = false;
    if (this.loading()) return;
    this.service.pendingSignature().subscribe({
      next: response => {
        // She started something while the answer travelled: read again when it ends.
        if (this.working()) this.refreshLater = true;
        else this.follow(response.payload.data ?? []);
      },
      error: () => undefined,
    });
  }

  select(row: ResearchInscription | null): void {
    if (!row || this.busy() || row.id === this.selectedId()) return;
    this.returned.set(null);
    this.gone.set('');
    this.selectedId.set(row.id);
    this.releasePdf();
    this.resetWork();
    this.loadPdf();
  }

  /** Back to the tray without signing. Numbers already reserved stay with the inscription for the next try. */
  close(): void {
    if (this.locked()) return;
    this.leave();
  }

  expediente(row: ResearchInscription): string {
    return expedienteLabel(row.expediente);
  }

  /** «Expediente 6350-2026», or the title of the internal document. */
  originName(row: ResearchInscription): string {
    return originName(row.expediente);
  }

  /** «el expediente 6350-2026», «al documento INFORME N° 041-2026…». */
  origin(row: ResearchInscription, article: 'el' | 'al' | 'del'): string {
    return originPhrase(row.expediente, article);
  }

  originWord(row: ResearchInscription): string {
    return row.expediente.internal ? 'documento' : 'expediente';
  }

  documentOf(row: ResearchInscription): string {
    return documentLabel(row);
  }

  sign(): void {
    const row = this.selected();
    if (!row || this.busy() || this.reading() || this.pdfError()) return;
    this.phase.set('opening');
    this.signError.set('');
    this.notice.set('');
    this.unconfirmed.set(false);

    this.service.openSigning(row.id, this.next()).subscribe({
      next: response => {
        const session = response.payload.data;
        this.session.set(session);
        this.patch(row.id, { document: session.document, numeral: session.numeral, folio: session.folio, signing_prepared: true });
        this.phase.set('waiting');
        // What she signs is the document she read. Without its QR on screen, it is brought again: now it has it.
        if (!this.sealed()) this.loadPdf();
        this.watchTime(session.expires_at);
        this.startSigner(session);
      },
      error: error => {
        this.phase.set('idle');
        this.signError.set(apiMessage(error, 'No se pudo preparar la firma. Inténtalo de nuevo.'));
        // Someone else moved the book, or the day changed: she reads the document again before signing it.
        if (apiReason(error) === 'numbers_changed') this.loadPdf();
      },
    });
  }

  /** Asks again whether the signature went through, after the automatic checks ran out. */
  checkAgain(): void {
    if (this.busy()) return;
    this.unconfirmed.set(false);
    this.phase.set('confirming');
    this.confirm(1);
  }

  /** Signed already, but the SGD did not take the PDF: tries again without signing again. */
  attach(row: ResearchInscription): void {
    if (this.attaching()) return;
    this.attaching.set(true);
    this.signError.set('');
    this.service.completeSigning(row.id).subscribe({
      next: response => {
        this.attaching.set(false);
        this.patch(row.id, response.payload.data);
        if (response.payload.data.status === 'signed') this.finish(response.payload.data);
      },
      error: error => {
        this.attaching.set(false);
        this.signError.set(apiMessage(error, 'El SGD todavía no recibe el documento. Inténtalo en unos minutos.'));
      },
    });
  }

  openReturn(): void {
    if (this.busy()) return;
    this.returnError.set('');
    this.returnTried.set(false);
    this.returnOpen.set(true);
  }

  sendReturn(): void {
    const row = this.selected();
    this.returnTried.set(true);
    if (!row || this.returnSending() || this.returnReason().trim().length < MIN_REASON) return;
    this.returnSending.set(true);
    this.returnError.set('');
    this.service.returnToOffice(row.id, this.returnReason().trim()).subscribe({
      next: response => {
        this.returnSending.set(false);
        this.returnOpen.set(false);
        this.returnReason.set('');
        this.returned.set(response.payload.data);
        this.drop(row.id);
        this.leave();
      },
      error: error => {
        this.returnSending.set(false);
        this.returnError.set(apiMessage(error, 'No se pudo devolver la inscripción. Inténtalo de nuevo.'));
      },
    });
  }

  /** After a signed document: on to the next one of the tray, or back to it when none is left. */
  goOn(): void {
    this.leave();
    this.select(this.pending()[0] ?? null);
  }

  private leave(): void {
    this.result.set(null);
    this.selectedId.set(null);
    this.releasePdf();
    this.resetWork();
  }

  private loadPending(): void {
    this.service.pendingSignature().subscribe({
      next: response => {
        this.loading.set(false);
        this.pending.set(response.payload.data ?? []);
      },
      error: error => {
        this.loading.set(false);
        this.loadError.set(apiMessage(error, 'No se pudo cargar tu bandeja. Revisa tu conexión e inténtalo de nuevo.'));
      },
    });
  }

  private listenLive(headships: string[]): void {
    if (this.live) return;
    this.live = true;
    liveRefresh(this.realtime, this.destroyRef, {
      channels: headships.map(headship => ({ name: `research-project-signing.${headship}`, event: '.changed' })), refresh: () => this.refresh(),
    });
  }

  private follow(rows: ResearchInscription[]): void {
    const before = this.selected();
    if (this.pending().length === 0 && rows.length > 0) this.gone.set('');
    this.pending.set(rows);
    if (this.result()) return;
    const now = this.selected();
    if (now) {
      if (before && this.version(now) !== this.version(before)) this.loadPdf();

      return;
    }
    if (!before) return;
    this.returnOpen.set(false);
    this.returnReason.set('');
    this.leave();
    this.gone.set(`La inscripción de ${studentNames(before) || 'ese estudiante'} ya no está en tu bandeja.`);
  }

  private version(row: ResearchInscription): string {
    return [row.status, row.sent_at, row.document?.number, row.numeral].join('|');
  }

  private startSigner(session: ResearchSigningSession): void {
    this.signer
      .load(session.firmaperu.script_url)
      .then(() => {
        this.signer.start(session.firmaperu.port, session.firmaperu.param, {
          ok: () => this.zone.run(() => this.onSigned()),
          cancel: () => this.zone.run(() => this.giveUp('No se firmó. El número, el numeral y el folio volvieron al libro.', false)),
        });
      })
      .catch(() => this.zone.run(() => this.giveUp('No se pudo iniciar Firma Perú. Comprueba que esté instalado y abierto en este equipo.', true)));
  }

  private onSigned(): void {
    if (this.phase() !== 'waiting') return;
    this.clearTimer();
    this.phase.set('confirming');
    this.confirm(CONFIRM_TRIES);
  }

  /** The signer tells the server; the server is asked a few times until it sees the signature. */
  private confirm(triesLeft: number): void {
    const row = this.selected();
    if (!row || this.destroyed) return;
    this.service.completeSigning(row.id).subscribe({
      next: response => {
        const data = response.payload.data;
        if (data.status !== 'in_signature') {
          // What an earlier check complained about no longer holds.
          this.signError.set('');
          this.patch(row.id, data);
          this.finish(data);
        } else if (triesLeft > 1) {
          this.timer = this.zone.runOutsideAngular(() => setTimeout(() => this.zone.run(() => this.confirm(triesLeft - 1)), CONFIRM_EVERY_MS));
        } else {
          this.phase.set('idle');
          this.unconfirmed.set(true);
        }
      },
      // Signed, but the SGD did not take the attachment (or something else failed): the tray says where it stands.
      error: error => this.afterFailedConfirmation(row.id, apiMessage(error, 'No se pudo comprobar la firma. Vuelve a comprobar en unos segundos.')),
    });
  }

  private afterFailedConfirmation(id: number, message: string): void {
    this.service.pendingSignature().subscribe({
      next: response => {
        const fresh = (response.payload.data ?? []).find(row => row.id === id);
        this.phase.set('idle');
        if (fresh?.status === 'pending_attachment') {
          this.patch(id, fresh);
          this.finish(fresh);
        } else {
          this.unconfirmed.set(true);
          this.signError.set(message);
        }
      },
      error: () => {
        this.phase.set('idle');
        this.unconfirmed.set(true);
        this.signError.set(message);
      },
    });
  }

  /** Cancelled, timed out or the signer did not start: the server gives the numbers back, unless the signature went through. */
  private giveUp(message: string, failed: boolean): void {
    const row = this.selected();
    if (!row || this.phase() !== 'waiting') return;
    this.clearTimer();
    this.phase.set('confirming');
    this.service.cancelSigning(row.id).subscribe({
      next: response => {
        const data = response.payload.data;
        this.patch(row.id, data);
        if (data.status !== 'in_signature') {
          this.finish(data);

          return;
        }
        this.session.set(null);
        this.phase.set('idle');
        if (failed) this.signError.set(message);
        else this.notice.set(message);
        this.loadPdf();
      },
      error: error => {
        this.phase.set('idle');
        this.signError.set(apiMessage(error, 'No se pudo cancelar la firma. Vuelve a intentarlo: los números siguen reservados para este documento.'));
      },
    });
  }

  private finish(data: ResearchInscription): void {
    this.clearTimer();
    this.session.set(null);
    this.phase.set('done');
    this.result.set(data);
    this.loadPdf();
    // A signed document stays on screen as the result and leaves the list.
    if (data.status === 'signed') this.drop(data.id);
  }

  private watchTime(expiresAt: string | null): void {
    this.clearTimer();
    const left = expiresAt ? new Date(expiresAt).getTime() - Date.now() : 0;
    if (left <= 0) return;
    // Outside Angular: a timer of minutes must not keep the app "busy" while the person signs.
    this.timer = this.zone.runOutsideAngular(() => setTimeout(() => this.zone.run(() => this.giveUp('Se acabó el tiempo para firmar. El número, el numeral y el folio volvieron al libro.', true)), left));
  }

  private patch(id: number, changes: Partial<ResearchInscription>): void {
    this.pending.update(rows => rows.map(row => (row.id === id ? { ...row, ...changes } : row)));
  }

  private drop(id: number): void {
    this.pending.update(rows => rows.filter(row => row.id !== id));
  }

  private resetWork(): void {
    this.clearTimer();
    this.phase.set('idle');
    this.session.set(null);
    this.signError.set('');
    this.notice.set('');
    this.unconfirmed.set(false);
  }

  private loadPdf(): void {
    const id = this.shownId();
    if (id === null) return;
    this.pdfLoading.set(true);
    this.pdfError.set(false);
    this.reading.set(true);
    this.next.set(null);
    this.sealed.set(false);
    this.service.signingPdf(id).subscribe({
      next: blob => {
        // She chose another one while it travelled: that one brings its own PDF.
        if (this.destroyed || id !== this.shownId()) return;
        this.pdfFile.set(blob);
        this.pdfLoading.set(false);
        this.loadNext(id);
      },
      error: () => {
        if (id !== this.shownId()) return;
        this.pdfLoading.set(false);
        this.reading.set(false);
        this.pdfError.set(true);
      },
    });
  }

  /** After the PDF, so these are the numbers of that PDF. Without them the window says «Al firmar», as the document does. */
  private loadNext(id: number): void {
    if (this.result() || this.selected()?.status !== 'in_signature') {
      this.reading.set(false);

      return;
    }
    this.service.signingNumbers(id).subscribe({
      next: response => {
        if (id !== this.shownId()) return;
        this.reading.set(false);
        this.sealed.set(response.payload.data.sealed);
        if (!this.selected()?.document && !this.busy()) this.next.set(response.payload.data.numbers);
      },
      error: () => {
        if (id === this.shownId()) this.reading.set(false);
      },
    });
  }

  private shownId(): number | null {
    return this.result()?.id ?? this.selectedId();
  }

  private releasePdf(): void {
    this.pdfFile.set(null);
    this.next.set(null);
    this.sealed.set(false);
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
