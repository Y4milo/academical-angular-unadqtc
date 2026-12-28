import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PrimeTemplate } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { AppLucideIconComponent } from '../../../core/components/lucide-icon/lucide-icon.component';
import { LucideClassPipe } from '../../../core/pipes/lucide-class.pipe';
import { PageHeaderComponent } from '../../../core/components/page-header.component';
import { StatusTagComponent } from '../../../core/components/status-tag.component';
import { liveRefresh } from '../../../core/realtime/live-refresh';
import { LiveStatusComponent } from '../../../core/realtime/live-status.component';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { PATHS } from '../../../core/constants/app-paths.constants';
import { ApiData } from '../../../models/api/api-data.model';
import { LoginService } from '../../../services/login.service';
import { HeadshipKey, InscriptionStatus, ResearchInscription, ResearchNumbering, ResearchProjectsService } from '../../../services/research-projects.service';
import { ResearchProjectNumberingComponent } from './research-project-numbering.component';
import { canSetNumbering, keptHeadships } from './research-project-permissions';
import { STATUS_OPTIONS, documentLabel, documentNumber, expedienteLabel, inscriptionStatus, studentNames } from './research-project-status';

/** The book of inscriptions of research projects: every inscription of the office, from draft to signed. */
@Component({
  selector: 'app-research-projects-book',
  imports: [
    LucideClassPipe, DatePipe, FormsModule, RouterLink, PrimeTemplate, ButtonModule, IconFieldModule, InputIconModule, InputTextModule, MessageModule, SelectModule, SelectButtonModule,
    SkeletonModule, TableModule, AppLucideIconComponent, PageHeaderComponent, StatusTagComponent, LiveStatusComponent, ResearchProjectNumberingComponent,
  ],
  templateUrl: './research-projects-book.component.html',
  styleUrl: './research-projects-book.component.css',
})
export class ResearchProjectsBookComponent implements OnInit {
  readonly studentNames = studentNames;
  private readonly service = inject(ResearchProjectsService);
  private readonly router = inject(Router);
  private readonly login = inject(LoginService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);

  readonly base = ['/', PATHS.degreesTitles.path, PATHS.degreesTitles.researchProjects.path];
  readonly newLink = [...this.base, PATHS.degreesTitles.researchProjects.newPath];
  readonly statusOptions = STATUS_OPTIONS;
  readonly headshipOptions: { value: HeadshipKey | null; label: string }[] = [
    { value: null, label: 'Todas' },
    { value: 'arte', label: 'Arte' },
    { value: 'educacion', label: 'Educación' },
  ];
  readonly skeletonRows = Array.from({ length: 5 }, (_, index) => index);

  readonly rows = signal<ResearchInscription[]>([]);
  /** Whose books this person keeps, as the API says. With only one there is nothing to choose, and the screen says which. */
  readonly kept = signal<HeadshipKey[] | null>(null);
  readonly onlyBook = computed(() => {
    const kept = this.kept();

    return kept?.length === 1 ? this.headshipOptions.find(option => option.value === kept[0])?.label ?? null : null;
  });
  readonly subtitle = computed(() => `${this.onlyBook() ? 'Libro de inscripciones de la Jefatura de ' + this.onlyBook() : 'Libro de inscripciones'}. El numeral y el folio se asignan solos cuando la jefatura firma.`);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly headship = signal<HeadshipKey | null>(null);
  readonly status = signal<InscriptionStatus | null>(null);
  readonly term = signal('');

  readonly canNumber = canSetNumbering(this.login.getUser());
  readonly numbering = signal<ResearchNumbering | null>(null);
  readonly numberingOpen = signal(false);
  readonly numberingSaved = signal(false);
  /** Headships whose book of the year was not started: until then their head cannot sign. */
  readonly notStarted = computed(() => (this.numbering()?.books ?? []).filter(book => book.last === null).map(book => book.label).join(' y '));

  readonly filtered = computed(() => {
    const words = this.term().trim().toLowerCase().split(/\s+/).filter(Boolean);

    return this.rows().filter(row => {
      if (this.headship() && row.headship !== this.headship()) return false;
      if (this.status() && row.status !== this.status()) return false;
      const text = [studentNames(row), row.student?.code, ...(row.co_students ?? []).map(student => student.code), row.project_title, expedienteLabel(row.expediente), documentLabel(row), row.numeral].join(' ').toLowerCase();

      return words.every(word => text.includes(word));
    });
  });
  readonly filtering = computed(() => this.headship() !== null || this.status() !== null || this.term().trim() !== '');
  /** What the office still has to do: returned inscriptions and signed ones the SGD has not taken yet. */
  readonly attention = computed(() => ({
    returned: this.rows().filter(row => row.status === 'returned').length,
    unattached: this.rows().filter(row => row.status === 'pending_attachment').length,
  }));

  ngOnInit(): void {
    this.load();
    this.readNumbering();
    liveRefresh(this.realtime, this.destroyRef, { channels: [{ name: 'research-projects', event: '.changed' }], refresh: () => this.refresh() });
  }

  /** Something changed: reads again without a skeleton and without touching the search. What cannot be read stays as it was. */
  refresh(): void {
    if (!this.loading()) {
      this.service.list().subscribe({
        next: response => {
          this.show(response);
          this.loadError.set(false);
        },
        error: () => undefined,
      });
    }
    this.readNumbering();
  }

  openNumbering(): void {
    this.numberingSaved.set(false);
    this.numberingOpen.set(true);
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.service.list().subscribe({
      next: response => {
        this.show(response);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  private show(response: ApiData<ResearchInscription[]>): void {
    this.rows.set(response.payload.data ?? []);
    this.kept.set(keptHeadships(response.payload));
  }

  /** Only a notice: if it cannot be read, the window says why when it is opened. */
  private readNumbering(): void {
    if (this.canNumber) this.service.numbering().subscribe({ next: response => this.numbering.set(response.payload.data ?? null), error: () => undefined });
  }

  clearFilters(): void {
    this.headship.set(null);
    this.status.set(null);
    this.term.set('');
  }

  link(row: ResearchInscription): (string | number)[] {
    return [...this.base, row.id];
  }

  open(event: Event, row: ResearchInscription): void {
    if ((event.target as HTMLElement).closest('a, button')) return;
    this.router.navigate(this.link(row));
  }

  expediente(row: ResearchInscription): string {
    return expedienteLabel(row.expediente);
  }

  document(row: ResearchInscription): string {
    return row.document ? `${documentNumber(row.document.number)}-${row.document.year}` : '';
  }

  tag(row: ResearchInscription): { label: string; severity: 'success' | 'info' | 'warn' | 'danger' | 'secondary' } {
    return inscriptionStatus(row);
  }

  action(row: ResearchInscription): string {
    return row.status === 'returned' || (row.status === 'draft' && row.correction) ? 'Corregir' : row.status === 'draft' ? 'Continuar' : 'Abrir';
  }
}
