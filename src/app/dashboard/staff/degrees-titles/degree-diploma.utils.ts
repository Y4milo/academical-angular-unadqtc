import {CoreAcademicStudentCandidate, DegreeRecordCardFilter, InstitutionalIdentityLookup, DegreeAcademicCareer, DegreeAcademicDenomination, DegreeStudentCandidate} from '../../../services/degrees-titles.service';

export function resolveDegreeDenomination(
  denomination: DegreeAcademicDenomination | null,
  gender: 'M' | 'F' | null,
  historicalSnapshot: string | null = null,
): string {
  if (historicalSnapshot) return historicalSnapshot;
  if (!denomination) return '';
  if (gender === 'M') return denomination.denomination_male || denomination.label;
  if (gender === 'F') return denomination.denomination_female || denomination.label;
  return denomination.label;
}

export function denominationForDegreeType(
  career: DegreeAcademicCareer | null,
  degreeTypeId: number | null,
): DegreeAcademicDenomination | null {
  return career?.denominations.find(option => option.degree_type_id === degreeTypeId) ?? null;
}

/**
 * Whether the academic profile itself already resolved a valid gender for the selected
 * candidate. When true, the manual "Sexo del estudiante" selector must be hidden — the
 * profile is authoritative and the operator cannot substitute it (matches the backend,
 * which ignores an operator-submitted gender whenever the profile already resolves one).
 */
export function isProfileGenderResolved(hasSelectedStudent: boolean, resolvedGender: 'M' | 'F' | null): boolean {
  return hasSelectedStudent && (resolvedGender === 'M' || resolvedGender === 'F');
}

export function resolvedGenderLabel(gender: 'M' | 'F' | null): string {
  return gender === 'F' ? 'Femenino' : gender === 'M' ? 'Masculino' : '';
}

export type InstitutionalIdentityDisplayStatus =
  | 'verified' | 'confirmed' | 'probable' | 'review_required'
  | 'not_match' | 'not_found' | 'invalid_domain' | 'pending' | 'technical_error';

/**
 * A Microsoft 365 technical failure (timeout, connection error, 5xx) is stored as
 * `status: 'pending'` with an `error_code` set, by deliberate backend design — so that a
 * temporary outage is never read as "the account does not exist". This is where that gets
 * unpacked into a status the UI can show as its own distinct, differentiated state.
 */
/**
 * Third line of a CORE candidate card: Facultad · Carrera · Especialidad, dropping any
 * dimension the profile doesn't have instead of rendering "null"/"-" or a trailing "·".
 */
export function coreCandidateAcademicLine(
  candidate: Pick<CoreAcademicStudentCandidate, 'faculty' | 'major' | 'specialization'>,
): string {
  return [candidate.faculty?.label, candidate.major?.label, candidate.specialization?.label]
    .filter((label): label is string => !!label)
    .join(' · ');
}

/** Second line: "DNI 72718179 · Código 222102" (real document-type label, never the raw lowercase code alone). */
export function coreCandidateDocumentLine(
  candidate: Pick<CoreAcademicStudentCandidate, 'document_type' | 'document_number' | 'code'>,
): string {
  const type = candidate.document_type ? candidate.document_type.toUpperCase() : 'Documento';

  return `${type} ${candidate.document_number} · Código ${candidate.code}`;
}

export function institutionalIdentityDisplayStatus(
  email: Pick<DegreeStudentCandidate['institutional_email'], 'status' | 'error_code'> | null | undefined,
): InstitutionalIdentityDisplayStatus {
  const status = (email?.status ?? 'pending') as InstitutionalIdentityDisplayStatus;
  if (status === 'pending' && email?.error_code) return 'technical_error';

  return status;
}

/** A professional title is always obtained by thesis defence; the server forces the same value on save. */
export const TITLE_OBTAINMENT_MODALITY = 'SUSTENTACIÓN DE TESIS';

/** The university's options for a bachelor degree (fallback when the server catalog does not arrive). */
export const BACHELOR_OBTAINMENT_MODALITIES = [
  'AUTOMÁTICO',
  'CURSO DE TRABAJO DE INVESTIGACIÓN - X',
  'TRABAJO DE INVESTIGACIÓN',
  'SUSTENTACIÓN DE TESIS',
  'TRABAJO DE SUFICIENCIA PROFESIONAL',
  'TRABAJO ACADÉMICO',
];

/** Options to offer: the catalog labels upper-cased, plus an older value the record already has so the select can show it. */
export function obtainmentModalityOptions(catalogLabels: (string | undefined)[], current: string | null): string[] {
  const fromCatalog = catalogLabels.map(label => (label ?? '').trim().toUpperCase()).filter(Boolean);
  const options = fromCatalog.length ? fromCatalog : [...BACHELOR_OBTAINMENT_MODALITIES];
  const saved = (current ?? '').trim().toUpperCase();
  return saved && !options.includes(saved) ? [...options, saved] : options;
}

/** The value the form holds after the degree type changes: fixed for a title, cleared when leaving a title for a bachelor degree. */
export function obtainmentModalityForType(degreeTypeValue: string | null | undefined, current: string | null): string | null {
  if (degreeTypeValue === 'professional_title') return TITLE_OBTAINMENT_MODALITY;
  return current === TITLE_OBTAINMENT_MODALITY ? null : current;
}

/** Where the searched address came from, in the words the screen uses. */
export function identitySourceLabel(source: string | undefined): string {
  return ({
    core: 'Correo registrado en Core',
    academic_code: 'Generado con el código (Core no tiene correo)',
    generated_candidate: 'Generado con el código',
    legacy_email: 'Correo guardado del estudiante',
    student: 'Correo guardado del estudiante',
  } as Record<string, string>)[source ?? ''] ?? 'Dato guardado';
}

/** The explanation shown under a "no encontrada" result: it says which address was tried and what Core knows. */
export function identityNotFoundNote(lookup: Pick<InstitutionalIdentityLookup, 'institutional_email' | 'institutional_email_source' | 'core'>): string {
  const email = lookup.institutional_email ?? '';
  if (lookup.institutional_email_source === 'core') {
    return `Core registra el correo ${email}, pero no existe en Microsoft 365. Avise a la OTI para que lo cree o lo corrija.`;
  }
  if (lookup.core?.consulted) {
    return 'Core todavía no registra una cuenta para este estudiante. Se buscó la dirección generada con el código; '
      + 'pida a la OTI que la cree o la entregue en Core y vuelva a revisar.';
  }
  return 'No se pudo consultar a Core en este momento; se buscó con los datos guardados. Vuelva a intentarlo en unos minutos.';
}

/** Share of `part` in `total` as a whole percentage for a progress bar (0 when there is nothing to count). */
export function summaryPercent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/** Pressing the same summary figure again lifts its filter; pressing another one of the same kind replaces it. */
export function toggleCardFilter<K extends keyof DegreeRecordCardFilter>(
  current: DegreeRecordCardFilter,
  key: K,
  value: NonNullable<DegreeRecordCardFilter[K]>,
): DegreeRecordCardFilter {
  if (current[key] === value) {
    const {[key]: _removed, ...rest} = current;
    return rest;
  }
  return {...current, [key]: value};
}

/** What the diploma column says about a record: ready, or the first missing data and how many more there are. */
export function diplomaStatus(diploma: {ready: boolean; missing: string[]} | null | undefined): {ready: boolean; label: string; summary: string; all: string} {
  if (!diploma || diploma.ready) {
    return {ready: true, label: 'Listo para descargar', summary: 'Datos completos', all: ''};
  }
  const count = diploma.missing.length;
  const shown = diploma.missing.slice(0, 3);
  const rest = count - shown.length;
  return {
    ready: false,
    label: count === 1 ? 'Falta 1 dato' : `Faltan ${count} datos`,
    summary: `Falta: ${shown.join(', ')}${rest > 0 ? ` y ${rest} más` : ''}`,
    all: `Falta: ${diploma.missing.join(', ')}`,
  };
}
