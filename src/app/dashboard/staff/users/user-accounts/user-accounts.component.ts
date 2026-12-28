import { Component, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { AppLucideIconComponent } from '../../../../core/components/lucide-icon/lucide-icon.component';
import { StatusTagComponent } from '../../../../core/components/status-tag.component';
import { AccountRow, UserAccountsService } from '../../../../services/user-accounts.service';

type Severity = 'success' | 'info' | 'warn' | 'danger' | 'secondary';

/** Cuentas de servicio: las técnicas de otros sistemas, que no son de una persona. Solo administrador. */
@Component({
  selector: 'app-user-accounts',
  imports: [DatePipe, ButtonModule, MessageModule, SkeletonModule, TableModule, AppLucideIconComponent, StatusTagComponent],
  templateUrl: './user-accounts.component.html',
  styleUrl: './user-accounts.component.css',
})
export class UserAccountsComponent implements OnInit {
  readonly accounts = signal<AccountRow[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly skeletonRows = Array.from({ length: 4 }, (_, index) => index);

  constructor(private service: UserAccountsService) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.service.list().subscribe({
      next: response => {
        this.accounts.set(response.payload.data ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  statusSeverity(status: string | null): Severity {
    return status === 'Activo' ? 'success' : 'secondary';
  }
}
