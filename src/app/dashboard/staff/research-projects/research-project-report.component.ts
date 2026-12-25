import { Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { RadioButtonModule } from 'primeng/radiobutton';
import { SelectModule } from 'primeng/select';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { Subscription } from 'rxjs';
import { FormFieldComponent } from '../../../core/components/form-field.component';
import { StatusTagComponent } from '../../../core/components/status-tag.component';
import { AcronymOffice, ReportAcronym, ResearchProjectsService } from '../../../services/research-projects.service';

/**
 * Number and acronym of the report. The acronym is written from what Core has of the teacher (year, institution,
 * office if the report carries it, and initials) and the person may always correct it: the report on paper rules.
 */
@Component({
  selector: 'app-research-project-report',
  imports: [FormsModule, ButtonModule, InputTextModule, RadioButtonModule, SelectModule, ToggleSwitchModule, FormFieldComponent, StatusTagComponent],
  templateUrl: './research-project-report.component.html',
  styleUrl: './research-project-report.component.css',
})
export class ResearchProjectReportComponent {
  private readonly service = inject(ResearchProjectsService);

  readonly documentNumber = input.required<string | null>();
  readonly year = input.required<number>();
  /** The teacher was just picked: write the acronym. In a saved draft what was saved stays as it is. */
  readonly fresh = input(false);
  readonly numberError = input('');
  readonly number = model.required<string>();
  readonly acronym = model.required<string>();

  readonly parts = signal<ReportAcronym | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  readonly withOffice = signal(false);
  /** The office of the acronym: one of the teacher's, or any other. */
  readonly office = signal<AcronymOffice | null>(null);
  readonly other = signal(false);

  readonly automatic = computed(() => this.compose(this.withOffice() ? this.office() : null));
  readonly isAutomatic = computed(() => this.automatic() !== '' && this.acronym().trim() === this.automatic());
  readonly result = computed(() => 'INFORME N° ' + ([this.number().trim(), this.acronym().trim()].filter(Boolean).join('-') || '—'));
  readonly hint = computed(() => {
    if (this.loading()) return 'Leyendo la sigla del docente en Core…';
    if (this.failed()) return 'Core no respondió. Escribe la sigla tal como está en el informe.';
    if (this.parts() && !this.parts()!.initials) return 'Core no tiene las iniciales de esta persona. Escribe la sigla tal como está en el informe.';
    if (this.isAutomatic()) return 'Compárala con el informe. Puedes corregirla.';

    return this.automatic() ? '' : 'Lo que sigue al número, tal como está en el informe.';
  });

  constructor() {
    effect(onCleanup => {
      const document = this.documentNumber();
      const request = untracked(() => this.load(document));
      onCleanup(() => request?.unsubscribe());
    });
  }

  toggleOffice(on: boolean): void {
    this.withOffice.set(on);
    if (on && this.office() === null) this.other.set(true);
    this.useAutomatic();
  }

  pick(office: AcronymOffice): void {
    this.other.set(false);
    this.office.set(office);
    this.useAutomatic();
  }

  /** Any other office: until one is chosen the acronym goes without it. */
  pickOther(office: AcronymOffice | null): void {
    this.other.set(true);
    this.office.set(office);
    this.useAutomatic();
  }

  useAutomatic(): void {
    this.acronym.set(this.automatic());
  }

  private load(document: string | null): Subscription | null {
    this.reset();
    if (document === null) return null;
    this.loading.set(true);

    return this.service.reportAcronym(document).subscribe({
      next: response => this.ready(response.payload.data),
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  private reset(): void {
    this.parts.set(null);
    this.loading.set(false);
    this.failed.set(false);
    this.withOffice.set(false);
    this.other.set(false);
    this.office.set(null);
  }

  private ready(parts: ReportAcronym): void {
    this.loading.set(false);
    this.parts.set(parts);
    this.office.set(parts.offices[0] ?? null);
    const written = this.acronym().trim();

    if (written !== '') {
      // A saved acronym that carries an office opens with that office chosen.
      const office = parts.initials ? [...parts.offices, ...parts.other_offices].find(item => this.compose(item) === written) : undefined;
      if (office) {
        this.withOffice.set(true);
        this.other.set(office.kind === 'other');
        this.office.set(office);
      }
    } else if (this.fresh()) {
      this.useAutomatic();
    }
  }

  private compose(office: AcronymOffice | null): string {
    const parts = this.parts();

    return parts?.initials ? `${this.year()}-${office?.acronym ?? parts.institution}-${parts.initials}` : '';
  }
}
