import { Component, computed, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AutoCompleteCompleteEvent, AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { FormFieldComponent } from '../../../core/components/form-field.component';
import { HeadshipKey, ResearchProjectsService, ResearchStudent } from '../../../services/research-projects.service';
import { apiMessage, studentLine } from './research-project-status';

/** The document has room for this many students, the applicant among them. */
const MAX_STUDENTS = 5;

/** The other students of the same project: each is found in Core and keeps their own title. */
@Component({
  selector: 'app-research-project-co-students',
  imports: [FormsModule, AutoCompleteModule, ButtonModule, InputTextModule, MessageModule, FormFieldComponent],
  templateUrl: './research-project-co-students.component.html',
  styleUrl: './research-project-co-students.component.css',
})
export class ResearchProjectCoStudentsComponent {
  private readonly service = inject(ResearchProjectsService);

  readonly students = model.required<ResearchStudent[]>();
  /** The student of the expediente, who cannot be here too. */
  readonly applicant = input.required<ResearchStudent>();
  /** The one that signs: all the students of a project are of the same. */
  readonly headship = input<HeadshipKey | null>(null);
  readonly submitted = input(false);

  readonly adding = signal(false);
  readonly suggestions = signal<ResearchStudent[]>([]);
  readonly error = signal('');
  readonly full = computed(() => this.students().length >= MAX_STUDENTS - 1);
  readonly studentLine = studentLine;

  search(event: AutoCompleteCompleteEvent): void {
    this.error.set('');
    this.service.students(event.query.trim()).subscribe({
      next: response => this.suggestions.set(response.payload.data ?? []),
      error: error => {
        this.suggestions.set([]);
        this.error.set(apiMessage(error, 'No se pudo buscar en el Core. Intenta de nuevo en unos minutos.'));
      },
    });
  }

  add(student: ResearchStudent): void {
    if ([this.applicant(), ...this.students()].some(item => item.code === student.code)) {
      this.error.set(`${student.name} ya está en la lista.`);

      return;
    }
    const headship = this.headship();
    if (headship !== null && student.headship !== null && student.headship !== headship) {
      this.error.set(`${student.name} es de otra jefatura. Los estudiantes de un proyecto deben ser de la misma.`);

      return;
    }
    this.students.update(list => [...list, student]);
    this.cancel();
  }

  remove(student: ResearchStudent): void {
    this.students.update(list => list.filter(item => item.code !== student.code));
  }

  setTitle(student: ResearchStudent, title: string): void {
    this.students.update(list => list.map(item => (item.code === student.code ? { ...item, professional_title: title } : item)));
  }

  cancel(): void {
    this.adding.set(false);
    this.error.set('');
    this.suggestions.set([]);
  }
}
