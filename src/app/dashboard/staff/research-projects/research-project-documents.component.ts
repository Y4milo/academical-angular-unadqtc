import { Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogModule } from 'primeng/dialog';
import { ListboxModule } from 'primeng/listbox';
import { ExpedienteDocument, SgdOrigin } from '../../../services/research-projects.service';
import { ResearchProjectFileComponent } from './research-project-file.component';
import { fileLine } from './research-project-status';

/** Every document of the expediente in a window: the list by who added them, the newest first, and the one chosen beside it. */
@Component({
  selector: 'app-research-project-documents',
  imports: [FormsModule, DialogModule, ListboxModule, ResearchProjectFileComponent],
  templateUrl: './research-project-documents.component.html',
  styleUrl: './research-project-documents.component.css',
})
export class ResearchProjectDocumentsComponent {
  readonly origin = input.required<SgdOrigin>();
  /** «del expediente 6350-2026», «del documento INFORME N° 041-2026…». */
  readonly of = input.required<string>();
  readonly documents = input.required<ExpedienteDocument[]>();
  readonly visible = model(false);

  readonly chosenId = signal<number | null>(null);
  readonly chosen = computed(() => this.documents().find(file => file.id === this.chosenId()) ?? this.documents()[0] ?? null);
  readonly line = fileLine;

  private readonly pressedAgain = signal(0);
  /** What the list marks. It takes the mark off when the chosen one is pressed again: a new copy puts it back. */
  readonly marked = computed(() => {
    this.pressedAgain();
    const file = this.chosen();

    return file && { ...file };
  });

  /** An office that came back later has its own group again: the order by date is never broken. */
  readonly groups = computed(() => {
    const groups: { label: string; items: ExpedienteDocument[] }[] = [];
    for (const file of this.documents()) {
      const last = groups[groups.length - 1];
      if (last?.label === file.added_by.name) last.items.push(file);
      else groups.push({ label: file.added_by.name, items: [file] });
    }

    return groups;
  });

  choose(file: ExpedienteDocument | null): void {
    if (file) this.chosenId.set(file.id);
    else this.pressedAgain.update(times => times + 1);
  }
}
