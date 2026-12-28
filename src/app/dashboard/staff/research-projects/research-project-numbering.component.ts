import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PrimeTemplate } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PanelModule } from 'primeng/panel';
import { SkeletonModule } from 'primeng/skeleton';
import { FormFieldComponent } from '../../../core/components/form-field.component';
import { AppLucideIconComponent } from '../../../core/components/lucide-icon/lucide-icon.component';
import { StatusTagComponent } from '../../../core/components/status-tag.component';
import { BookNumbering, BookNumbers, HeadshipKey, ResearchNumbering, ResearchProjectsService } from '../../../services/research-projects.service';
import { apiMessage, documentNumber } from './research-project-status';

type Field = keyof BookNumbers;
type Draft = Record<Field, string>;

interface BookView extends BookNumbering {
  draft: Draft;
  changed: boolean;
  errors: Draft;
  /** The numbers the draft stands for, or null while one is not valid. */
  numbers: BookNumbers | null;
  /** The number of the document is the numeral; empty while what was typed is not valid. */
  nextDocument: string;
  tag: { label: string; severity: 'success' | 'info' | 'warn' };
}

const FIELD_NAMES: Record<Field, string> = { numeral: 'numeral', folio: 'folio' };

/**
 * The last numeral and folio written in the book of each headship: starts the book of a year or corrects it. The numbers
 * live in the SGD, which has the last word; here they are checked first so the mistake is seen while typing.
 */
@Component({
  selector: 'app-research-project-numbering',
  imports: [
    DatePipe, FormsModule, PrimeTemplate, ButtonModule, DialogModule, InputTextModule, MessageModule, PanelModule, SkeletonModule, FormFieldComponent, AppLucideIconComponent, StatusTagComponent,
  ],
  templateUrl: './research-project-numbering.component.html',
  styleUrl: './research-project-numbering.component.css',
})
export class ResearchProjectNumberingComponent {
  private readonly service = inject(ResearchProjectsService);

  readonly visible = model(false);
  /** The numbering as the page read it last: the page hears the live notices and the window follows it. */
  readonly latest = input<ResearchNumbering | null>(null);
  /** The numbering as the SGD has it, each time it is read. */
  readonly loaded = output<ResearchNumbering>();
  readonly saved = output<void>();

  readonly fields: Field[] = ['numeral', 'folio'];
  readonly numbering = signal<ResearchNumbering | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly step = signal<'edit' | 'confirm'>('edit');
  readonly checked = signal(false);
  readonly error = signal('');
  /** What changed in the books while the window was open. */
  readonly news = signal('');
  readonly reason = signal('');
  private readonly drafts = signal<Partial<Record<HeadshipKey, Draft>>>({});

  readonly books = computed<BookView[]>(() => (this.numbering()?.books ?? []).map(book => this.view(book)));
  readonly changedBooks = computed(() => this.books().filter(book => book.changed));
  readonly signingLabels = computed(() => this.books().filter(book => book.signing).map(book => book.label).join(' y '));
  readonly anyStarted = computed(() => this.books().some(book => book.last !== null));
  readonly reasonError = computed(() => (this.changedBooks().some(book => book.last !== null) && !this.reason().trim() ? 'Escribe por qué cambias un libro ya iniciado.' : ''));
  readonly header = computed(() => (this.step() === 'confirm' ? 'Confirma la numeración' : `Numeración del libro${this.numbering() ? ' ' + this.numbering()?.year : ''}`));

  constructor() {
    effect(() => {
      if (this.visible()) untracked(() => this.load());
    });
    effect(() => {
      const latest = this.latest();
      if (latest) untracked(() => this.follow(latest));
    });
  }

  /** Reads the numbers of now and drops what was typed. `error` stays on screen: it says why they were read again. */
  load(error = ''): void {
    this.loading.set(true);
    this.step.set('edit');
    this.checked.set(false);
    this.error.set(error);
    this.news.set('');
    this.reason.set('');
    this.drafts.set({});
    this.numbering.set(null);
    this.service.numbering().subscribe({
      next: response => this.take(response.payload.data as ResearchNumbering),
      error: failure => {
        this.loading.set(false);
        this.error.set(apiMessage(failure, 'No se pudo leer la numeración. Inténtalo de nuevo.'));
      },
    });
  }

  write(book: BookNumbering, field: Field, value: string): void {
    // From the draft of now, not the one drawn: two fields may change before the screen is drawn again.
    this.drafts.update(drafts => ({ ...drafts, [book.headship]: { ...(drafts[book.headship] ?? this.savedDraft(book)), [field]: value.trim() } }));
  }

  review(): void {
    this.checked.set(true);
    this.error.set('');
    if (this.changedBooks().length && this.changedBooks().every(book => book.numbers) && !this.reasonError()) this.step.set('confirm');
  }

  save(): void {
    const year = this.numbering()?.year;
    if (!year || this.saving()) return;

    this.saving.set(true);
    this.error.set('');
    this.service.saveNumbering({
      year,
      reason: this.anyStarted() ? this.reason().trim() || null : null,
      books: this.changedBooks().map(book => ({ headship: book.headship, ...(book.numbers as BookNumbers), previous: book.last })),
    }).subscribe({
      next: response => {
        this.saving.set(false);
        this.loaded.emit(response.payload.data as ResearchNumbering);
        this.visible.set(false);
        this.saved.emit();
      },
      error: failure => {
        this.saving.set(false);
        const message = apiMessage(failure, 'No se pudo guardar la numeración. Inténtalo de nuevo.');
        // A 409 means the book is not as it was on screen: its numbers are read again before anything else.
        if (failure?.status === 409) this.load(message);
        else this.error.set(message);
      },
    });
  }

  /**
   * The books changed while the window is open: takes the new numbers and keeps what was typed, except in a book whose last numbers are
   * others now, because it was typed looking at the old ones.
   */
  private follow(latest: ResearchNumbering): void {
    const shown = this.numbering();
    if (!this.visible() || this.loading() || this.saving() || !shown || latest === shown) return;

    const moved = latest.books.filter(book => {
      const before = shown.books.find(item => item.headship === book.headship);

      return before !== undefined && (before.last?.numeral !== book.last?.numeral || before.last?.folio !== book.last?.folio);
    });
    this.numbering.set(latest);
    if (moved.length > 0) {
      this.drafts.update(drafts => Object.fromEntries(Object.entries(drafts).filter(([headship]) => !moved.some(book => book.headship === headship))));
      this.news.set(moved.map(book => `El libro de ${book.label} acaba de cambiar: ahora su último numeral es ${book.last?.numeral ?? '—'} y su último folio ${book.last?.folio ?? '—'}.`).join(' '));
    }
    if (this.step() === 'confirm' && (moved.length > 0 || this.changedBooks().length === 0)) this.step.set('edit');
  }

  private take(numbering: ResearchNumbering): void {
    this.numbering.set(numbering);
    this.loading.set(false);
    this.loaded.emit(numbering);
  }

  private view(book: BookNumbering): BookView {
    const saved = this.savedDraft(book);
    const draft = this.drafts()[book.headship] ?? saved;
    const errors: Draft = { numeral: this.problem(book, 'numeral', draft.numeral), folio: this.problem(book, 'folio', draft.folio) };

    const numbers = errors.numeral || errors.folio ? null : { numeral: Number(draft.numeral), folio: Number(draft.folio) };

    return {
      ...book, draft, errors, numbers,
      // A book in signature cannot change: what was typed waits until the signature ends.
      changed: !book.signing && (draft.numeral !== saved.numeral || draft.folio !== saved.folio),
      nextDocument: numbers === null ? '' : `N.° ${documentNumber(numbers.numeral + 1)}-${this.numbering()?.year}-${book.code}`,
      tag: book.signing ? { label: 'Firmándose', severity: 'info' } : book.last ? { label: 'Iniciado', severity: 'success' } : { label: 'Sin iniciar', severity: 'warn' },
    };
  }

  private savedDraft(book: BookNumbering): Draft {
    return { numeral: String(book.last?.numeral ?? ''), folio: String(book.last?.folio ?? '') };
  }

  private problem(book: BookNumbering, field: Field, value: string): string {
    if (value === '') return `Escribe el último ${FIELD_NAMES[field]} del libro.`;
    if (!/^[1-9]\d{0,4}$/.test(value)) return 'Solo números, desde 1.';

    return Number(value) < book.used[field] ? `El ${book.used[field]} ya se usó: no puede ser menor.` : '';
  }
}
