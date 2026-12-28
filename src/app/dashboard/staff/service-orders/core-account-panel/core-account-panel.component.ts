import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, computed, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { STATUS } from '../../../../core/constants/api-status.constants';
import { OrderAccountState, OrderCoreAccount, ServiceOrdersService, addDays, daysBetween, fromIsoDate } from '../../../../services/service-orders.service';
import {AppLucideIconComponent} from '../../../../core/components/lucide-icon/lucide-icon.component';

type Severity = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';

/**
 * «Cuenta en Core» de una orden de servicio: el puesto («Administrativo OGC 01»), su estado y sus fechas. Solo lectura: la cuenta la crea y
 * la renueva OTI en Core. Nunca muestra el usuario, la contraseña ni el nombre de una persona.
 */
@Component({
  selector: 'app-core-account-panel',
  imports: [AppLucideIconComponent, ButtonModule, MessageModule, SkeletonModule, TagModule],
  templateUrl: './core-account-panel.component.html',
  styleUrl: './core-account-panel.component.css',
})
export class CoreAccountPanelComponent implements OnChanges {
  @Input({ required: true }) orderId!: number;
  @Input({ required: true }) orderLabel!: string;
  @Input({ required: true }) ruc!: string;
  /** Cambia cuando la orden cambió (por ejemplo, se anuló) y hay que volver a leer. */
  @Input() version = 0;
  /** Lo que se leyó, para que la pantalla lo use al anular. */
  @Output() loaded = new EventEmitter<OrderCoreAccount | null>();

  readonly loading = signal(true);
  readonly sending = signal(false);
  readonly sendError = signal('');
  readonly data = signal<OrderCoreAccount | null>(null);
  /** Para las cuentas de días; se puede fijar en las pruebas. */
  today = new Date();

  /** Sin respuesta de Academical se muestra lo mismo que cuando Core no responde. */
  readonly state = computed<OrderAccountState>(() => this.data()?.state ?? 'unavailable');
  readonly account = computed(() => this.data()?.account ?? null);

  readonly tag = computed<{ label: string; severity: Severity }>(() => {
    const account = this.account();
    switch (this.state()) {
      case 'active': return { label: 'Vigente', severity: 'success' };
      case 'grace': return { label: `En gracia · ${this.plural(this.graceDaysLeft(), 'día')}`, severity: 'warn' };
      case 'renewal': return { label: 'Por renovar', severity: 'warn' };
      case 'ended': return { label: 'Terminada', severity: 'contrast' };
      case 'renewed': return { label: 'Renovada', severity: 'secondary' };
      case 'not_admitted': return { label: 'No admite cuenta', severity: 'secondary' };
      case 'cancelled': return account ? { label: 'Dada de baja', severity: 'danger' } : { label: 'Orden anulada', severity: 'secondary' };
      case 'pending': return { label: 'Pendiente de enviar', severity: 'warn' };
      case 'unavailable': return { label: 'Core no responde', severity: 'danger' };
      default: return { label: 'Sin cuenta', severity: 'secondary' };
    }
  });

  constructor(private service: ServiceOrdersService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['orderId'] || changes['version']) {
      this.load();
    }
  }

  load(fresh = false): void {
    this.loading.set(true);
    this.sendError.set('');
    this.service.coreAccount(this.orderId, fresh).subscribe({
      next: response => this.receive(response.status === STATUS.success ? response.payload.data : null),
      error: () => this.receive(null),
    });
  }

  send(): void {
    this.sending.set(true);
    this.sendError.set('');
    this.service.sendToCore(this.orderId).subscribe({
      next: response => {
        this.sending.set(false);
        if (response.status === STATUS.success) {
          this.receive(response.payload.data);
        } else {
          this.sendError.set(response.payload?.message || 'Core no recibió la orden. Intenta de nuevo.');
        }
      },
      error: () => {
        this.sending.set(false);
        this.sendError.set('Core no recibió la orden. Intenta de nuevo.');
      },
    });
  }

  /** Un día (AAAA-MM-DD) tal cual; un instante en UTC, en el día de quien mira. */
  date(iso: string | null | undefined): string {
    const date = iso && iso.length > 10 ? new Date(iso) : fromIsoDate(iso ?? null);
    return date ? `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}` : '';
  }

  /** Fecha y hora local de un instante que Academical da en UTC. */
  dateTime(iso: string | null | undefined): string {
    if (!iso) {
      return '';
    }
    const at = new Date(iso);
    const two = (value: number): string => String(value).padStart(2, '0');
    return `${two(at.getDate())}/${two(at.getMonth() + 1)}/${at.getFullYear()} ${two(at.getHours())}:${two(at.getMinutes())}`;
  }

  daysLeft(): number {
    return this.daysUntil(this.account()?.ends_on);
  }

  graceDaysLeft(): number {
    return this.daysUntil(this.account()?.grace_ends_on);
  }

  /** La cuenta se suspende sola al día siguiente de terminar la gracia. */
  suspensionDate(): string {
    const end = fromIsoDate(this.account()?.grace_ends_on ?? null);
    return end ? this.date(this.iso(addDays(end, 1))) : '';
  }

  plural(count: number, word: string): string {
    return `${count} ${word}${count === 1 ? '' : 's'}`;
  }

  isCompany(): boolean {
    return !this.ruc.startsWith('10');
  }

  private daysUntil(iso: string | null | undefined): number {
    const end = fromIsoDate(iso ?? null);
    const start = new Date(this.today.getFullYear(), this.today.getMonth(), this.today.getDate());
    return end ? Math.max(0, daysBetween(start, end)) : 0;
  }

  private iso(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private receive(data: OrderCoreAccount | null): void {
    this.loading.set(false);
    this.data.set(data);
    this.loaded.emit(data);
  }
}
