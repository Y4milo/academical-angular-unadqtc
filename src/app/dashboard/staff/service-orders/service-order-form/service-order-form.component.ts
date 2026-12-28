import { Component, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { FormFieldComponent } from '../../../../core/components/form-field.component';
import { PATHS } from '../../../../core/constants/app-paths.constants';
import { STATUS } from '../../../../core/constants/api-status.constants';
import { NotificationService } from '../../../../services/notification.service';
import { DEADLINE_LABELS, DeadlineMode, ServiceOrderAuthorities, ServiceOrdersService, Taxpayer, addDays, contractorInitials, daysBetween, deliverableOrdinal, isValidRuc, toIsoDate } from '../../../../services/service-orders.service';
import {AppLucideIconComponent} from '../../../../core/components/lucide-icon/lucide-icon.component';
import { AuthoritiesListComponent, AuthorityRow } from '../authorities-list/authorities-list.component';

interface DeliverableRow {
  /** Cómo se redacta el plazo en la conformidad. */
  mode: DeadlineMode;
  /** Días calendario desde la notificación hasta el vencimiento. */
  days: number | null;
  due: Date | null;
  activity: string;
}

type FieldErrors = Partial<Record<'office' | 'acronym' | 'ruc' | 'contractor' | 'orderNumber' | 'notifiedAt' | 'amount' | 'denomination', string>>;

/**
 * Alta de una orden de servicio: oficina que da la conformidad (con sus autoridades, leídas de Core), contratista (por RUC,
 * desde Core), datos de la orden y fecha de cada entregable.
 */
@Component({
  selector: 'app-service-order-form',
  imports: [AppLucideIconComponent, FormsModule, ButtonModule, DatePickerModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, SelectButtonModule, SkeletonModule, TagModule, TextareaModule, FormFieldComponent, AuthoritiesListComponent],
  templateUrl: './service-order-form.component.html',
  styleUrl: './service-order-form.component.css',
})
export class ServiceOrderFormComponent implements OnInit {
  readonly modes: { label: string; value: DeadlineMode }[] = [
    { label: DEADLINE_LABELS.until, value: 'until' },
    { label: DEADLINE_LABELS.at, value: 'at' },
  ];

  /** Oficinas de Core para elegir; quien no es administrador trae solo la suya. */
  readonly offices = signal<{ code: string; label: string }[]>([]);
  readonly isAdmin = signal(true);
  readonly loadingOffices = signal(true);
  readonly officesError = signal(false);
  readonly authorities = signal<ServiceOrderAuthorities | null>(null);
  readonly loadingAuthorities = signal(false);
  readonly authoritiesError = signal('');
  readonly authorityRows = computed<AuthorityRow[]>(() => {
    const a = this.authorities();
    return a ? [
      { role: 'Jefe de la oficina · firma el informe', person: a.head },
      { role: 'Dirección General de Administración · destinatario del informe', person: a.administration },
      { role: 'Presidencia · destinatario de la carta', person: a.president },
    ] : [];
  });
  readonly readAt = computed(() => {
    const at = this.authorities()?.read_at;
    return at ? new Date(at).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '';
  });

  officeCode: string | null = null;
  ruc = '';
  contractorName = '';
  /** Sigla de las cartas: nace de las iniciales del contratista hasta que la persona la corrige. */
  acronym = '';
  acronymSecond = '';
  private acronymTouched = false;
  orderNumber: number | null = null;
  notifiedAt: Date | null = null;
  amount: number | null = 3000;
  count = 3;
  denomination = '';
  rows: DeliverableRow[] = this.emptyRows(3);

  readonly searching = signal(false);
  /** Lo que Core hará con la orden según el RUC buscado; ninguno de estos avisos impide guardarla. */
  readonly rucNotice = signal<{ kind: Taxpayer['account_notice']; state: string } | null>(null);
  readonly saving = signal(false);
  readonly errors = signal<FieldErrors>({});
  /** Error por entregable (mismo orden que `rows`); se actualiza en vivo una vez intentado guardar. */
  readonly rowErrors = signal<string[]>([]);
  private submitted = false;

  constructor(
    private service: ServiceOrdersService,
    private notificationService: NotificationService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.loadOffices();
  }

  get letterSuffix(): string {
    const first = this.acronym.trim().toUpperCase() || '…';
    const second = this.acronymSecond.trim().toUpperCase();
    return second ? `${first}-${second}` : first;
  }

  loadOffices(): void {
    this.loadingOffices.set(true);
    this.officesError.set(false);
    this.service.offices().subscribe({
      next: response => {
        this.loadingOffices.set(false);
        if (response.status !== STATUS.success) {
          this.officesError.set(true);
          return;
        }
        const data = response.payload.data;
        this.isAdmin.set(data.is_admin);
        this.offices.set(data.offices.map(office => ({ code: office.code, label: office.acronym ? `${office.name} (${office.acronym})` : office.name })));
        if (data.office_code) {
          this.pickOffice(data.office_code);
        }
      },
      error: () => {
        this.loadingOffices.set(false);
        this.officesError.set(true);
      },
    });
  }

  /** Al elegir la oficina se leen de Core su jefe, Administración y Presidencia. */
  pickOffice(code: string | null): void {
    this.officeCode = code;
    this.authorities.set(null);
    this.authoritiesError.set('');
    this.setError('office', '');
    if (!code) {
      return;
    }
    this.loadingAuthorities.set(true);
    this.service.authorities(code).subscribe({
      next: response => {
        if (this.officeCode !== code) {
          return;
        }
        this.loadingAuthorities.set(false);
        if (response.status === STATUS.success) {
          this.authorities.set(response.payload.data);
        } else {
          this.authoritiesError.set(response.payload?.message || 'No se pudieron leer las autoridades de Core.');
        }
      },
      error: () => {
        this.loadingAuthorities.set(false);
        this.authoritiesError.set('No se pudieron leer las autoridades de Core.');
      },
    });
  }

  onContractorChange(name: string): void {
    this.contractorName = name;
    if (!this.acronymTouched) {
      this.acronym = contractorInitials(name);
    }
  }

  onAcronymChange(value: string): void {
    this.acronym = value.toUpperCase();
    this.acronymTouched = true;
  }

  /** El RUC lleva 11 dígitos; mientras no estén completos no se consulta. */
  get rucReady(): boolean {
    return /^\d{11}$/.test(this.ruc);
  }

  /** Al cambiar el RUC el aviso anterior ya no vale. */
  onRucChange(): void {
    this.rucNotice.set(null);
  }

  lookupRuc(): void {
    this.rucNotice.set(null);
    if (!this.rucReady) {
      this.setError('ruc', 'El RUC tiene 11 dígitos.');
      return;
    }
    if (!isValidRuc(this.ruc)) {
      this.setError('ruc', 'El dígito verificador no coincide. Revisa el número.');
      return;
    }
    this.searching.set(true);
    this.service.taxpayer(this.ruc).subscribe({
      next: response => {
        this.searching.set(false);
        if (response.status === STATUS.success) {
          const taxpayer = response.payload.data;
          this.onContractorChange(taxpayer.business_name);
          this.rucNotice.set({ kind: taxpayer.account_notice, state: [taxpayer.status, taxpayer.condition].filter(Boolean).join(' · ') });
          this.setError('ruc', '');
          this.setError('contractor', '');
        } else {
          this.setError('ruc', response.payload?.message || 'No se encontró el RUC en Core.');
        }
      },
      error: error => {
        this.searching.set(false);
        this.notificationService.notifyApiData(error);
      },
    });
  }

  setCount(value: number | null): void {
    this.count = Math.min(12, Math.max(1, Math.round(value ?? 1)));
    this.rows = Array.from({ length: this.count }, (_, index) => this.rows[index] ?? { mode: 'at', days: null, due: null, activity: '' });
    this.revalidateRows();
  }

  ordinal(index: number): string {
    return deliverableOrdinal(index + 1, this.count);
  }

  /** Frase del plazo tal como saldrá en la conformidad; vacía mientras no haya días. */
  deadlineText(row: DeliverableRow): string {
    return row.days === null ? '' : `${DEADLINE_LABELS[row.mode]} ${row.days} días calendario, al día siguiente de la notificación`;
  }

  /** Al cambiar los días, el vencimiento se calcula desde la notificación. */
  onDaysChange(row: DeliverableRow, days: number | null): void {
    row.days = days;
    row.due = this.notifiedAt && days !== null ? addDays(this.notifiedAt, days) : row.due;
    this.revalidateRows();
  }

  /** Si se elige la fecha a mano, los días se recalculan para que ambos datos coincidan. */
  onDueChange(row: DeliverableRow, due: Date | null): void {
    row.due = due;
    row.days = this.notifiedAt && due ? daysBetween(this.notifiedAt, due) : row.days;
    this.revalidateRows();
  }

  /** Al cambiar la notificación se recalculan todos los vencimientos que ya tienen días. */
  onNotifiedChange(notified: Date | null): void {
    this.notifiedAt = notified;
    if (notified) {
      this.rows.filter(row => row.days !== null).forEach(row => (row.due = addDays(notified, row.days!)));
    }
    this.revalidateRows();
  }

  /** Los días acumulados deben existir, ser positivos y crecer de un entregable al siguiente. */
  private validateRows(): string[] {
    return this.rows.map((row, index) => {
      if (row.days === null || !row.due) {
        return 'Escribe los días o elige la fecha.';
      }
      if (row.days < 1) {
        return 'Los días deben ser mayor a 0.';
      }
      const previous = index > 0 ? this.rows[index - 1].days : null;
      if (previous !== null && row.days <= previous) {
        return `Debe pasar de los ${previous} días del entregable anterior.`;
      }
      return '';
    });
  }

  private revalidateRows(): void {
    if (this.submitted) {
      this.rowErrors.set(this.validateRows());
    }
  }

  save(): void {
    const errors: FieldErrors = {};
    if (!this.officeCode) {
      errors.office = 'Elige la oficina que da la conformidad.';
    }
    if (!/^[A-Za-zÑñ0-9]{1,8}$/.test(this.acronym.trim()) || (this.acronymSecond.trim() && !/^[A-Za-zÑñ0-9]{1,8}$/.test(this.acronymSecond.trim()))) {
      errors.acronym = 'Usa solo letras y números, hasta 8 en cada parte.';
    }
    if (!this.rucReady) {
      errors.ruc = 'Escribe un RUC de 11 dígitos.';
    } else if (!isValidRuc(this.ruc)) {
      errors.ruc = 'El dígito verificador no coincide. Revisa el número.';
    }
    if (!this.contractorName.trim()) {
      errors.contractor = 'Busca el RUC para traer el nombre del contratista.';
    }
    if (!this.orderNumber || this.orderNumber < 1) {
      errors.orderNumber = 'Escribe el número de la orden.';
    }
    if (!this.notifiedAt) {
      errors.notifiedAt = 'Elige la fecha de notificación.';
    }
    if (this.amount === null || this.amount < 0) {
      errors.amount = 'Escribe el monto de cada entregable.';
    }
    if (!this.denomination.trim()) {
      errors.denomination = 'Escribe la denominación del servicio.';
    }
    this.submitted = true;
    const rowErrors = this.validateRows();
    this.rowErrors.set(rowErrors);
    this.errors.set(errors);
    if (rowErrors.some(Boolean)) {
      return;
    }
    if (Object.keys(errors).length > 0) {
      return;
    }

    this.saving.set(true);
    this.service.create({
      ruc: this.ruc,
      contractor_name: this.contractorName.trim(),
      order_number: this.orderNumber!,
      notified_at: toIsoDate(this.notifiedAt)!,
      amount_per_deliverable: this.amount!,
      deliverables_count: this.count,
      denomination: this.denomination.trim(),
      office_code: this.officeCode,
      letter_acronym: this.acronym.trim().toUpperCase(),
      letter_acronym_second: this.acronymSecond.trim().toUpperCase() || null,
      deliverables: this.rows.map(row => ({ due_date: toIsoDate(row.due)!, deadline_mode: row.mode, activity: row.activity.trim() || null })),
    }).subscribe({
      next: response => {
        this.saving.set(false);
        if (response.status === STATUS.success) {
          this.router.navigateByUrl(`/${PATHS.serviceOrders.list.link}/${response.payload.data.id}`);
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

  cancel(): void {
    this.router.navigateByUrl(`/${PATHS.serviceOrders.list.link}`);
  }

  private setError(key: keyof FieldErrors, message: string): void {
    this.errors.update(current => ({ ...current, [key]: message || undefined }));
  }

  private emptyRows(count: number): DeliverableRow[] {
    return Array.from({ length: count }, () => ({ mode: 'at' as DeadlineMode, days: null, due: null, activity: '' }));
  }
}
