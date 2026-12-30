import { ExpedienteDocument, ExpedienteHolder, InscriptionStatus, InternalDocument, ResearchInscription, ResearchStudent, SgdOrigin } from '../../../services/research-projects.service';

type Severity = 'success' | 'info' | 'warn' | 'danger' | 'secondary';

/** One wording and one colour per state, on every screen of the module. */
export const INSCRIPTION_STATUS: Record<InscriptionStatus, { label: string; severity: Severity }> = {
  draft: { label: 'Borrador', severity: 'secondary' },
  in_signature: { label: 'En firma', severity: 'info' },
  returned: { label: 'Devuelta', severity: 'danger' },
  pending_attachment: { label: 'Por adjuntar', severity: 'warn' },
  signed: { label: 'Firmada', severity: 'success' },
};

/** The state as it is told: a draft whose signed document was withdrawn is one to correct, not a new one. */
export function inscriptionStatus(inscription: Pick<ResearchInscription, 'status' | 'correction'> | null): { label: string; severity: Severity } {
  return inscription?.status === 'draft' && inscription.correction ? { label: 'Por corregir', severity: 'warn' } : INSCRIPTION_STATUS[inscription?.status ?? 'draft'];
}

export const STATUS_OPTIONS = (Object.keys(INSCRIPTION_STATUS) as InscriptionStatus[]).map(value => ({ value, label: INSCRIPTION_STATUS[value].label }));

/** «392-2026-UNADQTC/VPA-JFA». */
export function documentLabel(inscription: Pick<ResearchInscription, 'document'>): string {
  const document = inscription.document;

  return document ? `${documentNumber(document.number)}-${document.year}-${document.code}` : '';
}

/** Everybody the project is of: «Ana Paz, Luis Soto y Eva Ríos». */
export function studentNames(inscription: Pick<ResearchInscription, 'student' | 'co_students'>): string {
  const names = [inscription.student, ...(inscription.co_students ?? [])].filter((student): student is ResearchStudent => student !== null).map(student => student.name);

  return names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : (names[0] ?? '');
}

export function studentLine(student: ResearchStudent): string {
  return [student.code, student.career, student.campus].filter(Boolean).join(' · ');
}

/** What an inscription starts from, as the screens receive it: an expediente or an internal document of the SGD. */
type Origin = { year: number | null; number: number | null; internal?: InternalDocument | null };

/** «6350-2026»; for an internal document, its title: «INFORME N° 041-2026-UNADQTC/VPA-DFA-DAA». */
export function expedienteLabel(expediente: Origin): string {
  return expediente.internal ? expediente.internal.title || expediente.internal.registry : `${expediente.number}-${expediente.year}`;
}

/** «Expediente 6350-2026», «INFORME N° 041-2026…»: the origin on its own. */
export function originName(expediente: Origin): string {
  return expediente.internal ? expedienteLabel(expediente) : `Expediente ${expedienteLabel(expediente)}`;
}

/** «el expediente 6350-2026», «al documento INFORME N° 041-2026…»: the origin inside a sentence. */
export function originPhrase(expediente: Origin, article: 'el' | 'al' | 'del' = 'el'): string {
  return `${article} ${expediente.internal ? 'documento' : 'expediente'} ${expedienteLabel(expediente)}`;
}

/** How the server is asked for it. Null while there is neither an expediente nor a document. */
export function sgdOrigin(expediente: Origin): SgdOrigin | null {
  if (expediente.internal) return { document: expediente.internal.id };

  return expediente.year && expediente.number ? { year: expediente.year, number: expediente.number } : null;
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];

/** «4 de noviembre del 2026» from `YYYY-MM-DD`, cut from the text so the day never moves with the time zone. */
export function longDate(value: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');

  return match ? `${Number(match[3])} de ${MONTHS[Number(match[2]) - 1]} del ${match[1]}` : '';
}

/** «14/12/2026, 15:40» from the SGD's `YYYY-MM-DD HH:MM:SS`, cut from the text so it never moves with the time zone. */
export function momentText(value: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/.exec(value ?? '');

  return match ? `${match[3]}/${match[2]}/${match[1]}, ${match[4]}` : '';
}

/** «16/12/2026, 09:10 · 3 pág.», or the type of the file when it has no pages: «15/12/2026, 16:42 · DOCX». */
export function fileLine(file: ExpedienteDocument): string {
  return [momentText(file.date), file.pages ? `${file.pages} pág.` : file.extension === 'pdf' ? '' : file.extension.toUpperCase()].filter(Boolean).join(' · ');
}

/** Whether the signed document goes to an office or to a person: «la oficina», «la persona asignada». */
export function destinationLabel(holder: ExpedienteHolder): string {
  return holder.kind === 'person' ? 'la persona asignada' : 'la oficina';
}

/** What an API answer says went wrong, in its own words when it has them. */
export function apiMessage(error: unknown, fallback: string): string {
  const body = (error as { error?: { payload?: { message?: string }; message?: string } })?.error;

  return body?.payload?.message || body?.message || fallback;
}

/** The machine-readable cause the server gives with an error, if any. */
export function apiReason(error: unknown): string | null {
  return (error as { error?: { payload?: { reason?: string } } })?.error?.payload?.reason ?? null;
}

/** The document number as it is written: at least three figures («005», «062», «392», «1392»). */
export function documentNumber(value: number | string): string {
  return String(value).padStart(3, '0');
}
