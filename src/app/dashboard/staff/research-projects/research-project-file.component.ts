import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { Subscription } from 'rxjs';
import { AppLucideIconComponent } from '../../../core/components/lucide-icon/lucide-icon.component';
import { FileProblem } from '../../../core/components/pdf-viewer/file-problem';
import { PdfViewerComponent } from '../../../core/components/pdf-viewer/pdf-viewer.component';
import { ExpedienteDocument, ResearchProjectsService } from '../../../services/research-projects.service';

type Problem = FileProblem | 'unreachable';

/** What is said when a file is not drawn. `download`: the file is fine, it just has no preview here. */
const PROBLEMS: Record<Problem, { icon: string; title: string; text: string; tone: 'error' | 'warn' | 'plain'; download?: boolean }> = {
  missing: { icon: 'file-x', title: 'El archivo no está en el SGD', text: 'Se registró con el expediente, pero ya no se encuentra. Pídelo a quien lo agregó.', tone: 'error' },
  empty: { icon: 'file-x', title: 'El archivo está vacío', text: 'No tiene contenido. Pídelo de nuevo a quien lo agregó.', tone: 'warn' },
  damaged: { icon: 'file-x', title: 'El archivo está dañado', text: 'No es un PDF válido o se guardó incompleto. Pídelo de nuevo a quien lo agregó.', tone: 'warn' },
  locked: { icon: 'lock', title: 'El archivo tiene contraseña', text: 'No se puede ver aquí. Descárgalo si conoces la contraseña.', tone: 'plain', download: true },
  unsupported: { icon: 'eye-off', title: 'Este archivo no tiene vista previa', text: 'Aquí solo se ven los PDF. Descárgalo para revisarlo.', tone: 'plain', download: true },
  unreachable: { icon: 'wifi', title: 'No se pudo abrir el archivo', text: 'El SGD no respondió. Inténtalo de nuevo en unos minutos.', tone: 'warn' },
};

/** One file of the SGD expediente: the viewer when it is a PDF, otherwise why it is not shown and what can be done. */
@Component({
  selector: 'app-research-project-file',
  imports: [ButtonModule, SkeletonModule, AppLucideIconComponent, PdfViewerComponent],
  templateUrl: './research-project-file.component.html',
  styleUrl: './research-project-file.component.css',
})
export class ResearchProjectFileComponent {
  readonly year = input.required<number>();
  readonly number = input.required<number>();
  readonly file = input.required<ExpedienteDocument>();

  private readonly service = inject(ResearchProjectsService);
  private request: Subscription | null = null;

  readonly content = signal<Blob | null>(null);
  readonly problem = signal<Problem | null>(null);
  readonly downloading = signal(false);
  readonly detail = computed(() => (this.problem() ? PROBLEMS[this.problem()!] : null));

  /** The screen asks the SGD again now and then; the same file is not downloaded twice. */
  private readonly key = computed(() => `${this.year()}-${this.number()}-${this.file().id}`);

  constructor() {
    effect(() => {
      this.key();
      untracked(() => this.load());
    });
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
  }

  load(): void {
    this.request?.unsubscribe();
    this.content.set(null);
    this.downloading.set(false);
    this.problem.set(this.file().extension === 'pdf' ? null : 'unsupported');
    if (this.problem()) return;
    this.request = this.fetch(blob => this.content.set(blob));
  }

  download(): void {
    const ready = this.content();
    if (ready) return this.save(ready);
    this.downloading.set(true);
    this.request = this.fetch(blob => {
      this.downloading.set(false);
      this.save(blob);
    });
  }

  private fetch(done: (blob: Blob) => void): Subscription {
    return this.service.expedienteFile(this.year(), this.number(), this.file().id).subscribe({
      next: done,
      error: error => {
        this.downloading.set(false);
        this.problem.set(error?.status === 404 ? 'missing' : 'unreachable');
      },
    });
  }

  private save(blob: Blob): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = this.file().name;
    link.click();
    URL.revokeObjectURL(url);
  }
}
