import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { FormFieldComponent } from '../../../../core/components/form-field.component';
import { STATUS } from '../../../../core/constants/api-status.constants';
import { NotificationService } from '../../../../services/notification.service';
import { ServiceOrdersConfig, ServiceOrdersService, SignatureKind } from '../../../../services/service-orders.service';
import {AppLucideIconComponent} from '../../../../core/components/lucide-icon/lucide-icon.component';
import { AuthoritiesListComponent, AuthorityRow } from '../authorities-list/authorities-list.component';

/** Autoridades (solo lectura, de Core), numeración de las cartas e informes y firma del contratista. */
@Component({
  selector: 'app-service-orders-config',
  imports: [AppLucideIconComponent, FormsModule, ButtonModule, InputNumberModule, MessageModule, SkeletonModule, FormFieldComponent, AuthoritiesListComponent],
  templateUrl: './service-orders-config.component.html',
  styleUrl: './service-orders-config.component.css',
})
export class ServiceOrdersConfigComponent implements OnInit, OnDestroy {
  readonly images: { kind: SignatureKind; label: string }[] = [
    { kind: 'signature', label: 'Firma' },
    { kind: 'fingerprint', label: 'Huella digital' },
  ];
  /** Vista previa de lo subido (URL temporal del navegador, por eso se libera al cambiar o salir). */
  readonly previews = signal<Partial<Record<SignatureKind, string>>>({});
  readonly uploading = signal<SignatureKind | null>(null);

  readonly config = signal<ServiceOrdersConfig | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);

  readonly refreshing = signal(false);
  readonly authorityRows = computed<AuthorityRow[]>(() => {
    const a = this.config()?.authorities;
    return a ? [
      { role: 'Presidencia de la Comisión Organizadora · destinatario de la carta', person: a.president },
      { role: 'Dirección General de Administración · destinatario del informe', person: a.administration },
      { role: 'Jefe de cada oficina · firma el informe', person: null, empty: 'Se toma al crear la orden, con su grado y su DNI' },
    ] : [];
  });

  /** Último número usado por cada sigla de contratista: el siguiente que se asigna es este más uno. */
  letters: { suffix: string; kind: string; last: number }[] = [];
  lastReport = 0;

  constructor(
    private service: ServiceOrdersService,
    private notificationService: NotificationService,
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.service.config().subscribe({
      next: response => {
        this.loading.set(false);
        if (response.status === STATUS.success) {
          this.apply(response.payload.data);
        } else {
          this.loadError.set(true);
          this.notificationService.notifyApiData(response);
        }
      },
      error: error => {
        this.loading.set(false);
        this.loadError.set(true);
        this.notificationService.notifyApiData(error);
      },
    });
  }

  /** Vuelve a leer las autoridades de Core sin tocar lo que se esté editando. */
  refresh(): void {
    this.refreshing.set(true);
    this.service.config().subscribe({
      next: response => {
        this.refreshing.set(false);
        if (response.status === STATUS.success) {
          this.config.update(current => (current ? { ...current, authorities: response.payload.data.authorities } : response.payload.data));
        } else {
          this.notificationService.notifyApiData(response);
        }
      },
      error: error => {
        this.refreshing.set(false);
        this.notificationService.notifyApiData(error);
      },
    });
  }

  pad(value: number): string {
    return String(value).padStart(3, '0');
  }

  ngOnDestroy(): void {
    Object.values(this.previews()).forEach(url => URL.revokeObjectURL(url));
  }

  hasImage(kind: SignatureKind): boolean {
    const config = this.config();
    return !!config && (kind === 'signature' ? config.has_signature : config.has_fingerprint);
  }

  upload(kind: SignatureKind, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.uploading.set(kind);
    this.service.uploadSignatureImage(kind, file).subscribe({
      next: response => {
        this.uploading.set(null);
        if (response.status === STATUS.success) {
          this.config.set(response.payload.data);
          this.loadPreview(kind);
          this.notificationService.success('Imagen guardada', 'La podrás incluir al emitir una carta.');
        } else {
          this.notificationService.notifyApiData(response);
        }
      },
      error: error => {
        this.uploading.set(null);
        this.notificationService.notifyApiData(error);
      },
    });
  }

  remove(kind: SignatureKind): void {
    this.uploading.set(kind);
    this.service.deleteSignatureImage(kind).subscribe({
      next: response => {
        this.uploading.set(null);
        if (response.status === STATUS.success) {
          this.config.set(response.payload.data);
          this.setPreview(kind, null);
        } else {
          this.notificationService.notifyApiData(response);
        }
      },
      error: error => {
        this.uploading.set(null);
        this.notificationService.notifyApiData(error);
      },
    });
  }

  save(): void {
    const config = this.config();
    if (!config) {
      return;
    }
    this.saving.set(true);
    this.service.updateConfig({
      sequences: [
        ...this.letters.map(sequence => ({ kind: sequence.kind, year: config.year, last_number: sequence.last })),
        { kind: 'report', year: config.year, last_number: this.lastReport },
      ],
    }).subscribe({
      next: response => {
        this.saving.set(false);
        if (response.status === STATUS.success) {
          this.apply(response.payload.data);
          this.notificationService.success('Configuración guardada', 'Los próximos documentos usarán estos datos.');
        } else {
          this.notificationService.notifyApiData(response);
        }
      },
      error: error => {
        this.saving.set(false);
        this.notificationService.notifyApiData(error);
      },
    });
  }

  private apply(config: ServiceOrdersConfig): void {
    this.config.set(config);
    this.letters = config.letter_sequences.map(sequence => ({ suffix: sequence.suffix, kind: sequence.kind, last: sequence.next_number - 1 }));
    this.lastReport = config.next_report_number - 1;
    this.images.filter(image => this.hasImage(image.kind) && !this.previews()[image.kind]).forEach(image => this.loadPreview(image.kind));
  }

  private loadPreview(kind: SignatureKind): void {
    this.service.signatureImage(kind).subscribe({
      next: blob => this.setPreview(kind, URL.createObjectURL(blob)),
      error: () => this.setPreview(kind, null),
    });
  }

  private setPreview(kind: SignatureKind, url: string | null): void {
    const current = this.previews()[kind];
    if (current) {
      URL.revokeObjectURL(current);
    }
    this.previews.update(previews => ({ ...previews, [kind]: url ?? undefined }));
  }
}
