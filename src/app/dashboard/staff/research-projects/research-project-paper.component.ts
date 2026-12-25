import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ResearchStaffOption, ResearchStudent } from '../../../services/research-projects.service';
import { longDate } from './research-project-status';

/** What the document says, as the office fills it. Numbers are null until the head signs. */
export interface PaperValues {
  office: string | null;
  documentNumber: string | null;
  expediente: string | null;
  expedienteDate: string | null;
  student: ResearchStudent | null;
  /** Faculty of the headship the administrator chose, for a student Core has without one. */
  facultyFallback?: string | null;
  professionalTitle: string | null;
  projectTitle: string | null;
  report: (ResearchStaffOption & { number: string | null; acronym: string | null }) | null;
  advisers: (ResearchStaffOption | null)[];
  numeral: number | null;
  folio: number | null;
  pages: number | null;
}

interface Piece {
  text: string;
  /** filled = the office or Core gave it; auto = set when the head signs; missing = still to fill. */
  kind: 'filled' | 'auto' | 'missing';
}

/**
 * Preview of the inscription document while the office fills it: same wording as the Word template, with what is
 * still missing and what the signature sets by itself marked apart. The PDF itself is made by the API.
 */
@Component({
  selector: 'app-research-project-paper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="paper" aria-label="Vista previa del documento">
      <header class="paper__head">
        <span>Universidad Nacional de Arte Diego Quispe Tito del Cusco</span>
        <strong>{{ office() }}</strong>
      </header>
      <h3 class="paper__title">Inscripción de proyecto de investigación N.° <span [class]="cls(v().number)">{{ v().number.text }}</span></h3>
      <p>
        Visto el expediente N.° <span [class]="cls(v().expediente)">{{ v().expediente.text }}</span> de fecha
        <span [class]="cls(v().expedienteDate)">{{ v().expedienteDate.text }}</span> presentado por {{ v().article }} estudiante:
        <span [class]="cls(v().student)">{{ v().student.text }}</span> de la <span [class]="cls(v().faculty)">{{ v().faculty.text }}</span>
        quien peticiona la inscripción de su proyecto de investigación titulado:
        <span [class]="cls(v().project)">«{{ v().project.text }}»</span>, para la obtención del título profesional de
        <span [class]="cls(v().title)">{{ v().title.text }}</span>, asimismo acompaña un ejemplar con el
        <span [class]="cls(v().report)">{{ v().report.text }}</span> presentado por <span [class]="cls(v().teacher)">{{ v().teacher.text }}</span>
        con opinión favorable, en los términos siguientes:
      </p>
      <p><strong>Primero:</strong> aprobar e inscribir el proyecto de investigación titulado:
        <span [class]="cls(v().project)">«{{ v().project.text }}»</span> el mismo que será desarrollado por {{ v().article }} estudiante
        <span [class]="cls(v().student)">{{ v().student.text }}</span>.</p>
      <p><strong>Segundo:</strong> se designa como asesores a los siguientes docentes</p>
      <p class="paper__adviser">Asesor de especialidad - <span [class]="cls(v().adviser1)">{{ v().adviser1.text }}</span>.</p>
      <p class="paper__adviser">Asesor metodológico - <span [class]="cls(v().adviser2)">{{ v().adviser2.text }}</span>.</p>
      <p><strong>Tercero:</strong> el presente proyecto de investigación se inscribe en el numeral
        <span [class]="cls(v().numeral)">{{ v().numeral.text }}</span>, folio <span [class]="cls(v().folio)">{{ v().folio.text }}</span> y consta de
        <span [class]="cls(v().pages)">{{ v().pages.text }}</span> páginas, de fecha <span [class]="cls(v().date)">{{ v().date.text }}</span>.</p>
    </article>
    <div class="legend" aria-hidden="true">
      <span><i class="piece piece--filled"></i>Dato cargado</span>
      <span><i class="piece piece--auto"></i>Se asigna al firmar</span>
      <span><i class="piece piece--missing"></i>Falta</span>
    </div>
  `,
  styles: [`
    :host { display: grid; gap: var(--space-3); min-width: 0; }

    .paper {
      display: grid;
      gap: var(--space-3);
      padding: var(--space-5);
      border: 1px solid var(--p-content-border-color);
      border-radius: var(--radius-md);
      background: var(--p-content-background);
      color: var(--p-text-color);
      font-size: var(--text-small);
      line-height: var(--leading-body);
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }

    .paper p, .paper__title { margin: 0; }

    .paper__head {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-4);
      justify-content: space-between;
      padding-bottom: var(--space-3);
      border-bottom: 1px solid var(--p-content-border-color);
      color: var(--p-text-muted-color);
      font-size: var(--text-label);
    }

    .paper__title { font-size: var(--text-small); font-weight: var(--weight-strong); text-decoration: underline; }

    .paper__adviser { padding-left: var(--space-5); }

    .piece { border-radius: var(--space-1); padding: 0 var(--space-1); font-weight: var(--weight-strong); }

    .piece--filled { background: var(--p-highlight-background); color: var(--p-highlight-color); }

    .piece--auto { border: 1px dashed var(--p-content-border-color); color: var(--p-text-muted-color); }

    .piece--missing { border: 1px dashed var(--p-red-500); color: var(--p-red-500); }

    .legend { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-4); color: var(--p-text-muted-color); font-size: var(--text-label); }

    .legend span { display: inline-flex; align-items: center; gap: var(--space-2); }

    .legend i { display: inline-block; width: var(--space-4); height: var(--space-3); padding: 0; }
  `],
})
export class ResearchProjectPaperComponent {
  readonly values = input.required<PaperValues>();

  readonly office = computed(() => this.values().office ?? 'Jefatura');

  readonly v = computed(() => {
    const values = this.values();
    const student = values.student;
    const report = values.report;
    const person = (who: ResearchStaffOption | null | undefined, missing: string): Piece =>
      who ? { text: [who.prefix, who.name].filter(Boolean).join(' '), kind: 'filled' } : { text: missing, kind: 'missing' };
    const filled = (text: string | null | undefined, missing: string): Piece => (text ? { text, kind: 'filled' } : { text: missing, kind: 'missing' });
    const auto = (value: string | number | null, label: string): Piece => (value !== null && value !== '' ? { text: String(value), kind: 'filled' } : { text: label, kind: 'auto' });
    const reportText = report?.number ? `Informe N.° ${[report.number, report.acronym].filter(Boolean).join('-')}` : null;

    return {
      number: auto(values.documentNumber, 'número'),
      expediente: filled(values.expediente, 'expediente'),
      expedienteDate: filled(longDate(values.expedienteDate), 'fecha'),
      article: student?.gender === 'F' ? 'la' : 'el',
      student: filled(student?.name, 'estudiante'),
      faculty: filled(facultyName(student?.faculty ?? values.facultyFallback ?? null), 'facultad'),
      project: filled(values.projectTitle?.trim(), 'título del proyecto'),
      title: filled(values.professionalTitle?.trim(), 'título profesional'),
      report: filled(reportText, 'informe'),
      teacher: person(report, 'docente del informe'),
      adviser1: person(values.advisers[0], 'asesor de especialidad'),
      adviser2: person(values.advisers[1], 'asesor metodológico'),
      numeral: auto(values.numeral, 'numeral'),
      folio: auto(values.folio, 'folio'),
      pages: filled(values.pages ? String(values.pages) : null, 'páginas'),
      date: auto(null, 'fecha de la firma'),
    };
  });

  cls(piece: Piece): string {
    return `piece piece--${piece.kind}`;
  }
}

/** Core names the faculty «Arte»; the document says «de la Facultad de Arte». */
function facultyName(name: string | null): string | null {
  const text = name?.trim() ?? '';

  return text === '' || text.toLowerCase().startsWith('facultad') ? text || null : `Facultad de ${text}`;
}
