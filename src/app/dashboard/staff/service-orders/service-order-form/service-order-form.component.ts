import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { FormFieldComponent } from '../../../../core/components/form-field.component';
import { PATHS } from '../../../../core/constants/app-paths.constants';
import { STATUS } from '../../../../core/constants/api-status.constants';
import { NotificationService } from '../../../../services/notification.service';
import { DEADLINE_LABELS, DeadlineMode, ServiceOrdersService, addDays, daysBetween, deliverableOrdinal, toIsoDate } from '../../../../services/service-orders.service';
import {AppLucideIconComponent} from '../../../../core/components/lucide-icon/lucide-icon.component';

interface DeliverableRow {
  /** Cómo se redacta el plazo en la conformidad. */
  mode: DeadlineMode;
  /** Días calendario desde la notificación hasta el vencimiento. */
  days: number | null;
  due: Date | null;
  activity: string;
}

type FieldErrors = Partial<Record<'ruc' | 'contractor' | 'orderNumber' | 'notifiedAt' | 'amount' | 'denomination', string>>;

/** Alta de una orden de servicio: contratista (por RUC, desde Core), datos de la orden y fecha de cada entregable. */
@Component({
  selector: 'app-service-order-form',
  imports: [AppLucideIconComponent, FormsModule, ButtonModule, DatePickerModule, InputNumberModule, InputTextModule, SelectButtonModule, TextareaModule, FormFieldComponent],
  templateUrl: './service-order-form.component.html',
  styleUrl: './service-order-form.component.css',
})
export class ServiceOrderFormComponent {
  readonly modes: { label: string; value: DeadlineMode }[] = [
    { label: DEADLINE_LABELS.until, value: 'until' },
    { label: DEADLINE_LABELS.at, value: 'at' },
  ];

  ruc = '';
  contractorName = '';
  orderNumber: number | null = null;
  notifiedAt: Date | null = null;
  amount: number | null = 3000;
  count = 3;
  denomination = '';
  rows: DeliverableRow[] = this.emptyRows(3);

  readonly searching = signal(false);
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

  /** El RUC lleva 11 dígitos; mientras no estén completos no se consulta. */
  get rucReady(): boolean {
    return /^\d{11}$/.test(this.ruc);
  }

  lookupRuc(): void {
    if (!this.rucReady) {
      this.setError('ruc', 'El RUC tiene 11 dígitos.');
      return;
    }
    this.searching.set(true);
    this.service.taxpayer(this.ruc).subscribe({
      next: response => {
        this.searching.set(false);
        if (response.status === STATUS.success) {
          this.contractorName = response.payload.data.business_name;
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
    if (!this.rucReady) {
      errors.ruc = 'Escribe un RUC de 11 dígitos.';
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
