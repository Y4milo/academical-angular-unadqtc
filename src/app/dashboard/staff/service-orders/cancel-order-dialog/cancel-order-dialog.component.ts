import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { FormFieldComponent } from '../../../../core/components/form-field.component';
import { STATUS } from '../../../../core/constants/api-status.constants';
import { OrderCoreAccount, ServiceOrder, ServiceOrdersService } from '../../../../services/service-orders.service';
import {AppLucideIconComponent} from '../../../../core/components/lucide-icon/lucide-icon.component';

const MIN_REASON = 5;

/**
 * Anular una orden de servicio: pide el motivo y dice qué pasa. No borra nada: la orden queda en la lista como «Anulada», conserva los
 * documentos ya emitidos, no emite más y Core da de baja ese día la cuenta que responde a ella.
 */
@Component({
  selector: 'app-cancel-order-dialog',
  imports: [AppLucideIconComponent, FormsModule, ButtonModule, DialogModule, MessageModule, TextareaModule, FormFieldComponent],
  templateUrl: './cancel-order-dialog.component.html',
  styleUrl: './cancel-order-dialog.component.css',
})
export class CancelOrderDialogComponent {
  @Input({ required: true }) order!: ServiceOrder;
  /** La cuenta de Core de la orden, si ya se leyó: con una vigente se avisa que se dará de baja. */
  @Input() account: OrderCoreAccount | null = null;
  @Input() visible = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  /** Se anuló: la orden como quedó. */
  @Output() cancelled = new EventEmitter<ServiceOrder>();

  reason = '';
  readonly saving = signal(false);
  readonly reasonError = signal('');
  readonly failure = signal('');

  constructor(private service: ServiceOrdersService) {}

  get label(): string {
    return `OS N°${this.order.order_number}-${this.order.year}`;
  }

  /** La cuenta que se dará de baja: solo si hoy funciona (vigente o en gracia). */
  get liveAccount(): OrderCoreAccount['account'] {
    return this.account !== null && (this.account.state === 'active' || this.account.state === 'grace') ? this.account.account : null;
  }

  get letters(): number {
    return this.order.deliverables.filter(deliverable => deliverable.letter_number !== null).length;
  }

  get conformities(): number {
    return this.order.deliverables.filter(deliverable => deliverable.status === 'finished').length;
  }

  get remaining(): number {
    return this.order.deliverables.length - this.conformities;
  }

  count(amount: number, one: string, many: string): string {
    return `${amount} ${amount === 1 ? one : many}`;
  }

  onShow(): void {
    this.reason = '';
    this.reasonError.set('');
    this.failure.set('');
  }

  close(): void {
    if (!this.saving()) {
      this.visibleChange.emit(false);
    }
  }

  confirm(): void {
    const reason = this.reason.trim();
    if (reason.length < MIN_REASON) {
      this.reasonError.set(`Escribe el motivo (mínimo ${MIN_REASON} caracteres).`);
      return;
    }
    this.reasonError.set('');
    this.failure.set('');
    this.saving.set(true);
    this.service.cancel(this.order.id, reason).subscribe({
      next: response => {
        this.saving.set(false);
        if (response.status === STATUS.success) {
          this.cancelled.emit(response.payload.data);
          this.visibleChange.emit(false);
        } else {
          this.failure.set(response.payload?.message || 'No se pudo anular la orden.');
        }
      },
      error: () => {
        this.saving.set(false);
        this.failure.set('No se pudo anular la orden. Intenta de nuevo.');
      },
    });
  }
}
