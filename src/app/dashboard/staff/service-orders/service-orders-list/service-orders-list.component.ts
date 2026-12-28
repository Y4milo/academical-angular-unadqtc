import { Component, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { PATHS } from '../../../../core/constants/app-paths.constants';
import { STATUS } from '../../../../core/constants/api-status.constants';
import { ORDER_ACCOUNT_TAGS, OrderAccountTag, ServiceOrderSummary, ServiceOrdersService } from '../../../../services/service-orders.service';
import { NotificationService } from '../../../../services/notification.service';
import {AppLucideIconComponent} from '../../../../core/components/lucide-icon/lucide-icon.component';

type AccountFilter = Exclude<OrderAccountTag, 'unknown'>;

/** Órdenes de servicio del contratista, con su oficina, la cuenta de Core que responde a cada una y cuántos entregables ya tienen conformidad. */
@Component({
  selector: 'app-service-orders-list',
  imports: [AppLucideIconComponent, FormsModule, ButtonModule, MessageModule, SelectModule, SkeletonModule, TagModule],
  templateUrl: './service-orders-list.component.html',
  styleUrl: './service-orders-list.component.css',
})
export class ServiceOrdersListComponent implements OnInit {
  readonly orders = signal<ServiceOrderSummary[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  /** Core respondió por el estado de las cuentas; si no, la lista sale igual, sin esa etiqueta. */
  readonly coreAvailable = signal(true);
  readonly office = signal<string | null>(null);
  readonly account = signal<AccountFilter | null>(null);

  readonly officeOptions = computed(() => {
    const offices = new Map<string, string>();
    for (const order of this.orders()) {
      if (order.office_code) {
        offices.set(order.office_code, order.office_acronym ?? order.office_code);
      }
    }
    return [...offices].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  });

  /** Solo se ofrecen las etiquetas que alguna orden tiene. */
  readonly accountOptions = computed(() => {
    const present = new Set(this.orders().map(order => order.account_tag));
    return (Object.keys(ORDER_ACCOUNT_TAGS) as AccountFilter[]).filter(tag => present.has(tag)).map(value => ({ value, label: ORDER_ACCOUNT_TAGS[value].label }));
  });

  readonly visible = computed(() => this.orders().filter(order =>
    (this.office() === null || order.office_code === this.office()) && (this.account() === null || order.account_tag === this.account())));

  readonly filtered = computed(() => this.office() !== null || this.account() !== null);

  constructor(
    private service: ServiceOrdersService,
    private notificationService: NotificationService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.service.list().subscribe({
      next: response => {
        this.loading.set(false);
        if (response.status === STATUS.success) {
          this.orders.set(response.payload.data);
          this.coreAvailable.set((response.payload as { core_available?: boolean }).core_available !== false);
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

  create(): void {
    this.router.navigateByUrl(`/${PATHS.serviceOrders.newOrder.link}`);
  }

  open(order: ServiceOrderSummary): void {
    this.router.navigateByUrl(`/${PATHS.serviceOrders.list.link}/${order.id}`);
  }

  clearFilters(): void {
    this.office.set(null);
    this.account.set(null);
  }

  isComplete(order: ServiceOrderSummary): boolean {
    return order.finished_count >= order.deliverables_count;
  }

  accountTag(order: ServiceOrderSummary): { label: string; severity: 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' } | null {
    return order.account_tag === 'unknown' ? null : ORDER_ACCOUNT_TAGS[order.account_tag];
  }
}
